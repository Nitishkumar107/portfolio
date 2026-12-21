from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    # Shared secret between Next.js (server side) and this gateway
    gateway_key: str = ""

    # Ollama (native Windows app or container)
    ollama_url: str = "http://localhost:11434"
    chat_model: str = "qwen3:14b"
    guard_model: str = "llama-guard3:1b"
    embed_model: str = "bge-m3"
    # On-demand swap: the Vision Lab replaces the chat model with this vision-language model,
    # which also answers chat (as an 8B fallback) until vision has been unused for vision_hold_s.
    vision_model: str = "qwen3-vl:8b-instruct"
    vision_num_ctx: int = 8192
    model_swap_enabled: bool = True
    vision_hold_s: float = 300.0
    # Ollama's /v1 endpoint cannot set num_ctx per request, and its default (32k) would push
    # qwen3:14b + guard past 16 GB VRAM. At startup we create derived models with a fixed context.
    chat_num_ctx: int = 8192
    guard_num_ctx: int = 4096
    runtime_models: dict[str, str] = {}  # filled at startup: role -> derived model name

    def model_for(self, role: str) -> str:
        """Model name to call for 'chat' | 'guard' | 'embed' | 'vision' (derived model if one was created)."""
        return self.runtime_models.get(role) or getattr(self, f"{role}_model")

    # Sanity (read-only)
    sanity_project_id: str = "6ifyprsg"
    sanity_dataset: str = "production"
    sanity_api_version: str = "2025-11-18"
    sanity_read_token: str = ""  # needed once the dataset is private
    site_url: str = "https://genaiportfolio-cyan.vercel.app"

    # Retrieval
    index_path: Path = ROOT / "data" / "index.json"
    top_k: int = 6
    chunk_chars: int = 1400

    # Limits
    # Generations sent to Ollama at once. Keep equal to OLLAMA_NUM_PARALLEL: anything above it
    # just waits in Ollama's own first-come queue, where our priorities no longer apply.
    max_concurrent_chats: int = 1
    queue_timeout_s: float = 30.0  # chat: how long a visitor waits in line before "busy"
    lab_queue_timeout_s: float = 120.0  # visitor tools (architect, fit check) take turns behind chat
    # Lab test agent: Playwright browser channel. "chrome" uses the installed Chrome;
    # "" uses Playwright's bundled Chromium (uv run playwright install chromium).
    lab_browser_channel: str = "chrome"

    # Idle-time jobs (re-index, evals, Lab warm-up): only after this many seconds without visitors
    idle_jobs_enabled: bool = True
    idle_after_s: float = 600.0
    rate_limit_requests: int = 30
    rate_limit_window_s: int = 600
    max_tokens: int = 700

    # Voice (needs: uv sync --extra voice; uv run python -m gateway.voice.download)
    voice_enabled: bool = True
    whisper_model: str = "large-v3-turbo"
    whisper_device: str = "cuda"
    whisper_compute_type: str = "int8_float16"
    tts_model_path: Path = ROOT / "models" / "kokoro-v1.0.onnx"
    tts_voices_path: Path = ROOT / "models" / "voices-v1.0.bin"
    vad_model_path: Path = ROOT / "models" / "silero_vad.onnx"
    tts_voice_en: str = "af_heart"
    tts_voice_hi: str = "hf_alpha"
    tts_speed: float = 1.05
    voice_max_sessions: int = 2
    voice_max_session_s: int = 300
    voice_idle_s: int = 60
    voice_max_tokens: int = 220
    voice_top_k: int = 4  # fewer, shorter notes than text chat: faster prefill
    voice_note_chars: int = 900
    # Browsers that may open the voice WebSocket (the site, plus local dev)
    voice_allowed_origins: list[str] = ["http://localhost:3000"]

    # Tracing (Arize Phoenix): e.g. http://localhost:6006/v1/traces
    phoenix_collector_endpoint: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
