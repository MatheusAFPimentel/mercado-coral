package com.scoutcoral.controller;

import com.scoutcoral.domain.Position;
import com.scoutcoral.dto.ClubNeedCreateRequest;
import com.scoutcoral.dto.ClubNeedDto;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.PositionDiagnosisResponse;
import com.scoutcoral.dto.SquadAnalysisResponse;
import com.scoutcoral.service.PositionDiagnosisService;
import com.scoutcoral.service.ScoutingRecommendationService;
import com.scoutcoral.service.ShortlistService;
import com.scoutcoral.service.SquadAnalysisService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@Validated
@RequestMapping("/api/v1/clubs")
@Tag(name = "Clubes & Elenco", description = "Diagnóstico de elenco, detecção de carências e gestão de perfis buscados")
public class ClubController {

    private final SquadAnalysisService squadAnalysisService;
    private final PositionDiagnosisService positionDiagnosisService;
    private final ShortlistService shortlistService;
    private final ScoutingRecommendationService recommendationService;

    public ClubController(
            SquadAnalysisService squadAnalysisService,
            PositionDiagnosisService positionDiagnosisService,
            ShortlistService shortlistService,
            ScoutingRecommendationService recommendationService
    ) {
        this.squadAnalysisService = squadAnalysisService;
        this.positionDiagnosisService = positionDiagnosisService;
        this.shortlistService = shortlistService;
        this.recommendationService = recommendationService;
    }

    @GetMapping
    @Operation(summary = "Lista todos os clubes disponíveis no recorte (Pernambucano + Série B)")
    public List<ClubSummaryDto> listClubs() {
        return squadAnalysisService.listClubs();
    }

    @GetMapping("/focus")
    @Operation(summary = "Retorna o clube foco exclusivo do MVP público (Santa Cruz FC)")
    public ClubSummaryDto getFocusClub() {
        return squadAnalysisService.getFocusClub();
    }

    @GetMapping("/{clubId}/squad-analysis")
    @Operation(summary = "Raio-X do elenco do clube com detecção automática de carências por posição")
    public SquadAnalysisResponse analyzeSquad(@PathVariable @Positive Long clubId) {
        return squadAnalysisService.analyzeClubSquad(clubId);
    }

    @GetMapping("/{clubId}/positions/{position}/diagnosis")
    @Operation(summary = "Diagnóstico estruturado em 5 dimensões para uma posição (Entrega 1: exclusivamente ZAG)")
    public PositionDiagnosisResponse diagnosePosition(
            @PathVariable @Positive Long clubId,
            @PathVariable Position position
    ) {
        return positionDiagnosisService.diagnosePosition(clubId, position);
    }

    @PostMapping("/{clubId}/needs")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Registra uma nova carência de contratação para o clube")
    public ClubNeedDto createClubNeed(
            @PathVariable @Positive Long clubId,
            @Valid @RequestBody ClubNeedCreateRequest request
    ) {
        ClubNeedDto created = shortlistService.createClubNeed(clubId, request);
        squadAnalysisService.evictClubCache(clubId);
        recommendationService.evictMarketCaches();
        return created;
    }

    @PutMapping("/{clubId}/needs/{needId}")
    @Operation(summary = "Atualiza uma carência existente do clube")
    public ClubNeedDto updateClubNeed(
            @PathVariable @Positive Long clubId,
            @PathVariable @Positive Long needId,
            @Valid @RequestBody ClubNeedCreateRequest request
    ) {
        ClubNeedDto updated = shortlistService.updateClubNeed(clubId, needId, request);
        squadAnalysisService.evictClubCache(clubId);
        recommendationService.evictMarketCaches();
        return updated;
    }

    @DeleteMapping("/{clubId}/needs/{needId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove uma carência do clube")
    public void deleteClubNeed(
            @PathVariable @Positive Long clubId,
            @PathVariable @Positive Long needId
    ) {
        shortlistService.deleteClubNeed(clubId, needId);
        squadAnalysisService.evictClubCache(clubId);
        recommendationService.evictMarketCaches();
    }
}
