import pytest

from gateway.config import Settings


@pytest.fixture
def settings(tmp_path) -> Settings:
    return Settings(_env_file=None, gateway_key="test-key", index_path=tmp_path / "index.json", chunk_chars=400)
