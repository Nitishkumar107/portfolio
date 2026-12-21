import pytest
from fastapi import HTTPException

from gateway import main


def test_rejects_missing_and_wrong_key(monkeypatch):
    monkeypatch.setattr(main.settings, "gateway_key", "right")
    for header in ("", "Bearer wrong", "right"):
        with pytest.raises(HTTPException) as exc:
            main.require_key(header)
        assert exc.value.status_code == 401
    main.require_key("Bearer right")


def test_fails_closed_without_configured_key(monkeypatch):
    monkeypatch.setattr(main.settings, "gateway_key", "")
    with pytest.raises(HTTPException):
        main.require_key("Bearer ")
