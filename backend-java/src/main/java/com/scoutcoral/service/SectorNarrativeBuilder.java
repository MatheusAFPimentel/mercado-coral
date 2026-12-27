package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Priority;
import com.scoutcoral.dto.CareerSeasonDto;
import com.scoutcoral.dto.PositionDiagnosisResponse.*;
import com.scoutcoral.service.PositionDiagnosisProfile.MetricSpec;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.OptionalDouble;

/**
 * SPEC-024: Builds the 5-dimension summaries, multi-problem {@link DiagnosisIssueDto} list,
 * overall severity, and executive headline verdict for any of the 7 positions.
 */
@Component
public class SectorNarrativeBuilder {

    public static final int CURRENT_SEASON_YEAR = 2026;
    public static final int PREV_SEASON_YEAR = PlayerDiagnosisEvaluator.PREV_SEASON_YEAR;
    public static final int MIN_VALID_SAMPLE_MINUTES = PlayerDiagnosisEvaluator.MIN_VALID_SAMPLE_MINUTES;

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

    public QuantitativeCoverageDto buildQuantitativeCoverage(
            PositionDiagnosisProfile profile,
            List<DiagnosedPlayerDto> players,
            int versatileCoverCount
    ) {
        int total = players.size();
        int youth = (int) players.stream().filter(DiagnosedPlayerDto::youthPromoted).count();
        int pro = total - youth;
        boolean hasGap = total < profile.idealCount() || pro < profile.minProCount();

        String auxPoliv = versatileCoverCount > 0
                ? " (+" + versatileCoverCount + " poliv. fora da contagem principal)"
                : "";

        String summary;
        if (total == 0) {
            summary = String.format(
                    PT_BR,
                    "Nenhum %s de ofício cadastrado (meta: %d %s sendo ao menos %d profissionais)%s.",
                    profile.singularLabel(),
                    profile.idealCount(),
                    profile.pluralLabel(),
                    profile.minProCount(),
                    auxPoliv
            );
        } else if (hasGap) {
            summary = String.format(
                    PT_BR,
                    "%d/%d %s cadastrados (%d %s + %d Base Sub-20) — abaixo do mínimo seguro de %d no setor com %d profissionais%s.",
                    total,
                    profile.idealCount(),
                    profile.pluralLabel(),
                    pro,
                    pro == 1 ? "profissional" : "profissionais",
                    youth,
                    profile.idealCount(),
                    profile.minProCount(),
                    auxPoliv
            );
        } else {
            summary = String.format(
                    PT_BR,
                    "%d/%d na meta numérica (%d %s + %d Base Sub-20)%s.",
                    total,
                    profile.idealCount(),
                    pro,
                    pro == 1 ? "profissional" : "profissionais",
                    youth,
                    auxPoliv
            );
        }

        return new QuantitativeCoverageDto(
                profile.idealCount(),
                total,
                pro,
                youth,
                versatileCoverCount,
                hasGap,
                summary
        );
    }

    public SportQualityDto buildSportQuality(
            PositionDiagnosisProfile profile,
            List<DiagnosedPlayerDto> players
    ) {
        List<DiagnosedPlayerDto> evaluable = players.stream()
                .filter(DiagnosedPlayerDto::hasValidTechnicalSample)
                .toList();

        int current2026StarterLevelCount = (int) evaluable.stream()
                .filter(p -> deliversStarterOrSolidRegularQuality(profile, p))
                .count();

        int provenHistoryCount = (int) players.stream()
                .filter(p -> !evaluable.contains(p) || !deliversStarterOrSolidRegularQuality(profile, p))
                .filter(p -> hasProvenMultiSeasonHistory(profile, p))
                .count();

        int solidOrRegularStarterLevelCount = current2026StarterLevelCount + provenHistoryCount;

        Double weightedRating = computeMinutesWeightedAverageRating(evaluable);
        Double historicalRating = evaluable.isEmpty() ? computeHistoricalWeightedAverageRating(players) : null;
        Double effectiveRating = weightedRating != null ? weightedRating : historicalRating;

        List<DiagnosisMetricDto> sectorMetrics = profile.metrics().stream()
                .map(spec -> {
                    Double avgVal = "avgRating".equals(spec.key())
                            ? effectiveRating
                            : averageMetricAcrossPlayers(evaluable, spec.key(), spec.decimals());
                    boolean hasSampleForMetric = "avgRating".equals(spec.key())
                            ? (!evaluable.isEmpty() || historicalRating != null)
                            : !evaluable.isEmpty();
                    MetricTier tier = spec.classifyTier(avgVal, hasSampleForMetric);
                    return new DiagnosisMetricDto(
                            spec.key(),
                            spec.label(),
                            avgVal,
                            spec.decimals(),
                            spec.suffix(),
                            tier
                    );
                })
                .toList();

        boolean averageBelowReference = !evaluable.isEmpty()
                && weightedRating != null
                && weightedRating < profile.ratingSpec().regularThreshold()
                && provenHistoryCount == 0;

        boolean hasGap = solidOrRegularStarterLevelCount < profile.requiredStarters() || averageBelowReference;

        String summary;
        if (players.isEmpty()) {
            summary = String.format(
                    PT_BR,
                    "Sem %s cadastrados para avaliação técnica em 2026.",
                    profile.pluralLabel()
            );
        } else if (evaluable.isEmpty() && provenHistoryCount == 0) {
            summary = String.format(
                    PT_BR,
                    "Nenhum %s possui amostra técnica válida em 2026 (>= 450 min com métricas preenchidas).",
                    profile.singularLabel()
            );
        } else if (hasGap) {
            summary = String.format(
                    PT_BR,
                    "Apenas %d de %d %s tem pacote técnico comprovado (>= 450 min em 2026 ou lastro sólido 2022–2025) em nível de Série B.",
                    solidOrRegularStarterLevelCount,
                    players.size(),
                    profile.pluralLabel()
            );
        } else if (provenHistoryCount > 0 && current2026StarterLevelCount < profile.requiredStarters()) {
            summary = String.format(
                    PT_BR,
                    "%d %s com qualidade comprovada no histórico recente (2022–2025, ≥ 900' e nota ≥ %.2f), pendente de validação de ritmo/amostra em 2026.",
                    solidOrRegularStarterLevelCount,
                    solidOrRegularStarterLevelCount == 1 ? profile.singularLabel() : profile.pluralLabel(),
                    profile.ratingSpec().regularThreshold()
            );
        } else if (provenHistoryCount > 0) {
            summary = String.format(
                    PT_BR,
                    "%d %s com nível titular/regular sólido (%d em 2026 >= 450' + %d pelo histórico 2022–2025).",
                    solidOrRegularStarterLevelCount,
                    solidOrRegularStarterLevelCount == 1 ? profile.singularLabel() : profile.pluralLabel(),
                    current2026StarterLevelCount,
                    provenHistoryCount
            );
        } else {
            summary = String.format(
                    PT_BR,
                    "%d %s %s pacote técnico válido (>= 450 min em 2026) em nível titular/regular sólido.",
                    solidOrRegularStarterLevelCount,
                    solidOrRegularStarterLevelCount == 1 ? profile.singularLabel() : profile.pluralLabel(),
                    solidOrRegularStarterLevelCount == 1 ? "entrega" : "entregam"
            );
        }

        return new SportQualityDto(
                MIN_VALID_SAMPLE_MINUTES,
                evaluable.size(),
                solidOrRegularStarterLevelCount,
                effectiveRating,
                sectorMetrics,
                hasGap,
                summary
        );
    }

    public DepthHierarchyDto buildDepthHierarchy(
            PositionDiagnosisProfile profile,
            List<DiagnosedPlayerDto> players
    ) {
        int starters = (int) players.stream()
                .filter(p -> p.hierarchyRole() == HierarchyRole.STARTER)
                .count();
        int candidatesPrev = (int) players.stream()
                .filter(p -> p.hierarchyRole() == HierarchyRole.STARTER_CANDIDATE_PREV_SEASON)
                .count();
        int provenMultiSeasonExtras = (int) players.stream()
                .filter(p -> p.hierarchyRole() != HierarchyRole.STARTER
                        && p.hierarchyRole() != HierarchyRole.STARTER_CANDIDATE_PREV_SEASON
                        && hasProvenMultiSeasonHistory(profile, p))
                .count();
        int rotation = (int) players.stream()
                .filter(p -> p.hierarchyRole() == HierarchyRole.ROTATION)
                .count();
        int reserveOrYouth = (int) players.stream()
                .filter(p -> p.hierarchyRole() == HierarchyRole.RESERVE_OR_YOUTH)
                .count();

        int requiredStarters = profile.requiredStarters();
        int requiredReadyDepth = profile.minStarterPlusRotationPro();
        int effectiveStarters = starters + candidatesPrev + provenMultiSeasonExtras;
        int readyProDepth = (int) players.stream()
                .filter(p -> p.hierarchyRole() != HierarchyRole.RESERVE_OR_YOUTH
                        || hasProvenMultiSeasonHistory(profile, p))
                .count();

        boolean hasGap = effectiveStarters < requiredStarters || readyProDepth < requiredReadyDepth;

        String summary;
        if (players.isEmpty()) {
            summary = "Setor vazio: 0 titulares e 0 opções de rotação profissional.";
        } else {
            List<String> parts = new ArrayList<>();
            parts.add(starters + (starters == 1 ? " Titular" : " Titulares"));
            if (candidatesPrev > 0) {
                parts.add(candidatesPrev + (candidatesPrev == 1 ? " Candidato (lastro 2025)" : " Candidatos (lastro 2025)"));
            }
            parts.add(rotation + " Rotação");
            parts.add(reserveOrYouth + " Reserva/Base");
            String breakdown = String.join(" · ", parts);

            if (requiredStarters == 2) {
                if (effectiveStarters < requiredStarters && readyProDepth < requiredReadyDepth) {
                    summary = requiredReadyDepth >= 3
                            ? breakdown + " — falta 2º titular comprovado (2026 ou histórico) e 3ª opção pronta de rotação."
                            : breakdown + " — falta fechar os 2 titulares comprovados (2026 ou histórico) e rotação pronta.";
                } else if (effectiveStarters < requiredStarters) {
                    summary = breakdown + " — falta fechar os 2 titulares com rendimento comprovado.";
                } else if (readyProDepth < requiredReadyDepth) {
                    String starterStatus = starters >= requiredStarters
                            ? "titulares definidos"
                            : "1 titular em 2026 + 1 respaldado pelo histórico";
                    summary = String.format(
                            PT_BR,
                            "%s — %s, mas falta %dª opção pronta de rotação.",
                            breakdown,
                            starterStatus,
                            requiredReadyDepth
                    );
                } else if (starters < requiredStarters) {
                    summary = breakdown + " — titularidade sustentada por lastro recente (2022–2025); validar ritmo em 2026.";
                } else {
                    summary = breakdown + " — hierarquia atendida com titulares e reposição imediata.";
                }
            } else {
                if (effectiveStarters < requiredStarters && readyProDepth < requiredReadyDepth) {
                    summary = String.format(
                            PT_BR,
                            "%s — falta titular comprovado e meta de %d opções prontas no setor.",
                            breakdown,
                            requiredReadyDepth
                    );
                } else if (effectiveStarters < requiredStarters) {
                    summary = breakdown + " — falta titular com rendimento comprovado para assumir a vaga.";
                } else if (readyProDepth < requiredReadyDepth) {
                    String statusPhrase = starters >= requiredStarters
                            ? "titular definido, mas falta atingir %d opções prontas de rotação."
                            : "titular projetado pelo lastro, mas falta atingir %d opções prontas de rotação.";
                    summary = String.format(
                            PT_BR,
                            "%s — " + statusPhrase,
                            breakdown,
                            requiredReadyDepth
                    );
                } else if (starters < requiredStarters) {
                    summary = breakdown + " — titularidade sustentada por lastro recente (2022–2025); validar ritmo em 2026.";
                } else {
                    summary = breakdown + " — hierarquia atendida com titular e reposição imediata.";
                }
            }
        }

        return new DepthHierarchyDto(
                requiredStarters,
                requiredReadyDepth,
                starters,
                candidatesPrev,
                rotation,
                reserveOrYouth,
                hasGap,
                summary
        );
    }

    public AvailabilityRiskDto buildAvailabilityRisk(
            PositionDiagnosisProfile profile,
            List<DiagnosedPlayerDto> players
    ) {
        OptionalDouble avgAgeOpt = players.stream()
                .map(DiagnosedPlayerDto::age)
                .filter(Objects::nonNull)
                .mapToInt(Integer::intValue)
                .average();
        Double averageAge = avgAgeOpt.isPresent()
                ? Math.round(avgAgeOpt.getAsDouble() * 10.0) / 10.0
                : null;

        int unknownContracts = (int) players.stream()
                .filter(p -> p.contractUntil() == null && p.availabilityStatus() != AvailabilityStatus.FREE_AGENT)
                .count();
        int expiringContracts = (int) players.stream()
                .filter(p -> p.availabilityStatus() == AvailabilityStatus.EXPIRING
                        || (p.contractMonthsRemaining() != null && p.contractMonthsRemaining() <= 6))
                .count();
        int medicalAlerts = (int) players.stream()
                .filter(DiagnosedPlayerDto::medicalAlert)
                .count();
        int ageMonitors = (int) players.stream()
                .filter(DiagnosedPlayerDto::ageLoadMonitor)
                .count();

        List<String> alerts = new ArrayList<>();
        if (averageAge != null && averageAge >= 30.0) {
            alerts.add(String.format(PT_BR, "Média etária elevada no setor (%.1f anos).", averageAge));
        }
        for (DiagnosedPlayerDto p : players) {
            if (p.medicalAlert()) {
                String reason = p.lastInjuryReason() != null && !p.lastInjuryReason().isBlank()
                        ? " (" + p.lastInjuryReason().trim() + ")"
                        : "";
                alerts.add(String.format(
                        PT_BR,
                        "%s com alerta médico recente: %d registros no DM%s.",
                        p.name(),
                        p.injuryCountRecent(),
                        reason
                ));
            }
        }
        for (DiagnosedPlayerDto p : players) {
            if (p.ageLoadMonitor() && p.age() != null) {
                alerts.add(String.format(
                        PT_BR,
                        "%s (%d anos): nota de monitoramento de carga física e sucessão.",
                        p.name(),
                        p.age()
                ));
            }
        }
        if (expiringContracts > 0) {
            alerts.add(expiringContracts == 1
                    ? "1 " + profile.singularLabel() + " em reta final de contrato (<= 6 meses)."
                    : expiringContracts + " " + profile.pluralLabel() + " em reta final de contrato (<= 6 meses).");
        }
        if (unknownContracts > 0) {
            alerts.add(unknownContracts == players.size()
                    ? "Vigência contratual não informada publicamente para todos os " + profile.pluralLabel() + " ativos."
                    : String.format(PT_BR, "Contrato não informado para %d de %d %s.", unknownContracts, players.size(), profile.pluralLabel()));
        }

        String summary;
        if (players.isEmpty()) {
            summary = "Sem atletas cadastrados para avaliação contratual ou médica.";
        } else {
            List<String> summaryParts = new ArrayList<>();
            if (averageAge != null) {
                summaryParts.add(String.format(PT_BR, "Idade média %.1f anos", averageAge));
            }
            summaryParts.add(medicalAlerts == 0
                    ? "0 alertas de DM"
                    : medicalAlerts + (medicalAlerts == 1 ? " alerta de DM" : " alertas de DM"));
            if (ageMonitors > 0) {
                summaryParts.add(ageMonitors + " com 34+ anos (atenção ao fôlego)");
            }
            summaryParts.add(unknownContracts > 0
                    ? unknownContracts + "/" + players.size() + " sem contrato informado"
                    : "contratos mapeados");
            summary = String.join(" · ", summaryParts) + ".";
        }

        return new AvailabilityRiskDto(
                averageAge,
                unknownContracts,
                expiringContracts,
                medicalAlerts,
                ageMonitors,
                List.copyOf(alerts),
                summary
        );
    }

    public DataReliabilityDto buildDataReliability(
            PositionDiagnosisProfile profile,
            List<DiagnosedPlayerDto> players
    ) {
        int total = players.size();
        int officialStatsCount = (int) players.stream()
                .filter(DiagnosedPlayerDto::hasOfficialStats)
                .count();
        int validTechnicalSampleCount = (int) players.stream()
                .filter(DiagnosedPlayerDto::hasValidTechnicalSample)
                .count();
        int officialRosterCount = (int) players.stream()
                .filter(p -> p.dataConfidence() == DataConfidence.OFFICIAL)
                .count();
        int newsRumorCount = (int) players.stream()
                .filter(p -> p.dataConfidence() == DataConfidence.NEWS_RUMOR)
                .count();

        List<DiagnosedPlayerDto> activeRosterPlayers = players.stream()
                .filter(p -> p.availabilityStatus() != AvailabilityStatus.FREE_AGENT)
                .toList();
        boolean allContractsUnknown = !activeRosterPlayers.isEmpty()
                && activeRosterPlayers.stream().allMatch(p -> p.contractUntil() == null);

        int withoutValidTech = total - validTechnicalSampleCount;
        boolean halfOrMoreMissingTech = total > 0 && (withoutValidTech * 2 >= total);

        // Only flag INSUFFICIENT_DATA when >= 50% of players lack technical sample (2026 >= 450' + metrics).
        // Contract end dates are unavailable for 100% of public rosters and are already surfaced in sections 4 & 5.
        boolean hasInsufficientDataAlert = halfOrMoreMissingTech;

        List<String> missingItems = new ArrayList<>();
        for (DiagnosedPlayerDto p : players) {
            if (!p.hasOfficialStats()) {
                missingItems.add(p.youthPromoted()
                        ? p.name() + ": sem minutagem profissional oficial em 2026 (Base Sub-20)."
                        : p.name() + ": sem estatísticas oficiais sincronizadas em 2026.");
            } else {
                int min2026 = p.totalMinutes() != null ? p.totalMinutes() : 0;
                List<String> nullKpis = p.metrics().stream()
                        .filter(m -> m.value() == null)
                        .map(DiagnosisMetricDto::label)
                        .toList();
                if (min2026 < MIN_VALID_SAMPLE_MINUTES && !nullKpis.isEmpty()) {
                    missingItems.add(String.format(
                            PT_BR,
                            "%s: amostra curta em 2026 (%,d min < 450') e métricas ausentes (%s).",
                            p.name(),
                            min2026,
                            String.join(", ", nullKpis)
                    ));
                } else if (min2026 < MIN_VALID_SAMPLE_MINUTES) {
                    missingItems.add(String.format(
                            PT_BR,
                            "%s: amostra curta em 2026 (%,d min < 450' exigidos para avaliação plena).",
                            p.name(),
                            min2026
                    ));
                } else if (!nullKpis.isEmpty()) {
                    missingItems.add(String.format(
                            PT_BR,
                            "%s: possui %,d min, mas faltam métricas técnicas na fonte (%s).",
                            p.name(),
                            min2026,
                            String.join(", ", nullKpis)
                    ));
                }
            }
        }
        if (allContractsUnknown) {
            missingItems.add("Data de término de contrato (contractUntil) não divulgada para 100% dos " + profile.pluralLabel() + " ativos.");
        } else {
            long missingContractCount = activeRosterPlayers.stream().filter(p -> p.contractUntil() == null).count();
            if (missingContractCount > 0) {
                missingItems.add(String.format(
                        PT_BR,
                        "Contrato não informado para %d de %d %s ativos.",
                        missingContractCount,
                        activeRosterPlayers.size(),
                        profile.pluralLabel()
                ));
            }
        }

        String summary;
        if (total == 0) {
            summary = "Temporada 2026 (lastro 2025): nenhum atleta cadastrado no setor.";
        } else {
            summary = String.format(
                    PT_BR,
                    "Temporada %d + lastro %d: %d/%d com minutagem oficial · %d/%d com pacote técnico válido (>= 450 min).",
                    CURRENT_SEASON_YEAR,
                    PREV_SEASON_YEAR,
                    officialStatsCount,
                    total,
                    validTechnicalSampleCount,
                    total
            );
        }

        return new DataReliabilityDto(
                CURRENT_SEASON_YEAR,
                PREV_SEASON_YEAR,
                total,
                officialStatsCount,
                validTechnicalSampleCount,
                officialRosterCount,
                newsRumorCount,
                allContractsUnknown,
                hasInsufficientDataAlert,
                List.copyOf(missingItems),
                summary
        );
    }

    public List<DiagnosisIssueDto> buildDiagnosisIssues(
            PositionDiagnosisProfile profile,
            QuantitativeCoverageDto quantitative,
            SportQualityDto sportQuality,
            DepthHierarchyDto depthHierarchy,
            DataReliabilityDto dataReliability
    ) {
        List<DiagnosisIssueDto> issues = new ArrayList<>();

        if (quantitative.hasGap()) {
            boolean severeHeadcountDeficit =
                    (profile.idealCount() - quantitative.totalPrimaryPlayers()) >= 2
                            || quantitative.professionalCount() < Math.max(1, profile.minProCount() - 1)
                            || quantitative.professionalCount() < profile.requiredStarters();
            Priority sev = severeHeadcountDeficit ? Priority.HIGH : Priority.MEDIUM;
            issues.add(new DiagnosisIssueDto(
                    DiagnosisIssueCode.QUANTITATIVE_GAP,
                    "Carência quantitativa",
                    sev,
                    quantitative.summary()
            ));
        }

        if (depthHierarchy.hasGap()) {
            Priority sev = depthHierarchy.starterCount() < profile.requiredStarters() ? Priority.HIGH : Priority.MEDIUM;
            issues.add(new DiagnosisIssueDto(
                    DiagnosisIssueCode.DEPTH_GAP,
                    "Carência de profundidade",
                    sev,
                    depthHierarchy.summary()
            ));
        }

        if (sportQuality.hasGap()) {
            Priority sev = sportQuality.solidOrRegularStarterLevelCount() == 0 ? Priority.HIGH : Priority.MEDIUM;
            issues.add(new DiagnosisIssueDto(
                    DiagnosisIssueCode.QUALITATIVE_GAP,
                    "Carência qualitativa",
                    sev,
                    sportQuality.summary()
            ));
        }

        if (dataReliability.hasInsufficientDataAlert()) {
            issues.add(new DiagnosisIssueDto(
                    DiagnosisIssueCode.INSUFFICIENT_DATA,
                    "Dados insuficientes",
                    Priority.MEDIUM,
                    buildInsufficientDataDetail(profile, dataReliability)
            ));
        }

        return List.copyOf(issues);
    }

    public Priority computeOverallSeverity(List<DiagnosisIssueDto> issues, AvailabilityRiskDto risk) {
        if (issues.stream().anyMatch(i -> i.severity() == Priority.HIGH)) {
            return Priority.HIGH;
        }
        if (!issues.isEmpty()) {
            return Priority.MEDIUM;
        }
        if (risk.medicalAlertCount() > 0 || risk.expiringContractCount() >= 2) {
            return Priority.MEDIUM;
        }
        return Priority.LOW;
    }

    public String buildHeadlineVerdict(
            PositionDiagnosisProfile profile,
            List<DiagnosedPlayerDto> players,
            List<DiagnosisIssueDto> issues,
            QuantitativeCoverageDto quantitative,
            DepthHierarchyDto depth,
            AvailabilityRiskDto risk
    ) {
        if (players.isEmpty()) {
            return String.format(
                    PT_BR,
                    "Setor sem %s cadastrados — prioridade máxima para contratar titular e reposição.",
                    profile.pluralLabel()
            );
        }

        boolean hasSportGap = issues.stream().anyMatch(i ->
                i.code() == DiagnosisIssueCode.QUANTITATIVE_GAP
                        || i.code() == DiagnosisIssueCode.DEPTH_GAP
                        || i.code() == DiagnosisIssueCode.QUALITATIVE_GAP
        );

        if (!hasSportGap) {
            if (!issues.isEmpty()) {
                return String.format(
                        PT_BR,
                        "Setor de %s equilibrado em campo, mas com dados contratuais ou técnicos pendentes de apuração.",
                        profile.pluralLabel()
                );
            }
            return String.format(
                    PT_BR,
                    "Setor de %s equilibrado em volume, qualidade titular e profundidade para a Série B.",
                    profile.pluralLabel()
            );
        }

        StringBuilder sb = new StringBuilder();
        if (!quantitative.hasGap() && depth.starterCount() < profile.requiredStarters()) {
            if (depth.starterCount() == 0) {
                sb.append(String.format(
                        PT_BR,
                        "Meta numérica atingida (%d/%d), mas nenhum %s sustenta nível e minutagem de titular em 2026",
                        quantitative.totalPrimaryPlayers(),
                        quantitative.idealCount(),
                        profile.singularLabel()
                ));
            } else {
                sb.append(String.format(
                        PT_BR,
                        "Meta numérica atingida (%d/%d), mas só %d %s sustenta nível e minutagem de titular em 2026",
                        quantitative.totalPrimaryPlayers(),
                        quantitative.idealCount(),
                        depth.starterCount(),
                        profile.singularLabel()
                ));
            }
        } else if (quantitative.hasGap()) {
            sb.append(String.format(
                    PT_BR,
                    "Cobertura curta em %s (%d/%d cadastrados, %d %s)",
                    profile.pluralLabel(),
                    quantitative.totalPrimaryPlayers(),
                    quantitative.idealCount(),
                    quantitative.professionalCount(),
                    quantitative.professionalCount() == 1 ? "profissional" : "profissionais"
            ));
        } else {
            sb.append(String.format(
                    PT_BR,
                    "Setor de %s exige reforço para elevar profundidade e competição interna na Série B",
                    profile.pluralLabel()
            ));
        }

        if (risk.averageAge() != null && risk.averageAge() >= 30.0) {
            sb.append(String.format(
                    PT_BR,
                    " — média etária de %.1f anos pede reposição pronta até %d anos.",
                    risk.averageAge(),
                    MarketRecommendationBuilder.SUGGESTED_MAX_AGE
            ));
        } else {
            sb.append(".");
        }

        return sb.toString();
    }

    private static String buildInsufficientDataDetail(PositionDiagnosisProfile profile, DataReliabilityDto rel) {
        List<String> causes = new ArrayList<>();
        int missingTech = rel.totalPlayers() - rel.validTechnicalSampleCount();
        if (rel.totalPlayers() > 0 && missingTech * 2 >= rel.totalPlayers()) {
            causes.add(String.format(
                    PT_BR,
                    "%d de %d %s sem pacote técnico completo (>= 450 min + métricas em 2026)",
                    missingTech,
                    rel.totalPlayers(),
                    profile.pluralLabel()
            ));
        }
        return "Lacunas de apuração: " + String.join("; ", causes) + ".";
    }

    private static boolean deliversStarterOrSolidRegularQuality(
            PositionDiagnosisProfile profile,
            DiagnosedPlayerDto p
    ) {
        if (!p.hasValidTechnicalSample()) {
            return false;
        }
        MetricSpec ratingSpec = profile.ratingSpec();
        int solidOrRegular = (int) p.metrics().stream()
                .filter(m -> m.tier() == MetricTier.SOLID || m.tier() == MetricTier.REGULAR)
                .count();
        int belowCount = (int) p.metrics().stream()
                .filter(m -> m.tier() == MetricTier.BELOW)
                .count();
        if (p.avgRating() != null && p.avgRating() < ratingSpec.regularThreshold()) {
            return false;
        }
        return (p.avgRating() != null && p.avgRating() >= ratingSpec.solidThreshold() && solidOrRegular >= 2)
                || (solidOrRegular >= 3 && belowCount <= 1)
                || (p.avgRating() != null && p.avgRating() >= (ratingSpec.regularThreshold() + 0.15) && solidOrRegular >= 2 && belowCount == 0);
    }

    static boolean hasProvenMultiSeasonHistory(
            PositionDiagnosisProfile profile,
            DiagnosedPlayerDto p
    ) {
        if (p.youthPromoted() || p.careerHistory() == null || p.careerHistory().isEmpty()) {
            return false;
        }
        double ratingFloor = profile.ratingSpec().regularThreshold();
        long provenSeasons = p.careerHistory().stream()
                .filter(cs -> cs.seasonYear() >= 2022 && cs.seasonYear() <= 2025)
                .filter(cs -> cs.totalMinutes() >= 900)
                .filter(cs -> cs.avgRating() != null && cs.avgRating() >= ratingFloor)
                .count();
        return provenSeasons >= 2;
    }

    private static Double computeHistoricalWeightedAverageRating(List<DiagnosedPlayerDto> players) {
        double weightedSum = 0.0;
        long totalWeight = 0L;
        for (DiagnosedPlayerDto p : players) {
            if (p.youthPromoted() || p.careerHistory() == null) {
                continue;
            }
            for (CareerSeasonDto cs : p.careerHistory()) {
                if (cs.seasonYear() >= 2022 && cs.seasonYear() <= 2025
                        && cs.totalMinutes() >= MIN_VALID_SAMPLE_MINUTES
                        && cs.avgRating() != null) {
                    weightedSum += cs.avgRating() * cs.totalMinutes();
                    totalWeight += cs.totalMinutes();
                }
            }
        }
        if (totalWeight == 0L) {
            return null;
        }
        return Math.round((weightedSum / totalWeight) * 100.0) / 100.0;
    }

    private static Double computeMinutesWeightedAverageRating(List<DiagnosedPlayerDto> evaluable) {
        double weightedSum = 0.0;
        long totalWeight = 0L;
        for (DiagnosedPlayerDto p : evaluable) {
            if (p.avgRating() != null && p.totalMinutes() != null && p.totalMinutes() > 0) {
                weightedSum += p.avgRating() * p.totalMinutes();
                totalWeight += p.totalMinutes();
            }
        }
        if (totalWeight == 0L) {
            return null;
        }
        return Math.round((weightedSum / totalWeight) * 100.0) / 100.0;
    }

    private static Double averageMetricAcrossPlayers(
            List<DiagnosedPlayerDto> evaluable,
            String metricKey,
            int decimals
    ) {
        OptionalDouble avg = evaluable.stream()
                .flatMap(p -> p.metrics().stream())
                .filter(m -> metricKey.equals(m.key()))
                .map(DiagnosisMetricDto::value)
                .filter(Objects::nonNull)
                .mapToDouble(Double::doubleValue)
                .average();
        if (avg.isEmpty()) {
            return null;
        }
        double scale = Math.pow(10, decimals);
        return Math.round(avg.getAsDouble() * scale) / scale;
    }
}
