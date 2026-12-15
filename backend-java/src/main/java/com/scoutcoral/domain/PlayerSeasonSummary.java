package com.scoutcoral.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "player_season_summaries")
public class PlayerSeasonSummary {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "player_id", nullable = false)
    private Player player;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "club_id", nullable = false)
    private Club club;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "season_id", nullable = false)
    private Season season;

    @Column(name = "matches_played", nullable = false)
    private Integer matchesPlayed;

    @Column(name = "matches_started", nullable = false)
    private Integer matchesStarted;

    @Column(name = "total_minutes", nullable = false)
    private Integer totalMinutes;

    @Column(name = "minutes_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal minutesPct;

    @Column(nullable = false)
    private Integer goals;

    @Column(nullable = false)
    private Integer assists;

    @Column(name = "goals_per_90", nullable = false, precision = 5, scale = 2)
    private BigDecimal goalsPer90;

    @Column(name = "assists_per_90", nullable = false, precision = 5, scale = 2)
    private BigDecimal assistsPer90;

    @Column(name = "cards_per_90", nullable = false, precision = 5, scale = 2)
    private BigDecimal cardsPer90;

    @Column(name = "consistency_score", nullable = false, precision = 5, scale = 2)
    private BigDecimal consistencyScore;

    @Column(name = "prev_season_year")
    private Integer prevSeasonYear;

    @Column(name = "prev_season_matches")
    private Integer prevSeasonMatches;

    @Column(name = "prev_season_minutes")
    private Integer prevSeasonMinutes;

    @Enumerated(EnumType.STRING)
    @Column(name = "data_confidence", nullable = false, length = 20)
    private DataConfidence dataConfidence = DataConfidence.UNAVAILABLE;

    @Column(name = "data_source", length = 120)
    private String dataSource;

    @Column(name = "source_note", length = 300)
    private String sourceNote;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public Long getId() { return id; }
    public Player getPlayer() { return player; }
    public Club getClub() { return club; }
    public Season getSeason() { return season; }
    public Integer getMatchesPlayed() { return matchesPlayed; }
    public Integer getMatchesStarted() { return matchesStarted; }
    public Integer getTotalMinutes() { return totalMinutes; }
    public BigDecimal getMinutesPct() { return minutesPct; }
    public Integer getGoals() { return goals; }
    public Integer getAssists() { return assists; }
    public BigDecimal getGoalsPer90() { return goalsPer90; }
    public BigDecimal getAssistsPer90() { return assistsPer90; }
    public BigDecimal getCardsPer90() { return cardsPer90; }
    public BigDecimal getConsistencyScore() { return consistencyScore; }
    public Integer getPrevSeasonYear() { return prevSeasonYear; }
    public Integer getPrevSeasonMatches() { return prevSeasonMatches; }
    public Integer getPrevSeasonMinutes() { return prevSeasonMinutes; }
    public DataConfidence getDataConfidence() { return dataConfidence; }
    public String getDataSource() { return dataSource; }
    public String getSourceNote() { return sourceNote; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
