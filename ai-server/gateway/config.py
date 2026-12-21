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
    # Ollama's /v1 endpoint cannot set num_ctx per request, and its default (32k) would push
    # qwen3:14b + guard past 16 GB VRAM. At startup we create derived models with a fixed context.
    chat_num_ctx: int = 8192
    guard_num_ctx: int = 4096
    runtime_models: dict[str, str] = {}  # filled at startup: role -> derived model name

    def model_for(self, role: str) -> str:
        """Model name to call for 'chat' | 'guard' | 'embed' (derived model if one was created)."""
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
    max_concurrent_chats: int = 4
    queue_timeout_s: float = 20.0
    rate_limit_requests: int = 30
    rate_limit_window_s: int = 600
    max_tokens: int = 700

    # Tracing (Arize Phoenix): e.g. http://localhost:6006/v1/traces
    phoenix_collector_endpoint: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
