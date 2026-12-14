package com.scoutcoral.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "seasons")
public class Season {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "competition_id", nullable = false)
    private Competition competition;

    @Column(name = "season_year", nullable = false)
    private Integer seasonYear;

    @Column(name = "is_current", nullable = false)
    private Boolean isCurrent;

    public Long getId() { return id; }
    public Competition getCompetition() { return competition; }
    public Integer getSeasonYear() { return seasonYear; }
    public Boolean getIsCurrent() { return isCurrent; }
}
