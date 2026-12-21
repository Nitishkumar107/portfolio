"""Speech to text: faster-whisper (large-v3-turbo) on the GPU."""

from __future__ import annotations

import re
import threading

import numpy as np

from .cuda import add_cuda_dll_dirs

LANGUAGES = ("en", "hi")  # what the twin can answer in; anything else falls back to the closest of these

# Whisper's classic outputs for silence/noise that slipped past the VAD
_HALLUCINATIONS = re.compile(
    r"^\s*(thank you\.?|thanks for watching!?|thank you for watching\.?|please subscribe\.?|you|bye\.?|\.+|"
    r"subtitles by .*|धन्यवाद\.?)\s*$",
    re.IGNORECASE,
)


class Stt:
    def __init__(self, model: str, device: str, compute_type: str):
        add_cuda_dll_dirs()
        from faster_whisper import (
            WhisperModel,  # imported late: needs the CUDA DLL dirs
        )

        self.model = WhisperModel(model, device=device, compute_type=compute_type)
        self._lock = threading.Lock()  # one decode at a time on the GPU; turns are short
        self.hotwords: str | None = None  # proper nouns from the site content (names, companies, tech)

    def transcribe(self, audio: np.ndarray) -> tuple[str, str]:
        """Returns (text, language). Empty text means nothing worth answering."""
        if len(audio) < 16_000 * 0.3:
            return "", "en"
        with self._lock:
            text, info = self._run(audio, language=None)
            if info.language not in LANGUAGES:
                probs = dict(info.all_language_probs or [])
                best = max(LANGUAGES, key=lambda lang: probs.get(lang, 0.0))
                text, info = self._run(audio, language=best)
        if _HALLUCINATIONS.match(text):
            return "", info.language
        return text, info.language

    def _run(self, audio: np.ndarray, language: str | None):
        segments, info = self.model.transcribe(
            audio,
            language=language,
            beam_size=1,
            vad_filter=False,  # our own VAD already cut the utterance
            condition_on_previous_text=False,
            without_timestamps=True,
            hotwords=self.hotwords,
        )
        kept = [s.text for s in segments if not (s.no_speech_prob > 0.6 and s.avg_logprob < -1.0)]
        return " ".join(t.strip() for t in kept).strip(), info
