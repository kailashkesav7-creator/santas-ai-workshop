"""Offline fallbacks so the experience never depends on Gemini."""
from __future__ import annotations

import hashlib
import random

from knowledge_base import KnowledgeBase
from models import CharacterProfile

ELF_FALLBACKS = [
    "My magic connection to the North Pole is a bit frosty right now, but your outfit is looking fabulous! ✨",
    "The reindeer are chewing on the Wi-Fi cable again. Keep dressing up, I'll be back soon!",
    "Brain freeze! Even elves get them. Try the Random button while I thaw.",
]
_KEYWORD_REPLIES = [
    (("bored", "boring"), "Bored? In Santa's workshop? Impossible! Try a completely ridiculous outfit!"),
    (("antler", "reindeer", "rudolph"), "Absolutely. You're one red nose away from becoming Rudolph's competition."),
    (("outfit", "look", "wearing", "think"), "Not bad! Santa might actually promote you to head of fashion this year."),
    (("thank", "thanks"), "Aw, you'll make an elf blush! Now go and finish that character."),
    (("hello", "hi ", "hey"), "Hello hello! Welcome to the workshop. Pick something sparkly!"),
]


def elf_fallback_reply(message: str, seed: int = 0) -> str:
    low = f" {message.lower()} "
    for keys, reply in _KEYWORD_REPLIES:
        if any(k in low for k in keys):
            return reply
    return ELF_FALLBACKS[seed % len(ELF_FALLBACKS)]


def fallback_profile(name: str, outfit: dict, kb: KnowledgeBase) -> CharacterProfile:
    themes = kb.themes(outfit)
    digest = hashlib.sha256((name + repr(sorted((k, str(v)) for k, v in outfit.items()))).encode()).digest()
    rnd = random.Random(digest)
    arche = {a["theme"]: a for a in kb.characters["archetypes"]}
    main = max(set(themes), key=themes.count) if themes else "cozy"
    a = arche.get(main, arche["cozy"])
    distinct = len(set(themes))
    acc = len((outfit or {}).get("accessories") or [])
    chaos = max(5, min(100, 12 + distinct * 14 + acc * 5 + rnd.randint(0, 14)))
    prefix = rnd.choice(a["name_prefixes"])
    outfit_text = kb.describe_outfit(outfit)
    return CharacterProfile(
        character_name=f"{prefix} {name}"[:40],
        title=f"The {rnd.choice(a['title_nouns'])}"[:70],
        personality=a["personality"].capitalize() + ".",
        description=f"{name} burst into the workshop wearing a look nobody asked for but everybody needed ({outfit_text}). The elves are still talking about it.",
        special_ability=rnd.choice(["Can steal Santa's cookies without being detected.", "Can make any room sparkle just by walking in.", "Can hear a present being wrapped from three villages away."]),
        christmas_destiny=rnd.choice(["Destined to become the most legendary character in the North Pole.", "Destined to lead the sleigh on the foggiest night of the year.", "Destined to win the workshop's first-ever fashion award."]),
        chaos_rating=chaos,
    )
