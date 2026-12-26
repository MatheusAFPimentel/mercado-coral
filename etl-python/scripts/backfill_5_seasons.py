"""
Backfill 5-season career history (2022-2026) from API-Football v3 into
V25__backfill_5y_career_history_and_fix_ratings.sql (ANSI SQL, H2 + Postgres compatible).
Also fixes anomalous 2026 avg_rating values on Santa Cruz squad using minute-weighted averages.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import glob
import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

SEASONS = [2022, 2023, 2024, 2025, 2026]
EXCLUDED_LEAGUE_KEYWORDS = ("u17", "u19", "u20", "u21", "u23", "friendly", "friendlies", "amistoso")


def load_api_key(root: Path) -> str:
    env_path = root / ".env"
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    key = os.environ.get("API_FOOTBALL_KEY", "").strip()
    if not key:
        raise RuntimeError("API_FOOTBALL_KEY not found in .env or environment")
    return key


def collect_players(migration_dir: Path) -> tuple[dict[str, int], dict[str, int]]:
    sta_players: dict[str, int] = {}
    radar_players: dict[str, int] = {}

    for sql_file in sorted(migration_dir.glob("V*.sql")):
        txt = sql_file.read_text(encoding="utf-8", errors="ignore")
        # Santa Cruz players with photo URL containing API-Football player ID
        for m in re.finditer(
            r"media\.api-sports\.io/football/players/(\d+)\.png[^;]*?WHERE\s+external_id\s*=\s*'(sta-2027-[^']+)'",
            txt,
            flags=re.IGNORECASE | re.DOTALL,
        ):
            sta_players[m.group(2)] = int(m.group(1))

        for m in re.finditer(
            r"'(sta-2027-[^']+)'[^;]*?media\.api-sports\.io/football/players/(\d+)\.png",
            txt,
            flags=re.IGNORECASE | re.DOTALL,
        ):
            sta_players[m.group(1)] = int(m.group(2))

        for m in re.finditer(r"'(apifb-player-(\d+))'", txt):
            radar_players[m.group(1)] = int(m.group(2))

    # Remove any market duplicate IDs that belong to Santa Cruz players
    sta_ids = set(sta_players.values())
    radar_players = {k: v for k, v in radar_players.items() if v not in sta_ids}
    return sta_players, radar_players


def fetch_season(api_key: str, api_pid: int, season: int) -> dict[str, Any] | None:
    url = f"https://v3.football.api-sports.io/players?id={api_pid}&season={season}"
    req = urllib.request.Request(url, headers={"x-apisports-key": api_key})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
            items = payload.get("response") or []
            if not items:
                return None
            stats = items[0].get("statistics") or []
            return aggregate_season_stats(season, stats)
        except urllib.error.HTTPError as exc:
            if exc.code == 429:
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < 2:
                time.sleep(0.5)
                continue
            return None
    return None


def aggregate_season_stats(season: int, stats: list[dict[str, Any]]) -> dict[str, Any] | None:
    total_matches = 0
    total_minutes = 0
    total_goals = 0
    total_assists = 0
    weighted_rating_sum = 0.0
    rating_minutes = 0
    primary_club: str | None = None
    primary_comp: str | None = None
    max_comp_minutes = -1

    for st in stats:
        league = st.get("league") or {}
        league_name = str(league.get("name") or "").strip()
        if not league_name or any(kw in league_name.lower() for kw in EXCLUDED_LEAGUE_KEYWORDS):
            continue

        games = st.get("games") or {}
        mins = int(games.get("minutes") or 0)
        apps = int(games.get("appearences") or 0)
        if apps <= 0 and mins <= 0:
            continue

        goals_raw = st.get("goals") or {}
        goals = int(goals_raw.get("total") or 0)
        assists = int(goals_raw.get("assists") or 0)

        rating_str = games.get("rating")
        if rating_str is not None:
            try:
                r = float(rating_str)
                if 5.0 <= r <= 10.0 and mins > 0:
                    weighted_rating_sum += r * mins
                    rating_minutes += mins
            except (ValueError, TypeError):
                pass

        total_matches += apps
        total_minutes += mins
        total_goals += goals
        total_assists += assists

        if mins > max_comp_minutes:
            max_comp_minutes = mins
            primary_comp = league_name
            team = st.get("team") or {}
            primary_club = str(team.get("name") or "").strip() or None

    if total_matches <= 0 and total_minutes <= 0:
        return None

    avg_rating = round(weighted_rating_sum / rating_minutes, 2) if rating_minutes > 0 else None
    return {
        "season_year": season,
        "club_name": primary_club,
        "competition_name": primary_comp,
        "matches_played": total_matches,
        "total_minutes": total_minutes,
        "goals": total_goals,
        "assists": total_assists,
        "avg_rating": avg_rating,
    }


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--radar-offset", type=int, default=0, help="Radar offset to start from")
    parser.add_argument("--radar-limit", type=int, default=200, help="Max radar players to backfill")
    parser.add_argument("--workers", type=int, default=8, help="Concurrent HTTP workers")
    parser.add_argument("--skip-sta", action="store_true", help="Skip Santa Cruz squad players")
    parser.add_argument(
        "--output-migration",
        type=str,
        default="V25__backfill_5y_career_history_and_fix_ratings.sql",
        help="Output migration filename",
    )
    args = parser.parse_args()

    root = Path(__file__).resolve().parents[2]
    api_key = load_api_key(root)
    migration_dir = root / "backend-java" / "src" / "main" / "resources" / "db" / "migration"
    sta_players, radar_players = collect_players(migration_dir)

    selected_radar = list(radar_players.items())[args.radar_offset : args.radar_offset + args.radar_limit]
    targets: list[tuple[str, int, bool]] = (
        [] if args.skip_sta else [(ext, pid, True) for ext, pid in sorted(sta_players.items())]
    ) + [(ext, pid, False) for ext, pid in selected_radar]

    print(f"Santa Cruz players: {len(sta_players)}, Radar players selected: {len(selected_radar)}")
    tasks: list[tuple[str, int, bool, int]] = [
        (ext, pid, is_sta, yr) for (ext, pid, is_sta) in targets for yr in SEASONS
    ]
    print(f"Fetching {len(tasks)} player-seasons with {args.workers} workers...")

    results: list[tuple[str, bool, dict[str, Any]]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        future_map = {
            pool.submit(fetch_season, api_key, pid, yr): (ext, is_sta, yr)
            for (ext, pid, is_sta, yr) in tasks
        }
        done_count = 0
        for fut in concurrent.futures.as_completed(future_map):
            ext, is_sta, _yr = future_map[fut]
            done_count += 1
            if done_count % 200 == 0:
                print(f"  Progress: {done_count}/{len(tasks)}")
            agg = fut.result()
            if agg is not None:
                results.append((ext, is_sta, agg))

    results.sort(key=lambda x: (x[0], -x[2]["season_year"]))

    out_path = migration_dir / args.output_migration
    lines = [
        "-- Backfill 5-season career history (2022-2026) from API-Football v3",
        "-- and fix minute-weighted 2026 avg_rating on Santa Cruz FC squad.",
        "-- 100% compatible with PostgreSQL 16 and H2 (PostgreSQL mode).",
        "",
    ]

    for ext, is_sta, agg in results:
        rating_sql = f"{agg['avg_rating']:.2f}" if agg["avg_rating"] is not None else "NULL"
        lines.append(
            "INSERT INTO player_career_seasons "
            "(player_id, season_year, club_name, competition_name, matches_played, total_minutes, goals, assists, avg_rating, data_source) "
            f"SELECT p.id, {agg['season_year']}, {sql_str(agg['club_name'])}, {sql_str(agg['competition_name'])}, "
            f"{agg['matches_played']}, {agg['total_minutes']}, {agg['goals']}, {agg['assists']}, {rating_sql}, 'API-Football v3' "
            f"FROM players p WHERE p.external_id = {sql_str(ext)} "
            "AND NOT EXISTS (SELECT 1 FROM player_career_seasons pcs WHERE pcs.player_id = p.id AND pcs.season_year = "
            f"{agg['season_year']});"
        )
        if is_sta and agg["season_year"] == 2026 and agg["avg_rating"] is not None:
            lines.append(
                f"UPDATE player_season_summaries SET avg_rating = {rating_sql} "
                f"WHERE player_id IN (SELECT id FROM players WHERE external_id = {sql_str(ext)}) "
                "AND club_id IN (SELECT id FROM clubs WHERE external_id = 'club-sta') "
                "AND (avg_rating IS NULL OR avg_rating < 5.50);"
            )

    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Wrote {len(results)} career-season rows to {out_path}")


if __name__ == "__main__":
    main()
