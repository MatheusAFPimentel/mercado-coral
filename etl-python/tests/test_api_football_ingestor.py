from __future__ import annotations

from pathlib import Path
from typing import Any

from scout_etl.api_football_ingestor import (
    API_FOOTBALL_SOURCE,
    OFFICIAL_CONFIDENCE,
    ingest_from_api_football,
    normalize_api_football_payloads,
    parse_height_cm,
)
from scout_etl.db_loader import export_seed_sql


def _sample_page_payload(page: int = 1, total_pages: int = 1) -> dict[str, Any]:
    return {
        "paging": {"current": page, "total": total_pages},
        "response": [
            {
                "player": {
                    "id": 1000 + page,
                    "name": f"Matheus Albino {page}",
                    "birth": {"date": "1995-02-04"},
                    "nationality": "Brazil",
                    "height": "190 cm",
                    "photo": "https://media.api-sports.io/football/players/1001.png",
                },
                "statistics": [
                    {
                        "team": {
                            "id": 1200,
                            "name": "Santa Cruz FC",
                            "logo": "https://media.api-sports.io/football/teams/1200.png",
                        },
                        "league": {
                            "id": 72,
                            "name": "Serie B",
                            "country": "Brazil",
                            "season": 2026,
                        },
                        "games": {
                            "appearences": 20,
                            "lineups": 19,
                            "minutes": 1710,
                            "number": 1,
                            "position": "Goalkeeper",
                        },
                        "goals": {"total": 0, "assists": 0},
                        "cards": {"yellow": 2, "red": 0},
                    }
                ],
            },
            {
                "player": {
                    "id": 2000 + page,
                    "name": f"Anselmo Ramon {page}",
                    "birth": {"date": "1988-06-23"},
                    "nationality": "Brazil",
                    "height": "185 cm",
                    "photo": None,
                },
                "statistics": [
                    {
                        "team": {
                            "id": 1200,
                            "name": "Santa Cruz FC",
                            "logo": None,
                        },
                        "league": {
                            "id": 72,
                            "name": "Serie B",
                            "country": "Brazil",
                            "season": 2026,
                        },
                        "games": {
                            "appearences": 18,
                            "lineups": 16,
                            "minutes": 1350,
                            "number": 9,
                            "position": "Attacker",
                        },
                        "goals": {"total": 9, "assists": 3},
                        "cards": {"yellow": 3, "red": 0},
                    }
                ],
            },
        ],
    }


class _FakeApiFootballClient:
    def __init__(self, total_pages: int = 10) -> None:
        self.total_pages = total_pages
        self.requested_pages: list[int] = []

    def fetch_players_by_league(
        self,
        league_id: int,
        season: int,
        page: int = 1,
        team_id: int | None = None,
    ) -> dict[str, Any]:
        self.requested_pages.append(page)
        return _sample_page_payload(page=page, total_pages=self.total_pages)


def test_parse_height_cm_extracts_valid_centimeters() -> None:
    assert parse_height_cm("185 cm") == 185
    assert parse_height_cm("190cm") == 190
    assert parse_height_cm(None) is None
    assert parse_height_cm("unknown") is None


def test_normalize_api_football_payloads_preserves_official_provenance_and_never_invents_salary() -> None:
    dataset = normalize_api_football_payloads(
        payloads=[_sample_page_payload(page=1, total_pages=1)],
        league_id=72,
        season_year=2026,
    )

    assert len(dataset.competitions) == 1
    assert dataset.competitions[0].tier_level == 2
    assert len(dataset.clubs) == 1
    assert len(dataset.players) == 2
    assert len(dataset.stints) == 2
    assert len(dataset.summaries) == 2

    gk = next(p for p in dataset.players if p.primary_position == "GOL")
    st = next(p for p in dataset.players if p.primary_position == "ATA")
    assert gk.height_cm == 190
    assert gk.birth_date == "1995-02-04"
    assert gk.data_confidence == OFFICIAL_CONFIDENCE
    assert gk.data_source == API_FOOTBALL_SOURCE
    assert gk.source_note == "Estatísticas oficiais da temporada 2026 (API-Football v3)"

    for stint in dataset.stints:
        assert stint.data_confidence == "OFFICIAL"
        assert stint.data_source == "API-Football v3"
        assert stint.salary_tier_estimate is None
        assert stint.contract_until is None

    st_summary = next(s for s in dataset.summaries if s.player_external_id == st.external_id)
    assert st_summary.matches_played == 18
    assert st_summary.total_minutes == 1350
    assert st_summary.goals == 9
    assert st_summary.assists == 3
    assert st_summary.goals_per_90 == 0.6
    assert st_summary.assists_per_90 == 0.2
    assert st_summary.minutes_pct == 75.0
    assert st_summary.data_confidence == "OFFICIAL"
    assert st_summary.data_source == "API-Football v3"


def test_ingest_from_api_football_respects_max_pages_quota_guard() -> None:
    fake_client = _FakeApiFootballClient(total_pages=12)
    dataset = ingest_from_api_football(
        client=fake_client,  # type: ignore[arg-type]
        league_ids=[72],
        season_year=2026,
        max_pages=3,
    )

    assert fake_client.requested_pages == [1, 2, 3]
    assert len(dataset.players) == 6
    assert all(p.data_confidence == "OFFICIAL" for p in dataset.players)
    assert all(s.salary_tier_estimate is None for s in dataset.stints)


def test_normalize_excludes_club_and_zero_minute_players() -> None:
    payload = _sample_page_payload(page=1, total_pages=1)
    # Add a third player from another club with 0 minutes and a fourth with 450 minutes
    payload["response"].append(
        {
            "player": {"id": 3001, "name": "Reserva Zero", "birth": {"date": "2001-01-01"}, "nationality": "Brazil"},
            "statistics": [
                {
                    "team": {"id": 1300, "name": "CRB", "logo": None},
                    "league": {"id": 72, "name": "Serie B", "country": "Brazil", "season": 2026},
                    "games": {"appearences": 0, "lineups": 0, "minutes": 0, "position": "Midfielder"},
                    "goals": {"total": 0, "assists": 0},
                    "cards": {"yellow": 0, "red": 0},
                }
            ],
        }
    )
    payload["response"].append(
        {
            "player": {"id": 3002, "name": "Titular CRB", "birth": {"date": "1998-05-10"}, "nationality": "Brazil"},
            "statistics": [
                {
                    "team": {"id": 1300, "name": "CRB", "logo": None},
                    "league": {"id": 72, "name": "Serie B", "country": "Brazil", "season": 2026},
                    "games": {"appearences": 6, "lineups": 5, "minutes": 450, "position": "Midfielder"},
                    "goals": {"total": 2, "assists": 1},
                    "cards": {"yellow": 1, "red": 0},
                }
            ],
        }
    )

    dataset = normalize_api_football_payloads(
        payloads=[payload],
        league_id=72,
        season_year=2026,
        min_minutes=1,
        exclude_club_names=("Santa Cruz",),
    )

    assert [c.name for c in dataset.clubs] == ["CRB"]
    assert [p.name for p in dataset.players] == ["Titular CRB"]
    assert len(dataset.stints) == 1
    assert len(dataset.summaries) == 1
    assert dataset.summaries[0].total_minutes == 450


def test_export_seed_sql_is_idempotent_and_includes_provenance_columns(tmp_path: Path) -> None:
    payload = _sample_page_payload(page=1, total_pages=1)
    # Set second player to 0 minutes to verify export_seed_sql filters total_minutes > 0
    payload["response"][1]["statistics"][0]["games"]["minutes"] = 0

    dataset = normalize_api_football_payloads(
        payloads=[payload],
        league_id=72,
        season_year=2026,
    )
    out_sql = tmp_path / "V5__test.sql"
    export_seed_sql(dataset, out_sql)

    sql = out_sql.read_text(encoding="utf-8")
    assert "WHERE NOT EXISTS (SELECT 1 FROM competitions WHERE external_id = 'apifb-league-72')" in sql
    assert "SELECT comp.id, 2026, TRUE" in sql
    assert "WHERE NOT EXISTS (SELECT 1 FROM clubs WHERE external_id = 'apifb-club-1200')" in sql
    assert "WHERE NOT EXISTS (SELECT 1 FROM players WHERE external_id = 'apifb-player-1001')" in sql
    assert "apifb-player-2001" not in sql  # filtered out because total_minutes == 0
    assert "data_confidence, data_source, source_note" in sql
    assert "'OFFICIAL', 'API-Football v3', 'Estatísticas oficiais da temporada 2026 (API-Football v3)'" in sql
    assert "WHERE ps.player_id = p.id AND ps.club_id = c.id AND ps.season_id = s.id" in sql
    assert "WHERE pss.player_id = p.id AND pss.club_id = c.id AND pss.season_id = s.id" in sql
