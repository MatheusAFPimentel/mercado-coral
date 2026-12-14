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
