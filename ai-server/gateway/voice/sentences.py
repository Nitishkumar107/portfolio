"""Incremental sentence splitter: turns a token stream into speakable pieces ASAP."""

from __future__ import annotations

import re

# End of sentence: . ! ? or the Devanagari danda, followed by whitespace.
_END = re.compile(r"(?<=[.!?\u0964])\s+")
# Do not split after these (Sr. Dr. e.g. ...) or inside numbers like 3.5
_ABBREV = re.compile(r"(?:\b(?:sr|jr|dr|mr|mrs|ms|vs|etc|inc|ltd|e\.g|i\.e|no|st)\.|\d\.)$", re.IGNORECASE)
_SOFT = re.compile(r"(?<=[,;:\u2014])\s+")


class SentenceSplitter:
    def __init__(self, first_min_chars: int = 16, min_chars: int = 12, first_max_chars: int = 60):
        self.buffer = ""
        self.first = True  # the first piece may break at a comma: first audio sooner
        self.first_min_chars = first_min_chars
        self.min_chars = min_chars
        self.first_max_chars = first_max_chars

    def feed(self, delta: str) -> list[str]:
        self.buffer += delta
        out: list[str] = []
        while True:
            piece = self._next()
            if piece is None:
                return out
            out.append(piece)

    def flush(self) -> list[str]:
        rest, self.buffer = self.buffer.strip(), ""
        return [rest] if rest else []

    def _next(self) -> str | None:
        for m in _END.finditer(self.buffer):
            head = self.buffer[: m.start()]
            if len(head.strip()) >= self.min_chars and not _ABBREV.search(head):
                return self._take(m.end())
        if "\n" in self.buffer:  # list items / paragraphs
            idx = self.buffer.index("\n")
            if self.buffer[:idx].strip():
                return self._take(idx + 1)
            self.buffer = self.buffer[idx + 1 :]
        if self.first:
            for m in _SOFT.finditer(self.buffer):
                if m.start() >= self.first_min_chars // 2:
                    return self._take(m.end())
            if len(self.buffer) >= self.first_max_chars:  # no pause in sight: break between words
                cut = self.buffer.rfind(" ", 0, self.first_max_chars)
                if cut > self.first_min_chars:
                    return self._take(cut + 1)
        return None

    def _take(self, end: int) -> str:
        piece, self.buffer = self.buffer[:end].strip(), self.buffer[end:]
        self.first = False
        return piece
