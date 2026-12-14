from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    """Runtime settings loaded from environment variables."""

    api_football_key: str
    api_football_base_url: str
    database_url: str

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            api_football_key=os.getenv("API_FOOTBALL_KEY", "").strip(),
            api_football_base_url=os.getenv(
                "API_FOOTBALL_BASE_URL", "https://v3.football.api-sports.io"
            ).rstrip("/"),
            database_url=os.getenv(
                "DATABASE_URL",
                "postgresql://scoutcoral:scoutcoral_dev@localhost:5432/scoutcoral",
            ),
        )
