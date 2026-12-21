"""Short-lived, single-use voice tokens.

The browser opens the voice WebSocket straight to the gateway, so it cannot send the
gateway key. Next.js (which has the key) signs a token instead:

    v1.<base64url(json{"exp", "ip", "sid"})>.<base64url(HMAC-SHA256(k, "v1." + payload))>
    k = HMAC-SHA256(GATEWAY_KEY, "voice-token")

Mirror of lib/ai/voice-token.ts; keep both in sync.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _signing_key(gateway_key: str) -> bytes:
    return hmac.new(gateway_key.encode(), b"voice-token", hashlib.sha256).digest()


def sign(gateway_key: str, ip: str, sid: str, ttl_s: int = 120, now: float | None = None) -> str:
    """Used by tests (Next.js signs real tokens)."""
    payload = _b64(json.dumps({"exp": int((now or time.time()) + ttl_s), "ip": ip, "sid": sid}).encode())
    sig = _b64(hmac.new(_signing_key(gateway_key), f"v1.{payload}".encode(), hashlib.sha256).digest())
    return f"v1.{payload}.{sig}"


class TokenVerifier:
    def __init__(self, gateway_key: str):
        self.gateway_key = gateway_key
        self._used: dict[str, float] = {}  # sid -> exp, so a token opens one call only

    def verify(self, token: str, now: float | None = None) -> dict | None:
        now = now or time.time()
        if not self.gateway_key:
            return None
        try:
            version, payload, sig = token.split(".")
            if version != "v1":
                return None
            expected = hmac.new(_signing_key(self.gateway_key), f"v1.{payload}".encode(), hashlib.sha256).digest()
            if not hmac.compare_digest(_unb64(sig), expected):
                return None
            claims = json.loads(_unb64(payload))
        except (ValueError, json.JSONDecodeError):
            return None
        if not isinstance(claims, dict) or claims.get("exp", 0) < now or not claims.get("sid"):
            return None
        self._used = {sid: exp for sid, exp in self._used.items() if exp >= now}
        if claims["sid"] in self._used:
            return None
        self._used[claims["sid"]] = claims["exp"]
        return claims
