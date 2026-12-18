"""Pydantic request/response models. Outfit ids are validated against the knowledge base."""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from knowledge_base import get_kb
from security import MESSAGE_MAX, sanitize_message, sanitize_name


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Outfit(Strict):
    headwear: Optional[str] = None
    clothing: Optional[str] = None
    footwear: Optional[str] = None
    backgrounds: Optional[str] = None
    accessories: list[str] = Field(default_factory=list, max_length=6)

    @field_validator("headwear", "clothing", "footwear", "backgrounds")
    @classmethod
    def _single(cls, v, info):
        if v is not None and v not in get_kb().ids(info.field_name):
            raise ValueError(f"Unknown {info.field_name} item")
        return v

    @field_validator("accessories")
    @classmethod
    def _multi(cls, v):
        valid = get_kb().ids("accessories")
        if any(i not in valid for i in v):
            raise ValueError("Unknown accessory")
        if len(set(v)) != len(v):
            raise ValueError("Duplicate accessory")
        return v


class SessionRequest(Strict):
    name: str

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        return sanitize_name(v)


class SessionResponse(Strict):
    session_id: str
    token: str
    expires_in: int


class ChatRequest(Strict):
    message: str = Field(max_length=MESSAGE_MAX * 4)  # hard stop; sanitize_message enforces 500 with a friendly error
    outfit: Optional[Outfit] = None

    @field_validator("message")
    @classmethod
    def _msg(cls, v):
        return sanitize_message(v)


class ChatResponse(Strict):
    reply: str
    source: Literal["gemini", "fallback", "guard"]


class RecommendRequest(Strict):
    outfit: Outfit = Field(default_factory=Outfit)


class Recommendation(Strict):
    title: str
    reason: str
    outfit: Outfit


class RecommendResponse(Strict):
    recommendations: list[Recommendation]


class RevealRequest(Strict):
    name: str
    outfit: Outfit

    @field_validator("name")
    @classmethod
    def _name(cls, v):
        return sanitize_name(v)


def _clip(n: int):
    def f(v):
        return str(v).strip()[:n] if v is not None else v
    return f


class CharacterProfile(Strict):
    character_name: str = Field(min_length=1, max_length=40)
    title: str = Field(min_length=1, max_length=70)
    personality: str = Field(min_length=1, max_length=220)
    description: str = Field(min_length=1, max_length=450)
    special_ability: str = Field(min_length=1, max_length=220)
    christmas_destiny: str = Field(min_length=1, max_length=220)
    chaos_rating: int = Field(ge=0, le=100)

    @field_validator("character_name", "title", "personality", "description", "special_ability", "christmas_destiny", mode="before")
    @classmethod
    def _strip_markup(cls, v):
        if not isinstance(v, str):
            raise ValueError("must be text")
        return v.replace("<", "").replace(">", "").strip()

    @field_validator("chaos_rating", mode="before")
    @classmethod
    def _chaos(cls, v):
        try:
            return max(0, min(100, int(round(float(v)))))
        except (TypeError, ValueError):
            raise ValueError("chaos_rating must be a number")


class RevealResponse(Strict):
    profile: CharacterProfile
    source: Literal["gemini", "fallback"]
