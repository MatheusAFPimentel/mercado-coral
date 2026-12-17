package com.scoutcoral.domain;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
@Table(name = "player_stints")
public class PlayerStint {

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

    @Column(name = "shirt_number")
    private Integer shirtNumber;

    @Column(name = "contract_until")
    private LocalDate contractUntil;

    @Enumerated(EnumType.STRING)
    @Column(name = "availability_status", nullable = false, length = 20)
    private AvailabilityStatus availabilityStatus;

    @Column(name = "salary_tier_estimate")
    private Integer salaryTierEstimate;

    @Enumerated(EnumType.STRING)
    @Column(name = "data_confidence", nullable = false, length = 20)
    private DataConfidence dataConfidence = DataConfidence.UNAVAILABLE;

    @Column(name = "data_source", length = 120)
    private String dataSource;

    @Column(name = "source_note", length = 300)
    private String sourceNote;

    @Column(name = "last_transfer_date")
    private LocalDate lastTransferDate;

    @Column(name = "last_transfer_club", length = 120)
    private String lastTransferClub;

    @Column(name = "last_transfer_note", length = 255)
    private String lastTransferNote;

    public Long getId() { return id; }
    public Player getPlayer() { return player; }
    public Club getClub() { return club; }
    public Season getSeason() { return season; }
    public Integer getShirtNumber() { return shirtNumber; }
    public LocalDate getContractUntil() { return contractUntil; }
    public AvailabilityStatus getAvailabilityStatus() { return availabilityStatus; }
    public Integer getSalaryTierEstimate() { return salaryTierEstimate; }
    public DataConfidence getDataConfidence() { return dataConfidence; }
    public String getDataSource() { return dataSource; }
    public String getSourceNote() { return sourceNote; }
    public LocalDate getLastTransferDate() { return lastTransferDate; }
    public String getLastTransferClub() { return lastTransferClub; }
    public String getLastTransferNote() { return lastTransferNote; }
}
