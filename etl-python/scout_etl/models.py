from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class Competition:
    external_id: str
    name: str
    country: str
    tier_level: int


@dataclass(frozen=True)
class Season:
    external_id: str
    competition_external_id: str
    season_year: int
    is_current: bool


@dataclass(frozen=True)
class Club:
    external_id: str
    name: str
    short_name: str
    state: str
    budget_tier: int
    crest_url: str | None = None


@dataclass(frozen=True)
class Player:
    external_id: str
    name: str
    birth_date: str | None
    nationality: str
    primary_position: str
    secondary_position: str | None = None
    preferred_foot: str | None = None
    height_cm: int | None = None
    photo_url: str | None = None
    data_confidence: str = "OFFICIAL"
    data_source: str | None = None
    source_note: str | None = None


@dataclass(frozen=True)
class PlayerStint:
    player_external_id: str
    club_external_id: str
    season_external_id: str
    shirt_number: int | None
    contract_until: str | None
    availability_status: str
    salary_tier_estimate: int | None = None
    data_confidence: str = "OFFICIAL"
    data_source: str | None = None
    source_note: str | None = None


@dataclass(frozen=True)
class PlayerMatchStat:
    match_external_id: str
    player_external_id: str
    club_external_id: str
    season_external_id: str
    minutes_played: int
    is_starter: bool
    goals: int = 0
    assists: int = 0
    yellow_cards: int = 0
    red_cards: int = 0
    rating: float | None = None
    raw_stats: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class PlayerSeasonSummary:
    player_external_id: str
    club_external_id: str
    season_external_id: str
    matches_played: int
    matches_started: int
    total_minutes: int
    minutes_pct: float
    goals: int
    assists: int
    goals_per_90: float
    assists_per_90: float
    cards_per_90: float
    consistency_score: float
    avg_rating: float | None = None
    shots_on_target_per_90: float | None = None
    key_passes_per_90: float | None = None
    pass_accuracy: float | None = None
    tackles_per_90: float | None = None
    interceptions_per_90: float | None = None
    duels_won_pct: float | None = None
    dribbles_per_90: float | None = None
    saves_per_90: float | None = None
    goals_conceded_per_90: float | None = None
    data_confidence: str = "OFFICIAL"
    data_source: str | None = None
    source_note: str | None = None


@dataclass(frozen=True)
class ClubNeed:
    club_external_id: str
    season_external_id: str
    position: str
    priority: str
    min_minutes_pct: float
    max_age: int
    max_salary_tier: int
    notes: str
