package com.scoutcoral.controller;

import com.scoutcoral.security.AuthenticatedUser;
import com.scoutcoral.service.FreeAgentSuggestionService;
import com.scoutcoral.service.FreeAgentSuggestionService.ReviewRequest;
import com.scoutcoral.service.FreeAgentSuggestionService.SubmitRequest;
import com.scoutcoral.service.FreeAgentSuggestionService.SuggestionDto;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@Validated
@Tag(name = "Sugestões da Comunidade", description = "Sugestões de atletas sem clube enviadas pela torcida e moderadas por administradores")
public class FreeAgentSuggestionController {

    private final FreeAgentSuggestionService suggestionService;

    public FreeAgentSuggestionController(FreeAgentSuggestionService suggestionService) {
        this.suggestionService = suggestionService;
    }

    @PostMapping("/api/v1/scouting/free-agent-suggestions")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Enviar sugestão de atleta sem clube (máx. 3 por dia)")
    public SuggestionDto submit(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestBody SubmitRequest request
    ) {
        return suggestionService.submit(user.id(), request);
    }

    @GetMapping("/api/v1/scouting/free-agent-suggestions/mine")
    @Operation(summary = "Listar sugestões enviadas pelo usuário autenticado")
    public List<SuggestionDto> listMine(@AuthenticationPrincipal AuthenticatedUser user) {
        return suggestionService.listMine(user.id());
    }

    @GetMapping("/api/v1/admin/free-agent-suggestions")
    @Operation(summary = "Listar sugestões pendentes de moderação (ADMIN)")
    public List<SuggestionDto> listPending() {
        return suggestionService.listPendingForAdmin();
    }

    @PostMapping("/api/v1/admin/free-agent-suggestions/{id}/approve")
    @Operation(summary = "Aprovar sugestão e publicar atleta como sem clube (ADMIN)")
    public SuggestionDto approve(
            @PathVariable @Positive Long id,
            @AuthenticationPrincipal AuthenticatedUser admin,
            @RequestBody(required = false) ReviewRequest request
    ) {
        String note = request != null ? request.reviewNote() : null;
        return suggestionService.approve(id, admin.id(), note);
    }

    @PostMapping("/api/v1/admin/free-agent-suggestions/{id}/reject")
    @Operation(summary = "Recusar sugestão da comunidade (ADMIN)")
    public SuggestionDto reject(
            @PathVariable @Positive Long id,
            @AuthenticationPrincipal AuthenticatedUser admin,
            @RequestBody(required = false) ReviewRequest request
    ) {
        String note = request != null ? request.reviewNote() : null;
        return suggestionService.reject(id, admin.id(), note);
    }
}
