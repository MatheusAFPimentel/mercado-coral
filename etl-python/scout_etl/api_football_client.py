from __future__ import annotations

import time
from typing import Any

import httpx


class ApiFootballError(RuntimeError):
    """Raised when API-Football returns an unexpected or rate-limited response."""


class ApiFootballClient:
    """Thin HTTP client for API-Sports / API-Football v3 with basic retry handling."""

    def __init__(self, api_key: str, base_url: str = "https://v3.football.api-sports.io") -> None:
        if not api_key:
            raise ValueError("API_FOOTBALL_KEY is required for live API-Football queries.")
        self._client = httpx.Client(
            base_url=base_url,
            headers={"x-apisports-key": api_key},
            timeout=20.0,
        )

    def close(self) -> None:
        self._client.close()

    def _get(self, path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        for attempt in range(3):
            response = self._client.get(path, params=params)
            if response.status_code == 429 or response.status_code >= 500:
                time.sleep(1.5 * (attempt + 1))
                continue
            if response.status_code >= 400:
                raise ApiFootballError(
                    f"API-Football HTTP {response.status_code} on {path}: {response.text}"
                )
            payload = response.json()
            errors = payload.get("errors")
            if errors:
                raise ApiFootballError(f"API-Football returned errors: {errors}")
            return payload
        raise ApiFootballError(f"API-Football failed after retries on {path}")

    def list_leagues(
        self,
        country: str | None = None,
        search: str | None = None,
        season: int | None = None,
    ) -> list[dict[str, Any]]:
        """Fetch competitions and their season coverage flags from /leagues."""
        params: dict[str, Any] = {}
        if country:
            params["country"] = country
        if search:
            params["search"] = search
        if season is not None:
            params["season"] = season
        return self._get("/leagues", params=params).get("response", [])

    def list_brazil_leagues(self) -> list[dict[str, Any]]:
        """Fetch Brazilian competitions and their season coverage flags."""
        return self.list_leagues(country="Brazil")

    def fetch_transfers_by_team(self, team_id: int) -> list[dict[str, Any]]:
        """Fetch player transfers involving the specified team from /transfers."""
        return self._get("/transfers", params={"team": team_id}).get("response", [])

    def fetch_injuries(self, league_id: int, season: int) -> list[dict[str, Any]]:
        """Fetch player injuries/absences for a league and season from /injuries."""
        return self._get("/injuries", params={"league": league_id, "season": season}).get("response", [])

    def fetch_standings(self, league_id: int, season: int) -> list[dict[str, Any]]:
        return self._get(
            "/standings", params={"league": league_id, "season": season}
        ).get("response", [])

    def fetch_squad(self, team_id: int) -> list[dict[str, Any]]:
        return self._get("/players/squads", params={"team": team_id}).get("response", [])

    def fetch_players_by_team(
        self,
        team_id: int,
        season: int,
        page: int = 1,
    ) -> dict[str, Any]:
        """Fetch paginated team roster/appearances for a given season from /players."""
        return self._get(
            "/players",
            params={"team": team_id, "season": season, "page": page},
        )

    def fetch_players_by_league(
        self,
        league_id: int,
        season: int,
        page: int = 1,
        team_id: int | None = None,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {"league": league_id, "season": season, "page": page}
        if team_id is not None:
            params["team"] = team_id
        return self._get("/players", params=params)
