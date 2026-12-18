"""Simple JSON knowledge-base retrieval (no vector DB).

The JSON files in /knowledge_base are the authoritative source of game facts.
`retrieve()` picks the most relevant facts for a message and returns them as
text to put in the Gemini prompt.
"""
from __future__ import annotations

import json
import os
import re
from functools import lru_cache
from pathlib import Path

DEFAULT_DIR = Path(os.environ.get("KB_DIR") or Path(__file__).resolve().parent.parent / "knowledge_base")
_WORD = re.compile(r"[a-z0-9']+")
_STOP = {"the", "a", "an", "is", "are", "to", "of", "and", "i", "my", "me", "you", "it", "in", "do", "can", "what", "how", "should", "this", "that"}
SLOTS = ("headwear", "clothing", "accessories", "footwear", "backgrounds")


def _tok(text: str) -> set[str]:
    return {w for w in _WORD.findall(text.lower()) if w not in _STOP}


class KnowledgeBase:
    def __init__(self, directory: Path | str = DEFAULT_DIR):
        d = Path(directory)
        load = lambda n: json.loads((d / n).read_text(encoding="utf-8"))
        self.rules, self.costumes, self.characters = load("game_rules.json"), load("costumes.json"), load("characters.json")
        self.lore, self.personality, self.safety = load("christmas_lore.json"), load("ai_personality.json"), load("safety_rules.json")
        self.categories: dict = self.costumes["categories"]
        self._items = {(c, i["id"]): i for c, v in self.categories.items() for i in v["items"]}
        self._entries = self._build_entries()

    # ---- catalogue ----------------------------------------------------
    def ids(self, category: str) -> set[str]:
        return {i["id"] for i in self.categories[category]["items"]}

    def item(self, category: str, item_id: str) -> dict | None:
        return self._items.get((category, item_id))

    def describe_outfit(self, outfit: dict | None) -> str:
        if not outfit:
            return "nothing chosen yet"
        parts = []
        for cat in SLOTS:
            v = outfit.get(cat)
            ids = v if isinstance(v, list) else ([v] if v else [])
            names = [self._items[(cat, i)]["name"] for i in ids if (cat, i) in self._items]
            if names:
                parts.append(f"{self.categories[cat]['label']}: {', '.join(names)}")
        return "; ".join(parts) or "nothing chosen yet"

    def themes(self, outfit: dict | None) -> list[str]:
        out = []
        for cat in SLOTS:
            v = (outfit or {}).get(cat)
            for i in (v if isinstance(v, list) else [v] if v else []):
                it = self._items.get((cat, i))
                if it:
                    out.append(it["theme"])
        return out

    # ---- retrieval ----------------------------------------------------
    def _build_entries(self) -> list[dict]:
        E = []
        for src, data in (("game_rules", self.rules), ("christmas_lore", self.lore), ("costumes", self.costumes), ("characters", self.characters)):
            for e in data.get("entries", []):
                E.append({"src": src, "id": e["id"], "kw": _tok(" ".join(e["keywords"])), "text": e["text"]})
        for cat, v in self.categories.items():
            for it in v["items"]:
                text = f"{v['label']} item '{it['name']}': {it['blurb']}"
                E.append({"src": "costumes", "id": it["id"], "kw": _tok(it["name"] + " " + it["id"].replace("_", " ") + " " + it["theme"]), "text": text})
        for c in self.costumes.get("combos", []):
            E.append({"src": "costumes", "id": c["id"], "kw": _tok(c["name"] + " combo outfit suggest"), "text": c["text"]})
        return E

    def _always(self) -> list[str]:
        return [f"[{n}:{e['id']}] {e['text']}" for n, d in (("ai_personality", self.personality), ("safety_rules", self.safety)) for e in d["entries"]]

    def retrieve(self, query: str, outfit: dict | None = None, k: int = 5) -> str:
        q = _tok(query)
        scored = []
        for e in self._entries:
            score = len(q & e["kw"])
            if score:
                scored.append((score, e))
        scored.sort(key=lambda t: -t[0])
        picked = [f"[{e['src']}:{e['id']}] {e['text']}" for _, e in scored[:k]]
        if not picked:  # always give the model the basic catalogue as grounding
            picked = [f"[costumes:categories] {next(e for e in self._entries if e['id'] == 'categories')['text']}"]
        parts = ["FACTS (authoritative):", *picked, f"CURRENT OUTFIT: {self.describe_outfit(outfit)}", "RULES:", *self._always()]
        return "\n".join(parts)

    def recommend(self, outfit: dict | None) -> list[dict]:
        """Deterministic recommendations from the catalogue (no LLM call needed)."""
        outfit = outfit or {}
        themes = self.themes({k: v for k, v in outfit.items() if k != "backgrounds"})
        main = max(set(themes), key=themes.count) if themes else None
        recs: list[dict] = []
        if main:  # complete-the-look
            filled = {c: outfit.get(c) for c in ("headwear", "clothing", "footwear", "backgrounds")}
            filled["accessories"] = list(outfit.get("accessories") or [])
            for cat in ("headwear", "clothing", "footwear", "backgrounds"):
                if not filled[cat]:
                    match = next((i["id"] for i in self.categories[cat]["items"] if i["theme"] == main), None)
                    filled[cat] = match or self.categories[cat]["items"][0]["id"]
            if filled != {k: outfit.get(k) for k in filled}:
                recs.append({"title": f"Complete the {main} look", "reason": f"You're leaning {main}, so I filled the gaps with matching pieces.", "outfit": filled})
        for c in self.costumes.get("combos", []):
            items = c["items"]
            overlap = sum(1 for cat in ("headwear", "clothing", "footwear") if outfit.get(cat) == items.get(cat))
            recs.append((overlap, {"title": c["name"], "reason": c["text"], "outfit": {**items, "accessories": list(items.get("accessories", []))}}))
        plain = [r for r in recs if isinstance(r, dict)]
        combos = sorted((r for r in recs if isinstance(r, tuple)), key=lambda t: -t[0])
        return (plain + [r for _, r in combos])[:3]


@lru_cache(maxsize=1)
def get_kb() -> KnowledgeBase:
    return KnowledgeBase()
