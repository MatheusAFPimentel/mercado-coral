from __future__ import annotations

import argparse
from pathlib import Path

from scout_etl.api_football_client import ApiFootballClient
from scout_etl.api_football_ingestor import ingest_from_api_football
from scout_etl.config import Settings
from scout_etl.db_loader import export_seed_sql, upsert_postgres
from scout_etl.demo_dataset import build_santa_cruz_2027_dataset


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="ScoutCoral ETL Runner")
    parser.add_argument(
        "--source",
        choices=["demo", "api-football"],
        default="demo",
        help="Data source to ingest.",
    )
    parser.add_argument(
        "--target",
        choices=["sql-seed", "postgres"],
        default="sql-seed",
        help="Destination for normalized records.",
    )
    parser.add_argument(
        "--export-sql",
        type=Path,
        default=Path("../backend-java/src/main/resources/db/migration/V2__seed_santa_cruz_mvp.sql"),
        help="Output path when --target sql-seed is used.",
    )
    parser.add_argument(
        "--league-ids",
        type=str,
        default="72",
        help="Comma-separated API-Football league IDs (e.g., 72 for Brasileirão Série B).",
    )
    parser.add_argument(
        "--season",
        type=int,
        default=2026,
        help="Season year to query in API-Football.",
    )
    parser.add_argument(
        "--max-pages",
        type=int,
        default=5,
        help="Maximum pages per league to protect free-tier API-Football daily quota.",
    )
    parser.add_argument(
        "--team-id",
        type=int,
        default=None,
        help="Optional API-Football team ID filter (e.g., Santa Cruz FC).",
    )
    parser.add_argument(
        "--check-coverage",
        action="store_true",
        help="Query API-Football /leagues?country=Brazil to verify Pernambucano & Série B coverage.",
    )
    return parser.parse_args()


def _parse_league_ids(raw: str) -> list[int]:
    ids: list[int] = []
    for token in raw.split(","):
        cleaned = token.strip()
        if cleaned:
            ids.append(int(cleaned))
    if not ids:
        raise ValueError("At least one league ID must be provided via --league-ids.")
    return ids


def run_coverage_check(settings: Settings) -> None:
    client = ApiFootballClient(settings.api_football_key, settings.api_football_base_url)
    try:
        leagues = client.list_brazil_leagues()
        interesting = [
            l for l in leagues
            if any(
                k in l.get("league", {}).get("name", "").lower()
                for k in ("pernambucano", "serie b", "série b", "serie c", "série c")
            )
        ]
        for entry in interesting:
            league = entry.get("league", {})
            seasons = entry.get("seasons", [])
            latest = seasons[-1] if seasons else {}
            print(
                f"[{league.get('id')}] {league.get('name')} | "
                f"latest={latest.get('year')} | coverage={latest.get('coverage')}"
            )
    finally:
        client.close()


def main() -> None:
    args = parse_args()
    settings = Settings.from_env()

    if args.check_coverage:
        run_coverage_check(settings)
        return

    if args.source == "api-football":
        league_ids = _parse_league_ids(args.league_ids)
        client = ApiFootballClient(settings.api_football_key, settings.api_football_base_url)
        try:
            dataset = ingest_from_api_football(
                client=client,
                league_ids=league_ids,
                season_year=args.season,
                max_pages=args.max_pages,
                team_id=args.team_id,
            )
        finally:
            client.close()
    else:
        dataset = build_santa_cruz_2027_dataset()

    if args.target == "sql-seed":
        export_seed_sql(dataset, args.export_sql)
        print(
            f"Exported {len(dataset.players)} players across {len(dataset.clubs)} clubs "
            f"to {args.export_sql}"
        )
    else:
        upsert_postgres(settings.database_url, dataset)
        print(
            f"Upserted {len(dataset.players)} players and {len(dataset.summaries)} official summaries into PostgreSQL."
        )


if __name__ == "__main__":
    main()
