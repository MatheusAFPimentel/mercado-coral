package com.scoutcoral.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "club_needs")
public class ClubNeed {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "club_id", nullable = false)
    private Club club;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "season_id", nullable = false)
    private Season season;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Position position;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Priority priority;

    @Column(name = "min_minutes_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal minMinutesPct;

    @Column(name = "max_age", nullable = false)
    private Integer maxAge;

    @Column(name = "max_salary_tier", nullable = false)
    private Integer maxSalaryTier;

    @Column(length = 500)
    private String notes;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public Long getId() { return id; }
    public Club getClub() { return club; }
    public void setClub(Club club) { this.club = club; }
    public Season getSeason() { return season; }
    public void setSeason(Season season) { this.season = season; }
    public Position getPosition() { return position; }
    public void setPosition(Position position) { this.position = position; }
    public Priority getPriority() { return priority; }
    public void setPriority(Priority priority) { this.priority = priority; }
    public BigDecimal getMinMinutesPct() { return minMinutesPct; }
    public void setMinMinutesPct(BigDecimal minMinutesPct) { this.minMinutesPct = minMinutesPct; }
    public Integer getMaxAge() { return maxAge; }
    public void setMaxAge(Integer maxAge) { this.maxAge = maxAge; }
    public Integer getMaxSalaryTier() { return maxSalaryTier; }
    public void setMaxSalaryTier(Integer maxSalaryTier) { this.maxSalaryTier = maxSalaryTier; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
