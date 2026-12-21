"""Text to speech: Kokoro-82M (ONNX, CPU), 24 kHz mono PCM16 out."""

from __future__ import annotations

import re
import threading

import numpy as np

SAMPLE_RATE = 24_000
_DEVANAGARI = re.compile(r"[\u0900-\u097F]")


def speakable(text: str) -> str:
    """Strip what should not be read aloud: citations, Markdown, URLs, emoji."""
    text = re.sub(r"\[(\d+)\]", "", text)  # [1] citations
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)  # [label](link) -> label
    text = re.sub(r"https?://\S+|#\w[\w-]*", "", text)
    text = re.sub(r"[*_`#>|]+", "", text)
    text = re.sub(r"^\s*[-•]\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]", "", text)
    text = re.sub(r"\s+([.,!?;:\u0964])", r"\1", text)  # "Lab [1]." left a space before the dot
    return re.sub(r"\s+", " ", text).strip()


def language_of(text: str) -> str:
    return "hi" if _DEVANAGARI.search(text) else "en"


class Tts:
    def __init__(self, model_path: str, voices_path: str, voice_en: str, voice_hi: str, speed: float = 1.0):
        from kokoro_onnx import Kokoro

        self.kokoro = Kokoro(model_path, voices_path)
        self.voices = {"en": voice_en, "hi": voice_hi}
        self.speed = speed
        self._lock = threading.Lock()  # the phonemizer (espeak-ng) is not thread-safe

    def synthesize(self, text: str) -> tuple[bytes, float]:
        """PCM16 little-endian bytes at 24 kHz, and the duration in seconds."""
        clean = speakable(text)
        if not re.search(r"\w", clean):
            return b"", 0.0
        lang = language_of(clean)
        with self._lock:
            audio, sr = self.kokoro.create(
                clean, voice=self.voices[lang], speed=self.speed, lang="hi" if lang == "hi" else "en-us"
            )
        if sr != SAMPLE_RATE:  # never expected for Kokoro v1.0; keep the wire format fixed anyway
            idx = np.linspace(0, len(audio) - 1, int(len(audio) * SAMPLE_RATE / sr))
            audio = np.interp(idx, np.arange(len(audio)), audio)
        pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
        return pcm.tobytes(), len(pcm) / SAMPLE_RATE
