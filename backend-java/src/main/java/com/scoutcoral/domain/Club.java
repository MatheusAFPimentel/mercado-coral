package com.scoutcoral.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "clubs")
public class Club {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "external_id", unique = true, length = 64)
    private String externalId;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "short_name", nullable = false, length = 20)
    private String shortName;

    @Column(name = "crest_url", length = 500)
    private String crestUrl;

    @Column(length = 10)
    private String state;

    @Column(name = "budget_tier", nullable = false)
    private Integer budgetTier;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public Long getId() { return id; }
    public String getExternalId() { return externalId; }
    public String getName() { return name; }
    public String getShortName() { return shortName; }
    public String getCrestUrl() { return crestUrl; }
    public String getState() { return state; }
    public Integer getBudgetTier() { return budgetTier; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
