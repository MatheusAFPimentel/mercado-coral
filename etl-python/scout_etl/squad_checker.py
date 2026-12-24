from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Any
import unicodedata

import httpx

from scout_etl.api_football_client import ApiFootballClient
from scout_etl.api_football_ingestor import clean_display_name
from scout_etl.normalizer import normalize_position
from scout_etl.sportmonks_client import SportmonksClient, compute_age_from_dob

FOCUS_CLUB_EXTERNAL_ID = "club-sta"
DEFAULT_API_FOOTBALL_SANTA_CRUZ_ID = 148


class SquadCheckError(RuntimeError):
    """Raised when local or external squad retrieval fails during check-squad."""


@dataclass(frozen=True)
class SquadPlayerEntry:
    """Lightweight read-only representation of a squad player for cross-provider auditing."""

    name: str
    position: str | None = None
    age: int | None = None
    external_id: str | None = None


@dataclass(frozen=True)
class SquadDiffReport:
    """Read-only comparison result between ScoutCoral local squad and an external API."""

    club_name: str
    local_source_label: str
    provider: str
    team_id: int
    local_count: int
    external_count: int
    added_in_api: list[SquadPlayerEntry]
    missing_in_api: list[SquadPlayerEntry]
    confirmed_in_both: list[tuple[SquadPlayerEntry, SquadPlayerEntry]]


def normalize_squad_name(raw_name: str | None) -> str:
    """
    Normalize player names for comparison by removing accents, punctuation,
    redundant whitespace, and case differences.
    """
    if not raw_name:
        return ""
    decomposed = unicodedata.normalize("NFKD", str(raw_name))
    without_accents = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    alnum_spaces = re.sub(r"[^A-Za-z0-9\s]", " ", without_accents)
    return re.sub(r"\s+", " ", alnum_spaces).strip().lower()


def compute_squad_diff(
    local_players: list[SquadPlayerEntry],
    external_players: list[SquadPlayerEntry],
    *,
    club_name: str = "Santa Cruz FC",
    local_source_label: str = "ScoutCoral API",
    provider: str = "api-football",
    team_id: int = DEFAULT_API_FOOTBALL_SANTA_CRUZ_ID,
) -> SquadDiffReport:
    """
    Compare local ScoutCoral squad entries against external provider squad entries
    using accent/case/whitespace-insensitive name normalization.
    """
    local_by_key: dict[str, SquadPlayerEntry] = {}
    for player in local_players:
        key = normalize_squad_name(player.name)
        if key and key not in local_by_key:
            local_by_key[key] = player

    external_by_key: dict[str, SquadPlayerEntry] = {}
    for player in external_players:
        key = normalize_squad_name(player.name)
        if key and key not in external_by_key:
            external_by_key[key] = player

    local_keys = set(local_by_key.keys())
    external_keys = set(external_by_key.keys())

    added_keys = sorted(external_keys - local_keys, key=lambda k: external_by_key[k].name.lower())
    missing_keys = sorted(local_keys - external_keys, key=lambda k: local_by_key[k].name.lower())
    both_keys = sorted(local_keys & external_keys, key=lambda k: local_by_key[k].name.lower())

    return SquadDiffReport(
        club_name=club_name,
        local_source_label=local_source_label,
        provider=provider,
        team_id=team_id,
        local_count=len(local_by_key),
        external_count=len(external_by_key),
        added_in_api=[external_by_key[k] for k in added_keys],
        missing_in_api=[local_by_key[k] for k in missing_keys],
        confirmed_in_both=[(local_by_key[k], external_by_key[k]) for k in both_keys],
    )


def _format_player_bullet(entry: SquadPlayerEntry) -> str:
    details: list[str] = []
    if entry.position:
        details.append(entry.position)
    if entry.age is not None:
        details.append(f"{entry.age} anos")
    if entry.external_id:
        details.append(entry.external_id)
    suffix = f" ({' · '.join(details)})" if details else ""
    return f"  - {entry.name}{suffix}"


def format_squad_diff_report(report: SquadDiffReport) -> str:
    """Render a clear human-readable CLI audit report."""
    lines: list[str] = [
        f"=== ScoutCoral Check-Squad (READ-ONLY) — {report.club_name} ===",
        f"Fonte local : {report.local_source_label} ({report.local_count} atletas)",
        f"Fonte API   : {report.provider} [team_id={report.team_id}] ({report.external_count} atletas)",
        "",
        f"1. Novidades na API (não estão no ScoutCoral) [{len(report.added_in_api)}]:",
    ]
    if report.added_in_api:
        lines.extend(_format_player_bullet(p) for p in report.added_in_api)
    else:
        lines.append("  (nenhuma novidade encontrada na API)")

    lines.append("")
    lines.append(f"2. No ScoutCoral mas ausentes na API [{len(report.missing_in_api)}]:")
    if report.missing_in_api:
        lines.extend(_format_player_bullet(p) for p in report.missing_in_api)
    else:
        lines.append("  (nenhuma ausência na API)")

    lines.append("")
    lines.append(f"3. Confirmados em ambos [{len(report.confirmed_in_both)}]:")
    if report.confirmed_in_both:
        for local_p, ext_p in report.confirmed_in_both:
            pos_label = local_p.position or ext_p.position or "-"
            lines.append(f"  - {local_p.name} ({pos_label})")
    else:
        lines.append("  (nenhum atleta em comum)")

    return "\n".join(lines)


def fetch_local_squad_from_api(
    api_url: str = "http://localhost:8080",
    transport: httpx.BaseTransport | None = None,
) -> tuple[str, list[SquadPlayerEntry]]:
    """
    Read-only fetch of focus club squad via Spring Boot HTTP endpoints:
    GET /api/v1/clubs/focus -> GET /api/v1/clubs/{id}/squad-analysis
    """
    base_url = (api_url or "http://localhost:8080").strip().rstrip("/")
    try:
        with httpx.Client(base_url=base_url, timeout=15.0, transport=transport) as http:
            focus_res = http.get("/api/v1/clubs/focus")
            if focus_res.status_code >= 400:
                raise SquadCheckError(
                    f"Backend ScoutCoral retornou HTTP {focus_res.status_code} em /api/v1/clubs/focus."
                )
            focus_payload = focus_res.json()
            club_id = focus_payload.get("id")
            if club_id is None:
                raise SquadCheckError("Resposta de /api/v1/clubs/focus não contém 'id' do clube foco.")
            club_name = clean_display_name(focus_payload.get("name"), fallback="Santa Cruz FC")

            analysis_res = http.get(f"/api/v1/clubs/{int(club_id)}/squad-analysis")
            if analysis_res.status_code >= 400:
                raise SquadCheckError(
                    f"Backend ScoutCoral retornou HTTP {analysis_res.status_code} em /api/v1/clubs/{club_id}/squad-analysis."
                )
            analysis_payload = analysis_res.json()
    except httpx.HTTPError as exc:
        raise SquadCheckError(
            f"Não foi possível conectar ao backend ScoutCoral em {base_url} ({exc.__class__.__name__}). "
            "Verifique se o servidor está ativo ou informe --database-url."
        ) from None

    players: list[SquadPlayerEntry] = []
    for raw in analysis_payload.get("players") or []:
        if not isinstance(raw, dict):
            continue
        name = clean_display_name(raw.get("name"))
        if not name:
            continue
        age_raw = raw.get("age")
        age = int(age_raw) if isinstance(age_raw, int) else None
        pos = clean_display_name(raw.get("primaryPosition")) or None
        players.append(SquadPlayerEntry(name=name, position=pos, age=age))
    return club_name, players


def fetch_local_squad_from_postgres(database_url: str) -> tuple[str, list[SquadPlayerEntry]]:
    """
    Strictly read-only query of focus club ('club-sta') current squad directly from PostgreSQL.
    """
    if not database_url or not database_url.strip():
        raise ValueError("database_url must not be empty when reading local squad from PostgreSQL.")
    import psycopg

    try:
        with psycopg.connect(database_url.strip(), autocommit=True) as conn:
            conn.read_only = True
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT name FROM clubs WHERE external_id = %s",
                    (FOCUS_CLUB_EXTERNAL_ID,),
                )
                club_row = cur.fetchone()
                club_name = clean_display_name(club_row[0], fallback="Santa Cruz FC") if club_row else "Santa Cruz FC"

                cur.execute(
                    """
                    SELECT DISTINCT p.external_id, p.name, p.primary_position, p.birth_date
                    FROM player_stints ps
                    JOIN players p ON p.id = ps.player_id
                    JOIN clubs c ON c.id = ps.club_id
                    JOIN seasons s ON s.id = ps.season_id
                    WHERE c.external_id = %s AND s.is_current = TRUE
                    ORDER BY p.primary_position, p.name
                    """,
                    (FOCUS_CLUB_EXTERNAL_ID,),
                )
                rows = cur.fetchall()
    except Exception as exc:
        if isinstance(exc, SquadCheckError):
            raise
        raise SquadCheckError(
            f"Falha ao ler elenco local do PostgreSQL ({exc.__class__.__name__})."
        ) from None

    players: list[SquadPlayerEntry] = []
    for ext_id, raw_name, raw_pos, raw_dob in rows:
        name = clean_display_name(raw_name)
        if not name:
            continue
        _, age = compute_age_from_dob(raw_dob)
        players.append(
            SquadPlayerEntry(
                name=name,
                position=clean_display_name(raw_pos) or None,
                age=age,
                external_id=clean_display_name(ext_id) or None,
            )
        )
    return club_name, players


def fetch_api_football_squad_entries(
    client: ApiFootballClient,
    team_id: int,
    season: int = 2026,
) -> list[SquadPlayerEntry]:
    """
    Fetch current squad from API-Football `/players/squads?team={team_id}`,
    falling back to `/players?team={team_id}&season={season}` when `/players/squads` is empty.
    """
    entries: list[SquadPlayerEntry] = []
    seen_keys: set[str] = set()

    squad_blocks = client.fetch_squad(team_id)
    for block in squad_blocks or []:
        if not isinstance(block, dict):
            continue
        for p in block.get("players") or []:
            if not isinstance(p, dict):
                continue
            name = clean_display_name(p.get("name"))
            if not name:
                continue
            pid = p.get("id")
            ext_id = f"apifb-player-{pid}" if pid is not None else None
            dedup_key = ext_id or normalize_squad_name(name)
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)
            age_val = p.get("age")
            age = int(age_val) if isinstance(age_val, int) else None
            pos = normalize_position(p.get("position")) if p.get("position") else None
            entries.append(
                SquadPlayerEntry(
                    name=name,
                    position=pos,
                    age=age,
                    external_id=ext_id,
                )
            )

    if entries or not hasattr(client, "fetch_players_by_team"):
        return entries

    # Fallback to season appearances if /players/squads has no active roster for the team
    page = 1
    while page <= 5:
        payload = client.fetch_players_by_team(team_id=team_id, season=season, page=page)
        for item in payload.get("response") or []:
            if not isinstance(item, dict):
                continue
            p_raw = item.get("player") or {}
            name = clean_display_name(p_raw.get("name"))
            if not name:
                continue
            pid = p_raw.get("id")
            ext_id = f"apifb-player-{pid}" if pid is not None else None
            dedup_key = ext_id or normalize_squad_name(name)
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)
            age_val = p_raw.get("age")
            age = int(age_val) if isinstance(age_val, int) else None
            if age is None:
                _, age = compute_age_from_dob((p_raw.get("birth") or {}).get("date"))
            stats = item.get("statistics") or []
            raw_pos = ((stats[0].get("games") or {}).get("position")) if stats and isinstance(stats[0], dict) else None
            pos = normalize_position(raw_pos) if raw_pos else None
            entries.append(
                SquadPlayerEntry(
                    name=name,
                    position=pos,
                    age=age,
                    external_id=ext_id,
                )
            )
        paging = payload.get("paging") or {}
        total_pages = int(paging.get("total") or 1)
        if page >= total_pages:
            break
        page += 1

    return entries


def fetch_sportmonks_squad_entries(
    client: SportmonksClient,
    team_id: int,
) -> list[SquadPlayerEntry]:
    """Fetch and adapt normalized Sportmonks squad dicts into SquadPlayerEntry records."""
    raw_squad = client.fetch_team_squad(team_id)
    entries: list[SquadPlayerEntry] = []
    for item in raw_squad:
        name = clean_display_name(item.get("name"))
        if not name:
            continue
        age_raw = item.get("age")
        age = int(age_raw) if isinstance(age_raw, int) else None
        entries.append(
            SquadPlayerEntry(
                name=name,
                position=item.get("position"),
                age=age,
                external_id=item.get("external_id"),
            )
        )
    return entries
