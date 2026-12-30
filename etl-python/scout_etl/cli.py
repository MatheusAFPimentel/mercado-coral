from __future__ import annotations

import argparse
from datetime import date, timedelta
from pathlib import Path
from typing import Sequence

from scout_etl.api_football_client import ApiFootballClient
from scout_etl.api_football_ingestor import (
    InjuryRecord,
    TransferRecord,
    extract_medical_injuries,
    extract_recent_transfers,
    ingest_from_api_football,
)
from scout_etl.config import Settings
from scout_etl.db_loader import (
    export_injuries_sql,
    export_seed_sql,
    export_transfers_sql,
    upsert_injuries_postgres,
    upsert_postgres,
    upsert_transfers_postgres,
)
from scout_etl.demo_dataset import DemoDataset
from scout_etl.sportmonks_client import SportmonksClient
from scout_etl.squad_checker import (
    DEFAULT_API_FOOTBALL_SANTA_CRUZ_ID,
    SquadDiffReport,
    SquadPlayerEntry,
    compute_squad_diff,
    fetch_api_football_squad_entries,
    fetch_local_squad_from_api,
    fetch_local_squad_from_postgres,
    fetch_sportmonks_squad_entries,
    format_squad_diff_report,
    normalize_squad_name,
)


def parse_id_list(values: Sequence[str] | None) -> list[int]:
    """Parse repeatable or comma-separated integer IDs."""
    if not values:
        return []
    result: list[int] = []
    seen: set[int] = set()
    for raw in values:
        for token in raw.split(","):
            cleaned = token.strip()
            if not cleaned:
                continue
            parsed = int(cleaned)
            if parsed not in seen:
                seen.add(parsed)
                result.append(parsed)
    return result


def parse_league_specs(
    values: Sequence[str] | None,
    default_season: int,
) -> tuple[list[int], dict[int, int]]:
    """Parse league specs supporting both '129' and '129:2025' formats."""
    if not values:
        return [], {}
    league_ids: list[int] = []
    league_seasons: dict[int, int] = {}
    for raw in values:
        for token in raw.split(","):
            cleaned = token.strip()
            if not cleaned:
                continue
            if ":" in cleaned:
                lid_str, season_str = cleaned.split(":", 1)
                lid = int(lid_str.strip())
                season = int(season_str.strip())
            else:
                lid = int(cleaned)
                season = default_season
            if lid not in league_seasons:
                league_ids.append(lid)
            league_seasons[lid] = season
    return league_ids, league_seasons


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="scout-etl",
        description="ScoutCoral unified 1-command ETL CLI (API-Football v3 -> PostgreSQL / SQL seed).",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    # Subcommand: sync-market
    market = subparsers.add_parser(
        "sync-market",
        help="Sync real player stats from API-Football v3 leagues into PostgreSQL or an idempotent SQL migration.",
    )
    market.add_argument(
        "--league-id",
        action="append",
        default=None,
        help="API-Football league ID (repeatable or comma-separated, e.g. --league-id 129 --league-id 268).",
    )
    market.add_argument(
        "--lookup-country",
        type=str,
        default=None,
        help="Optional country name to resolve league ID dynamically via /leagues.",
    )
    market.add_argument(
        "--lookup-name",
        type=str,
        default=None,
        help="Optional competition name substring when using --lookup-country.",
    )
    market.add_argument("--season", type=int, default=2026, help="Season year (default: 2026).")
    market.add_argument(
        "--min-minutes",
        type=int,
        default=270,
        help="Minimum season minutes played to keep an athlete (default: 270).",
    )
    market.add_argument(
        "--tier",
        type=int,
        default=3,
        help="Competition tier_level (1-5, default: 3).",
    )
    market.add_argument(
        "--max-players",
        type=int,
        default=None,
        help="Optional cap of players per league (balanced across clubs by minutes & rating).",
    )
    market.add_argument(
        "--max-pages",
        type=int,
        default=15,
        help="Maximum /players pages fetched per league (default: 15).",
    )
    market.add_argument(
        "--current",
        action="store_true",
        default=False,
        help="Mark synced seasons as is_current=TRUE (default: FALSE for market expansions).",
    )
    market.add_argument(
        "--exclude-clubs",
        type=str,
        default="Santa Cruz",
        help="Comma-separated club name substrings to exclude (default: 'Santa Cruz').",
    )
    market.add_argument(
        "--export-sql",
        type=Path,
        default=None,
        help="Export idempotent H2/PostgreSQL SQL file instead of upserting directly into PostgreSQL.",
    )
    market.add_argument(
        "--database-url",
        type=str,
        default=None,
        help="PostgreSQL DSN for direct idempotent upsert (falls back to DATABASE_URL).",
    )

    # Subcommand: sync-transfers
    transfers = subparsers.add_parser(
        "sync-transfers",
        help="Sync recent player transfers (/transfers?team={id}, >= 90 days) into PostgreSQL or SQL.",
    )
    transfers.add_argument(
        "--team-id",
        action="append",
        default=None,
        help="API-Football team ID (repeatable or comma-separated).",
    )
    transfers.add_argument(
        "--from-db",
        action="store_true",
        help="Load apifb-club-* team IDs from PostgreSQL clubs table.",
    )
    transfers.add_argument(
        "--days",
        type=int,
        default=90,
        help="Lookback window in days for recent transfers (default: 90).",
    )
    transfers.add_argument(
        "--reference-date",
        type=str,
        default=None,
        help="Reference date in YYYY-MM-DD (default: today).",
    )
    transfers.add_argument(
        "--export-sql",
        type=Path,
        default=None,
        help="Export idempotent H2/PostgreSQL SQL file instead of upserting directly into PostgreSQL.",
    )
    transfers.add_argument(
        "--database-url",
        type=str,
        default=None,
        help="PostgreSQL DSN for direct idempotent upsert (falls back to DATABASE_URL).",
    )

    # Subcommand: sync-injuries
    injuries = subparsers.add_parser(
        "sync-injuries",
        help="Sync real medical injuries (/injuries?league={id}&season={year}) into PostgreSQL or SQL.",
    )
    injuries.add_argument(
        "--league-id",
        action="append",
        default=None,
        help="API-Football league ID (repeatable or comma-separated, default: 71,72).",
    )
    injuries.add_argument(
        "--season",
        action="append",
        default=None,
        help="Season year (repeatable or comma-separated, default: 2026,2025).",
    )
    injuries.add_argument(
        "--export-sql",
        type=Path,
        default=None,
        help="Export idempotent H2/PostgreSQL SQL file instead of updating PostgreSQL directly.",
    )
    injuries.add_argument(
        "--database-url",
        type=str,
        default=None,
        help="PostgreSQL DSN for direct idempotent update (falls back to DATABASE_URL).",
    )

    # Subcommand: discover-leagues
    discover = subparsers.add_parser(
        "discover-leagues",
        help="Discover real API-Football v3 league IDs and season coverage by country or search term.",
    )
    discover.add_argument("--country", type=str, default=None, help="Country name (e.g. Argentina, Uruguay, Paraguay, Brazil).")
    discover.add_argument("--search", type=str, default=None, help="Optional league name substring filter.")
    discover.add_argument("--season", type=int, default=None, help="Optional season year filter.")

    # Subcommand: check-squad (strictly read-only audit)
    check_squad = subparsers.add_parser(
        "check-squad",
        help="Read-only audit comparing ScoutCoral's focus squad against API-Football or Sportmonks.",
    )
    check_squad.add_argument(
        "--provider",
        choices=("api-football", "sportmonks"),
        default="api-football",
        help="External football data provider (default: api-football).",
    )
    check_squad.add_argument(
        "--team-id",
        type=int,
        default=None,
        help="Team ID in the chosen provider (default: 753 for api-football; required for sportmonks).",
    )
    check_squad.add_argument(
        "--season",
        type=int,
        default=2026,
        help="Season year used for API-Football fallback queries (default: 2026).",
    )
    check_squad.add_argument(
        "--api-url",
        type=str,
        default="http://localhost:8080",
        help="ScoutCoral backend base URL for /api/v1/clubs/focus and squad-analysis (default: http://localhost:8080).",
    )
    check_squad.add_argument(
        "--database-url",
        type=str,
        default=None,
        help="Optional PostgreSQL DSN; when provided, reads focus club squad directly from PostgreSQL (read-only).",
    )

    return parser


def run_sync_market(
    client: ApiFootballClient,
    league_ids: list[int],
    season_year: int,
    min_minutes: int,
    tier_level: int,
    max_players: int | None,
    max_pages: int,
    is_current: bool,
    exclude_clubs: tuple[str, ...],
    export_sql: Path | None,
    database_url: str,
    league_seasons: dict[int, int] | None = None,
) -> DemoDataset:
    dataset = ingest_from_api_football(
        client=client,
        league_ids=league_ids,
        season_year=season_year,
        max_pages=max_pages,
        min_minutes=min_minutes,
        exclude_club_names=exclude_clubs,
        tier_level=tier_level,
        is_current=is_current,
        max_players_per_league=max_players,
        league_seasons=league_seasons,
    )
    if export_sql is not None:
        export_seed_sql(
            dataset,
            export_sql,
            header_comment=(
                f"-- Auto-generated by etl-python (scout_etl.cli sync-market | "
                f"leagues={','.join(str(i) for i in league_ids)} season={season_year} min_minutes={min_minutes})"
            ),
        )
        print(
            f"[sync-market] Exported {len(dataset.players)} players across "
            f"{len(dataset.clubs)} clubs and {len(dataset.competitions)} competitions -> {export_sql}"
        )
    else:
        upsert_postgres(database_url, dataset)
        print(
            f"[sync-market] Upserted {len(dataset.players)} players, "
            f"{len(dataset.stints)} stints and {len(dataset.summaries)} summaries into PostgreSQL."
        )
    return dataset


def run_sync_transfers(
    client: ApiFootballClient,
    team_ids: list[int],
    days: int,
    reference_date: date,
    export_sql: Path | None,
    database_url: str,
) -> list[TransferRecord]:
    cutoff = reference_date - timedelta(days=max(1, days))
    raw_entries: list[dict] = []
    for team_id in team_ids:
        raw_entries.extend(client.fetch_transfers_by_team(team_id))

    records = extract_recent_transfers(raw_entries, cutoff_date=cutoff)
    if export_sql is not None:
        export_transfers_sql(
            records,
            export_sql,
            header_comment=(
                f"-- Auto-generated by etl-python (scout_etl.cli sync-transfers | "
                f"teams={len(team_ids)} cutoff={cutoff.isoformat()})"
            ),
        )
        print(f"[sync-transfers] Exported {len(records)} recent transfers (>= {cutoff.isoformat()}) -> {export_sql}")
    else:
        updated = upsert_transfers_postgres(database_url, records)
        print(
            f"[sync-transfers] Synced {len(records)} recent transfers (>= {cutoff.isoformat()}); "
            f"updated {updated} stint rows in PostgreSQL."
        )
    return records


def run_sync_injuries(
    client: ApiFootballClient,
    league_ids: list[int],
    seasons: list[int],
    export_sql: Path | None,
    database_url: str,
    allowed_external_ids: set[str] | None = None,
) -> list[InjuryRecord]:
    raw_entries: list[dict] = []
    for league_id in league_ids:
        for season in seasons:
            raw_entries.extend(client.fetch_injuries(league_id=league_id, season=season))

    records = extract_medical_injuries(raw_entries)
    if export_sql is not None:
        written = export_injuries_sql(
            records,
            export_sql,
            header_comment=(
                f"-- Auto-generated by etl-python (scout_etl.cli sync-injuries | "
                f"leagues={','.join(str(i) for i in league_ids)} "
                f"seasons={','.join(str(s) for s in seasons)})"
            ),
            allowed_external_ids=allowed_external_ids,
        )
        print(
            f"[sync-injuries] Exported {written} medical injury profiles "
            f"(from {len(records)} total players with real medical injuries) -> {export_sql}"
        )
    else:
        updated = upsert_injuries_postgres(database_url, records)
        print(
            f"[sync-injuries] Synced {len(records)} medical injury profiles; "
            f"updated {updated} player rows in PostgreSQL."
        )
    return records


def run_discover_leagues(
    client: ApiFootballClient,
    country: str | None,
    search: str | None,
    season: int | None,
) -> list[dict]:
    # API-Football does not allow combining 'country' and 'search' in /leagues
    api_search = None if country else search
    leagues = client.list_leagues(country=country, search=api_search, season=season)
    if country and search:
        needle = search.strip().lower()
        leagues = [
            entry
            for entry in leagues
            if needle in str((entry.get("league") or {}).get("name") or "").lower()
        ]
    for entry in leagues:
        league = entry.get("league") or {}
        country_info = entry.get("country") or {}
        seasons = entry.get("seasons") or []
        latest = seasons[-1] if seasons else {}
        cov = (latest.get("coverage") or {})
        print(
            f"[{league.get('id')}] {league.get('name')} ({country_info.get('name')}, type={league.get('type')}) | "
            f"latest={latest.get('year')} | players={cov.get('players')} | current={latest.get('current')}"
        )
    return leagues


def run_check_squad(
    *,
    provider: str,
    team_id: int,
    season: int = 2026,
    api_url: str = "http://localhost:8080",
    database_url: str | None = None,
    api_football_client: ApiFootballClient | None = None,
    sportmonks_client: SportmonksClient | None = None,
) -> SquadDiffReport:
    """
    Execute a strictly read-only comparison between ScoutCoral's focus squad
    and the selected external provider, printing the formatted audit report.
    """
    if database_url:
        club_name, local_players = fetch_local_squad_from_postgres(database_url)
        local_source_label = "PostgreSQL (read-only)"
    else:
        club_name, local_players = fetch_local_squad_from_api(api_url)
        local_source_label = f"ScoutCoral API ({api_url})"

    if provider == "api-football":
        if api_football_client is None:
            raise ValueError("api_football_client is required when provider='api-football'.")
        external_players = fetch_api_football_squad_entries(
            api_football_client,
            team_id=team_id,
            season=season,
        )
    elif provider == "sportmonks":
        if sportmonks_client is None:
            raise ValueError("sportmonks_client is required when provider='sportmonks'.")
        external_players = fetch_sportmonks_squad_entries(
            sportmonks_client,
            team_id=team_id,
        )
    else:
        raise ValueError(f"Unsupported provider: {provider}")

    report = compute_squad_diff(
        local_players=local_players,
        external_players=external_players,
        club_name=club_name,
        local_source_label=local_source_label,
        provider=provider,
        team_id=team_id,
    )
    print(format_squad_diff_report(report))
    return report


def main(argv: Sequence[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    settings = Settings.from_env()

    if args.command == "check-squad":
        if args.provider == "sportmonks":
            if args.team_id is None:
                parser.error("--team-id is required when --provider sportmonks is selected.")
            resolved_team_id = int(args.team_id)
            if resolved_team_id <= 0:
                parser.error("--team-id must be a positive integer.")
            with SportmonksClient(settings.sportmonks_api_token, settings.sportmonks_base_url) as sm_client:
                run_check_squad(
                    provider="sportmonks",
                    team_id=resolved_team_id,
                    season=args.season,
                    api_url=args.api_url,
                    database_url=args.database_url,
                    sportmonks_client=sm_client,
                )
        else:
            resolved_team_id = (
                int(args.team_id)
                if args.team_id is not None
                else DEFAULT_API_FOOTBALL_SANTA_CRUZ_ID
            )
            if resolved_team_id <= 0:
                parser.error("--team-id must be a positive integer.")
            apifb_client = ApiFootballClient(settings.api_football_key, settings.api_football_base_url)
            try:
                run_check_squad(
                    provider="api-football",
                    team_id=resolved_team_id,
                    season=args.season,
                    api_url=args.api_url,
                    database_url=args.database_url,
                    api_football_client=apifb_client,
                )
            finally:
                apifb_client.close()
        return 0

    client = ApiFootballClient(settings.api_football_key, settings.api_football_base_url)
    try:
        if args.command == "sync-market":
            league_ids, league_seasons = parse_league_specs(args.league_id, args.season)
            if args.lookup_country and args.lookup_name:
                # API-Football forbids combining country/season with search in /leagues.
                found = client.list_leagues(country=args.lookup_country)
                candidates: list[tuple[bool, int, str]] = []
                for entry in found:
                    league_obj = entry.get("league") or {}
                    lid = league_obj.get("id")
                    lname = str(league_obj.get("name") or "")
                    if not (lid and args.lookup_name.lower() in lname.lower()):
                        continue
                    seasons_meta = entry.get("seasons") or []
                    has_players = any(
                        int(s.get("year") or 0) == args.season
                        and bool((s.get("coverage") or {}).get("players"))
                        for s in seasons_meta
                    )
                    candidates.append((has_players, int(lid), lname))
                candidates.sort(key=lambda item: not item[0])
                if candidates:
                    _, lid_int, lname = candidates[0]
                    if lid_int not in league_seasons:
                        league_ids.append(lid_int)
                    league_seasons[lid_int] = args.season
                    print(f"[sync-market] Resolved '{lname}' ({args.lookup_country}) -> league_id={lid_int}")
            if not league_ids:
                parser.error("At least one valid --league-id or matching --lookup-country/--lookup-name is required.")
            exclude_clubs = tuple(t.strip() for t in args.exclude_clubs.split(",") if t.strip())
            run_sync_market(
                client=client,
                league_ids=league_ids,
                season_year=args.season,
                min_minutes=args.min_minutes,
                tier_level=args.tier,
                max_players=args.max_players,
                max_pages=args.max_pages,
                is_current=args.current,
                exclude_clubs=exclude_clubs,
                export_sql=args.export_sql,
                database_url=args.database_url or settings.database_url,
                league_seasons=league_seasons,
            )
        elif args.command == "sync-transfers":
            team_ids = parse_id_list(args.team_id)
            db_dsn = args.database_url or settings.database_url
            if args.from_db and not team_ids:
                import psycopg
                with psycopg.connect(db_dsn) as conn:
                    with conn.cursor() as cur:
                        cur.execute(
                            "SELECT external_id FROM clubs WHERE external_id LIKE 'apifb-club-%' ORDER BY id LIMIT 45"
                        )
                        for (ext_id,) in cur.fetchall():
                            try:
                                team_ids.append(int(str(ext_id).replace("apifb-club-", "")))
                            except ValueError:
                                continue
            if not team_ids:
                parser.error("At least one valid --team-id or --from-db is required.")
            ref_date = date.fromisoformat(args.reference_date) if args.reference_date else date.today()
            run_sync_transfers(
                client=client,
                team_ids=team_ids,
                days=args.days,
                reference_date=ref_date,
                export_sql=args.export_sql,
                database_url=db_dsn,
            )
        elif args.command == "sync-injuries":
            league_ids = parse_id_list(args.league_id) if args.league_id else [71, 72]
            seasons = parse_id_list(args.season) if args.season else [2026, 2025]
            run_sync_injuries(
                client=client,
                league_ids=league_ids,
                seasons=seasons,
                export_sql=args.export_sql,
                database_url=args.database_url or settings.database_url,
            )
        elif args.command == "discover-leagues":
            run_discover_leagues(
                client=client,
                country=args.country,
                search=args.search,
                season=args.season,
            )
    finally:
        client.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
