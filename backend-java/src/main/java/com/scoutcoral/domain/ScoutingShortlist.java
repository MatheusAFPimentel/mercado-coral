package com.scoutcoral.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "scouting_shortlists",
    uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "club_need_id", "player_id"})
)
public class ScoutingShortlist {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "club_need_id", nullable = false)
    private ClubNeed clubNeed;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "player_id", nullable = false)
    private Player player;

    @Column(name = "fit_score", nullable = false, precision = 5, scale = 2)
    private BigDecimal fitScore;

    @Column(name = "score_breakdown_json", columnDefinition = "TEXT")
    private String scoreBreakdownJson;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ShortlistStatus status;

    @Column(name = "analyst_notes", length = 500)
    private String analystNotes;

    @Column(name = "consulted_salary_range", length = 120)
    private String consultedSalaryRange;

    @Column(name = "negotiation_stage", length = 40)
    private String negotiationStage;

    @Column(name = "video_url", length = 500)
    private String videoUrl;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public ClubNeed getClubNeed() { return clubNeed; }
    public void setClubNeed(ClubNeed clubNeed) { this.clubNeed = clubNeed; }
    public Player getPlayer() { return player; }
    public void setPlayer(Player player) { this.player = player; }
    public BigDecimal getFitScore() { return fitScore; }
    public void setFitScore(BigDecimal fitScore) { this.fitScore = fitScore; }
    public String getScoreBreakdownJson() { return scoreBreakdownJson; }
    public void setScoreBreakdownJson(String scoreBreakdownJson) { this.scoreBreakdownJson = scoreBreakdownJson; }
    public ShortlistStatus getStatus() { return status; }
    public void setStatus(ShortlistStatus status) { this.status = status; }
    public String getAnalystNotes() { return analystNotes; }
    public void setAnalystNotes(String analystNotes) { this.analystNotes = analystNotes; }
    public String getConsultedSalaryRange() { return consultedSalaryRange; }
    public void setConsultedSalaryRange(String consultedSalaryRange) { this.consultedSalaryRange = consultedSalaryRange; }
    public String getNegotiationStage() { return negotiationStage; }
    public void setNegotiationStage(String negotiationStage) { this.negotiationStage = negotiationStage; }
    public String getVideoUrl() { return videoUrl; }
    public void setVideoUrl(String videoUrl) { this.videoUrl = videoUrl; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
