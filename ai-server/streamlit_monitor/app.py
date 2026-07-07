# ============================================================================
# SAFORA — Driver Monitoring with YOLOv8 6-class behavior detection
# Classes: Yawn, Distraction, SafeDriving, SleepDriving, Drinking + 1 more
# ============================================================================

from __future__ import annotations

import os
import io
import json
import time
import wave
import math
import struct
import base64
from pathlib import Path

BASE_DIR   = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "driver_model.pt"
CONTACT_FILE = BASE_DIR / "emergency_contact.json"

# ── Risk mapping — exact class names from the 6-class YOLO model ─────────────
# Model classes: {0: 'DangerousDriving', 1: 'Distracted', 2: 'Drinking',
#                 3: 'SafeDriving', 4: 'SleepyDriving', 5: 'Yawn'}
RISK_MAP: dict[str, str] = {
    # SAFE
    "safedriving":        "SAFE",
    "safe driving":       "SAFE",
    "safe":               "SAFE",
    # WARNING
    "yawn":               "WARNING",
    "distracted":         "WARNING",
    "distraction":        "WARNING",
    "drinking":           "WARNING",
    # HIGH
    "dangerousdriving":   "HIGH",
    "dangerous driving":  "HIGH",
    "sleepydriving":      "HIGH",
    "sleepy driving":     "HIGH",
    "sleep driving":      "HIGH",
    "drowsy":             "HIGH",
}
_RISK_SEVERITY = {"SAFE": 0, "WARNING": 1, "HIGH": 2}


def risk_from_label(label: str) -> str:
    return RISK_MAP.get(label.lower().strip(), "WARNING")


# ── Behaviour display info ────────────────────────────────────────────────────
BEHAVIOUR_ICON: dict[str, str] = {
    "safedriving":       "✅",
    "safe driving":      "✅",
    "safe":              "✅",
    "yawn":              "😴",
    "distracted":        "📵",
    "distraction":       "📵",
    "drinking":          "🥤",
    "dangerousdriving":  "🚨",
    "dangerous driving": "🚨",
    "sleepydriving":     "💤",
    "sleepy driving":    "💤",
    "sleep driving":     "💤",
}


def behaviour_icon(label: str) -> str:
    return BEHAVIOUR_ICON.get(label.lower().strip(), "⚠️")


# ── Audio beep ────────────────────────────────────────────────────────────────
def make_beep_datauri(freq: float = 440.0, duration: float = 0.5,
                      volume: float = 0.5, framerate: int = 44100) -> str:
    n_samples = int(framerate * duration)
    fade = max(1, int(0.02 * framerate))
    buf = io.BytesIO()
    w = wave.open(buf, "wb")
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(framerate)
    frames = bytearray()
    for i in range(n_samples):
        env = min(1.0, i / fade, (n_samples - i) / fade)
        sample = int(volume * env * 32767.0 * math.sin(2.0 * math.pi * freq * i / framerate))
        frames += struct.pack("<h", sample)
    w.writeframes(bytes(frames)); w.close()
    return f"data:audio/wav;base64,{base64.b64encode(buf.getvalue()).decode('ascii')}"


# ── Emergency message builder ─────────────────────────────────────────────────
def build_emergency_messages(label: str, confidence: float, driver_name: str, contact_name: str):
    spoken = (
        f"This is an automated SAFORA driver safety alert. "
        f"The driver, {driver_name or 'your contact'}, appears to be in danger. "
        f"Detected behaviour: {label}. Confidence {confidence:.0%}. "
        f"Please check on them immediately."
    )
    twiml = (
        f'<Response><Say voice="alice">{spoken}</Say>'
        f'<Pause length="1"/><Say voice="alice">{spoken}</Say></Response>'
    )
    sms = (
        f"🚨 SAFORA ALERT: {driver_name or 'Driver'} detected as [{label}] "
        f"({confidence:.0%} confidence). Please check on them immediately."
    ).strip()
    return twiml, sms


# ── Contact persistence ───────────────────────────────────────────────────────
def load_contact(path: Path = CONTACT_FILE) -> dict:
    try:
        with open(path) as f:
            data = json.load(f)
        return {"name": str(data.get("name", "")), "phone": str(data.get("phone", ""))}
    except Exception:
        return {"name": "", "phone": ""}


def save_contact(contact: dict, path: Path = CONTACT_FILE) -> None:
    try:
        with open(path, "w") as f:
            json.dump({"name": contact.get("name", ""), "phone": contact.get("phone", "")}, f)
    except Exception:
        pass


# ── YOLO model loader (cached) ────────────────────────────────────────────────
_MODEL_CACHE = None

def load_yolo():
    global _MODEL_CACHE
    if _MODEL_CACHE is not None:
        return _MODEL_CACHE
    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Model not found: {MODEL_PATH}")
    from ultralytics import YOLO
    _MODEL_CACHE = YOLO(str(MODEL_PATH))
    return _MODEL_CACHE


# ── YOLO inference ────────────────────────────────────────────────────────────
def detect_with_yolo(frame):
    """Run YOLOv8 inference on a BGR frame. Returns (label, confidence)."""
    import numpy as np
    model = load_yolo()
    results = model(frame, verbose=False, conf=0.25)
    r = results[0]

    if r.boxes is None or len(r.boxes) == 0:
        return "Safe Driving", 0.85   # nothing detected → assume safe

    # Pick highest-confidence detection
    confs = r.boxes.conf.cpu().numpy()
    cls   = r.boxes.cls.cpu().numpy().astype(int)
    best  = int(np.argmax(confs))
    label = model.names[cls[best]]
    conf  = float(confs[best])
    return label, conf


# ── Annotate frame with YOLO boxes ───────────────────────────────────────────
def annotate_frame(frame, model, results):
    """Draw detection boxes on frame."""
    import cv2
    r = results[0]
    if r.boxes is None:
        return frame
    for box in r.boxes:
        cls_id = int(box.cls[0])
        conf   = float(box.conf[0])
        label  = model.names[cls_id]
        risk   = risk_from_label(label)
        color  = (34, 197, 94) if risk == "SAFE" else (255, 165, 0) if risk == "WARNING" else (220, 38, 38)
        x1, y1, x2, y2 = map(int, box.xyxy[0])
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
        cv2.putText(frame, f"{label} {conf:.0%}", (x1, y1 - 8),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)
    return frame


# ── Full YOLO inference with annotation ──────────────────────────────────────
def detect_and_annotate(frame):
    """Returns (annotated_frame, label, confidence)."""
    model = load_yolo()
    results = model(frame, verbose=False, conf=0.25)
    annotated = annotate_frame(frame.copy(), model, results)
    r = results[0]
    if r.boxes is None or len(r.boxes) == 0:
        return annotated, "Safe Driving", 0.85
    import numpy as np
    confs = r.boxes.conf.cpu().numpy()
    cls   = r.boxes.cls.cpu().numpy().astype(int)
    best  = int(np.argmax(confs))
    label = model.names[cls[best]]
    conf  = float(confs[best])
    return annotated, label, conf


# =============================================================================
# STREAMLIT APP
# =============================================================================
def run_app():
    import streamlit as st
    import streamlit.components.v1 as components
    import cv2

    st.set_page_config(page_title="SAFORA Driver Monitor", page_icon="🚗", layout="wide")

    try:
        from streamlit_autorefresh import st_autorefresh
        HAS_AUTOREFRESH = True
    except Exception:
        HAS_AUTOREFRESH = False

    ss = st.session_state
    ss.setdefault("alert_count",       0)
    ss.setdefault("alert_active",      False)
    ss.setdefault("emergency_sent",    False)
    ss.setdefault("last_alert_time",   0.0)
    ss.setdefault("unsafe_since",      None)
    ss.setdefault("emergency_contact", load_contact())
    ss.setdefault("incident_log",      [])
    ss.setdefault("running",           False)
    ss.setdefault("last_verdict",      None)
    ss.setdefault("model_loaded",      False)
    ss.setdefault("beep_warn",         make_beep_datauri(440, 0.5))
    ss.setdefault("beep_high",         make_beep_datauri(880, 1.0))
    ss.setdefault("class_names",       [])

    FRAMES_PER_TICK = 3

    def secret(key: str):
        try:
            if key in st.secrets:
                return st.secrets[key]
        except Exception:
            pass
        return os.environ.get(key)

    def twilio_ready():
        return all(secret(k) for k in ("TWILIO_SID", "TWILIO_TOKEN", "TWILIO_FROM"))

    def reset_incident():
        ss.alert_count    = 0
        ss.alert_active   = False
        ss.emergency_sent = False
        ss.unsafe_since   = None

    # ── Sidebar ───────────────────────────────────────────────────────────────
    st.sidebar.title("⚙️ Settings")

    model_status = st.sidebar.empty()
    if MODEL_PATH.exists():
        model_status.success(f"✅ Model found: driver_model.pt")
    else:
        model_status.error("❌ Model not found — place driver_model.pt next to app.py")

    if ss.class_names:
        st.sidebar.markdown("**Detected classes:**")
        for i, name in enumerate(ss.class_names):
            icon = behaviour_icon(name)
            risk = risk_from_label(name)
            color = "🟢" if risk == "SAFE" else "🟡" if risk == "WARNING" else "🔴"
            st.sidebar.write(f"{color} {icon} {i}: {name}")

    st.sidebar.markdown("### ⏱️ Escalation")
    MAX_ALERTS  = st.sidebar.slider("Max alerts before emergency call", 5, 20, 12)
    WARN_GRACE  = st.sidebar.slider("Grace seconds before countdown",    0, 15,  5)
    COUNTDOWN   = st.sidebar.slider("Countdown seconds before call",    10, 30, 20)
    CONF_THRESH = st.sidebar.slider("Min confidence threshold",        0.20, 0.90, 0.35, 0.05)

    st.sidebar.markdown("### 🆘 Emergency Contact")
    c_name  = st.sidebar.text_input("Contact name",  ss.emergency_contact.get("name",  ""))
    c_phone = st.sidebar.text_input("Contact phone (E.164, +92…)", ss.emergency_contact.get("phone", ""))
    if st.sidebar.button("💾 Save contact"):
        ss.emergency_contact = {"name": c_name.strip(), "phone": c_phone.strip()}
        save_contact(ss.emergency_contact)
        st.sidebar.success("Saved.")
    driver_name = st.sidebar.text_input("Driver name (spoken in call)", "the driver")

    creds_ok   = twilio_ready()
    contact_ok = bool(ss.emergency_contact.get("phone"))
    st.sidebar.markdown("### 📞 Twilio")
    st.sidebar.write("Credentials:", "✅ found"  if creds_ok   else "❌ missing")
    st.sidebar.write("Contact:",     "✅ set"     if contact_ok else "❌ not set")
    if not (creds_ok and contact_ok):
        st.sidebar.info("Emergency call DISABLED until both are configured.")

    # ── Twilio escalation ─────────────────────────────────────────────────────
    def trigger_emergency(final_label, confidence):
        ss.emergency_sent = True
        contact = ss.emergency_contact
        if not (twilio_ready() and contact.get("phone")):
            st.error("🚫 Emergency threshold reached but Twilio/contact not configured.")
            ss.incident_log.append({
                "time": time.strftime("%Y-%m-%d %H:%M:%S"),
                "behaviour": final_label, "confidence": round(confidence, 3),
                "contact": "", "status": "skipped: no credentials/contact",
            })
            return
        twiml, sms = build_emergency_messages(final_label, confidence, driver_name, contact.get("name", ""))
        call_status = sms_status = "n/a"
        try:
            from twilio.rest import Client
            client = Client(secret("TWILIO_SID"), secret("TWILIO_TOKEN"))
            frm = secret("TWILIO_FROM")
            try:
                call = client.calls.create(twiml=twiml, to=contact["phone"], from_=frm)
                call_status = f"call:{call.sid}"
            except Exception as e:
                call_status = f"call failed: {e}"
            try:
                msg = client.messages.create(body=sms, to=contact["phone"], from_=frm)
                sms_status = f"sms:{msg.sid}"
            except Exception as e:
                sms_status = f"sms failed: {e}"
            if call_status.startswith("call:") or sms_status.startswith("sms:"):
                st.success(f"📞 Emergency contact notified — {contact.get('name','')} ({contact['phone']}).")
            else:
                st.error(f"Twilio error — {call_status} | {sms_status}")
        except Exception as e:
            st.error(f"Twilio client error: {e}")
            call_status = f"client error: {e}"
        ss.incident_log.append({
            "time": time.strftime("%Y-%m-%d %H:%M:%S"),
            "behaviour": final_label, "confidence": round(confidence, 3),
            "contact": contact.get("phone", ""), "status": f"{call_status} | {sms_status}",
        })

    # ── Alert handler ─────────────────────────────────────────────────────────
    def play_audio(src, voice=False, nonce=""):
        speak = (
            "<script>try{var u=new SpeechSynthesisUtterance("
            "'Warning: unsafe driving detected, please respond.');"
            "window.speechSynthesis.cancel();window.speechSynthesis.speak(u);}catch(e){}</script>"
        ) if voice else ""
        components.html(f"<audio autoplay src='{src}'></audio>{speak}<!-- {nonce} -->", height=0)

    def handle_alert(risk_level, final_label, confidence, banner, audio_slot):
        now  = time.time()
        icon = behaviour_icon(final_label)

        if risk_level == "SAFE":
            reset_incident()
            banner.markdown(
                f"<div style='background:#1B9A8E;color:#fff;padding:14px 18px;"
                f"border-radius:12px;font-weight:700;font-size:18px'>"
                f"✅ Safe Driving — {final_label} ({confidence:.0%})</div>",
                unsafe_allow_html=True)
            return

        ss.alert_active   = True
        ss.last_alert_time = now
        if ss.unsafe_since is None:
            ss.unsafe_since = now
        ss.alert_count += 1

        elapsed     = now - ss.unsafe_since
        is_high     = risk_level == "HIGH"
        in_countdown = elapsed >= WARN_GRACE
        remaining   = max(0, int(round(COUNTDOWN - (elapsed - WARN_GRACE)))) if in_countdown else None

        bg    = "#D32F2F" if is_high else "#FF9800"
        fg    = "#fff"    if is_high else "#1a1a1a"
        blink = ("animation:blink .8s steps(1) infinite;"
                 "@keyframes blink{0%,100%{opacity:1}50%{opacity:.4}}") if is_high else ""
        text  = (f"{icon} ALERT [{risk_level}]: {final_label} ({confidence:.0%}) "
                 f"— Alert {ss.alert_count}/{MAX_ALERTS}")
        countdown_html = ""
        if in_countdown:
            countdown_html = f"<div style='font-size:28px;margin-top:6px'>☎️ Emergency call in {remaining}s</div>"

        banner.markdown(
            f"<style>.saf-alert{{{blink}}}</style>"
            f"<div class='saf-alert' style='background:{bg};color:{fg};padding:16px 20px;"
            f"border-radius:12px;font-weight:800;font-size:18px'>{text}{countdown_html}</div>",
            unsafe_allow_html=True)

        if is_high:
            play_audio(ss.beep_high, voice=(in_countdown or ss.alert_count >= MAX_ALERTS // 2),
                       nonce=f"{ss.alert_count}-{remaining}")
        else:
            play_audio(ss.beep_warn, voice=False, nonce=f"{ss.alert_count}")

        time_up  = in_countdown and remaining is not None and remaining <= 0
        count_up = ss.alert_count >= MAX_ALERTS
        if (time_up or count_up) and not ss.emergency_sent:
            trigger_emergency(final_label, confidence)

    # ── Main UI ───────────────────────────────────────────────────────────────
    st.title("🚗 SAFORA — AI Driver Behaviour Monitor")
    st.caption(f"Model: YOLOv8 · 6-class driver behaviour · {MODEL_PATH.name}")

    col1, col2 = st.columns([2, 1])

    with col1:
        src_choice = st.radio("Camera source", ["Webcam (live)", "Upload video"], horizontal=True)
        video_file = st.file_uploader("Video file", type=["mp4", "mov", "avi"]) \
                     if src_choice == "Upload video" else None

        cstart, cstop = st.columns(2)
        if cstart.button("▶️ Start Monitoring", use_container_width=True, type="primary"):
            if not MODEL_PATH.exists():
                st.error("Model file not found. Place driver_model.pt next to app.py")
            else:
                ss.running = True
                # Pre-load model so first frame is fast
                try:
                    m = load_yolo()
                    ss.class_names = list(m.names.values())
                    ss.model_loaded = True
                except Exception as e:
                    st.error(f"Failed to load model: {e}")
                    ss.running = False

        if cstop.button("⏹️ Stop Monitoring", use_container_width=True):
            ss.running = False
            reset_incident()

        frame_slot  = st.empty()
        status_slot = st.empty()

        # Class legend
        if ss.class_names:
            with st.expander("📋 Model Classes", expanded=False):
                for i, name in enumerate(ss.class_names):
                    risk = risk_from_label(name)
                    color = "🟢" if risk == "SAFE" else "🟡" if risk == "WARNING" else "🔴"
                    st.write(f"{color} {behaviour_icon(name)} **{i}**: {name}")

    with col2:
        banner_slot = st.empty()
        audio_slot  = st.empty()

        if ss.alert_active:
            if st.button("✅ I'M OK / DISMISS", key=f"dismiss_{ss.alert_count}",
                         use_container_width=True, type="primary"):
                reset_incident()
                st.rerun()

        st.markdown("#### 📊 Stats")
        stats_slot = st.empty()

        st.markdown("#### 🗒️ Incident Log")
        if ss.incident_log:
            st.dataframe(ss.incident_log[-8:], use_container_width=True, height=200)
        else:
            st.caption("No emergency escalations yet.")

    # Show last verdict banner even when not actively grabbing a frame
    if ss.last_verdict and not ss.running:
        lbl, conf, rk = ss.last_verdict
        handle_alert(rk, lbl, conf, banner_slot, audio_slot)

    # ── Detection loop (one tick per rerun) ───────────────────────────────────
    def grab_and_detect():
        cap = None
        try:
            if src_choice == "Upload video":
                if video_file is None:
                    status_slot.warning("Please upload a video file.")
                    return
                tmp = BASE_DIR / "_uploaded_video"
                with open(tmp, "wb") as f:
                    f.write(video_file.getbuffer())
                cap = cv2.VideoCapture(str(tmp))
                pos = ss.get("video_pos", 0)
                cap.set(cv2.CAP_PROP_POS_FRAMES, pos)
            else:
                cap = cv2.VideoCapture(0)

            if not cap or not cap.isOpened():
                status_slot.error("❌ Could not open camera or video file.")
                ss.running = False
                return

            labels     = []
            last_frame = None

            for _ in range(FRAMES_PER_TICK):
                ok, frame = cap.read()
                if not ok:
                    ss["video_pos"] = 0
                    break
                try:
                    annotated, label, conf = detect_and_annotate(frame)
                    if conf >= CONF_THRESH:
                        labels.append((label, conf))
                    else:
                        labels.append(("Safe Driving", conf))
                    last_frame = annotated
                except Exception as e:
                    labels.append(("Safe Driving", 0.5))
                    last_frame = frame.copy()
                    status_slot.warning(f"Detection error: {e}")

            if src_choice == "Upload video":
                ss["video_pos"] = ss.get("video_pos", 0) + FRAMES_PER_TICK

            if last_frame is not None:
                frame_slot.image(last_frame, channels="BGR",
                                 caption="Live Feed — YOLO detections", use_container_width=True)

            if labels:
                from collections import Counter
                counts     = Counter(l for l, _ in labels)
                final_label, _ = counts.most_common(1)[0]
                avg_conf   = sum(c for _, c in labels) / len(labels)
                risk       = risk_from_label(final_label)
                ss.last_verdict = (final_label, avg_conf, risk)

                icon = behaviour_icon(final_label)
                status_slot.info(
                    f"{icon} **{final_label}** — confidence {avg_conf:.0%} → risk **{risk}**")
                stats_slot.markdown(
                    f"**Behaviour:** {icon} {final_label}  \n"
                    f"**Confidence:** {avg_conf:.0%}  \n"
                    f"**Risk Level:** {risk}  \n"
                    f"**Alert count:** {ss.alert_count}/{MAX_ALERTS}"
                )
                handle_alert(risk, final_label, avg_conf, banner_slot, audio_slot)
                st.rerun()

        finally:
            if cap is not None:
                cap.release()

    if ss.running:
        status_slot.caption("🟢 Monitoring active — YOLO model running…")
        grab_and_detect()
        if HAS_AUTOREFRESH:
            st_autorefresh(interval=1000, key="tick")
        else:
            st.caption("Tip: install `streamlit-autorefresh` for smoother updates.")
    else:
        if not ss.last_verdict:
            status_slot.caption("⚪ Press ▶️ Start Monitoring to begin.")


if __name__ == "__main__":
    run_app()
