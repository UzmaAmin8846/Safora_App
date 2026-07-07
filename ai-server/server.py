# ============================================================================
# SAFORA AI Server — YOLOv8 (per-frame) + BiLSTM (40-frame window)
# ============================================================================
from contextlib import asynccontextmanager
from collections import deque
from pathlib import Path
import base64, numpy as np, cv2, os, torch, torch.nn as nn

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    from dotenv import load_dotenv
    load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env.local"))
except ImportError:
    pass

# ── Paths ────────────────────────────────────────────────────────────────────
BASE = Path(__file__).parent

# YOLO: try the primary model (local dev = project root, Docker = WORKDIR), then backups
_YOLO_CANDIDATES = [
    BASE.parent / "driver_behavior_6class_best_20260615_101743 (1).pt",   # local: project root
    BASE        / "driver_behavior_6class_best_20260615_101743 (1).pt",   # docker: WORKDIR
    BASE / "backup_models" / "driver_behavior_6class_best.pt",
    BASE / "driver_training" / "saved_models" / "driver_behavior_6class_best.pt",
]
YOLO_PATH = next((p for p in _YOLO_CANDIDATES if p.exists()), _YOLO_CANDIDATES[0])

# LSTM: pytorch weights
LSTM_PATH = BASE / "lstm_best.pth"

# ── Class config ─────────────────────────────────────────────────────────────
CLASSES = {
    0: "DangerousDriving",
    1: "Distracted",
    2: "Drinking",
    3: "SafeDriving",
    4: "SleepyDriving",
    5: "Yawn",
}

CLASS_CFG = {
    "DangerousDriving": {"emoji": "🚨", "mood": "Reckless",    "risk": "HIGH"},
    "Distracted":       {"emoji": "📵", "mood": "Distracted",  "risk": "WARNING"},
    "Drinking":         {"emoji": "🥤", "mood": "Drinking",    "risk": "WARNING"},
    "SafeDriving":      {"emoji": "✅", "mood": "Alert",       "risk": "SAFE"},
    "SleepyDriving":    {"emoji": "💤", "mood": "Sleepy",      "risk": "HIGH"},
    "Yawn":             {"emoji": "😴", "mood": "Yawning",     "risk": "WARNING"},
}

# Ultralytics uses multi-label NMS, so a threshold this low used to let noise-level
# boxes (1-2% confidence) through on nearly every frame — see RISK_OVERRIDE_MIN_CONF below.
YOLO_CONF  = 0.25
RISK_OVERRIDE_MIN_CONF = 0.35   # a higher-risk class only overrides the top box above this confidence
LSTM_WINDOW = 30
INPUT_SIZE  = 18


# ── BiLSTM architecture (must match lstm_best.pth exactly) ──────────────────
class DriverLSTM(nn.Module):
    def __init__(self, input_size=18, hidden=128, layers=2, nc=6):
        super().__init__()
        self.lstm = nn.LSTM(input_size, hidden, layers,
                            batch_first=True, bidirectional=True)
        self.head = nn.Sequential(
            nn.Linear(hidden * 2, 64),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(64, nc),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out, _ = self.lstm(x)
        return self.head(out[:, -1, :])


# ── Global state ─────────────────────────────────────────────────────────────
_yolo = None
_lstm = None
_buffer: deque  = deque(maxlen=LSTM_WINDOW)
_prev_cx: float = 0.5
_prev_cy: float = 0.5
_lstm_result: dict | None = None
_batch_count: int = 0          # increments every time LSTM fires — reliable batch signal
_yolo_sleepy_streak: int = 0   # consecutive YOLO sleepy/yawn frames
_yolo_danger_streak: int = 0   # consecutive YOLO dangerous-class frames (DD/Drinking/Distracted)
_last_detected_feat: np.ndarray | None = None  # sticky: last frame where YOLO detected driver
_safe_streak: int = 0           # consecutive SafeDriving frames since last dangerous detection


def load_models():
    global _yolo, _lstm

    if not YOLO_PATH.exists():
        raise FileNotFoundError(f"YOLO model not found: {YOLO_PATH}")
    if not LSTM_PATH.exists():
        raise FileNotFoundError(f"LSTM model not found: {LSTM_PATH}")

    from ultralytics import YOLO
    _yolo = YOLO(str(YOLO_PATH))
    print(f"✅ YOLO loaded — task={_yolo.task}, classes={list(_yolo.names.values())}")

    model = DriverLSTM()
    state = torch.load(str(LSTM_PATH), map_location="cpu", weights_only=False)
    # Handle plain state-dict or wrapped checkpoint
    if isinstance(state, dict) and "model_state_dict" in state:
        state = state["model_state_dict"]
    elif isinstance(state, dict) and "state_dict" in state:
        state = state["state_dict"]
    model.load_state_dict(state)
    model.eval()
    _lstm = model
    print(f"✅ LSTM loaded  — input={INPUT_SIZE}, window={LSTM_WINDOW} frames")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        load_models()
        print("✅ SAFORA AI server ready")
    except Exception as e:
        print(f"⚠️  Model load error: {e}")
    yield


app = FastAPI(title="SAFORA AI", lifespan=lifespan)
app.add_middleware(CORSMiddleware,
                   allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])


# ── Feature extraction — 18 values matching standard YOLO→LSTM training ──────
#
# Layout (most common in published driver-behaviour LSTM pipelines):
#   [0-5]  : one-hot class vector  (1.0 at winning class, 0.0 elsewhere)
#   [6]    : detection confidence
#   [7-10] : normalised bbox  (x1,y1,x2,y2 / frame dims)
#   [11-12]: normalised centre (cx, cy)
#   [13]   : bbox area (normalised)
#   [14]   : aspect ratio (w/h)
#   [15-16]: frame-to-frame motion (Δcx, Δcy)
#   [17]   : detected flag (1.0 = driver visible, 0.0 = not visible)
# ─────────────────────────────────────────────────────────────────────────────
def extract_features(r, frame_h: int, frame_w: int,
                     prev_cx: float, prev_cy: float, best_idx: int | None = None):
    if r.boxes is not None and len(r.boxes) > 0:
        # Use the risk-selected box index if provided; fall back to highest-conf
        best    = best_idx if best_idx is not None else int(r.boxes.conf.argmax())
        cls_id  = int(r.boxes.cls[best])
        conf    = float(r.boxes.conf[best])
        xyxy    = r.boxes.xyxy[best].cpu().numpy()

        x1n = float(xyxy[0]) / frame_w
        y1n = float(xyxy[1]) / frame_h
        x2n = float(xyxy[2]) / frame_w
        y2n = float(xyxy[3]) / frame_h
        cx  = (x1n + x2n) / 2
        cy  = (y1n + y2n) / 2
        bw  = x2n - x1n
        bh  = y2n - y1n
        area    = bw * bh
        aspect  = bw / (bh + 1e-6)
        dx, dy  = cx - prev_cx, cy - prev_cy
        detected = 1.0
        new_cx, new_cy = cx, cy
    else:
        cls_id   = 3          # SafeDriving as default when nobody visible
        conf     = 0.0
        x1n = y1n = x2n = y2n = 0.0
        cx   = cy  = 0.5      # centre of frame
        area = 0.0
        aspect  = 1.0
        dx = dy = 0.0
        detected = 0.0
        new_cx, new_cy = prev_cx, prev_cy

    # One-hot class vector — this is the standard training format
    cls_oh = [0.0] * 6
    cls_oh[cls_id] = 1.0

    feat = cls_oh + [conf, x1n, y1n, x2n, y2n, cx, cy, area, aspect, dx, dy, detected]
    assert len(feat) == INPUT_SIZE
    return np.array(feat, dtype=np.float32), new_cx, new_cy


# ── Risk helpers ─────────────────────────────────────────────────────────────
RISK_RANK = {"SAFE": 0, "WARNING": 1, "HIGH": 2}

def resolve_risk(yolo_risk: str, lstm_risk: str) -> tuple[str, str]:
    yr = RISK_RANK.get(yolo_risk, 0)
    lr = RISK_RANK.get(lstm_risk, 0)
    # Protective downgrade: YOLO safe but LSTM very high — don't over-alarm
    if yr == 0 and lr == 2:
        return "WARNING", "conflict"
    # Whichever model sees higher risk wins; YOLO breaks ties (real-time)
    if yr >= lr:
        return yolo_risk, "yolo_wins"
    return lstm_risk, "lstm_wins"


class FrameRequest(BaseModel):
    image: str


@app.get("/health")
async def health():
    return {
        "status":             "ok",
        "version":            "5.2",
        "yolo_loaded":        _yolo is not None,
        "lstm_loaded":        _lstm is not None,
        "conflict_resolution": True,
        "buffer_size":        len(_buffer),
        "lstm_window":        LSTM_WINDOW,
    }


@app.post("/reset")
async def reset():
    global _buffer, _prev_cx, _prev_cy, _lstm_result, _batch_count, _yolo_sleepy_streak, _yolo_danger_streak, _last_detected_feat, _safe_streak
    _buffer.clear()
    _prev_cx = _prev_cy = 0.5
    _lstm_result = None
    _batch_count = 0
    _yolo_sleepy_streak = 0
    _yolo_danger_streak = 0
    _last_detected_feat = None
    _safe_streak = 0
    return {"status": "reset"}


@app.post("/predict")
async def predict(req: FrameRequest):
    global _prev_cx, _prev_cy, _lstm_result, _batch_count, _yolo_sleepy_streak, _yolo_danger_streak, _last_detected_feat, _safe_streak

    # ── Decode frame ─────────────────────────────────────────────────────────
    try:
        raw = req.image.split(",")[1] if "," in req.image else req.image
        img = cv2.imdecode(np.frombuffer(base64.b64decode(raw), np.uint8),
                           cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("imdecode returned None")
    except Exception as e:
        return {"success": False, "error": f"Frame decode: {e}"}

    h, w = img.shape[:2]

    # ── YOLO inference ───────────────────────────────────────────────────────
    try:
        results = _yolo(img, verbose=False, conf=YOLO_CONF, imgsz=640)
        r = results[0]
    except Exception as e:
        return {"success": False, "error": f"YOLO: {e}"}

    # Per-frame YOLO result — start from the highest-confidence box, then let a
    # higher-RISK box override it, but only if that box itself clears
    # RISK_OVERRIDE_MIN_CONF. Without that floor, a single noise-level box
    # (e.g. 2% confidence "Distracted") could hijack a 95%-confidence SafeDriving
    # read on nearly every frame.
    winning_box_idx: int | None = None
    if r.boxes is not None and len(r.boxes) > 0:
        winning_box_idx = int(r.boxes.conf.argmax())
        yolo_cls  = CLASSES[int(r.boxes.cls[winning_box_idx])]
        yolo_conf = float(r.boxes.conf[winning_box_idx])
        best_rank = RISK_RANK.get(CLASS_CFG[yolo_cls]["risk"], 0)
        for i in range(len(r.boxes)):
            cls_name = CLASSES[int(r.boxes.cls[i])]
            conf     = float(r.boxes.conf[i])
            rank     = RISK_RANK.get(CLASS_CFG[cls_name]["risk"], 0)
            if rank > best_rank and conf >= RISK_OVERRIDE_MIN_CONF:
                best_rank = rank
                yolo_cls  = cls_name
                yolo_conf = conf
                winning_box_idx = i
    else:
        yolo_cls  = "SafeDriving"
        yolo_conf = 0.0          # 0 = nothing detected this frame

    yolo_cfg = CLASS_CFG[yolo_cls]

    # Track consecutive class streaks
    YOLO_SLEEPY   = {"SleepyDriving", "Yawn"}
    YOLO_DANGEROUS = {"DangerousDriving", "Drinking", "Distracted"}
    if yolo_cls in YOLO_SLEEPY:
        _yolo_sleepy_streak += 1
    else:
        _yolo_sleepy_streak = 0
    if yolo_cls in YOLO_DANGEROUS:
        _yolo_danger_streak += 1
    else:
        _yolo_danger_streak = 0

    # ── Feature extraction → buffer (only when driver is visible) ───────────
    # Extract features using the risk-selected box so LSTM learns from the same
    # class that is displayed — keeps YOLO and LSTM in sync.
    feat, _prev_cx, _prev_cy = extract_features(r, h, w, _prev_cx, _prev_cy, winning_box_idx)
    # Overwrite one-hot with the displayed yolo_cls so LSTM features match the label
    yolo_cls_id = next(k for k, v in CLASSES.items() if v == yolo_cls)
    feat[0:6] = 0.0
    feat[yolo_cls_id] = 1.0
    # Sticky-danger buffer strategy:
    #   • Dangerous class detected  → update sticky, reset safe streak, add to buffer
    #   • SafeDriving detected BUT recent danger sticky → don't overwrite, propagate sticky
    #   • SafeDriving detected for 3+ consecutive frames → confirmed safe, update sticky
    #   • No detection → propagate last sticky (zeroed motion)
    #   • No detection ever → skip (wait for first real detection)
    #
    # Kept low (was 10): a single spurious one-frame YOLO detection stays sticky for
    # SAFE_RESET_FRAMES extra frames. Verified empirically that once 6+ of the 30 LSTM
    # window frames carry the wrong class, the LSTM confidently predicts that wrong
    # class even though the driver was safe the whole time — so a 1-frame blip must
    # not be able to contaminate more than a handful of frames.
    SAFE_RESET_FRAMES = 3   # consecutive safe frames needed to clear a danger sticky
    is_detected  = feat[17] > 0 or yolo_conf > 0
    is_safe_cls  = (yolo_cls == "SafeDriving")
    last_dangerous = (_last_detected_feat is not None and _last_detected_feat[3] != 1.0)

    if is_detected:
        if not is_safe_cls:
            # Real dangerous/drowsy detection — sticky locks onto this class
            _safe_streak = 0
            _last_detected_feat = feat.copy()
            _buffer.append(feat)
        elif last_dangerous and _safe_streak < SAFE_RESET_FRAMES:
            # SafeDriving seen, but not confirmed yet — propagate the danger sticky
            _safe_streak += 1
            sticky = _last_detected_feat.copy()
            sticky[15] = 0.0
            sticky[16] = 0.0
            _buffer.append(sticky)
        else:
            # Confirmed safe (10+ safe frames or no prior danger) — update sticky
            _safe_streak += 1
            _last_detected_feat = feat.copy()
            _buffer.append(feat)
    elif _last_detected_feat is not None:
        # No detection — propagate last sticky
        sticky = _last_detected_feat.copy()
        sticky[15] = 0.0
        sticky[16] = 0.0
        _buffer.append(sticky)
    # else: driver never seen yet — skip, don't pollute buffer with zeros
    buffer_size = len(_buffer)

    # ── LSTM inference — batch: collect 30 frames, fire, reset, repeat ──────
    if buffer_size >= LSTM_WINDOW and _lstm is not None:
        try:
            seq = np.stack(list(_buffer), axis=0)      # (30, 18)
            t   = torch.from_numpy(seq).unsqueeze(0)   # (1, 30, 18)
            with torch.no_grad():
                logits = _lstm(t)                       # (1, 6)
                probs  = logits.softmax(-1)[0]

            best_idx  = int(probs.argmax())
            lstm_cls  = CLASSES[best_idx]
            lstm_conf = float(probs[best_idx])
            lstm_cfg  = CLASS_CFG[lstm_cls]
            _lstm_result = {
                "cls":  lstm_cls,
                "conf": lstm_conf,
                "risk": lstm_cfg["risk"],
                "emoji": lstm_cfg["emoji"],
                "mood":  lstm_cfg["mood"],
            }
        except Exception as e:
            print(f"⚠️  LSTM inference error: {e}")
        finally:
            _buffer.clear()   # always reset buffer so next batch can fill
            _batch_count += 1

    active_lstm = _lstm_result
    current_buf = len(_buffer)   # shows progress of the new batch (0→30)

    # ── Conflict resolution ───────────────────────────────────────────────────
    # Only use YOLO as a real "SAFE" signal when it actually detected something.
    # yolo_conf=0 means no detection → defaulted to SafeDriving — do NOT let
    # that fake-SAFE override or downgrade a real LSTM high-risk result.
    if active_lstm and yolo_conf > 0:
        final_risk, note = resolve_risk(yolo_cfg["risk"], active_lstm["risk"])
        if note == "conflict":
            # YOLO=SAFE, LSTM=HIGH — warn without over-alarming
            final_cls   = active_lstm["cls"]
            final_conf  = round(active_lstm["conf"] * 100, 1)
            final_emoji = "⚠️"
            final_mood  = f"Conflicting — YOLO:{yolo_cls}, LSTM:{active_lstm['cls']}"
        elif note == "yolo_wins":
            # YOLO risk >= LSTM risk — use YOLO label (real-time evidence)
            final_cls   = yolo_cls
            final_conf  = round(yolo_conf * 100, 1)
            final_emoji = yolo_cfg["emoji"]
            final_mood  = yolo_cfg["mood"]
        else:  # lstm_wins
            # LSTM risk > YOLO risk — use LSTM label (temporal pattern)
            final_cls   = active_lstm["cls"]
            final_conf  = round(active_lstm["conf"] * 100, 1)
            final_emoji = active_lstm["emoji"]
            final_mood  = active_lstm["mood"]
    elif active_lstm:
        # YOLO had no detection this frame — trust LSTM directly
        note        = "lstm_only"
        final_cls   = active_lstm["cls"]
        final_conf  = round(active_lstm["conf"] * 100, 1)
        final_risk  = active_lstm["risk"]
        final_emoji = active_lstm["emoji"]
        final_mood  = active_lstm["mood"]
    else:
        note        = "yolo_only"
        final_cls   = yolo_cls
        final_conf  = round(yolo_conf * 100, 1)
        final_risk  = yolo_cfg["risk"]
        final_emoji = yolo_cfg["emoji"]
        final_mood  = yolo_cfg["mood"]

    # ── Conflict resolution for alert routing ────────────────────────────────
    # When LSTM says Sleepy/Yawn but YOLO has been consistently detecting a
    # dangerous class for 5+ consecutive frames, the temporal YOLO evidence
    # overrides the LSTM class for alert-type decisions.
    LSTM_SLEEPY_SET    = {"SleepyDriving", "Yawn"}
    YOLO_DANGEROUS_SET = {"DangerousDriving", "Drinking", "Distracted"}
    resolved_cls = active_lstm["cls"] if active_lstm else final_cls
    if (active_lstm and active_lstm["cls"] in LSTM_SLEEPY_SET
            and _yolo_danger_streak >= 5):
        resolved_cls = yolo_cls   # YOLO danger streak overrides LSTM sleepy label

    return {
        "success":    True,
        "prediction": final_cls,
        "confidence": final_conf,
        "risk":       final_risk,
        "emoji":      final_emoji,
        "mood":       final_mood,
        "resolution": note if active_lstm else "yolo_only",
        # Per-frame YOLO result
        "yolo": {
            "cls":   yolo_cls,
            "conf":  round(yolo_conf * 100, 1),
            "risk":  yolo_cfg["risk"],
            "emoji": yolo_cfg["emoji"],
        },
        # Sliding-window LSTM result (None until 30 frames collected)
        "lstm": active_lstm,
        # Resolved class for alert routing (handles YOLO-LSTM conflicts)
        "resolved_cls":       resolved_cls,
        # Buffer info
        "buffer_size":        current_buf,
        "lstm_window":        LSTM_WINDOW,
        "lstm_ready":         active_lstm is not None,
        "batch_count":        _batch_count,
        "yolo_sleepy_streak": _yolo_sleepy_streak,
        "yolo_danger_streak": _yolo_danger_streak,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=False)
