package com.scoutcoral.controller;

import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ScoutingProfile;
import com.scoutcoral.dto.HeadToHeadComparisonResponse;
import com.scoutcoral.dto.PlayerComparisonResponse;
import com.scoutcoral.security.AuthenticatedUser;
import com.scoutcoral.service.PlayerComparisonService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Positive;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@Validated
@RequestMapping("/api/v1/players")
@Tag(name = "Comparativo", description = "Comparação lado a lado entre candidato de mercado e elenco atual")
public class PlayerController {

    private final PlayerComparisonService comparisonService;

    public PlayerController(PlayerComparisonService comparisonService) {
        this.comparisonService = comparisonService;
    }

    @GetMapping("/{playerId}/compare")
    @Operation(summary = "Compara o candidato contra os jogadores da mesma posição no clube-alvo")
    public PlayerComparisonResponse compareWithSquad(
            @PathVariable @Positive Long playerId,
            @RequestParam @Positive Long clubId,
            @RequestParam(required = false, defaultValue = "BALANCED") ScoutingProfile profile,
            @RequestParam(required = false) Position position,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        Long userId = currentUser != null ? currentUser.id() : null;
        return comparisonService.compareWithClubSquad(playerId, clubId, profile, position, userId);
    }

    @GetMapping("/compare-head-to-head")
    @Operation(summary = "Comparador 3 vias: Finalista A × Finalista B × Titular de referência do clube-alvo")
    public HeadToHeadComparisonResponse compareHeadToHead(
            @RequestParam @Positive Long clubId,
            @RequestParam @Positive Long playerAId,
            @RequestParam @Positive Long playerBId,
            @RequestParam(required = false, defaultValue = "BALANCED") ScoutingProfile profile,
            @RequestParam(required = false) Position position,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        Long userId = currentUser != null ? currentUser.id() : null;
        return comparisonService.compareHeadToHead(clubId, playerAId, playerBId, profile, position, userId);
    }
}
