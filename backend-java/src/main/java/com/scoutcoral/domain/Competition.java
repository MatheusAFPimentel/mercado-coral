package com.scoutcoral.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "competitions")
public class Competition {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "external_id", unique = true, length = 64)
    private String externalId;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, length = 80)
    private String country;

    @Column(name = "tier_level", nullable = false)
    private Integer tierLevel;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public Long getId() { return id; }
    public String getExternalId() { return externalId; }
    public String getName() { return name; }
    public String getCountry() { return country; }
    public Integer getTierLevel() { return tierLevel; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
