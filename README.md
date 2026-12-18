# 🎄 Santa's AI Workshop

A Christmas Secret Santa gift website: visitors enter a nickname, dress up a layered SVG character, chat with a
cheeky AI elf (Gemini), get an AI-written character profile, and finally open **your fixed, hand-written Secret Santa
card**. Free to run (static frontend + free-tier FastAPI host + Gemini API free tier).

## Architecture & data flow

```
Browser (vanilla JS)                                   FastAPI backend                    Gemini (free tier)
 name  ──(kept in sessionStorage)                       POST /api/session  → random id + secret token (hash stored)
 outfit changes ── instant, local SVG layers (no API)   POST /api/chat     → validate → injection guard → KB retrieval ─► Gemini
 "Elf, suggest!" ────────────────────────────────────►  POST /api/recommend→ deterministic from knowledge_base (no LLM)
 "Finish" ───────────────────────────────────────────►  POST /api/reveal   → Gemini JSON → Pydantic validate ─► fallback if bad
 final card ── frontend/greeting.js constant (NO network, NO AI)
```
If the backend or Gemini is down, the creator, local elf reactions, a fallback reveal and the **exact greeting still work**.

```
santas-ai-workshop/
├─ frontend/  index.html style.css config.js greeting.js catalog.js avatar.js script.js assets/
├─ backend/   main.py gemini.py prompts.py models.py knowledge_base.py session_manager.py security.py fallback.py requirements.txt
├─ knowledge_base/  game_rules.json characters.json costumes.json christmas_lore.json ai_personality.json safety_rules.json
├─ tests/     test_backend.py test_api.py test_frontend.js e2e_frontend.js
├─ tools/sync_catalog.py      (regenerates frontend/catalog.js from costumes.json)
└─ .env.example  .gitignore  README.md
```
Notes: artwork is original SVG drawn in `avatar.js` (so `assets/` folders are empty placeholders for optional PNGs/music).
I added `POST /api/session` (needed for session ownership) and `fallback.py`, `greeting.js`, `catalog.js`.

## Your Secret Santa message
Lives only in **`frontend/greeting.js`**. Only `[THE NAME THEY HAVE ENTERED]` is replaced (as plain text). The attribution
line `Made with ❤️ by your Secret Santa` is the `ATTRIBUTION` constant in the same file, so you can edit it there.
Tests compare it character-for-character with your brief.

## Run locally
```bash
cd santas-ai-workshop
python -m venv .venv && source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
cp .env.example .env                                     # then paste your key (see below); works without a key too (offline fallbacks)
cd backend && uvicorn main:app --reload --port 8000
# open http://localhost:8000  (the backend serves ../frontend locally)
```
`GET /api/health` shows `"ai": "available"` when a key is loaded.

## Gemini API setup (free)
1. Go to https://aistudio.google.com/apikey, sign in and **Create API key** (no billing needed; do **not** enable billing).
2. Put it in `.env` as `GEMINI_API_KEY=...` (never commit it; `.env` is git-ignored).
3. `GEMINI_MODEL` defaults to `gemini-3.8-flash`. Free-tier model availability and limits change, so check
   https://ai.google.dev/gemini-api/docs/rate-limits and pick a Flash model with a free tier for your project, then set it in `.env`.
4. Google's docs say free-tier content may be used to improve Google products. The chat box tells visitors not to share personal info.
5. When the free quota runs out, the API returns 429 and the app silently uses its offline fallbacks (it never switches to paid).

## Deploy for ₹0
**Backend (e.g. Render free web service):** root dir `backend`, build `pip install -r requirements.txt`, start
`uvicorn main:app --host 0.0.0.0 --port $PORT`. Env vars: `GEMINI_API_KEY`, `GEMINI_MODEL`,
`ALLOWED_ORIGINS=https://<you>.github.io`, `SERVE_FRONTEND=false`, `TRUST_PROXY=true`.
The repo root must be deployed (the backend reads `../knowledge_base`), or set `KB_DIR`.
**Frontend (GitHub Pages):** set `API_BASE` in `frontend/config.js` to your backend URL, then publish the `frontend/` folder
(Settings → Pages, or a `gh-pages` branch containing its contents).
**Free-tier caveats:** free hosts sleep after inactivity, so the first request can take ~30-60 s (cold start). The app
shows friendly fallbacks meanwhile, and sessions live only in memory, so a restart ends them (the app silently creates a new one).
Gemini free limits are per-minute/per-day and shared by all your friends.

## Privacy & security summary
- Session id + random secret token (only a SHA-256 of the token is stored, constant-time compare); an id alone is useless; no endpoint returns history.
- Sessions are memory-only, expire after 30 min idle / 2 h max, and are purged; nothing is written to disk; names/chats are never logged.
- Per-session history; Gemini only ever receives that visitor's nickname, outfit and messages.
- Inputs validated with Pydantic (`extra=forbid`, catalogue-checked outfit ids, 24-char names, 500-char messages, 8 KB body cap).
- Injection guard + delimited untrusted input + output scrubbing (key / prompt leak) + per-IP rate limits + per-session chat cap. The LLM has no tools or file access.
- Frontend only inserts visitor/AI text with `textContent`.

## Testing
```bash
pip install -r backend/requirements.txt
python -m pytest -q tests            # backend logic (+ API tests when fastapi/httpx are installed)
node tests/test_frontend.js          # exact greeting, name substitution, avatar layers
# Browser E2E (needs Playwright + Chromium):  node tests/e2e_frontend.js
```
Manual live checks: set a real key, chat with the elf, confirm `/api/health` says `available`, open the site on a phone.
