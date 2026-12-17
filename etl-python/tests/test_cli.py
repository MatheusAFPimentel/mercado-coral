from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Any

from scout_etl.api_football_ingestor import (
    clean_display_name,
    extract_medical_injuries,
    extract_recent_transfers,
    normalize_api_football_payloads,
)
from scout_etl.cli import (
    build_parser,
    parse_id_list,
    parse_league_specs,
    run_sync_injuries,
    run_sync_market,
    run_sync_transfers,
)
from scout_etl.config import Settings


class _FakeApiClient:
    def __init__(
        self,
        players_by_league: dict[int, list[dict[str, Any]]] | None = None,
        transfers_by_team: dict[int, list[dict[str, Any]]] | None = None,
        injuries_by_league_season: dict[tuple[int, int], list[dict[str, Any]]] | None = None,
    ) -> None:
        self.players_by_league = players_by_league or {}
        self.transfers_by_team = transfers_by_team or {}
        self.injuries_by_league_season = injuries_by_league_season or {}

    def fetch_players_by_league(
        self,
        league_id: int,
        season: int,
        page: int = 1,
        team_id: int | None = None,
    ) -> dict[str, Any]:
        pages = self.players_by_league.get(league_id, [])
        if page - 1 < len(pages):
            return pages[page - 1]
        return {"paging": {"current": page, "total": len(pages) or 1}, "response": []}

    def fetch_transfers_by_team(self, team_id: int) -> list[dict[str, Any]]:
        return self.transfers_by_team.get(team_id, [])

    def fetch_injuries(self, league_id: int, season: int) -> list[dict[str, Any]]:
        return self.injuries_by_league_season.get((league_id, season), [])


def _make_player_entry(
    pid: int,
    name: str,
    team_id: int,
    team_name: str,
    league_id: int,
    league_name: str,
    country: str,
    minutes: int,
    rating: str = "7.10",
    position: str = "Midfielder",
) -> dict[str, Any]:
    return {
        "player": {
            "id": pid,
            "name": name,
            "birth": {"date": "2000-05-12"},
            "nationality": country,
            "height": "178 cm",
            "photo": f"https://media.api-sports.io/football/players/{pid}.png",
        },
        "statistics": [
            {
                "team": {"id": team_id, "name": team_name, "logo": f"https://logo/{team_id}.png"},
                "league": {"id": league_id, "name": league_name, "country": country, "season": 2026},
                "games": {
                    "appearences": max(1, minutes // 90),
                    "lineups": max(1, minutes // 90),
                    "minutes": minutes,
                    "position": position,
                    "rating": rating,
                },
                "goals": {"total": 2, "assists": 1},
                "cards": {"yellow": 1, "red": 0},
            }
        ],
    }


def test_parse_id_list_handles_repeated_and_comma_separated_values() -> None:
    assert parse_id_list(["129, 268", "250", "129"]) == [129, 268, 250]
    assert parse_id_list([]) == []


def test_parse_league_specs_supports_per_league_season_override() -> None:
    ids, seasons = parse_league_specs(["129:2025,268:2025", "250"], default_season=2026)
    assert ids == [129, 268, 250]
    assert seasons == {129: 2025, 268: 2025, 250: 2026}


def test_cli_parser_supports_sync_market_and_sync_transfers() -> None:
    parser = build_parser()
    market_args = parser.parse_args(
        [
            "sync-market",
            "--league-id",
            "129",
            "--league-id",
            "268,250",
            "--season",
            "2026",
            "--min-minutes",
            "270",
            "--tier",
            "3",
            "--max-players",
            "90",
            "--export-sql",
            "out.sql",
        ]
    )
    assert market_args.command == "sync-market"
    assert parse_id_list(market_args.league_id) == [129, 268, 250]
    assert market_args.tier == 3
    assert market_args.max_players == 90
    assert market_args.current is False

    transfer_args = parser.parse_args(
        [
            "sync-transfers",
            "--team-id",
            "121,127",
            "--days",
            "90",
            "--reference-date",
            "2026-12-17",
            "--export-sql",
            "transfers.sql",
        ]
    )
    assert transfer_args.command == "sync-transfers"
    assert parse_id_list(transfer_args.team_id) == [121, 127]
    assert transfer_args.days == 90


def test_clean_display_name_collapses_double_spaces() -> None:
    assert clean_display_name("  Juan   Martín  Lucero ") == "Juan Martín Lucero"
    assert clean_display_name(None, fallback="Unknown") == "Unknown"


def test_normalize_balances_max_players_across_clubs_and_sets_country_state() -> None:
    payload = {
        "paging": {"current": 1, "total": 1},
        "response": [
            _make_player_entry(1, "  Mateo  Silva ", 10, "Belgrano B", 129, "Primera Nacional", "Argentina", 900),
            _make_player_entry(2, "Lucas Díaz", 10, "Belgrano B", 129, "Primera Nacional", "Argentina", 800),
            _make_player_entry(3, "Tomás Pérez", 20, "Ferro Carril", 129, "Primera Nacional", "Argentina", 850),
            _make_player_entry(4, "Nicolás Gómez", 20, "Ferro Carril", 129, "Primera Nacional", "Argentina", 700),
        ],
    }
    dataset = normalize_api_football_payloads(
        [payload],
        league_id=129,
        season_year=2026,
        min_minutes=270,
        tier_level=3,
        is_current=False,
        max_players=2,
    )
    assert len(dataset.players) == 2
    assert len(dataset.clubs) == 2
    assert all(c.state == "AR" for c in dataset.clubs)
    assert all("  " not in p.name for p in dataset.players)
    assert dataset.competitions[0].country == "Argentina"
    assert dataset.competitions[0].tier_level == 3
    assert dataset.seasons[0].is_current is False


def test_run_sync_market_exports_h2_postgres_idempotent_sql(tmp_path: Path) -> None:
    fake_client = _FakeApiClient(
        players_by_league={
            129: [
                {
                    "paging": {"current": 1, "total": 1},
                    "response": [
                        _make_player_entry(
                            501,
                            "Julián   Fernández",
                            434,
                            "Gimnasia Mendoza",
                            129,
                            "Primera Nacional",
                            "Argentina",
                            630,
                            position="Attacker",
                        ),
                        _make_player_entry(
                            502,
                            "Reserva Curto",
                            434,
                            "Gimnasia Mendoza",
                            129,
                            "Primera Nacional",
                            "Argentina",
                            120,
                        ),
                    ],
                }
            ]
        }
    )
    out_sql = tmp_path / "V17_test.sql"
    dataset = run_sync_market(
        client=fake_client,  # type: ignore[arg-type]
        league_ids=[129],
        season_year=2026,
        min_minutes=270,
        tier_level=3,
        max_players=50,
        max_pages=2,
        is_current=False,
        exclude_clubs=("Santa Cruz",),
        export_sql=out_sql,
        database_url="",
    )
    assert len(dataset.players) == 1
    sql = out_sql.read_text(encoding="utf-8")
    assert "WHERE NOT EXISTS" in sql
    assert "'Argentina', 3" in sql
    assert "FALSE" in sql
    assert "'Julián Fernández'" in sql
    assert "  " not in sql
    assert "'OFFICIAL', 'API-Football v3'" in sql
    assert "NULL, 'ACTIVE', NULL" in sql


def test_extract_recent_transfers_filters_window_and_ignored_types(tmp_path: Path) -> None:
    entries = [
        {
            "player": {"id": 9001, "name": "Atleta Real"},
            "transfers": [
                {"date": "2026-11-15", "type": "Return from loan", "teams": {"in": {"name": "Clube Origem"}}},
                {"date": "2026-10-20", "type": "Transfer", "teams": {"in": {"name": "Peñarol"}}},
                {"date": "2026-05-01", "type": "Free", "teams": {"in": {"name": "Antigo"}}},
            ],
        },
        {
            "player": {"id": 9002, "name": "Aposentado"},
            "transfers": [
                {"date": "2026-11-01", "type": "End of career", "teams": {"in": {"name": "Nenhum"}}},
            ],
        },
    ]
    records = extract_recent_transfers(entries, cutoff_date=date(2026, 9, 18))
    assert len(records) == 1
    assert records[0].player_external_id == "apifb-player-9001"
    assert records[0].transfer_club == "Peñarol"
    assert records[0].transfer_date == "2026-10-20"

    out_sql = tmp_path / "transfers.sql"
    fake_client = _FakeApiClient(transfers_by_team={77: entries})
    run_sync_transfers(
        client=fake_client,  # type: ignore[arg-type]
        team_ids=[77],
        days=90,
        reference_date=date(2026, 12, 17),
        export_sql=out_sql,
        database_url="",
    )
    sql = out_sql.read_text(encoding="utf-8")
    assert "UPDATE player_stints SET last_transfer_date = '2026-10-20'" in sql
    assert "last_transfer_club = 'Peñarol'" in sql
    assert "apifb-player-9001" in sql
    assert "apifb-player-9002" not in sql


def test_settings_loads_dotenv_file(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.delenv("API_FOOTBALL_KEY", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    env_file = tmp_path / ".env"
    env_file.write_text(
        'API_FOOTBALL_KEY="dummy-test-key"\nDATABASE_URL=postgresql://u:p@localhost:5432/db\n',
        encoding="utf-8",
    )
    settings = Settings.from_env(dotenv_path=env_file)
    assert settings.api_football_key == "dummy-test-key"
    assert settings.database_url == "postgresql://u:p@localhost:5432/db"


def test_cli_parser_supports_sync_injuries() -> None:
    parser = build_parser()
    args = parser.parse_args(
        [
            "sync-injuries",
            "--league-id",
            "71,72",
            "--season",
            "2026,2025",
            "--export-sql",
            "injuries.sql",
        ]
    )
    assert args.command == "sync-injuries"
    assert parse_id_list(args.league_id) == [71, 72]
    assert parse_id_list(args.season) == [2026, 2025]
    assert args.export_sql == Path("injuries.sql")


def test_extract_medical_injuries_filters_suspensions_and_aggregates_dates(tmp_path: Path) -> None:
    long_reason = "Muscle Injury " + ("X" * 200)
    entries = [
        {
            "player": {"id": 4001, "name": "Atleta DM", "reason": "Knee Injury"},
            "fixture": {"date": "2025-08-10T21:00:00+00:00"},
        },
        {
            "player": {"id": 4001, "name": "Atleta DM", "reason": "Knee Injury"},
            "fixture": {"date": "2025-08-10T23:00:00+00:00"},  # same date -> deduplicated
        },
        {
            "player": {"id": 4001, "name": "Atleta DM", "reason": long_reason},
            "fixture": {"date": "2026-04-12T19:00:00+00:00"},
        },
        {
            "player": {"id": 4001, "name": "Atleta DM", "reason": "Yellow Cards"},
            "fixture": {"date": "2026-05-01T19:00:00+00:00"},  # ignored suspension
        },
        {
            "player": {"id": 4002, "name": "Suspenso", "reason": "Red Card"},
            "fixture": {"date": "2026-04-20T19:00:00+00:00"},
        },
        {
            "player": {"id": 4003, "name": "Opcao Tecnica", "reason": "Coach's decision"},
            "fixture": {"date": "2026-04-21T19:00:00+00:00"},
        },
        {
            "player": {"id": 4004, "name": "Suspenso 2", "reason": "Suspended"},
            "fixture": {"date": "2026-04-22T19:00:00+00:00"},
        },
    ]

    records = extract_medical_injuries(entries)
    assert len(records) == 1
    rec = records[0]
    assert rec.player_external_id == "apifb-player-4001"
    assert rec.injury_count_recent == 2
    assert rec.last_injury_date == "2026-04-12"
    assert len(rec.last_injury_reason) == 160
    assert rec.last_injury_reason.startswith("Muscle Injury ")

    out_sql = tmp_path / "injuries.sql"
    fake_client = _FakeApiClient(injuries_by_league_season={(71, 2026): entries, (72, 2025): []})
    run_sync_injuries(
        client=fake_client,  # type: ignore[arg-type]
        league_ids=[71, 72],
        seasons=[2026, 2025],
        export_sql=out_sql,
        database_url="",
    )
    sql = out_sql.read_text(encoding="utf-8")
    assert "UPDATE players SET injury_count_recent = 2, last_injury_date = '2026-04-12'" in sql
    assert "WHERE external_id = 'apifb-player-4001';" in sql
    assert "apifb-player-4002" not in sql
    assert "apifb-player-4003" not in sql
    assert "apifb-player-4004" not in sql
