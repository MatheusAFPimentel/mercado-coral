from __future__ import annotations

from collections import defaultdict

from scout_etl.models import PlayerMatchStat, PlayerSeasonSummary

POSITION_MAP: dict[str, str] = {
    "g": "GOL",
    "gk": "GOL",
    "goalkeeper": "GOL",
    "goleiro": "GOL",
    "cb": "ZAG",
    "centre-back": "ZAG",
    "center back": "ZAG",
    "zagueiro": "ZAG",
    "zag": "ZAG",
    "d": "ZAG",
    "defender": "ZAG",
    "defensor": "ZAG",
    "lb": "LAT",
    "rb": "LAT",
    "lwb": "LAT",
    "rwb": "LAT",
    "full-back": "LAT",
    "left-back": "LAT",
    "right-back": "LAT",
    "lateral": "LAT",
    "lat": "LAT",
    "dm": "VOL",
    "cdm": "VOL",
    "defensive midfielder": "VOL",
    "volante": "VOL",
    "vol": "VOL",
    "m": "MEI",
    "cm": "MEI",
    "am": "MEI",
    "cam": "MEI",
    "midfielder": "MEI",
    "meia": "MEI",
    "meio-campista": "MEI",
    "mei": "MEI",
    "lw": "PON",
    "rw": "PON",
    "lm": "PON",
    "rm": "PON",
    "winger": "PON",
    "ponta": "PON",
    "pon": "PON",
    "f": "ATA",
    "fw": "ATA",
    "st": "ATA",
    "cf": "ATA",
    "attacker": "ATA",
    "forward": "ATA",
    "striker": "ATA",
    "atacante": "ATA",
    "ata": "ATA",
}


def normalize_position(raw_position: str | None) -> str:
    """Normalize heterogeneous football position labels into ScoutCoral's 7 tactical codes."""
    if not raw_position:
        return "MEI"
    cleaned = raw_position.strip().lower()
    if cleaned in POSITION_MAP:
        return POSITION_MAP[cleaned]
    for token, code in POSITION_MAP.items():
        if len(token) > 2 and token in cleaned:
            return code
    return "MEI"


def compute_per_90(total_value: int, total_minutes: int) -> float:
    """Return rate per 90 minutes, guarding against division by zero."""
    if total_minutes <= 0:
        return 0.0
    return round((total_value / total_minutes) * 90.0, 2)


def compute_consistency_score(
    minutes_pct: float,
    starter_ratio: float,
    cards_per_90: float,
) -> float:
    """Compute a 0-100 reliability score emphasizing playing time and discipline."""
    clamped_minutes = max(0.0, min(100.0, minutes_pct))
    clamped_starter = max(0.0, min(1.0, starter_ratio)) * 100.0
    discipline_penalty = min(15.0, max(0.0, cards_per_90) * 10.0)
    raw = (0.70 * clamped_minutes) + (0.30 * clamped_starter) - discipline_penalty
    return round(max(0.0, min(100.0, raw)), 2)


def aggregate_player_seasons(
    match_stats: list[PlayerMatchStat],
    team_possible_minutes_by_key: dict[tuple[str, str], int],
) -> list[PlayerSeasonSummary]:
    """Aggregate per-match records into pre-computed PlayerSeasonSummary rows."""
    grouped: dict[tuple[str, str, str], list[PlayerMatchStat]] = defaultdict(list)
    for stat in match_stats:
        key = (stat.player_external_id, stat.club_external_id, stat.season_external_id)
        grouped[key].append(stat)

    summaries: list[PlayerSeasonSummary] = []
    for (player_ext, club_ext, season_ext), stats in grouped.items():
        matches_played = sum(1 for s in stats if s.minutes_played > 0)
        matches_started = sum(1 for s in stats if s.is_starter)
        total_minutes = sum(s.minutes_played for s in stats)
        goals = sum(s.goals for s in stats)
        assists = sum(s.assists for s in stats)
        cards = sum(s.yellow_cards + s.red_cards for s in stats)

        possible_minutes = team_possible_minutes_by_key.get(
            (club_ext, season_ext), max(len(stats) * 90, 90)
        )
        minutes_pct = round(
            min(100.0, (total_minutes / possible_minutes) * 100.0)
            if possible_minutes > 0
            else 0.0,
            2,
        )
        starter_ratio = (matches_started / matches_played) if matches_played > 0 else 0.0
        goals_per_90 = compute_per_90(goals, total_minutes)
        assists_per_90 = compute_per_90(assists, total_minutes)
        cards_per_90 = compute_per_90(cards, total_minutes)
        consistency = compute_consistency_score(minutes_pct, starter_ratio, cards_per_90)

        summaries.append(
            PlayerSeasonSummary(
                player_external_id=player_ext,
                club_external_id=club_ext,
                season_external_id=season_ext,
                matches_played=matches_played,
                matches_started=matches_started,
                total_minutes=total_minutes,
                minutes_pct=minutes_pct,
                goals=goals,
                assists=assists,
                goals_per_90=goals_per_90,
                assists_per_90=assists_per_90,
                cards_per_90=cards_per_90,
                consistency_score=consistency,
            )
        )
    return summaries
