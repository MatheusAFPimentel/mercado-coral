package com.scoutcoral.service;

import com.scoutcoral.domain.Priority;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.PositionDiagnosisResponse.*;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Locale;

/**
 * SPEC-024: Builds market scouting recommendations and {@link SuggestedNeedPresetDto}
 * (enforcing {@code maxAge = 30}) from positional diagnosis findings.
 */
@Component
public class MarketRecommendationBuilder {

    public static final int SUGGESTED_MAX_AGE = 30;
    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

    public SuggestedNeedPresetDto buildSuggestedNeed(
            PositionDiagnosisProfile profile,
            ClubSummaryDto club,
            QuantitativeCoverageDto quantitative,
            DepthHierarchyDto depth,
            AvailabilityRiskDto risk,
            List<DiagnosisIssueDto> issues
    ) {
        Priority priority = (quantitative.hasGap() || depth.hasGap()) ? Priority.HIGH : Priority.MEDIUM;
        double minMinutesPct = depth.starterCount() < profile.requiredStarters() ? 50.0 : 35.0;
        int maxAge = SUGGESTED_MAX_AGE;

        int budget = club.budgetTier() != null ? club.budgetTier() : 2;
        int maxSalaryTier = Math.max(1, Math.min(5, budget));

        List<String> issueLabels = issues.stream()
                .map(DiagnosisIssueDto::label)
                .toList();

        String positionName = profile.position().getLabelPt();
        String roleTarget = depth.starterCount() < profile.requiredStarters()
                ? positionName + " com status de titular imediato para a Série B"
                : positionName + " de rotação pronta para blindar a profundidade do setor";

        StringBuilder notes = new StringBuilder(roleTarget);
        if (!issueLabels.isEmpty()) {
            notes.append(" (Diagnóstico: ").append(String.join(", ", issueLabels)).append(")");
        }
        if (risk.averageAge() != null && risk.averageAge() >= 30.0) {
            notes.append(String.format(PT_BR, ". Média atual %.1f anos — alvo até %d anos.", risk.averageAge(), maxAge));
        } else {
            notes.append(".");
        }

        String finalNotes = notes.length() > 500 ? notes.substring(0, 497) + "..." : notes.toString();

        return new SuggestedNeedPresetDto(
                profile.position(),
                priority,
                minMinutesPct,
                maxAge,
                maxSalaryTier,
                finalNotes
        );
    }
}
