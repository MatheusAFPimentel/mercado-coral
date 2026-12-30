from __future__ import annotations

from dataclasses import dataclass
from datetime import date
import re
from typing import Any
import unicodedata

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
SANTA_CRUZ_STATS_NOTE = "Desempenho real na temporada 2026 (API-Football v3)"
SANTA_CRUZ_CLUB_EXTERNAL_ID = "club-sta"

_LEAGUE_TIER_MAP: dict[int, int] = {
    71: 1,  # Brasileirão Série A
    72: 2,  # Brasileirão Série B
    75: 3,  # Brasileirão Série C
    76: 4,  # Brasileirão Série D
}

_POSITION_GROUP_COMPATIBILITY: dict[str, set[str]] = {
    "GOL": {"goalkeeper"},
    "ZAG": {"defender"},
    "LAT": {"defender"},
    "VOL": {"midfielder"},
    "MEI": {"midfielder"},
    "PON": {"attacker", "midfielder"},
    "ATA": {"attacker"},
}


@dataclass(frozen=True)
class SantaCruzRosterTarget:
    """Public Santa Cruz FC 2027 squad player defined in V4 for honest 2026 stats matching."""

    external_id: str
    name: str
    primary_position: str
    expected_previous_clubs: tuple[str, ...] = ()


@dataclass(frozen=True)
class SantaCruzEnrichment:
    """Unambiguous official 2026 performance match for a Santa Cruz 2027 squad player."""

    target_external_id: str
    matched_api_player_id: int
    matched_api_player_external_id: str
    matched_club_name: str
    birth_date: str | None
    height_cm: int | None
    photo_url: str | None
    summary: PlayerSeasonSummary


SANTA_CRUZ_2027_ROSTER_TARGETS: tuple[SantaCruzRosterTarget, ...] = (
    SantaCruzRosterTarget("sta-2027-gabriel-souza", "Gabriel Souza", "GOL"),
    SantaCruzRosterTarget("sta-2027-matheus-albino", "Matheus Albino", "GOL", ("crb",)),
    SantaCruzRosterTarget("sta-2027-gabriel-mesquita", "Gabriel Mesquita", "GOL", ("paysandu",)),
    SantaCruzRosterTarget("sta-2027-william-alves", "William Alves", "ZAG"),
    SantaCruzRosterTarget("sta-2027-ricardo-graca", "Ricardo Graça", "ZAG"),
    SantaCruzRosterTarget("sta-2027-ricardo-silva", "Ricardo Silva", "ZAG", ("america mineiro",)),
    SantaCruzRosterTarget("sta-2027-thiago-ennes", "Thiago Ennes", "LAT"),
    SantaCruzRosterTarget("sta-2027-igor-inocencio", "Igor Inocêncio", "LAT", ("cuiaba",)),
    SantaCruzRosterTarget("sta-2027-guilherme-sitya", "Guilherme Sityá", "LAT"),
    SantaCruzRosterTarget("sta-2027-savio", "Sávio", "LAT", ("ceara",)),
    SantaCruzRosterTarget("sta-2027-fernandinho", "Fernandinho", "VOL", ("ferroviaria",)),
    SantaCruzRosterTarget("sta-2027-kauan-lindes", "Kauan Lindes", "MEI", ("athletic",)),
    SantaCruzRosterTarget("sta-2027-vini-hora", "Vini Hora", "PON"),
    SantaCruzRosterTarget("sta-2027-everaldo", "Everaldo", "PON"),
    SantaCruzRosterTarget("sta-2027-helio-borges", "Hélio Borges", "PON", ("novorizontino", "nautico")),
    SantaCruzRosterTarget("sta-2027-renato", "Renato", "ATA"),
    SantaCruzRosterTarget("sta-2027-anselmo-ramon", "Anselmo Ramon", "ATA", ("goias",)),
    SantaCruzRosterTarget("sta-2027-andre-bava", "André Bava", "ATA"),
)


_COUNTRY_STATE_MAP: dict[str, str] = {
    "brazil": "BR",
    "brasil": "BR",
    "argentina": "AR",
    "uruguay": "UY",
    "uruguai": "UY",
    "paraguay": "PY",
    "paraguai": "PY",
    "chile": "CL",
    "colombia": "CO",
    "ecuador": "EC",
    "peru": "PE",
    "bolivia": "BO",
    "venezuela": "VE",
}

_IGNORED_TRANSFER_TYPES: frozenset[str] = frozenset({
    "return from loan",
    "end of career",
    "retired",
    "retirement",
})

_FREE_AGENT_CLUB_TOKENS: frozenset[str] = frozenset({
    "without club",
    "free agent",
    "sem clube",
    "unattached",
    "free",
    "no club",
})

_NON_MEDICAL_INJURY_KEYWORDS: tuple[str, ...] = (
    "red card",
    "yellow card",
    "suspended",
    "suspension",
    "coach's decision",
    "coach decision",
    "disciplinary",
    "inactive",
    "not in squad",
    "ineligible",
    "international duty",
    "national selection",
    "personal reason",
    "rest",
)


@dataclass(frozen=True)
class TransferRecord:
    """Normalized recent player transfer extracted from API-Football v3 /transfers."""

    player_external_id: str
    transfer_date: str
    transfer_club: str
    transfer_note: str
    is_free_agent: bool = False


@dataclass(frozen=True)
class InjuryRecord:
    """Aggregated real medical injury history extracted from API-Football v3 /injuries."""

    player_external_id: str
    injury_count_recent: int
    last_injury_date: str
    last_injury_reason: str


def is_real_medical_injury_reason(raw_reason: str | None) -> bool:
    """Return True only for genuine medical injuries/illnesses, excluding suspensions and coach decisions."""
    cleaned = clean_display_name(raw_reason)
    if not cleaned:
        return False
    lowered = cleaned.lower()
    return not any(keyword in lowered for keyword in _NON_MEDICAL_INJURY_KEYWORDS)


def extract_medical_injuries(entries: list[dict[str, Any]]) -> list[InjuryRecord]:
    """
    Aggregate genuine medical injury records per player from API-Football /injuries responses.
    Excludes card suspensions and non-medical absences, counts distinct injury dates per player,
    and keeps the most recent injury date and reason (truncated safely to 160 chars).
    """
    by_player: dict[str, dict[date, str]] = {}
    for entry in entries:
        player_raw = entry.get("player") or {}
        player_id = player_raw.get("id")
        if not player_id:
            continue
        reason = clean_display_name(player_raw.get("reason"))
        if not is_real_medical_injury_reason(reason):
            continue

        fixture_raw = entry.get("fixture") or {}
        raw_date = str(fixture_raw.get("date") or "").strip()[:10]
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", raw_date):
            continue
        try:
            parsed_date = date.fromisoformat(raw_date)
        except ValueError:
            continue

        player_ext_id = f"apifb-player-{int(player_id)}"
        date_map = by_player.setdefault(player_ext_id, {})
        date_map[parsed_date] = reason[:160]

    records: list[InjuryRecord] = []
    for player_ext_id in sorted(by_player.keys()):
        date_map = by_player[player_ext_id]
        latest_date = max(date_map.keys())
        records.append(
            InjuryRecord(
                player_external_id=player_ext_id,
                injury_count_recent=len(date_map),
                last_injury_date=latest_date.isoformat(),
                last_injury_reason=date_map[latest_date],
            )
        )
    return records


def clean_display_name(raw: str | None, fallback: str = "") -> str:
    """Collapse repeated whitespace and trim display names cleanly."""
    if not raw:
        return fallback
    cleaned = re.sub(r"\s+", " ", str(raw)).strip()
    return cleaned or fallback


def _country_to_state_code(country: str | None) -> str:
    if not country:
        return "BR"
    norm = _normalize_text(country)
    if norm in _COUNTRY_STATE_MAP:
        return _COUNTRY_STATE_MAP[norm]
    letters = re.sub(r"[^A-Za-z]", "", country).upper()
    return (letters[:2] or "BR")


def _select_balanced_summaries(
    summaries: list[PlayerSeasonSummary],
    max_players: int,
) -> list[PlayerSeasonSummary]:
    """
    Select up to max_players athletes with broad club distribution, prioritizing
    players with higher minutes played and official ratings in each club.
    """
    if max_players <= 0 or len(summaries) <= max_players:
        return summaries

    by_club: dict[str, list[PlayerSeasonSummary]] = {}
    for summary in summaries:
        by_club.setdefault(summary.club_external_id, []).append(summary)

    for club_list in by_club.values():
        club_list.sort(
            key=lambda s: (
                s.total_minutes,
                s.avg_rating if s.avg_rating is not None else 0.0,
                s.goals + s.assists,
                s.player_external_id,
            ),
            reverse=True,
        )

    ordered_clubs = sorted(by_club.keys())
    selected: list[PlayerSeasonSummary] = []
    seen_players: set[str] = set()
    round_idx = 0
    while len(selected) < max_players:
        added_this_round = False
        for club_id in ordered_clubs:
            club_list = by_club[club_id]
            if round_idx < len(club_list):
                candidate = club_list[round_idx]
                if candidate.player_external_id not in seen_players:
                    selected.append(candidate)
                    seen_players.add(candidate.player_external_id)
                    added_this_round = True
                    if len(selected) >= max_players:
                        break
        if not added_this_round:
            break
        round_idx += 1

    return selected


def extract_recent_transfers(
    entries: list[dict[str, Any]],
    cutoff_date: date,
) -> list[TransferRecord]:
    """
    Extract the most recent real transfer (>= cutoff_date) per player from
    API-Football /transfers entries, ignoring 'Return from loan' and 'End of career'.
    """
    latest_by_player: dict[str, tuple[date, TransferRecord]] = {}
    for entry in entries:
        player_raw = entry.get("player") or {}
        player_id = player_raw.get("id")
        if not player_id:
            continue
        player_ext_id = f"apifb-player-{int(player_id)}"
        for transfer in entry.get("transfers") or []:
            raw_date = str(transfer.get("date") or "").strip()
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", raw_date):
                continue
            try:
                parsed_date = date.fromisoformat(raw_date)
            except ValueError:
                continue
            if parsed_date < cutoff_date:
                continue

            raw_type = clean_display_name(transfer.get("type"))
            if raw_type.lower() in _IGNORED_TRANSFER_TYPES:
                continue

            teams = transfer.get("teams") or {}
            team_in = (teams.get("in") or {}).get("name")
            club_name = clean_display_name(team_in)
            if not club_name:
                continue

            is_free_agent = club_name.lower() in _FREE_AGENT_CLUB_TOKENS
            normalized_club = "Sem clube" if is_free_agent else club_name
            note = (
                f"API-Football v3 /transfers ({raw_type})"
                if raw_type and raw_type.upper() != "N/A"
                else "API-Football v3 /transfers"
            )
            record = TransferRecord(
                player_external_id=player_ext_id,
                transfer_date=raw_date,
                transfer_club=normalized_club,
                transfer_note=note,
                is_free_agent=is_free_agent,
            )
            existing = latest_by_player.get(player_ext_id)
            if existing is None or parsed_date > existing[0]:
                latest_by_player[player_ext_id] = (parsed_date, record)

    return [
        pair[1]
        for pair in sorted(
            latest_by_player.values(),
            key=lambda item: (item[0], item[1].player_external_id),
            reverse=True,
        )
    ]


def _normalize_text(value: str | None) -> str:
    if not value:
        return ""
    nfkd = unicodedata.normalize("NFKD", str(value))
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch)).lower().strip()


def _position_matches(target_pos: str, api_position: str | None) -> bool:
    if not api_position:
        return False
    allowed = _POSITION_GROUP_COMPATIBILITY.get(target_pos.upper(), set())
    return _normalize_text(api_position) in allowed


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


def _safe_optional_int(value: Any) -> int | None:
    if value is None or value == "":
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _safe_optional_float(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        cleaned = str(value).strip().rstrip("%").strip()
        if not cleaned:
            return None
        parsed = float(cleaned)
        return parsed if parsed == parsed else None  # guard NaN
    except (TypeError, ValueError):
        return None


def _safe_per_90(raw_value: Any, total_minutes: int) -> float | None:
    count = _safe_optional_int(raw_value)
    if count is None or total_minutes <= 0:
        return None
    return min(999.99, compute_per_90(max(0, count), total_minutes))


def extract_modern_kpis(selected_stat: dict[str, Any], total_minutes: int) -> dict[str, float | None]:
    """
    Extract the 9 modern football KPIs from an API-Football v3 statistics block.
    Guards against None, invalid strings, out-of-range pass_accuracy (>100), and division by zero.
    """
    games_raw = selected_stat.get("games") or {}
    shots_raw = selected_stat.get("shots") or {}
    passes_raw = selected_stat.get("passes") or {}
    tackles_raw = selected_stat.get("tackles") or {}
    duels_raw = selected_stat.get("duels") or {}
    dribbles_raw = selected_stat.get("dribbles") or {}
    goals_raw = selected_stat.get("goals") or {}

    raw_rating = _safe_optional_float(games_raw.get("rating"))
    avg_rating = round(raw_rating, 2) if raw_rating is not None and 5.0 <= raw_rating <= 10.0 else None

    raw_pass_acc = _safe_optional_float(passes_raw.get("accuracy"))
    pass_accuracy = (
        round(raw_pass_acc, 2)
        if raw_pass_acc is not None and 0.0 <= raw_pass_acc <= 100.0
        else None
    )

    duels_won = _safe_optional_int(duels_raw.get("won"))
    duels_total = _safe_optional_int(duels_raw.get("total"))
    duels_won_pct: float | None = None
    if duels_won is not None and duels_total is not None and duels_total > 0:
        duels_won_pct = round(min(100.0, max(0.0, (duels_won / duels_total) * 100.0)), 2)

    return {
        "avg_rating": avg_rating,
        "shots_on_target_per_90": _safe_per_90(shots_raw.get("on"), total_minutes),
        "key_passes_per_90": _safe_per_90(passes_raw.get("key"), total_minutes),
        "pass_accuracy": pass_accuracy,
        "tackles_per_90": _safe_per_90(tackles_raw.get("total"), total_minutes),
        "interceptions_per_90": _safe_per_90(tackles_raw.get("interceptions"), total_minutes),
        "duels_won_pct": duels_won_pct,
        "dribbles_per_90": _safe_per_90(dribbles_raw.get("success"), total_minutes),
        "saves_per_90": _safe_per_90(goals_raw.get("saves"), total_minutes),
        "goals_conceded_per_90": _safe_per_90(goals_raw.get("conceded"), total_minutes),
    }


def normalize_api_football_payloads(
    payloads: list[dict[str, Any]],
    league_id: int,
    season_year: int,
    min_minutes: int = 0,
    exclude_club_names: tuple[str, ...] = (),
    exclude_player_ids: set[int] | frozenset[int] = frozenset(),
    tier_level: int | None = None,
    is_current: bool = True,
    max_players: int | None = None,
) -> DemoDataset:
    """
    Transform raw API-Football v3 /players payloads into normalized ScoutCoral records.
    Strictly preserves provenance (OFFICIAL / API-Football v3) and never invents salary or contract dates.
    """
    comp_ext_id = f"apifb-league-{league_id}"
    season_ext_id = f"apifb-season-{league_id}-{season_year}"
    resolved_tier = tier_level if tier_level is not None else _LEAGUE_TIER_MAP.get(league_id, 3)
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
        raw_player_id = player_raw.get("id")
        if not raw_player_id or not stats_list:
            continue
        if int(raw_player_id) in exclude_player_ids:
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
        team_name = clean_display_name(team_raw.get("name"), fallback=f"Club {team_id}")
        if excluded_tokens and any(tok in team_name.lower() for tok in excluded_tokens):
            continue

        total_minutes = _safe_int(games_raw.get("minutes"), 0)
        if total_minutes < min_minutes:
            continue

        comp_country = clean_display_name(league_raw.get("country"), fallback="Brasil")
        if comp_ext_id not in competitions_by_id:
            competitions_by_id[comp_ext_id] = Competition(
                external_id=comp_ext_id,
                name=clean_display_name(league_raw.get("name"), fallback=f"League {league_id}"),
                country=comp_country,
                tier_level=resolved_tier,
            )

        club_ext_id = f"apifb-club-{team_id}"
        if club_ext_id not in clubs_by_id:
            clubs_by_id[club_ext_id] = Club(
                external_id=club_ext_id,
                name=team_name,
                short_name=_build_short_name(team_name),
                state=_country_to_state_code(comp_country),
                budget_tier=2 if resolved_tier <= 2 else 1,
                crest_url=team_raw.get("logo"),
            )

        player_ext_id = f"apifb-player-{player_raw['id']}"
        birth_date = (player_raw.get("birth") or {}).get("date")
        if birth_date is not None and not re.match(r"^\d{4}-\d{2}-\d{2}$", str(birth_date)):
            birth_date = None

        position_code = normalize_position(games_raw.get("position"))
        players_by_id[player_ext_id] = Player(
            external_id=player_ext_id,
            name=clean_display_name(player_raw.get("name"), fallback=f"Player {player_raw['id']}"),
            birth_date=birth_date,
            nationality=clean_display_name(player_raw.get("nationality"), fallback=comp_country),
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
        modern_kpis = extract_modern_kpis(selected_stat, total_minutes)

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
            avg_rating=modern_kpis["avg_rating"],
            shots_on_target_per_90=modern_kpis["shots_on_target_per_90"],
            key_passes_per_90=modern_kpis["key_passes_per_90"],
            pass_accuracy=modern_kpis["pass_accuracy"],
            tackles_per_90=modern_kpis["tackles_per_90"],
            interceptions_per_90=modern_kpis["interceptions_per_90"],
            duels_won_pct=modern_kpis["duels_won_pct"],
            dribbles_per_90=modern_kpis["dribbles_per_90"],
            saves_per_90=modern_kpis["saves_per_90"],
            goals_conceded_per_90=modern_kpis["goals_conceded_per_90"],
            data_confidence=OFFICIAL_CONFIDENCE,
            data_source=API_FOOTBALL_SOURCE,
            source_note=source_note,
        )

    if comp_ext_id not in competitions_by_id:
        competitions_by_id[comp_ext_id] = Competition(
            external_id=comp_ext_id,
            name=f"League {league_id}",
            country="Brasil",
            tier_level=resolved_tier,
        )

    seasons = [
        Season(
            external_id=season_ext_id,
            competition_external_id=comp_ext_id,
            season_year=season_year,
            is_current=is_current,
        )
    ]

    final_summaries = list(summaries_by_key.values())
    if max_players is not None and max_players > 0 and len(final_summaries) > max_players:
        final_summaries = _select_balanced_summaries(final_summaries, max_players)
        selected_keys = {
            (s.player_external_id, s.club_external_id, s.season_external_id)
            for s in final_summaries
        }
        final_stints = [stints_by_key[k] for k in selected_keys if k in stints_by_key]
        selected_player_ids = {s.player_external_id for s in final_summaries}
        selected_club_ids = {s.club_external_id for s in final_summaries}
        final_players = [p for pid, p in players_by_id.items() if pid in selected_player_ids]
        final_clubs = [c for cid, c in clubs_by_id.items() if cid in selected_club_ids]
    else:
        final_stints = list(stints_by_key.values())
        final_players = list(players_by_id.values())
        final_clubs = list(clubs_by_id.values())

    return DemoDataset(
        competitions=list(competitions_by_id.values()),
        seasons=seasons,
        clubs=final_clubs,
        players=final_players,
        stints=final_stints,
        summaries=final_summaries,
        club_needs=[],
    )


def match_santa_cruz_roster_from_payloads(
    payloads: list[dict[str, Any]],
    league_id: int,
    season_year: int,
    roster_targets: tuple[SantaCruzRosterTarget, ...] = SANTA_CRUZ_2027_ROSTER_TARGETS,
) -> list[SantaCruzEnrichment]:
    """
    Cross-reference the real public Santa Cruz 2027 squad (V4) against already-fetched
    official API-Football payloads and return ONLY unambiguous 2026 matches with minutes > 0.
    Never invents stats for unmatched players.
    """
    raw_entries: list[dict[str, Any]] = []
    for payload in payloads:
        raw_entries.extend(payload.get("response") or [])

    max_appearances_by_team: dict[int, int] = {}
    for entry in raw_entries:
        for stat in entry.get("statistics") or []:
            team_id = (stat.get("team") or {}).get("id")
            if team_id is None:
                continue
            apps = _safe_int((stat.get("games") or {}).get("appearences"), 0)
            if apps > max_appearances_by_team.get(team_id, 0):
                max_appearances_by_team[team_id] = apps

    enrichments: list[SantaCruzEnrichment] = []
    used_api_ids: set[int] = set()

    for target in roster_targets:
        tokens = [t for t in _normalize_text(target.name).split() if len(t) >= 3]
        if not tokens:
            continue
        expected_clubs = tuple(_normalize_text(c) for c in target.expected_previous_clubs if c.strip())

        candidates: list[tuple[dict[str, Any], dict[str, Any], int]] = []
        seen_pids: set[int] = set()

        for entry in raw_entries:
            player_raw = entry.get("player") or {}
            pid = player_raw.get("id")
            if not pid or int(pid) in seen_pids or int(pid) in used_api_ids:
                continue

            stats_list = entry.get("statistics") or []
            league_stats = [
                s for s in stats_list if (s.get("league") or {}).get("id") == league_id
            ]
            if not league_stats:
                continue
            selected_stat = max(
                league_stats,
                key=lambda s: _safe_int((s.get("games") or {}).get("minutes"), 0),
            )
            games_raw = selected_stat.get("games") or {}
            total_minutes = _safe_int(games_raw.get("minutes"), 0)
            if total_minutes <= 0:
                continue

            if not _position_matches(target.primary_position, games_raw.get("position")):
                continue

            short_name_norm = _normalize_text(player_raw.get("name"))
            full_text = _normalize_text(
                f"{player_raw.get('name', '')} {player_raw.get('firstname', '')} {player_raw.get('lastname', '')}"
            )
            team_name_norm = _normalize_text((selected_stat.get("team") or {}).get("name"))

            if len(tokens) >= 2:
                if not all(tok in full_text for tok in tokens):
                    continue
            else:
                # Single-word names (e.g. "Sávio", "Fernandinho", "Renato") require exact display name
                # AND an expected previous club match to prevent false positives.
                if short_name_norm != tokens[0]:
                    continue
                if not expected_clubs or not any(ec in team_name_norm for ec in expected_clubs):
                    continue

            club_bonus = 1 if (expected_clubs and any(ec in team_name_norm for ec in expected_clubs)) else 0
            seen_pids.add(int(pid))
            candidates.append((player_raw, selected_stat, club_bonus))

        if not candidates:
            continue

        # Prefer club-verified candidates; require uniqueness to guarantee unambiguous matching
        club_verified = [c for c in candidates if c[2] > 0]
        final_pool = club_verified if club_verified else candidates
        if len(final_pool) != 1:
            continue

        player_raw, selected_stat, _ = final_pool[0]
        api_pid = int(player_raw["id"])
        used_api_ids.add(api_pid)

        team_raw = selected_stat.get("team") or {}
        games_raw = selected_stat.get("games") or {}
        goals_raw = selected_stat.get("goals") or {}
        cards_raw = selected_stat.get("cards") or {}

        matches_played = _safe_int(games_raw.get("appearences"), 0)
        matches_started = _safe_int(games_raw.get("lineups"), 0)
        total_minutes = _safe_int(games_raw.get("minutes"), 0)
        goals = _safe_int(goals_raw.get("total"), 0)
        assists = _safe_int(goals_raw.get("assists"), 0)
        yellow_cards = _safe_int(cards_raw.get("yellow"), 0)
        red_cards = _safe_int(cards_raw.get("red"), 0)

        team_id = team_raw.get("id")
        team_matches = max(
            max_appearances_by_team.get(team_id, 0) if team_id is not None else 0,
            matches_played,
            1,
        )
        possible_minutes = team_matches * 90
        minutes_pct = (
            round(min(100.0, (total_minutes / possible_minutes) * 100.0), 2)
            if possible_minutes > 0
            else 0.0
        )
        starter_ratio = (matches_started / matches_played) if matches_played > 0 else 0.0
        goals_per_90 = compute_per_90(goals, total_minutes)
        assists_per_90 = compute_per_90(assists, total_minutes)
        cards_per_90 = compute_per_90(yellow_cards + red_cards, total_minutes)
        consistency_score = compute_consistency_score(minutes_pct, starter_ratio, cards_per_90)
        modern_kpis = extract_modern_kpis(selected_stat, total_minutes)

        birth_date = (player_raw.get("birth") or {}).get("date")
        if birth_date is not None and not re.match(r"^\d{4}-\d{2}-\d{2}$", str(birth_date)):
            birth_date = None

        summary = PlayerSeasonSummary(
            player_external_id=target.external_id,
            club_external_id=SANTA_CRUZ_CLUB_EXTERNAL_ID,
            season_external_id=f"apifb-season-{league_id}-{season_year}",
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
            avg_rating=modern_kpis["avg_rating"],
            shots_on_target_per_90=modern_kpis["shots_on_target_per_90"],
            key_passes_per_90=modern_kpis["key_passes_per_90"],
            pass_accuracy=modern_kpis["pass_accuracy"],
            tackles_per_90=modern_kpis["tackles_per_90"],
            interceptions_per_90=modern_kpis["interceptions_per_90"],
            duels_won_pct=modern_kpis["duels_won_pct"],
            dribbles_per_90=modern_kpis["dribbles_per_90"],
            saves_per_90=modern_kpis["saves_per_90"],
            goals_conceded_per_90=modern_kpis["goals_conceded_per_90"],
            data_confidence=OFFICIAL_CONFIDENCE,
            data_source=API_FOOTBALL_SOURCE,
            source_note=SANTA_CRUZ_STATS_NOTE,
        )

        enrichments.append(
            SantaCruzEnrichment(
                target_external_id=target.external_id,
                matched_api_player_id=api_pid,
                matched_api_player_external_id=f"apifb-player-{api_pid}",
                matched_club_name=str(team_raw.get("name") or ""),
                birth_date=birth_date,
                height_cm=parse_height_cm(player_raw.get("height")),
                photo_url=player_raw.get("photo"),
                summary=summary,
            )
        )

    return enrichments


def ingest_from_api_football(
    client: ApiFootballClient,
    league_ids: list[int],
    season_year: int,
    max_pages: int = 5,
    team_id: int | None = None,
    league_max_pages: dict[int, int] | None = None,
    min_minutes: int = 0,
    exclude_club_names: tuple[str, ...] = (),
    exclude_player_ids: set[int] | frozenset[int] = frozenset(),
    tier_level: int | None = None,
    is_current: bool = True,
    max_players_per_league: int | None = None,
    league_seasons: dict[int, int] | None = None,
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
        effective_season = (
            league_seasons.get(league_id, season_year)
            if league_seasons is not None
            else season_year
        )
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
                season=effective_season,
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
            effective_season,
            min_minutes=min_minutes,
            exclude_club_names=exclude_club_names,
            exclude_player_ids=exclude_player_ids,
            tier_level=tier_level,
            is_current=is_current,
            max_players=max_players_per_league,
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
