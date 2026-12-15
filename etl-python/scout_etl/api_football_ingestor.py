from __future__ import annotations

import re
from typing import Any

from scout_etl.api_football_client import ApiFootballClient
from scout_etl.demo_dataset import DemoDataset
from scout_etl.models import (
    Club,
    Competition,
    Player,
    PlayerSeasonSummary,
    PlayerStint,
    Season,
)
from scout_etl.normalizer import (
    compute_consistency_score,
    compute_per_90,
    normalize_position,
)

API_FOOTBALL_SOURCE = "API-Football v3"
OFFICIAL_CONFIDENCE = "OFFICIAL"

_LEAGUE_TIER_MAP: dict[int, int] = {
    71: 1,  # Brasileirão Série A
    72: 2,  # Brasileirão Série B
    75: 3,  # Brasileirão Série C
    76: 4,  # Brasileirão Série D
}


def parse_height_cm(raw_height: str | None) -> int | None:
    """Parse API-Football height strings such as '185 cm' into an integer in centimeters."""
    if not raw_height:
        return None
    match = re.search(r"(\d{3})", str(raw_height))
    if not match:
        return None
    val = int(match.group(1))
    return val if 140 <= val <= 230 else None


def _build_short_name(club_name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]", "", club_name).upper()
    return (cleaned[:3] or "CLB").ljust(3, "X")


def _safe_int(value: Any, default: int = 0) -> int:
    if value is None:
        return default
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def normalize_api_football_payloads(
    payloads: list[dict[str, Any]],
    league_id: int,
    season_year: int,
    min_minutes: int = 0,
    exclude_club_names: tuple[str, ...] = (),
) -> DemoDataset:
    """
    Transform raw API-Football v3 /players payloads into normalized ScoutCoral records.
    Strictly preserves provenance (OFFICIAL / API-Football v3) and never invents salary or contract dates.
    """
    comp_ext_id = f"apifb-league-{league_id}"
    season_ext_id = f"apifb-season-{league_id}-{season_year}"
    source_note = f"Estatísticas oficiais da temporada {season_year} (API-Football v3)"
    excluded_tokens = tuple(t.strip().lower() for t in exclude_club_names if t.strip())

    competitions_by_id: dict[str, Competition] = {}
    clubs_by_id: dict[str, Club] = {}
    players_by_id: dict[str, Player] = {}
    stints_by_key: dict[tuple[str, str, str], PlayerStint] = {}
    summaries_by_key: dict[tuple[str, str, str], PlayerSeasonSummary] = {}

    raw_entries: list[dict[str, Any]] = []
    for payload in payloads:
        raw_entries.extend(payload.get("response") or [])

    # Estimate max appearances per team in this league/season for realistic minutes_pct
    max_appearances_by_team: dict[str, int] = {}
    for entry in raw_entries:
        for stat in entry.get("statistics") or []:
            team = stat.get("team") or {}
            team_id = team.get("id")
            if team_id is None:
                continue
            club_ext = f"apifb-club-{team_id}"
            apps = _safe_int((stat.get("games") or {}).get("appearences"), 0)
            if apps > max_appearances_by_team.get(club_ext, 0):
                max_appearances_by_team[club_ext] = apps

    for entry in raw_entries:
        player_raw = entry.get("player") or {}
        stats_list = entry.get("statistics") or []
        if not player_raw.get("id") or not stats_list:
            continue

        # Select primary stat block matching the requested league with highest minutes (or first available)
        league_stats = [
            s for s in stats_list if (s.get("league") or {}).get("id") == league_id
        ]
        if league_stats:
            selected_stat = max(
                league_stats,
                key=lambda s: _safe_int((s.get("games") or {}).get("minutes"), 0),
            )
        else:
            selected_stat = stats_list[0]
        league_raw = selected_stat.get("league") or {}
        team_raw = selected_stat.get("team") or {}
        games_raw = selected_stat.get("games") or {}
        goals_raw = selected_stat.get("goals") or {}
        cards_raw = selected_stat.get("cards") or {}

        team_id = team_raw.get("id")
        if team_id is None:
            continue
        team_name = str(team_raw.get("name") or f"Club {team_id}").strip()
        if excluded_tokens and any(tok in team_name.lower() for tok in excluded_tokens):
            continue

        total_minutes = _safe_int(games_raw.get("minutes"), 0)
        if total_minutes < min_minutes:
            continue

        if comp_ext_id not in competitions_by_id:
            competitions_by_id[comp_ext_id] = Competition(
                external_id=comp_ext_id,
                name=str(league_raw.get("name") or f"League {league_id}"),
                country=str(league_raw.get("country") or "Brasil"),
                tier_level=_LEAGUE_TIER_MAP.get(league_id, 3),
            )

        club_ext_id = f"apifb-club-{team_id}"
        if club_ext_id not in clubs_by_id:
            clubs_by_id[club_ext_id] = Club(
                external_id=club_ext_id,
                name=team_name,
                short_name=_build_short_name(team_name),
                state="BR",
                budget_tier=2,
                crest_url=team_raw.get("logo"),
            )

        player_ext_id = f"apifb-player-{player_raw['id']}"
        birth_date = (player_raw.get("birth") or {}).get("date")
        if birth_date is not None and not re.match(r"^\d{4}-\d{2}-\d{2}$", str(birth_date)):
            birth_date = None

        position_code = normalize_position(games_raw.get("position"))
        players_by_id[player_ext_id] = Player(
            external_id=player_ext_id,
            name=str(player_raw.get("name") or f"Player {player_raw['id']}").strip(),
            birth_date=birth_date,
            nationality=str(player_raw.get("nationality") or "Brasil"),
            primary_position=position_code,
            secondary_position=None,
            preferred_foot=None,
            height_cm=parse_height_cm(player_raw.get("height")),
            photo_url=player_raw.get("photo"),
            data_confidence=OFFICIAL_CONFIDENCE,
            data_source=API_FOOTBALL_SOURCE,
            source_note=source_note,
        )

        stint_key = (player_ext_id, club_ext_id, season_ext_id)
        stints_by_key[stint_key] = PlayerStint(
            player_external_id=player_ext_id,
            club_external_id=club_ext_id,
            season_external_id=season_ext_id,
            shirt_number=games_raw.get("number"),
            contract_until=None,
            availability_status="ACTIVE",
            salary_tier_estimate=None,
            data_confidence=OFFICIAL_CONFIDENCE,
            data_source=API_FOOTBALL_SOURCE,
            source_note=source_note,
        )

        matches_played = _safe_int(games_raw.get("appearences"), 0)
        matches_started = _safe_int(games_raw.get("lineups"), 0)
        total_minutes = _safe_int(games_raw.get("minutes"), 0)
        goals = _safe_int(goals_raw.get("total"), 0)
        assists = _safe_int(goals_raw.get("assists"), 0)
        yellow_cards = _safe_int(cards_raw.get("yellow"), 0)
        red_cards = _safe_int(cards_raw.get("red"), 0)

        team_matches = max(max_appearances_by_team.get(club_ext_id, 0), matches_played, 1)
        possible_minutes = team_matches * 90
        minutes_pct = round(min(100.0, (total_minutes / possible_minutes) * 100.0), 2) if possible_minutes > 0 else 0.0
        starter_ratio = (matches_started / matches_played) if matches_played > 0 else 0.0
        goals_per_90 = compute_per_90(goals, total_minutes)
        assists_per_90 = compute_per_90(assists, total_minutes)
        cards_per_90 = compute_per_90(yellow_cards + red_cards, total_minutes)
        consistency_score = compute_consistency_score(minutes_pct, starter_ratio, cards_per_90)

        summaries_by_key[stint_key] = PlayerSeasonSummary(
            player_external_id=player_ext_id,
            club_external_id=club_ext_id,
            season_external_id=season_ext_id,
            matches_played=matches_played,
            matches_started=matches_started,
            total_minutes=total_minutes,
            minutes_pct=minutes_pct,
            goals=goals,
            assists=assists,
            goals_per_90=goals_per_90,
            assists_per_90=assists_per_90,
            cards_per_90=cards_per_90,
            consistency_score=consistency_score,
            data_confidence=OFFICIAL_CONFIDENCE,
            data_source=API_FOOTBALL_SOURCE,
            source_note=source_note,
        )

    if comp_ext_id not in competitions_by_id:
        competitions_by_id[comp_ext_id] = Competition(
            external_id=comp_ext_id,
            name=f"League {league_id}",
            country="Brasil",
            tier_level=_LEAGUE_TIER_MAP.get(league_id, 3),
        )

    seasons = [
        Season(
            external_id=season_ext_id,
            competition_external_id=comp_ext_id,
            season_year=season_year,
            is_current=True,
        )
    ]

    return DemoDataset(
        competitions=list(competitions_by_id.values()),
        seasons=seasons,
        clubs=list(clubs_by_id.values()),
        players=list(players_by_id.values()),
        stints=list(stints_by_key.values()),
        summaries=list(summaries_by_key.values()),
        club_needs=[],
    )


def ingest_from_api_football(
    client: ApiFootballClient,
    league_ids: list[int],
    season_year: int,
    max_pages: int = 5,
    team_id: int | None = None,
    league_max_pages: dict[int, int] | None = None,
    min_minutes: int = 0,
    exclude_club_names: tuple[str, ...] = (),
) -> DemoDataset:
    """
    Fetch paginated player data from API-Football v3 across the configured leagues,
    respecting max_pages to stay within free-tier daily quotas.
    """
    competitions: dict[str, Competition] = {}
    seasons: dict[str, Season] = {}
    clubs: dict[str, Club] = {}
    players: dict[str, Player] = {}
    stints: dict[tuple[str, str, str], PlayerStint] = {}
    summaries: dict[tuple[str, str, str], PlayerSeasonSummary] = {}

    for league_id in league_ids:
        target_pages = (
            league_max_pages.get(league_id, max_pages)
            if league_max_pages is not None
            else max_pages
        )
        safe_max_pages = max(1, target_pages)
        payloads: list[dict[str, Any]] = []
        for page in range(1, safe_max_pages + 1):
            payload = client.fetch_players_by_league(
                league_id=league_id,
                season=season_year,
                page=page,
                team_id=team_id,
            )
            payloads.append(payload)
            paging = payload.get("paging") or {}
            total_pages = _safe_int(paging.get("total"), 1)
            if page >= total_pages:
                break

        league_dataset = normalize_api_football_payloads(
            payloads,
            league_id,
            season_year,
            min_minutes=min_minutes,
            exclude_club_names=exclude_club_names,
        )
        for c in league_dataset.competitions:
            competitions[c.external_id] = c
        for s in league_dataset.seasons:
            seasons[s.external_id] = s
        for cl in league_dataset.clubs:
            clubs[cl.external_id] = cl
        for p in league_dataset.players:
            players[p.external_id] = p
        for st in league_dataset.stints:
            stints[(st.player_external_id, st.club_external_id, st.season_external_id)] = st
        for sm in league_dataset.summaries:
            summaries[(sm.player_external_id, sm.club_external_id, sm.season_external_id)] = sm

    return DemoDataset(
        competitions=list(competitions.values()),
        seasons=list(seasons.values()),
        clubs=list(clubs.values()),
        players=list(players.values()),
        stints=list(stints.values()),
        summaries=list(summaries.values()),
        club_needs=[],
    )
