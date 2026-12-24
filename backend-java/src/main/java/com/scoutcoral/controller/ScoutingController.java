package com.scoutcoral.controller;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.MarketScope;
import com.scoutcoral.domain.OpportunityTier;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.RadarSortBy;
import com.scoutcoral.domain.ScoutingProfile;
import com.scoutcoral.dto.OpportunityResponse;
import com.scoutcoral.dto.ScoutingRecommendationResponse;
import com.scoutcoral.dto.ShortlistItemDto;
import com.scoutcoral.dto.ShortlistUpsertRequest;
import com.scoutcoral.security.AuthenticatedUser;
import com.scoutcoral.service.OpportunityService;
import com.scoutcoral.service.ScoutingRecommendationService;
import com.scoutcoral.service.ShortlistService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@Validated
@RequestMapping("/api/v1/scouting")
@Tag(name = "Radar & Shortlist", description = "Motor de recomendação multi-critério e shortlist de contratações")
public class ScoutingController {

    private final ScoutingRecommendationService recommendationService;
    private final OpportunityService opportunityService;
    private final ShortlistService shortlistService;

    public ScoutingController(
            ScoutingRecommendationService recommendationService,
            OpportunityService opportunityService,
            ShortlistService shortlistService
    ) {
        this.recommendationService = recommendationService;
        this.opportunityService = opportunityService;
        this.shortlistService = shortlistService;
    }

    @GetMapping("/recommendations")
    @Operation(summary = "Ranqueia jogadores do mercado por FitScore para uma carência, perfil e orçamento")
    public ScoutingRecommendationResponse getRecommendations(
            @RequestParam @Positive Long clubId,
            @RequestParam(required = false) Position position,
            @RequestParam(required = false) @Min(1) @Max(5) Integer maxSalaryTier,
            @RequestParam(required = false) @Min(16) @Max(45) Integer minAge,
            @RequestParam(required = false) @Min(16) @Max(45) Integer maxAge,
            @RequestParam(required = false) @DecimalMin("0.0") @DecimalMax("100.0") Double minMinutesPct,
            @RequestParam(required = false) AvailabilityStatus availability,
            @RequestParam(required = false) Foot preferredFoot,
            @RequestParam(required = false, defaultValue = "BALANCED") ScoutingProfile profile,
            @RequestParam(required = false, defaultValue = "false") Boolean preContractOnly,
            @RequestParam(required = false) @Size(max = 100) String competitionName,
            @RequestParam(required = false) @Size(max = 100) String currentClubName,
            @RequestParam(required = false) MarketScope marketScope,
            @RequestParam(required = false) Boolean onlyClubNeeds,
            @RequestParam(required = false) @Size(max = 80) String search,
            @RequestParam(required = false) Boolean realisticOnly,
            @RequestParam(required = false) Boolean hideRecentlyTransferred,
            @RequestParam(required = false) Boolean healthyOnly,
            @RequestParam(required = false) @DecimalMin("0.0") @DecimalMax("10.0") Double minRating,
            @RequestParam(required = false, defaultValue = "FIT_SCORE") RadarSortBy sortBy,
            @RequestParam(defaultValue = "20") @Min(1) @Max(50) int limit,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        Long userId = currentUser != null ? currentUser.id() : null;
        return recommendationService.recommendPlayers(
                clubId,
                position,
                maxSalaryTier,
                minAge,
                maxAge,
                minMinutesPct,
                availability,
                preferredFoot,
                profile,
                preContractOnly,
                competitionName,
                currentClubName,
                marketScope != null ? marketScope : MarketScope.ALL,
                onlyClubNeeds,
                search,
                realisticOnly,
                hideRecentlyTransferred,
                healthyOnly,
                minRating,
                sortBy,
                limit,
                page,
                userId
        );
    }

    @GetMapping("/opportunities")
    @Operation(summary = "Lista oportunidades de mercado na Série A 2026 (empréstimos) e Série C 2025 (destaques)")
    public OpportunityResponse getOpportunities(
            @RequestParam @Positive Long clubId,
            @RequestParam(defaultValue = "SERIE_A_LOAN") OpportunityTier tier,
            @RequestParam(required = false) Position position,
            @RequestParam(required = false) @Min(16) @Max(45) Integer maxAge,
            @RequestParam(defaultValue = "false") Boolean onlyClubNeeds,
            @RequestParam(defaultValue = "20") @Min(1) @Max(50) int limit,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        Long userId = currentUser != null ? currentUser.id() : null;
        return opportunityService.findOpportunities(
                clubId,
                tier,
                position,
                maxAge,
                onlyClubNeeds,
                limit,
                userId
        );
    }

    @GetMapping("/shortlists")
    @Operation(summary = "Lista os alvos salvos na shortlist pessoal do usuário autenticado")
    public List<ShortlistItemDto> listShortlist(
            @RequestParam @Positive Long clubId,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return shortlistService.listShortlistByClub(currentUser.id(), clubId);
    }

    @PutMapping("/shortlists")
    @Operation(summary = "Salva ou atualiza o status de um candidato na shortlist pessoal do usuário autenticado")
    public ShortlistItemDto upsertShortlist(
            @Valid @RequestBody ShortlistUpsertRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return shortlistService.upsertShortlist(currentUser.id(), request);
    }

    @DeleteMapping("/shortlists/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove um item da shortlist pessoal do usuário autenticado")
    public void deleteShortlistEntry(
            @PathVariable @Positive Long id,
            @RequestParam @Positive Long clubId,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        shortlistService.deleteShortlistEntry(currentUser.id(), id, clubId);
    }
}
