from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Any

import httpx
import pytest

from scout_etl.cli import build_parser, main, run_check_squad
from scout_etl.config import DEFAULT_SPORTMONKS_BASE_URL, Settings
from scout_etl.sportmonks_client import (
    SportmonksClient,
    SportmonksError,
    map_sportmonks_position,
)
from scout_etl.squad_checker import (
    SquadPlayerEntry,
    compute_squad_diff,
    fetch_api_football_squad_entries,
    fetch_local_squad_from_api,
    format_squad_diff_report,
    normalize_squad_name,
)


def test_settings_sportmonks_defaults_and_env_override(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SPORTMONKS_API_TOKEN", raising=False)
    monkeypatch.delenv("SPORTMONKS_BASE_URL", raising=False)

    empty_env = tmp_path / ".env.empty"
    empty_env.write_text("", encoding="utf-8")
    defaults = Settings.from_env(dotenv_path=empty_env)
    assert defaults.sportmonks_api_token == ""
    assert defaults.sportmonks_base_url == DEFAULT_SPORTMONKS_BASE_URL

    populated_env = tmp_path / ".env"
    populated_env.write_text(
        'SPORTMONKS_API_TOKEN="sm-test-dummy-token"\n'
        "SPORTMONKS_BASE_URL=https://api.sportmonks.com/v3/football/\n",
        encoding="utf-8",
    )
    loaded = Settings.from_env(dotenv_path=populated_env)
    assert loaded.sportmonks_api_token == "sm-test-dummy-token"
    assert loaded.sportmonks_base_url == "https://api.sportmonks.com/v3/football"


def test_sportmonks_client_requires_non_empty_token() -> None:
    with pytest.raises(ValueError, match="SPORTMONKS_API_TOKEN"):
        SportmonksClient("")


def test_sportmonks_client_uses_authorization_header_only_and_normalizes_squad() -> None:
    secret_token = "SUPER_SECRET_SM_TOKEN_999"
    captured_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(request)
        if request.url.path.endswith("/squads/teams/9876"):
            return httpx.Response(
                200,
                json={
                    "data": [
                        {
                            "id": 1,
                            "player_id": 101,
                            "jersey_number": 1,
                            "position": {"id": 24, "name": "Goalkeeper"},
                            "player": {
                                "id": 101,
                                "display_name": "  Matheus   Albino ",
                                "date_of_birth": "1995-02-04",
                            },
                        },
                        {
                            "id": 2,
                            "player_id": 102,
                            "jersey_number": 4,
                            "position": {"id": 25, "name": "Defender"},
                            "detailed_position": {"id": 148, "name": "Centre-Back"},
                            "player": {
                                "id": 102,
                                "display_name": "Ricardo Graça",
                                "date_of_birth": "1997-02-16",
                            },
                        },
                        {
                            "id": 3,
                            "player_id": 103,
                            "jersey_number": 2,
                            "position": {"id": 25, "name": "Defender"},
                            "detailed_position": {"id": 155, "name": "Right-Back"},
                            "player": {
                                "id": 103,
                                "display_name": "Igor Inocêncio",
                                "date_of_birth": "1998-04-20",
                            },
                        },
                        {
                            "id": 4,
                            "player_id": 104,
                            "jersey_number": 5,
                            "position": {"id": 26, "name": "Midfielder"},
                            "detailed_position": {"id": 149, "name": "Defensive Midfield"},
                            "player": {
                                "id": 104,
                                "display_name": "Fernandinho",
                                "date_of_birth": "1997-07-10",
                            },
                        },
                        {
                            "id": 5,
                            "player_id": 105,
                            "jersey_number": 10,
                            "position": {"id": 26, "name": "Midfielder"},
                            "detailed_position": {"id": 150, "name": "Attacking Midfield"},
                            "player": {
                                "id": 105,
                                "display_name": "Kauan Lindes",
                                "date_of_birth": "2003-11-28",
                            },
                        },
                        {
                            "id": 6,
                            "player_id": 106,
                            "jersey_number": 11,
                            "position": {"id": 27, "name": "Attacker"},
                            "detailed_position": {"id": 152, "name": "Left Wing"},
                            "player": {
                                "id": 106,
                                "display_name": "Hélio Borges",
                                "date_of_birth": "2000-05-15",
                            },
                        },
                        {
                            "id": 7,
                            "player_id": 107,
                            "jersey_number": 9,
                            "position": {"id": 27, "name": "Attacker"},
                            "detailed_position": {"id": 151, "name": "Centre-Forward"},
                            "player": {
                                "id": 107,
                                "display_name": "Anselmo Ramon",
                                "date_of_birth": None,
                            },
                        },
                    ]
                },
            )
        if request.url.path.endswith("/transfers/teams/9876"):
            return httpx.Response(
                200,
                json={"data": [{"id": 5001, "player_id": 107, "date": "2026-12-10"}]},
            )
        return httpx.Response(404, json={"message": "Not found"})

    transport = httpx.MockTransport(handler)
    with SportmonksClient(secret_token, retry_backoff=0.0, transport=transport) as client:
        squad = client.fetch_team_squad(9876, reference_date=date(2026, 12, 24))
        transfers = client.fetch_team_transfers(9876)

    assert len(captured_requests) == 2
    for req in captured_requests:
        assert req.headers.get("Authorization") == secret_token
        assert "api_token" not in str(req.url)
        assert secret_token not in str(req.url)

    assert captured_requests[0].url.params.get("include") == "player;position"
    assert len(squad) == 7
    assert [p["position"] for p in squad] == ["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"]
    assert squad[0]["name"] == "Matheus Albino"
    assert squad[0]["external_id"] == "sportmonks-player-101"
    assert squad[0]["age"] == 31
    assert squad[6]["name"] == "Anselmo Ramon"
    assert squad[6]["age"] is None
    assert len(transfers) == 1
    assert transfers[0]["id"] == 5001


def test_sportmonks_client_never_leaks_token_or_headers_on_http_and_network_errors() -> None:
    secret_token = "ULTRA_SENSITIVE_SPORTMONKS_KEY_ABC123"

    # 1. HTTP 401 response (even if upstream body echoes the token)
    def unauthorized_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            401,
            json={"message": f"Invalid credentials for token {secret_token}"},
        )

    with SportmonksClient(
        secret_token,
        retry_backoff=0.0,
        transport=httpx.MockTransport(unauthorized_handler),
    ) as client:
        with pytest.raises(SportmonksError) as exc_info:
            client.fetch_team_squad(123)

    err_msg = str(exc_info.value)
    assert "401" in err_msg
    assert secret_token not in err_msg
    assert "Authorization" not in err_msg
    assert exc_info.value.__context__ is None
    assert exc_info.value.__cause__ is None

    # 2. Network / Timeout exception from httpx
    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout(f"Read timed out (token={secret_token})", request=request)

    with SportmonksClient(
        secret_token,
        retry_backoff=0.0,
        transport=httpx.MockTransport(timeout_handler),
    ) as client:
        with pytest.raises(SportmonksError) as net_exc:
            client.fetch_team_transfers(123)

    net_msg = str(net_exc.value)
    assert "ReadTimeout" in net_msg
    assert secret_token not in net_msg
    assert "Authorization" not in net_msg
    assert net_exc.value.__context__ is None
    assert net_exc.value.__cause__ is None


def test_map_sportmonks_position_covers_all_seven_tactical_codes() -> None:
    assert map_sportmonks_position({"name": "Goalkeeper"}) == "GOL"
    assert map_sportmonks_position({"name": "Defender"}, {"name": "Centre-Back"}) == "ZAG"
    assert map_sportmonks_position({"name": "Defender"}, {"name": "Left-Back"}) == "LAT"
    assert map_sportmonks_position({"name": "Midfielder"}, {"name": "Defensive Midfield"}) == "VOL"
    assert map_sportmonks_position({"name": "Midfielder"}, {"name": "Central Midfield"}) == "MEI"
    assert map_sportmonks_position({"name": "Attacker"}, {"name": "Right Wing"}) == "PON"
    assert map_sportmonks_position({"name": "Attacker"}, {"name": "Striker"}) == "ATA"


def test_normalize_squad_name_and_compute_squad_diff_handles_accents_spaces_and_case() -> None:
    assert normalize_squad_name("  Igor   Inocêncio ") == "igor inocencio"
    assert normalize_squad_name("Guilherme Sityá") == "guilherme sitya"
    assert normalize_squad_name("Hélio-Borges") == "helio borges"

    local_players = [
        SquadPlayerEntry(name="Matheus Albino", position="GOL", age=31),
        SquadPlayerEntry(name="Igor Inocêncio", position="LAT", age=28),
        SquadPlayerEntry(name="Guilherme Sityá", position="LAT", age=35),
        SquadPlayerEntry(name="Atleta Deixou Clube", position="VOL", age=29),
    ]
    external_players = [
        SquadPlayerEntry(name="matheus   albino", position="GOL", age=31, external_id="apifb-player-1"),
        SquadPlayerEntry(name="IGOR INOCENCIO", position="LAT", age=28, external_id="apifb-player-2"),
        SquadPlayerEntry(name="Guilherme Sitya", position="LAT", age=35, external_id="apifb-player-3"),
        SquadPlayerEntry(name="Novo Contratado 2027", position="ATA", age=24, external_id="apifb-player-99"),
    ]

    diff = compute_squad_diff(
        local_players,
        external_players,
        club_name="Santa Cruz FC",
        local_source_label="ScoutCoral API",
        provider="api-football",
        team_id=148,
    )

    assert [p.name for p in diff.added_in_api] == ["Novo Contratado 2027"]
    assert [p.name for p in diff.missing_in_api] == ["Atleta Deixou Clube"]
    assert [pair[0].name for pair in diff.confirmed_in_both] == [
        "Guilherme Sityá",
        "Igor Inocêncio",
        "Matheus Albino",
    ]

    rendered = format_squad_diff_report(diff)
    assert "READ-ONLY" in rendered
    assert "Novidades na API (não estão no ScoutCoral) [1]:" in rendered
    assert "Novo Contratado 2027" in rendered
    assert "No ScoutCoral mas ausentes na API [1]:" in rendered
    assert "Atleta Deixou Clube" in rendered
    assert "Confirmados em ambos [3]:" in rendered
    assert "Igor Inocêncio" in rendered


def test_fetch_local_squad_from_api_and_run_check_squad_end_to_end(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    def backend_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/v1/clubs/focus":
            return httpx.Response(200, json={"id": 1, "name": "Santa Cruz FC", "shortName": "STA"})
        if request.url.path == "/api/v1/clubs/1/squad-analysis":
            return httpx.Response(
                200,
                json={
                    "players": [
                        {"name": "Matheus Albino", "primaryPosition": "GOL", "age": 31},
                        {"name": "Anselmo Ramon", "primaryPosition": "ATA", "age": 36},
                        {"name": "Base Sub-20 Local", "primaryPosition": "MEI", "age": None},
                    ]
                },
            )
        return httpx.Response(404)

    transport = httpx.MockTransport(backend_handler)
    club_name, local_entries = fetch_local_squad_from_api("http://localhost:8080", transport=transport)
    assert club_name == "Santa Cruz FC"
    assert len(local_entries) == 3

    monkeypatch.setattr(
        "scout_etl.cli.fetch_local_squad_from_api",
        lambda api_url: (club_name, local_entries),
    )

    class _FakeApiFootballSquadClient:
        def fetch_squad(self, team_id: int) -> list[dict[str, Any]]:
            assert team_id == 148
            return [
                {
                    "team": {"id": 148, "name": "Santa Cruz"},
                    "players": [
                        {"id": 10, "name": "Matheus Albino", "age": 31, "position": "Goalkeeper"},
                        {"id": 11, "name": "Anselmo Ramon", "age": 36, "position": "Attacker"},
                        {"id": 12, "name": "Reforço Série B", "age": 25, "position": "Midfielder"},
                    ],
                }
            ]

    report = run_check_squad(
        provider="api-football",
        team_id=148,
        season=2026,
        api_url="http://localhost:8080",
        api_football_client=_FakeApiFootballSquadClient(),  # type: ignore[arg-type]
    )
    out = capsys.readouterr().out
    assert len(report.added_in_api) == 1
    assert report.added_in_api[0].name == "Reforço Série B"
    assert len(report.missing_in_api) == 1
    assert report.missing_in_api[0].name == "Base Sub-20 Local"
    assert len(report.confirmed_in_both) == 2
    assert "Novidades na API (não estão no ScoutCoral)" in out
    assert "No ScoutCoral mas ausentes na API" in out
    assert "Confirmados em ambos" in out


def test_cli_check_squad_parser_defaults_and_sportmonks_team_id_validation() -> None:
    parser = build_parser()
    default_args = parser.parse_args(["check-squad"])
    assert default_args.provider == "api-football"
    assert default_args.team_id is None
    assert default_args.season == 2026
    assert default_args.api_url == "http://localhost:8080"
    assert default_args.database_url is None

    sm_args = parser.parse_args(["check-squad", "--provider", "sportmonks", "--team-id", "4321"])
    assert sm_args.provider == "sportmonks"
    assert sm_args.team_id == 4321

    # Missing --team-id with --provider sportmonks must fail fast with SystemExit(2)
    with pytest.raises(SystemExit) as exc_info:
        main(["check-squad", "--provider", "sportmonks"])
    assert exc_info.value.code == 2


def test_fetch_api_football_squad_entries_falls_back_to_season_players_when_squads_empty() -> None:
    class _EmptySquadClient:
        def fetch_squad(self, team_id: int) -> list[dict[str, Any]]:
            return []

        def fetch_players_by_team(self, team_id: int, season: int, page: int = 1) -> dict[str, Any]:
            assert team_id == 148
            assert season == 2026
            return {
                "paging": {"current": 1, "total": 1},
                "response": [
                    {
                        "player": {"id": 77, "name": "William Alves", "age": 34},
                        "statistics": [{"games": {"position": "Defender"}}],
                    }
                ],
            }

    entries = fetch_api_football_squad_entries(_EmptySquadClient(), team_id=148, season=2026)  # type: ignore[arg-type]
    assert len(entries) == 1
    assert entries[0].name == "William Alves"
    assert entries[0].position == "ZAG"
    assert entries[0].external_id == "apifb-player-77"
