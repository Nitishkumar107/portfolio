"""Download the voice model files once: uv run python -m gateway.voice.download

Whisper downloads itself from Hugging Face on first use (cached in ~/.cache/huggingface).
"""

from __future__ import annotations

import sys
import urllib.request
from pathlib import Path

MODELS = Path(__file__).resolve().parents[2] / "models"

FILES = {
    # Kokoro-82M v1.0 (Apache-2.0), ONNX export by thewh1teagle/kokoro-onnx
    "kokoro-v1.0.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
    "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
    # Silero VAD v5 (MIT)
    "silero_vad.onnx": "https://github.com/snakers4/silero-vad/raw/master/src/silero_vad/data/silero_vad.onnx",
}


def main() -> int:
    MODELS.mkdir(exist_ok=True)
    for name, url in FILES.items():
        target = MODELS / name
        if target.exists() and target.stat().st_size > 0:
            print(f"ok       {name}")
            continue
        print(f"download {name} ...", flush=True)
        tmp = target.with_suffix(target.suffix + ".part")
        urllib.request.urlretrieve(url, tmp)
        tmp.replace(target)
        print(f"         {target.stat().st_size / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
