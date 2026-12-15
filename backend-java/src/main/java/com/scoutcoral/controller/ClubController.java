package com.scoutcoral.controller;

import com.scoutcoral.dto.ClubNeedCreateRequest;
import com.scoutcoral.dto.ClubNeedDto;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.SquadAnalysisResponse;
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
    private final ShortlistService shortlistService;

    public ClubController(SquadAnalysisService squadAnalysisService, ShortlistService shortlistService) {
        this.squadAnalysisService = squadAnalysisService;
        this.shortlistService = shortlistService;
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

    @PostMapping("/{clubId}/needs")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Registra uma nova carência de contratação para o clube")
    public ClubNeedDto createClubNeed(
            @PathVariable @Positive Long clubId,
            @Valid @RequestBody ClubNeedCreateRequest request
    ) {
        return shortlistService.createClubNeed(clubId, request);
    }

    @PutMapping("/{clubId}/needs/{needId}")
    @Operation(summary = "Atualiza uma carência existente do clube")
    public ClubNeedDto updateClubNeed(
            @PathVariable @Positive Long clubId,
            @PathVariable @Positive Long needId,
            @Valid @RequestBody ClubNeedCreateRequest request
    ) {
        return shortlistService.updateClubNeed(clubId, needId, request);
    }

    @DeleteMapping("/{clubId}/needs/{needId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove uma carência do clube")
    public void deleteClubNeed(
            @PathVariable @Positive Long clubId,
            @PathVariable @Positive Long needId
    ) {
        shortlistService.deleteClubNeed(clubId, needId);
    }
}
