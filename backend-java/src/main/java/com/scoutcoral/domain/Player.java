package com.scoutcoral.domain;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "players")
public class Player {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "external_id", unique = true, length = 64)
    private String externalId;

    @Column(nullable = false, length = 140)
    private String name;

    @Column(name = "birth_date")
    private LocalDate birthDate;

    @Column(nullable = false, length = 80)
    private String nationality;

    @Enumerated(EnumType.STRING)
    @Column(name = "primary_position", nullable = false, length = 10)
    private Position primaryPosition;

    @Enumerated(EnumType.STRING)
    @Column(name = "secondary_position", length = 10)
    private Position secondaryPosition;

    @Enumerated(EnumType.STRING)
    @Column(name = "preferred_foot", length = 10)
    private Foot preferredFoot;

    @Column(name = "height_cm")
    private Integer heightCm;

    @Column(name = "photo_url", length = 500)
    private String photoUrl;

    @Enumerated(EnumType.STRING)
    @Column(name = "data_confidence", nullable = false, length = 20)
    private DataConfidence dataConfidence = DataConfidence.UNAVAILABLE;

    @Column(name = "data_source", length = 120)
    private String dataSource;

    @Column(name = "source_note", length = 300)
    private String sourceNote;

    @Column(name = "is_youth_promoted", nullable = false)
    private boolean isYouthPromoted = false;

    @Column(name = "injury_count_recent", nullable = false)
    private int injuryCountRecent = 0;

    @Column(name = "last_injury_date")
    private LocalDate lastInjuryDate;

    @Column(name = "last_injury_reason", length = 160)
    private String lastInjuryReason;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public Long getId() { return id; }
    public String getExternalId() { return externalId; }
    public String getName() { return name; }
    public LocalDate getBirthDate() { return birthDate; }
    public String getNationality() { return nationality; }
    public Position getPrimaryPosition() { return primaryPosition; }
    public Position getSecondaryPosition() { return secondaryPosition; }
    public Foot getPreferredFoot() { return preferredFoot; }
    public Integer getHeightCm() { return heightCm; }
    public String getPhotoUrl() { return photoUrl; }
    public DataConfidence getDataConfidence() { return dataConfidence; }
    public String getDataSource() { return dataSource; }
    public String getSourceNote() { return sourceNote; }
    public boolean isYouthPromoted() { return isYouthPromoted; }
    public int getInjuryCountRecent() { return injuryCountRecent; }
    public LocalDate getLastInjuryDate() { return lastInjuryDate; }
    public String getLastInjuryReason() { return lastInjuryReason; }
    public LocalDateTime getCreatedAt() { return createdAt; }

    public void setExternalId(String externalId) { this.externalId = externalId; }
    public void setName(String name) { this.name = name; }
    public void setNationality(String nationality) { this.nationality = nationality; }
    public void setPrimaryPosition(Position primaryPosition) { this.primaryPosition = primaryPosition; }
    public void setDataConfidence(DataConfidence dataConfidence) { this.dataConfidence = dataConfidence; }
    public void setDataSource(String dataSource) { this.dataSource = dataSource; }
    public void setSourceNote(String sourceNote) { this.sourceNote = sourceNote; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
