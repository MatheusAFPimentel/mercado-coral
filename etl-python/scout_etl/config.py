from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def _load_dotenv_file(path: Path) -> dict[str, str]:
    """Read KEY=VALUE pairs from a .env file without mutating or logging secrets."""
    if not path.is_file():
        return {}
    values: dict[str, str] = {}
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, raw_val = line.split("=", 1)
        key = key.strip()
        val = raw_val.strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
            val = val[1:-1]
        if key:
            values[key] = val
    return values


def _discover_dotenv() -> dict[str, str]:
    """Search current working directory and repository root for a .env file."""
    candidates = [
        Path.cwd() / ".env",
        Path.cwd().parent / ".env",
        Path(__file__).resolve().parents[2] / ".env",
    ]
    for candidate in candidates:
        if candidate.is_file():
            return _load_dotenv_file(candidate)
    return {}


@dataclass(frozen=True)
class Settings:
    """Runtime settings loaded from environment variables (with .env fallback)."""

    api_football_key: str
    api_football_base_url: str
    database_url: str

    @classmethod
    def from_env(cls, dotenv_path: Path | None = None) -> "Settings":
        file_env = _load_dotenv_file(dotenv_path) if dotenv_path else _discover_dotenv()

        def _get(name: str, default: str = "") -> str:
            val = os.getenv(name)
            if val is not None and val.strip():
                return val.strip()
            return file_env.get(name, default).strip()

        return cls(
            api_football_key=_get("API_FOOTBALL_KEY", ""),
            api_football_base_url=_get(
                "API_FOOTBALL_BASE_URL", "https://v3.football.api-sports.io"
            ).rstrip("/"),
            database_url=_get(
                "DATABASE_URL",
                "postgresql://scoutcoral:scoutcoral_dev@localhost:5432/scoutcoral",
            ),
        )
