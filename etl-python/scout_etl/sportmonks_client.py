from __future__ import annotations

from datetime import date
import re
import time
from typing import Any

import httpx

from scout_etl.api_football_ingestor import clean_display_name
from scout_etl.config import DEFAULT_SPORTMONKS_BASE_URL
from scout_etl.normalizer import normalize_position

# Sportmonks v3 core position_id -> ScoutCoral tactical code
_SPORTMONKS_POSITION_ID_MAP: dict[int, str] = {
    24: "GOL",  # Goalkeeper
    25: "ZAG",  # Defender
    26: "MEI",  # Midfielder
    27: "ATA",  # Attacker
}

# Sportmonks v3 detailed_position_id -> ScoutCoral tactical code
_SPORTMONKS_DETAILED_POSITION_ID_MAP: dict[int, str] = {
    24: "GOL",   # Goalkeeper
    148: "ZAG",  # Centre-Back
    154: "LAT",  # Left-Back
    155: "LAT",  # Right-Back
    149: "VOL",  # Defensive Midfield
    153: "MEI",  # Central Midfield
    150: "MEI",  # Attacking Midfield
    152: "PON",  # Left Wing
    156: "PON",  # Right Wing
    157: "PON",  # Left Midfield
    158: "PON",  # Right Midfield
    151: "ATA",  # Centre-Forward
    163: "ATA",  # Secondary Striker
}

_SPORTMONKS_LABEL_OVERRIDES: tuple[tuple[str, str], ...] = (
    ("goalkeeper", "GOL"),
    ("left-back", "LAT"),
    ("right-back", "LAT"),
    ("left back", "LAT"),
    ("right back", "LAT"),
    ("full-back", "LAT"),
    ("full back", "LAT"),
    ("wing-back", "LAT"),
    ("wing back", "LAT"),
    ("centre-back", "ZAG"),
    ("center-back", "ZAG"),
    ("centre back", "ZAG"),
    ("center back", "ZAG"),
    ("central defender", "ZAG"),
    ("defensive midfield", "VOL"),
    ("holding midfield", "VOL"),
    ("left wing", "PON"),
    ("right wing", "PON"),
    ("left-wing", "PON"),
    ("right-wing", "PON"),
    ("winger", "PON"),
    ("left midfield", "PON"),
    ("right midfield", "PON"),
    ("centre-forward", "ATA"),
    ("center-forward", "ATA"),
    ("centre forward", "ATA"),
    ("center forward", "ATA"),
    ("secondary striker", "ATA"),
    ("striker", "ATA"),
    ("attacking midfield", "MEI"),
    ("central midfield", "MEI"),
    ("defender", "ZAG"),
    ("midfielder", "MEI"),
    ("attacker", "ATA"),
    ("forward", "ATA"),
)


class SportmonksError(RuntimeError):
    """Raised when Sportmonks Football API v3 returns an error or network failure."""


def _extract_position_label(raw: Any) -> str:
    if isinstance(raw, str):
        return raw.strip()
    if isinstance(raw, dict):
        for key in ("name", "developer_name", "code"):
            val = raw.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()
    return ""


def _extract_position_id(raw: Any, explicit_id: Any = None) -> int | None:
    candidate = explicit_id
    if candidate is None and isinstance(raw, dict):
        candidate = raw.get("id")
    if candidate is None:
        return None
    try:
        return int(candidate)
    except (TypeError, ValueError):
        return None


def map_sportmonks_position(
    position_raw: Any,
    detailed_position_raw: Any = None,
    position_id: Any = None,
    detailed_position_id: Any = None,
) -> str:
    """
    Map Sportmonks v3 position / detailedPosition objects or IDs into ScoutCoral's
    7 tactical codes: GOL, ZAG, LAT, VOL, MEI, PON, ATA.
    """
    det_id = _extract_position_id(detailed_position_raw, detailed_position_id)
    if det_id in _SPORTMONKS_DETAILED_POSITION_ID_MAP:
        return _SPORTMONKS_DETAILED_POSITION_ID_MAP[det_id]

    for raw_source in (detailed_position_raw, position_raw):
        label = _extract_position_label(raw_source)
        if not label:
            continue
        lowered = label.lower().replace("_", " ").strip()
        for token, code in _SPORTMONKS_LABEL_OVERRIDES:
            if token in lowered:
                return code
        return normalize_position(label)

    pos_id = _extract_position_id(position_raw, position_id)
    if pos_id in _SPORTMONKS_POSITION_ID_MAP:
        return _SPORTMONKS_POSITION_ID_MAP[pos_id]

    return "MEI"


def compute_age_from_dob(
    raw_dob: Any,
    reference_date: date | None = None,
) -> tuple[str | None, int | None]:
    """Parse YYYY-MM-DD date_of_birth and compute integer age when valid."""
    if not raw_dob:
        return None, None
    dob_str = str(raw_dob).strip()[:10]
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", dob_str):
        return None, None
    try:
        dob = date.fromisoformat(dob_str)
    except ValueError:
        return None, None

    today = reference_date or date.today()
    age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
    if not (12 <= age <= 60):
        return dob_str, None
    return dob_str, age


class SportmonksClient:
    """
    HTTP client for Sportmonks Football API v3.
    Authenticates EXCLUSIVELY via the `Authorization` HTTP header (never URL query params)
    and sanitizes all error paths so tokens/headers are never leaked.
    """

    def __init__(
        self,
        api_token: str,
        base_url: str = DEFAULT_SPORTMONKS_BASE_URL,
        timeout: float = 20.0,
        retry_backoff: float = 1.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        cleaned_token = (api_token or "").strip()
        if not cleaned_token:
            raise ValueError("SPORTMONKS_API_TOKEN is required for live Sportmonks queries.")
        self._token = cleaned_token
        self._retry_backoff = max(0.0, retry_backoff)
        resolved_base_url = (base_url or DEFAULT_SPORTMONKS_BASE_URL).strip().rstrip("/")
        self._client = httpx.Client(
            base_url=resolved_base_url,
            headers={
                "Authorization": self._token,
                "Accept": "application/json",
            },
            timeout=timeout,
            transport=transport,
        )

    def __enter__(self) -> "SportmonksClient":
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.close()

    def close(self) -> None:
        self._client.close()

    def _sanitize_text(self, raw: str | None) -> str:
        if not raw:
            return ""
        redacted = str(raw).replace(self._token, "[REDACTED]")
        collapsed = re.sub(r"\s+", " ", redacted).strip()
        return collapsed[:200]

    def _extract_error_detail(self, response: httpx.Response) -> str:
        try:
            body = response.json()
            if isinstance(body, dict):
                msg = body.get("message") or body.get("error")
                if msg:
                    return self._sanitize_text(str(msg))
        except ValueError:
            pass
        return self._sanitize_text(response.text) or f"status {response.status_code}"

    def _get(self, path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        safe_params: dict[str, Any] | None = None
        if params:
            # Never permit token transmission in query string
            safe_params = {k: v for k, v in params.items() if k.lower() != "api_token"}

        for attempt in range(3):
            network_err_type: str | None = None
            try:
                response = self._client.get(path, params=safe_params)
            except httpx.HTTPError as exc:
                network_err_type = exc.__class__.__name__
            if network_err_type is not None:
                raise SportmonksError(
                    f"Sportmonks request failed on {path} ({network_err_type})."
                )

            if response.status_code == 429 or response.status_code >= 500:
                if attempt < 2 and self._retry_backoff > 0:
                    time.sleep(self._retry_backoff * (attempt + 1))
                if attempt < 2:
                    continue
                detail = self._extract_error_detail(response)
                raise SportmonksError(
                    f"Sportmonks HTTP {response.status_code} after retries on {path}: {detail}"
                )

            if response.status_code >= 400:
                detail = self._extract_error_detail(response)
                raise SportmonksError(
                    f"Sportmonks HTTP {response.status_code} on {path}: {detail}"
                )

            try:
                payload = response.json()
            except ValueError:
                raise SportmonksError(
                    f"Sportmonks returned non-JSON payload on {path}."
                ) from None

            if not isinstance(payload, dict):
                raise SportmonksError(
                    f"Sportmonks returned unexpected JSON root on {path}."
                )
            return payload

        raise SportmonksError(f"Sportmonks failed after retries on {path}.")

    def fetch_team_squad(
        self,
        team_id: int,
        reference_date: date | None = None,
    ) -> list[dict[str, Any]]:
        """
        Fetch and normalize team squad from `/squads/teams/{team_id}?include=player;position`.
        Returns dicts with `external_id`, `name`, `age`, `date_of_birth`, `position`, and `shirt_number`.
        """
        if int(team_id) <= 0:
            raise ValueError("team_id must be a positive integer.")

        payload = self._get(
            f"/squads/teams/{int(team_id)}",
            params={"include": "player;position"},
        )
        raw_data = payload.get("data")
        if isinstance(raw_data, dict):
            entries = raw_data.get("squad") or []
        elif isinstance(raw_data, list):
            entries = raw_data
        else:
            entries = []

        normalized: list[dict[str, Any]] = []
        seen_ids: set[str] = set()

        for entry in entries:
            if not isinstance(entry, dict):
                continue
            player_obj = entry.get("player") if isinstance(entry.get("player"), dict) else {}
            raw_name = (
                player_obj.get("display_name")
                or player_obj.get("common_name")
                or player_obj.get("name")
                or entry.get("display_name")
                or entry.get("name")
            )
            name = clean_display_name(raw_name)
            if not name:
                continue

            raw_pid = player_obj.get("id") or entry.get("player_id") or entry.get("id")
            if raw_pid is not None:
                ext_id = f"sportmonks-player-{raw_pid}"
            else:
                slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
                ext_id = f"sportmonks-player-{slug}"

            if ext_id in seen_ids:
                continue
            seen_ids.add(ext_id)

            dob_raw = player_obj.get("date_of_birth") or entry.get("date_of_birth")
            dob_str, age = compute_age_from_dob(dob_raw, reference_date=reference_date)
            if age is None and isinstance(player_obj.get("age"), int):
                age = player_obj["age"]

            position_code = map_sportmonks_position(
                position_raw=entry.get("position") or player_obj.get("position"),
                detailed_position_raw=(
                    entry.get("detailed_position")
                    or entry.get("detailedPosition")
                    or player_obj.get("detailed_position")
                    or player_obj.get("detailedPosition")
                ),
                position_id=entry.get("position_id") or player_obj.get("position_id"),
                detailed_position_id=(
                    entry.get("detailed_position_id")
                    or player_obj.get("detailed_position_id")
                ),
            )

            raw_jersey = entry.get("jersey_number")
            shirt_number: int | None = None
            if raw_jersey is not None and raw_jersey != "":
                try:
                    shirt_number = int(raw_jersey)
                except (TypeError, ValueError):
                    shirt_number = None

            normalized.append(
                {
                    "external_id": ext_id,
                    "name": name,
                    "age": age,
                    "date_of_birth": dob_str,
                    "position": position_code,
                    "shirt_number": shirt_number,
                }
            )

        return normalized

    def fetch_team_transfers(self, team_id: int) -> list[dict[str, Any]]:
        """Fetch team transfers from `/transfers/teams/{team_id}`."""
        if int(team_id) <= 0:
            raise ValueError("team_id must be a positive integer.")

        payload = self._get(f"/transfers/teams/{int(team_id)}")
        raw_data = payload.get("data")
        if not isinstance(raw_data, list):
            return []
        return [item for item in raw_data if isinstance(item, dict)]
