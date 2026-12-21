"""Streaming voice activity detection: Silero VAD v5 (ONNX, CPU) + an endpointer.

The endpointer turns a stream of 16 kHz PCM16 audio into two events:
  ("speech_start", None)         the caller started talking (used for barge-in)
  ("speech_end", float32 audio)  the caller stopped talking: transcribe this
"""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass

import numpy as np
import onnxruntime as ort

SAMPLE_RATE = 16_000
FRAME = 512  # samples per VAD step (32 ms)
CONTEXT = 64  # Silero v5 expects the last 64 samples of the previous frame prepended
FRAME_MS = FRAME * 1000 // SAMPLE_RATE


class SileroVad:
    """Shared ONNX session; per-stream state lives in VadStream."""

    def __init__(self, model_path: str):
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        self.session = ort.InferenceSession(model_path, sess_options=opts, providers=["CPUExecutionProvider"])
        self._sr = np.array(SAMPLE_RATE, dtype=np.int64)

    def stream(self) -> VadStream:
        return VadStream(self)


class VadStream:
    def __init__(self, vad: SileroVad):
        self.vad = vad
        self.state = np.zeros((2, 1, 128), dtype=np.float32)
        self.context = np.zeros((1, CONTEXT), dtype=np.float32)

    def prob(self, frame: np.ndarray) -> float:
        """Speech probability for one 512-sample float32 frame."""
        x = np.concatenate([self.context, frame.reshape(1, FRAME)], axis=1)
        out, self.state = self.vad.session.run(None, {"input": x, "state": self.state, "sr": self.vad._sr})
        self.context = x[:, -CONTEXT:]
        return float(out[0][0])


@dataclass
class EndpointConfig:
    start_threshold: float = 0.5
    end_threshold: float = 0.35
    min_speech_ms: int = 200  # ignore clicks and coughs
    end_silence_ms: int = 450  # silence that ends a turn
    pre_roll_ms: int = 300  # keep audio from just before speech was detected
    max_utterance_s: float = 20.0


class Endpointer:
    def __init__(self, stream: VadStream, config: EndpointConfig | None = None):
        self.stream = stream
        self.config = config or EndpointConfig()
        self._pending = np.zeros(0, dtype=np.float32)
        self._pre_roll: deque[np.ndarray] = deque(maxlen=max(1, self.config.pre_roll_ms // FRAME_MS))
        self._candidate: list[np.ndarray] = []
        self._speech: list[np.ndarray] = []
        self._silence_frames = 0
        self.in_speech = False
        # Raised while the assistant is talking so its own voice leaking into the mic
        # (no headphones, weak echo cancellation) does not trigger a barge-in.
        self.start_threshold_override: float | None = None

    def push(self, pcm16: bytes) -> list[tuple[str, np.ndarray | None]]:
        samples = np.frombuffer(pcm16, dtype="<i2").astype(np.float32) / 32768.0
        self._pending = np.concatenate([self._pending, samples])
        events: list[tuple[str, np.ndarray | None]] = []
        cfg = self.config
        while len(self._pending) >= FRAME:
            frame, self._pending = self._pending[:FRAME], self._pending[FRAME:]
            p = self.stream.prob(frame)

            if not self.in_speech:
                threshold = self.start_threshold_override or cfg.start_threshold
                if p >= threshold:
                    self._candidate.append(frame)
                    if len(self._candidate) * FRAME_MS >= cfg.min_speech_ms:
                        self.in_speech = True
                        self._speech = [*self._pre_roll, *self._candidate]
                        self._candidate, self._silence_frames = [], 0
                        self._pre_roll.clear()
                        events.append(("speech_start", None))
                else:
                    self._pre_roll.extend(self._candidate)
                    self._candidate = []
                    self._pre_roll.append(frame)
                continue

            self._speech.append(frame)
            self._silence_frames = self._silence_frames + 1 if p < cfg.end_threshold else 0
            too_long = len(self._speech) * FRAME_MS >= cfg.max_utterance_s * 1000
            if self._silence_frames * FRAME_MS >= cfg.end_silence_ms or too_long:
                # keep ~150 ms of the trailing silence: Whisper handles a soft ending better
                keep = len(self._speech) - max(0, self._silence_frames - 150 // FRAME_MS)
                audio = np.concatenate(self._speech[:keep])
                self.in_speech, self._speech, self._silence_frames = False, [], 0
                events.append(("speech_end", audio))
        return events
