package com.scoutcoral.controller;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Position;
import com.scoutcoral.dto.ScoutingRecommendationResponse;
import com.scoutcoral.dto.ShortlistItemDto;
import com.scoutcoral.dto.ShortlistUpsertRequest;
import com.scoutcoral.service.ScoutingRecommendationService;
import com.scoutcoral.service.ShortlistService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/scouting")
@Tag(name = "Radar & Shortlist", description = "Motor de recomendação multi-critério e shortlist de contratações")
public class ScoutingController {

    private final ScoutingRecommendationService recommendationService;
    private final ShortlistService shortlistService;

    public ScoutingController(
            ScoutingRecommendationService recommendationService,
            ShortlistService shortlistService
    ) {
        this.recommendationService = recommendationService;
        this.shortlistService = shortlistService;
    }

    @GetMapping("/recommendations")
    @Operation(summary = "Ranqueia jogadores do mercado por FitScore para uma carência e orçamento")
    public ScoutingRecommendationResponse getRecommendations(
            @RequestParam Long clubId,
            @RequestParam(required = false) Position position,
            @RequestParam(required = false) Integer maxSalaryTier,
            @RequestParam(required = false) Integer maxAge,
            @RequestParam(required = false) Double minMinutesPct,
            @RequestParam(required = false) AvailabilityStatus availability,
            @RequestParam(defaultValue = "15") int limit
    ) {
        return recommendationService.recommendPlayers(
                clubId, position, maxSalaryTier, maxAge, minMinutesPct, availability, limit
        );
    }

    @GetMapping("/shortlists")
    @Operation(summary = "Lista os alvos salvos na shortlist de um clube")
    public List<ShortlistItemDto> listShortlist(@RequestParam Long clubId) {
        return shortlistService.listShortlistByClub(clubId);
    }

    @PutMapping("/shortlists")
    @Operation(summary = "Salva ou atualiza o status de um candidato na shortlist do clube")
    public ShortlistItemDto upsertShortlist(@Valid @RequestBody ShortlistUpsertRequest request) {
        return shortlistService.upsertShortlist(request);
    }
}
