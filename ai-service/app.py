"""Optional self-hosted AI4Bharat IndicConformer Odia speech-to-text fallback microservice."""

import os
from fastapi import FastAPI, File, Form, UploadFile

app = FastAPI(title="RaktaSetu IndicConformer Odia STT Service")


@app.get("/health")
def health():
    return {"status": "ok", "model": os.getenv("INDIC_MODEL_ID", "ai4bharat/indicconformer_stt_or_hybrid_rnnt_large")}


@app.post("/transcribe")
async def transcribe(audio: UploadFile = File(...), language: str = Form("or")):
    # Read bytes into memory only; do not persist audio files or log transcripts.
    _audio_bytes = await audio.read()
    mock_mode = os.getenv("AI_MOCK_MODE", "true").lower() == "true"
    if mock_mode:
        return {
            "text": "ମୋତେ ଓ ପଜିଟିଭ୍ ୨ ୟୁନିଟ୍ ରକ୍ତ ଏମ୍ସ ଭୁବନେଶ୍ୱର ପାଇଁ ଦରକାର",
            "language": language,
            "provider": "indic-conformer-mock",
            "confidence": 0.85,
        }

    # Production hook: load onnx/nemo IndicConformer model on startup and run inference on _audio_bytes.
    return {
        "text": "",
        "language": language,
        "provider": "indic-conformer",
        "confidence": 0.0,
    }
