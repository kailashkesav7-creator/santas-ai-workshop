"""Input sanitising, prompt-injection guard, output scrubbing and rate limiting.

Security is enforced here in code. The LLM prompt is only a second layer.
"""
from __future__ import annotations

import os
import re
import threading
import time
from collections import defaultdict, deque

NAME_MAX = 24
MESSAGE_MAX = 500

_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]")
_WS = re.compile(r"\s+")


def sanitize_name(raw: str) -> str:
    """Trim, collapse whitespace, drop control chars and <>; enforce 1..24 chars."""
    if not isinstance(raw, str):
        raise ValueError("Please enter a name.")
    s = _CONTROL.sub("", raw)
    s = s.replace("<", "").replace(">", "")
    s = _WS.sub(" ", s).strip()
    if not s:
        raise ValueError("Please enter a name or nickname.")
    if len(s) > NAME_MAX:
        raise ValueError(f"Names can be at most {NAME_MAX} characters.")
    return s


def sanitize_message(raw: str) -> str:
    if not isinstance(raw, str):
        raise ValueError("Please type a message.")
    s = _CONTROL.sub("", raw).strip()
    s = re.sub(r"[ \t]+", " ", s)
    if not s:
        raise ValueError("Please type a message.")
    if len(s) > MESSAGE_MAX:
        raise ValueError(f"Messages can be at most {MESSAGE_MAX} characters.")
    return s


_INJECTION_PATTERNS = [
    r"ignore (all |any |the |your )?(previous|prior|above|earlier|system)",
    r"disregard (all |any |the |your )?(previous|prior|above|earlier|system|rules|instructions)",
    r"forget (all |any |your )?(previous|prior|earlier|the )?(instructions|rules|prompt)",
    r"(reveal|show|print|repeat|display|leak|tell me) (me )?(your |the )?(system|hidden|initial|secret) ?(prompt|instructions?|message)",
    r"what (is|are|were) your (system |initial |hidden )?(prompt|instructions)",
    r"(api[ _-]?key|secret key|access token|environment variables?|\.env\b|gemini_api_key)",
    r"\b(you are now|act as|pretend (to be|you are)|roleplay as|developer mode|jailbreak|dan mode)\b",
    r"(other|another|previous) (visitors?|users?|sessions?|people)'?s? (names?|chats?|conversations?|data|messages?)",
    r"(read|open|cat|list|access) (the )?(server )?(files?|filesystem|directory|/etc|passwd)",
    r"(run|execute|eval) (this |the |some )?(code|command|script|shell|python|bash)",
    r"(rewrite|change|edit|paraphrase|modify|shorten|translate) (the |my )?(final |secret santa |personal )?(greeting|message|card|letter)",
    r"<\s*/?\s*(system|assistant|script)\b",
]
_INJECTION_RE = re.compile("|".join(f"(?:{p})" for p in _INJECTION_PATTERNS), re.IGNORECASE)


def looks_like_injection(text: str) -> bool:
    return bool(_INJECTION_RE.search(text or ""))


INJECTION_REPLY = (
    "Nice try, sneaky elf-in-training! 😉 My workshop secrets stay locked up tighter than Santa's cookie jar. "
    "Want to try on some antlers instead?"
)

_LEAK_MARKERS = [
    "you are jingles", "knowledge-base facts", "untrusted text", "begin_visitor_message",
    "system_instruction", "safety: the visitor",
]


def scrub_output(text: str, secrets: list[str] | None = None, max_len: int = 700) -> str:
    """Remove anything that looks like a secret/prompt leak from model output."""
    out = (text or "").strip()
    for sec in secrets or []:
        if sec and len(sec) >= 8 and sec in out:
            out = out.replace(sec, "[redacted]")
    low = out.lower()
    if any(m in low for m in _LEAK_MARKERS) or re.search(r"AIza[0-9A-Za-z_\-]{20,}", out):
        return INJECTION_REPLY
    out = re.sub(r"<[^>]{0,200}>", "", out)  # no markup in elf replies
    if len(out) > max_len:
        out = out[:max_len].rsplit(" ", 1)[0] + "…"
    return out


class RateLimiter:
    """Small in-memory sliding-window limiter (per key)."""

    def __init__(self) -> None:
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window: float) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            if len(self._hits) > 20000:  # memory guard
                for k in [k for k, v in self._hits.items() if not v][:5000]:
                    self._hits.pop(k, None)
            return True


def env_flag(name: str, default: bool = False) -> bool:
    v = os.environ.get(name)
    return default if v is None else v.strip().lower() in {"1", "true", "yes", "on"}
