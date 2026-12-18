"""Short-lived, in-memory, per-visitor sessions.

* session id (public handle) + secret token (proof of ownership). Both are
  cryptographically random. Only a SHA-256 hash of the token is stored and it
  is compared in constant time. A session id alone grants nothing.
* Nothing is written to disk. Sessions expire (idle + absolute) and are purged.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
import threading
import time
from collections import deque
from dataclasses import dataclass, field


class SessionError(Exception):
    """Raised for missing/invalid/expired sessions (maps to HTTP 401)."""


class SessionCapacityError(Exception):
    """Too many live sessions (maps to HTTP 503)."""


def _hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


@dataclass
class Session:
    id: str
    token_hash: bytes
    name: str
    created: float
    last_seen: float
    chat_count: int = 0
    history: deque = field(default_factory=lambda: deque(maxlen=12))  # (role, text)


class SessionManager:
    def __init__(self, idle_ttl: int = 1800, max_age: int = 7200, max_sessions: int = 2000, clock=time.monotonic):
        self.idle_ttl, self.max_age, self.max_sessions = idle_ttl, max_age, max_sessions
        self._clock = clock
        self._s: dict[str, Session] = {}
        self._lock = threading.Lock()

    def _expired(self, s: Session, now: float) -> bool:
        return now - s.last_seen > self.idle_ttl or now - s.created > self.max_age

    def purge_expired(self) -> int:
        now = self._clock()
        with self._lock:
            dead = [k for k, s in self._s.items() if self._expired(s, now)]
            for k in dead:
                del self._s[k]
            return len(dead)

    def create(self, name: str) -> tuple[str, str, int]:
        self.purge_expired()
        with self._lock:
            if len(self._s) >= self.max_sessions:
                raise SessionCapacityError()
            sid, token = secrets.token_urlsafe(16), secrets.token_urlsafe(32)
            now = self._clock()
            self._s[sid] = Session(sid, _hash(token), name, now, now)
            return sid, token, self.idle_ttl

    def get(self, sid: str | None, token: str | None) -> Session:
        if not sid or not token or len(sid) > 64 or len(token) > 128:
            raise SessionError("missing")
        now = self._clock()
        with self._lock:
            s = self._s.get(sid)
            # always run a comparison so timing does not reveal whether the id exists
            expected = s.token_hash if s else b"\0" * 32
            ok = hmac.compare_digest(expected, _hash(token))
            if not s or not ok:
                raise SessionError("invalid")
            if self._expired(s, now):
                del self._s[sid]
                raise SessionError("expired")
            s.last_seen = now
            return s

    def count(self) -> int:
        with self._lock:
            return len(self._s)
