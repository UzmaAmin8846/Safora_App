# Build from project root:  docker build -f ai-server/Dockerfile .
FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y libgl1-mesa-glx libglib2.0-0 && rm -rf /var/lib/apt/lists/*

COPY ai-server/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY ai-server/server.py .

# LSTM weights
COPY ai-server/lstm_best.pth .

# YOLO — primary model (filename has spaces so use JSON array form)
COPY ["driver_behavior_6class_best_20260615_101743 (1).pt", "./"]

# Backup YOLO models (used as fallback by server.py path resolution)
COPY ai-server/backup_models/ ./backup_models/
COPY ai-server/driver_training/ ./driver_training/

ENV CORS_ORIGINS=http://localhost:3000

EXPOSE 8000

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
