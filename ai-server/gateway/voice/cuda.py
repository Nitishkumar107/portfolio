"""Make pip-installed CUDA libraries (nvidia-cublas-cu12, nvidia-cudnn-cu12) loadable on Windows.

CTranslate2 loads cublas/cudnn by name; on Windows the DLL folders inside site-packages
are not on the search path, so add them before faster-whisper is imported.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

_done = False


def add_cuda_dll_dirs() -> list[str]:
    global _done
    if _done or sys.platform != "win32":
        return []
    _done = True
    added = []
    for base in map(Path, sys.path):
        nvidia = base / "nvidia"
        if not nvidia.is_dir():
            continue
        for bin_dir in nvidia.glob("*/bin"):
            os.add_dll_directory(str(bin_dir))
            os.environ["PATH"] = f"{bin_dir}{os.pathsep}{os.environ.get('PATH', '')}"
            added.append(str(bin_dir))
    return added
