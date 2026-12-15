import pytest

from scout_etl.db_loader import _sql_float, _sql_str
from scout_etl.demo_dataset import build_santa_cruz_2027_dataset
from scout_etl.models import PlayerMatchStat
from scout_etl.normalizer import (
    aggregate_player_seasons,
    compute_consistency_score,
    compute_per_90,
    normalize_position,
)


def test_normalize_position_maps_bilingual_labels() -> None:
    assert normalize_position("Goalkeeper") == "GOL"
    assert normalize_position("Centre-Back") == "ZAG"
    assert normalize_position("Left-Back") == "LAT"
    assert normalize_position("Defensive Midfielder") == "VOL"
    assert normalize_position("Meia") == "MEI"
    assert normalize_position("Winger") == "PON"
    assert normalize_position("Attacker") == "ATA"
    assert normalize_position(None) == "MEI"


def test_compute_per_90_guards_zero_minutes() -> None:
    assert compute_per_90(5, 0) == 0.0
    assert compute_per_90(5, 450) == 1.0


def test_compute_consistency_score_penalizes_excess_cards() -> None:
    clean = compute_consistency_score(80.0, 0.9, 0.1)
    card_prone = compute_consistency_score(80.0, 0.9, 1.2)
    assert clean > card_prone
    assert 0.0 <= clean <= 100.0


def test_aggregate_player_seasons_builds_accurate_summary() -> None:
    stats = [
        PlayerMatchStat("m1", "p1", "c1", "s1", minutes_played=90, is_starter=True, goals=1),
        PlayerMatchStat("m2", "p1", "c1", "s1", minutes_played=90, is_starter=True, assists=1, yellow_cards=1),
    ]
    summaries = aggregate_player_seasons(stats, {("c1", "s1"): 270})
    assert len(summaries) == 1
    s = summaries[0]
    assert s.matches_played == 2
    assert s.total_minutes == 180
    assert s.minutes_pct == 66.67
    assert s.goals_per_90 == 0.5
    assert s.assists_per_90 == 0.5
    assert s.cards_per_90 == 0.5


def test_demo_dataset_generates_coherent_santa_cruz_mvp() -> None:
    dataset = build_santa_cruz_2027_dataset()
    assert len(dataset.clubs) >= 15
    assert len(dataset.players) >= 35
    santa_stints = [s for s in dataset.stints if s.club_external_id == "club-sta"]
    assert len(santa_stints) == 15
    assert len(dataset.club_needs) == 4


def test_demo_dataset_contract_status_and_dates_are_coherent() -> None:
    dataset = build_santa_cruz_2027_dataset()
    for stint in dataset.stints:
        if stint.availability_status == "FREE_AGENT":
            assert stint.contract_until is None, f"FREE_AGENT {stint.player_external_id} must not have contract_until"
            assert stint.shirt_number is None, f"FREE_AGENT {stint.player_external_id} must not have active shirt_number"
        elif stint.availability_status == "EXPIRING":
            assert stint.contract_until is not None
            assert stint.contract_until <= "2027-07-31", (
                f"EXPIRING {stint.player_external_id} has unexpected date {stint.contract_until}"
            )
        elif stint.availability_status == "ACTIVE":
            assert stint.contract_until is not None
            assert stint.contract_until >= "2027-11-30", (
                f"ACTIVE {stint.player_external_id} has unexpected date {stint.contract_until}"
            )


def test_sql_str_rejects_nul_byte_and_escapes_quotes() -> None:
    assert _sql_str("O'Connor") == "'O''Connor'"
    assert _sql_str(None) == "NULL"
    with pytest.raises(ValueError, match="NUL byte"):
        _sql_str("bad\x00value")


def test_sql_float_validates_finite_values() -> None:
    assert _sql_float(None) == "NULL"
    assert _sql_float(75.5) == "75.50"
    assert _sql_float(0) == "0.00"
    for invalid in (float("nan"), float("inf"), float("-inf")):
        with pytest.raises(ValueError, match="Non-finite float"):
            _sql_float(invalid)
