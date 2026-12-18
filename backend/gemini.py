"""Gemini wrapper (official Google Gen AI SDK: `google-genai`).

Free-tier only: if no key is set or quota is exhausted we raise GeminiUnavailable
and the caller falls back to local content. No billing is ever enabled by this code.
"""
from __future__ import annotations

import asyncio
import json
import os
import re
from typing import Callable

from models import CharacterProfile


class GeminiUnavailable(Exception):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason  # no_key | quota | timeout | error | bad_json


class GeminiService:
    def __init__(self, api_key: str | None = None, model: str | None = None, timeout: float | None = None, generate: Callable | None = None):
        self.api_key = api_key if api_key is not None else os.environ.get("GEMINI_API_KEY", "")
        self.model = model or os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
        self.timeout = timeout or float(os.environ.get("GEMINI_TIMEOUT", "15"))
        self._custom = generate is not None  # injectable for tests
        self._generate = generate or self._sdk_generate

    @property
    def available(self) -> bool:
        return bool(self.api_key) or self._custom

    # blocking SDK call, run in a thread
    def _sdk_generate(self, system: str, contents: list[dict], json_mode: bool, max_tokens: int, temperature: float) -> str:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=self.api_key)
        cfg = dict(system_instruction=system, temperature=temperature, max_output_tokens=max_tokens)
        if json_mode:
            cfg["response_mime_type"] = "application/json"
        if "2.5" in self.model:
            cfg["thinking_config"] = types.ThinkingConfig(thinking_budget=0)  # keep free-tier tokens for the answer
        resp = client.models.generate_content(model=self.model, contents=contents, config=types.GenerateContentConfig(**cfg))
        return resp.text or ""

    async def _call(self, system, contents, json_mode, max_tokens, temperature) -> str:
        if not self.available:
            raise GeminiUnavailable("no_key")
        try:
            return await asyncio.wait_for(asyncio.to_thread(self._generate, system, contents, json_mode, max_tokens, temperature), self.timeout)
        except asyncio.TimeoutError:
            raise GeminiUnavailable("timeout")
        except GeminiUnavailable:
            raise
        except Exception as e:  # SDK errors vary by version; classify by code/text only, never log content
            code = getattr(e, "code", None) or getattr(e, "status_code", None)
            text = type(e).__name__ + " " + str(e)[:200]
            if code == 429 or "RESOURCE_EXHAUSTED" in text or "quota" in text.lower():
                raise GeminiUnavailable("quota")
            raise GeminiUnavailable("error")

    async def chat(self, system: str, history: list[tuple[str, str]], user_text: str) -> str:
        contents = [{"role": r, "parts": [{"text": t}]} for r, t in history]
        contents.append({"role": "user", "parts": [{"text": user_text}]})
        out = (await self._call(system, contents, False, 800, 0.9)).strip()
        if not out:
            raise GeminiUnavailable("error")
        return out

    async def reveal(self, system: str, prompt: str) -> CharacterProfile:
        raw = await self._call(system, [{"role": "user", "parts": [{"text": prompt}]}], True, 1500, 1.0)
        return parse_profile(raw)


def parse_profile(raw: str) -> CharacterProfile:
    """Parse + validate model JSON. Raises GeminiUnavailable('bad_json') if invalid."""
    text = (raw or "").strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    try:
        data = json.loads(text)
        if not isinstance(data, dict):
            raise ValueError
        wanted = set(CharacterProfile.model_fields)
        return CharacterProfile(**{k: v for k, v in data.items() if k in wanted})
    except Exception:
        raise GeminiUnavailable("bad_json")
