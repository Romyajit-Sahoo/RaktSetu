# ai-service

Optional FastAPI microservice for self-hosted **AI4Bharat IndicConformer** Odia speech-to-text fallback (`T7.6`).

## Endpoints
- `GET /health`: returns service status and configured `INDIC_MODEL_ID`.
- `POST /transcribe`: accepts multipart `audio` and `language` (`or`), reads audio in memory without persisting files or logging transcripts, and returns mock Odia output when `AI_MOCK_MODE=true`.

## Running locally
```bash
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8001
```

> **Local/keyless mode:** The Node.js backend runs end-to-end with `AI_MOCK_MODE=true` without requiring this service to be running.
