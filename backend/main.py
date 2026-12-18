"""Santa's AI Workshop - FastAPI backend.

Run locally:  uvicorn main:app --reload --port 8000   (from the backend/ folder)
"""
from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

try:  # optional: load .env for local development
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except ImportError:
    pass

from fallback import elf_fallback_reply, fallback_profile
from gemini import GeminiService, GeminiUnavailable
from knowledge_base import get_kb
from models import (ChatRequest, ChatResponse, RecommendRequest, RecommendResponse, RevealRequest,
                    RevealResponse, SessionRequest, SessionResponse)
from prompts import REVEAL_SYSTEM, chat_system_prompt, reveal_prompt, wrap_user_message
from security import INJECTION_REPLY, RateLimiter, env_flag, looks_like_injection, scrub_output
from session_manager import SessionCapacityError, SessionError, SessionManager

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("workshop")  # never log names, messages or outfits

sessions = SessionManager(idle_ttl=int(os.environ.get("SESSION_IDLE_SECONDS", "1800")),
                          max_age=int(os.environ.get("SESSION_MAX_SECONDS", "7200")),
                          max_sessions=int(os.environ.get("MAX_SESSIONS", "2000")))
limiter = RateLimiter()
gemini = GeminiService()
TRUST_PROXY = env_flag("TRUST_PROXY")
MAX_CHATS_PER_SESSION = int(os.environ.get("MAX_CHATS_PER_SESSION", "40"))
MAX_BODY = 8 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI):
    async def purge_loop():
        while True:
            await asyncio.sleep(60)
            sessions.purge_expired()
    task = asyncio.create_task(purge_loop())
    yield
    task.cancel()


app = FastAPI(title="Santa's AI Workshop", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:8000,http://127.0.0.1:8000").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type", "X-Session-Id", "X-Session-Token"], allow_credentials=False)


@app.middleware("http")
async def guard(request: Request, call_next):
    cl = request.headers.get("content-length")
    if cl and cl.isdigit() and int(cl) > MAX_BODY:
        return JSONResponse({"detail": "That request is too big for the workshop."}, status_code=413)
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    # friendly message, never echo the submitted input back
    msg = "Hmm, something in that request wasn't quite right."
    for err in exc.errors():
        m = str(err.get("msg", ""))
        if m.startswith("Value error, "):
            msg = m[len("Value error, "):]
            break
        if err.get("type") == "string_too_long":
            msg = "That message is too long for the elf."
            break
    return JSONResponse({"detail": msg}, status_code=422)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    log.error("unhandled %s on %s", type(exc).__name__, request.url.path)
    return JSONResponse({"detail": "The workshop hit a snowdrift. Please try again."}, status_code=500)


def client_ip(request: Request) -> str:
    if TRUST_PROXY:
        xff = request.headers.get("x-forwarded-for")
        if xff:
            return xff.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate(request: Request, scope: str, limit: int, window: float = 60):
    if not limiter.allow(f"{scope}:{client_ip(request)}", limit, window):
        raise HTTPException(429, "Slow down a little, the elves need a moment!")


def current_session(x_session_id: str | None = Header(default=None), x_session_token: str | None = Header(default=None)):
    try:
        return sessions.get(x_session_id, x_session_token)
    except SessionError:
        raise HTTPException(401, "Your workshop session expired. Please refresh to start again.")


@app.get("/api/health")
async def health():
    return {"status": "ok", "ai": "available" if gemini.available else "offline"}


@app.post("/api/session", response_model=SessionResponse)
async def create_session(body: SessionRequest, request: Request):
    rate(request, "session", 10)
    try:
        sid, token, ttl = sessions.create(body.name)
    except SessionCapacityError:
        raise HTTPException(503, "The workshop is full right now. Please try again in a few minutes.")
    return SessionResponse(session_id=sid, token=token, expires_in=ttl)


@app.post("/api/chat", response_model=ChatResponse)
async def chat(body: ChatRequest, request: Request, session=Depends(current_session)):
    rate(request, "chat", 20)
    if session.chat_count >= MAX_CHATS_PER_SESSION:
        raise HTTPException(429, "The elf needs a cocoa break! You've reached the chat limit for this visit.")
    session.chat_count += 1
    if looks_like_injection(body.message):
        return ChatResponse(reply=INJECTION_REPLY, source="guard")
    outfit = body.outfit.model_dump() if body.outfit else None
    kb = get_kb()
    system = chat_system_prompt(session.name, kb.retrieve(body.message, outfit))
    history = list(session.history)
    try:
        reply = await gemini.chat(system, history, wrap_user_message(body.message))
        reply, source = scrub_output(reply, [gemini.api_key]), "gemini"
    except GeminiUnavailable as e:
        log.warning("gemini unavailable: %s", e.reason)
        return ChatResponse(reply=elf_fallback_reply(body.message, session.chat_count), source="fallback")
    session.history.append(("user", wrap_user_message(body.message)))
    session.history.append(("model", reply))
    return ChatResponse(reply=reply, source=source)


@app.post("/api/recommend", response_model=RecommendResponse)
async def recommend(body: RecommendRequest, request: Request):
    rate(request, "recommend", 30)
    return RecommendResponse(recommendations=get_kb().recommend(body.outfit.model_dump()))


@app.post("/api/reveal", response_model=RevealResponse)
async def reveal(body: RevealRequest, request: Request):
    rate(request, "reveal", 6)
    kb = get_kb()
    outfit = body.outfit.model_dump()
    themes = kb.themes(outfit)
    main = max(set(themes), key=themes.count) if themes else "cozy"
    hint = next((a["personality"] for a in kb.characters["archetypes"] if a["theme"] == main), "playful")
    try:
        profile = await gemini.reveal(REVEAL_SYSTEM, reveal_prompt(body.name, kb.describe_outfit(outfit), hint))
        return RevealResponse(profile=profile, source="gemini")
    except GeminiUnavailable as e:
        log.warning("gemini reveal fallback: %s", e.reason)
        return RevealResponse(profile=fallback_profile(body.name, outfit, kb), source="fallback")


# Local convenience: serve the static frontend from the same origin (disable in production).
_FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
if env_flag("SERVE_FRONTEND", True) and _FRONTEND.is_dir():
    app.mount("/", StaticFiles(directory=_FRONTEND, html=True), name="frontend")
