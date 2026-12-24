package com.scoutcoral.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(
    name = "player_career_seasons",
    uniqueConstraints = @UniqueConstraint(name = "uq_player_career_season", columnNames = {"player_id", "season_year"})
)
public class PlayerCareerSeason {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "player_id", nullable = false)
    private Player player;

    @Column(name = "season_year", nullable = false)
    private Integer seasonYear;

    @Column(name = "club_name", length = 160)
    private String clubName;

    @Column(name = "competition_name", length = 160)
    private String competitionName;

    @Column(name = "matches_played", nullable = false)
    private Integer matchesPlayed = 0;

    @Column(name = "total_minutes", nullable = false)
    private Integer totalMinutes = 0;

    @Column(name = "goals", nullable = false)
    private Integer goals = 0;

    @Column(name = "assists", nullable = false)
    private Integer assists = 0;

    @Column(name = "avg_rating", precision = 4, scale = 2)
    private BigDecimal avgRating;

    @Column(name = "data_source", length = 120)
    private String dataSource;

    public Long getId() { return id; }
    public Player getPlayer() { return player; }
    public Integer getSeasonYear() { return seasonYear; }
    public String getClubName() { return clubName; }
    public String getCompetitionName() { return competitionName; }
    public Integer getMatchesPlayed() { return matchesPlayed; }
    public Integer getTotalMinutes() { return totalMinutes; }
    public Integer getGoals() { return goals; }
    public Integer getAssists() { return assists; }
    public BigDecimal getAvgRating() { return avgRating; }
    public String getDataSource() { return dataSource; }
}
