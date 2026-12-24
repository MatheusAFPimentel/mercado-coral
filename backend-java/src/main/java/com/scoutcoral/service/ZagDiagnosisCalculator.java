package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;
import com.scoutcoral.dto.ClubNeedDto;
import com.scoutcoral.dto.ClubSummaryDto;
import com.scoutcoral.dto.PositionDiagnosisResponse;
import com.scoutcoral.dto.PositionDiagnosisResponse.*;
import com.scoutcoral.dto.SquadPlayerDto;
import org.springframework.stereotype.Component;

import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Pure, deterministic calculator for SPEC-023 positional diagnosis of Zagueiros (ZAG).
 *
 * <p>Data integrity guarantees:
 * <ul>
 *   <li>Absent metrics remain {@code null} and are never coerced to {@code 0}.</li>
 *   <li>Minimum 2026 sample of {@code 450} minutes is required before judging technical quality.</li>
 *   <li>{@code NEWS_RUMOR} provenance is surfaced as an informational badge only and never triggers
 *       {@code INSUFFICIENT_DATA} on its own.</li>
 * </ul>
 */
@Component
public class ZagDiagnosisCalculator {

    public static final int IDEAL_ZAG_COUNT = 4;
    public static final int MIN_PRO_ZAG_COUNT = 3;
    public static final int REQUIRED_STARTERS = 2;
    public static final int REQUIRED_READY_DEPTH = 3;
    public static final int MIN_VALID_SAMPLE_MINUTES = 450;
    public static final int STARTER_MIN_MINUTES_2026 = 900;
    public static final double STARTER_MIN_MINUTES_PCT_2026 = 50.0;
    public static final int STARTER_CANDIDATE_PREV_SEASON_MINUTES = 1800;
    public static final int ROTATION_PREV_SEASON_MINUTES = 700;
    public static final int MEDICAL_ALERT_THRESHOLD = 2;
    public static final int AGE_LOAD_MONITOR_THRESHOLD = 34;
    public static final int SUGGESTED_MAX_AGE = 30;
    public static final int CURRENT_SEASON_YEAR = 2026;
    public static final int PREV_SEASON_YEAR = 2025;

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
    private static final DateTimeFormatter CONTRACT_DATE_FMT = DateTimeFormatter.ofPattern("MM/yyyy");

    public PositionDiagnosisResponse calculate(
            ClubSummaryDto club,
            List<SquadPlayerDto> primaryZagPlayers,
            List<SquadPlayerDto> secondaryZagPlayers,
            ClubNeedDto existingZagNeed
    ) {
        Objects.requireNonNull(club, "club must not be null");
        List<SquadPlayerDto> safePrimary = primaryZagPlayers != null ? primaryZagPlayers : List.of();
        List<SquadPlayerDto> safeSecondary = secondaryZagPlayers != null ? secondaryZagPlayers : List.of();

        List<VersatilePlayerDto> versatileCover = safeSecondary.stream()
                .filter(p -> p.primaryPosition() != Position.ZAG && p.secondaryPosition() == Position.ZAG)
                .sorted(Comparator.comparing(SquadPlayerDto::minutesPct, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(SquadPlayerDto::name))
                .map(p -> new VersatilePlayerDto(
                        p.playerId(),
                        p.name(),
                        p.primaryPosition(),
                        p.age(),
                        p.preferredFoot(),
                        p.hasOfficialStats() ? p.totalMinutes() : null,
                        p.hasOfficialStats() ? p.minutesPct() : null
                ))
                .toList();

        List<DiagnosedPlayerDto> diagnosedPlayers = safePrimary.stream()
                .map(this::diagnosePlayer)
                .sorted(Comparator.comparingInt((DiagnosedPlayerDto p) -> hierarchySortRank(p.hierarchyRole()))
                        .thenComparing(DiagnosedPlayerDto::totalMinutes, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(DiagnosedPlayerDto::prevSeasonMinutes, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(DiagnosedPlayerDto::name))
                .toList();

        QuantitativeCoverageDto quantitative = buildQuantitativeCoverage(diagnosedPlayers, versatileCover.size());
        SportQualityDto sportQuality = buildSportQuality(diagnosedPlayers);
        DepthHierarchyDto depthHierarchy = buildDepthHierarchy(diagnosedPlayers);
        AvailabilityRiskDto availabilityRisk = buildAvailabilityRisk(diagnosedPlayers);
        DataReliabilityDto dataReliability = buildDataReliability(diagnosedPlayers);

        List<DiagnosisIssueDto> issues = buildDiagnosisIssues(
                quantitative,
                sportQuality,
                depthHierarchy,
                dataReliability
        );

        Priority overallSeverity = computeOverallSeverity(issues, availabilityRisk);
        String headlineVerdict = buildHeadlineVerdict(
                diagnosedPlayers,
                issues,
                quantitative,
                depthHierarchy,
                availabilityRisk
        );

        SuggestedNeedPresetDto suggestedNeed = buildSuggestedNeed(
                club,
                quantitative,
                depthHierarchy,
                availabilityRisk,
                issues
        );

        return new PositionDiagnosisResponse(
                club,
                Position.ZAG,
                Position.ZAG.getLabelPt(),
                overallSeverity,
                headlineVerdict,
                issues,
                quantitative,
                sportQuality,
                depthHierarchy,
                availabilityRisk,
                dataReliability,
                diagnosedPlayers,
                versatileCover,
                suggestedNeed,
                existingZagNeed
        );
    }

    private DiagnosedPlayerDto diagnosePlayer(SquadPlayerDto p) {
        Integer totalMin = p.hasOfficialStats() ? p.totalMinutes() : null;
        Double minPct = p.hasOfficialStats() ? p.minutesPct() : null;
        boolean meetsSampleMinutes = totalMin != null && totalMin >= MIN_VALID_SAMPLE_MINUTES;

        Double avgRating = p.hasOfficialStats() ? p.avgRating() : null;
        Double duelsWonPct = p.hasOfficialStats() ? p.duelsWonPct() : null;
        Double tacklesPer90 = p.hasOfficialStats() ? p.tacklesPer90() : null;
        Double interceptionsPer90 = p.hasOfficialStats() ? p.interceptionsPer90() : null;
        Double defActionsPer90 = computeDefActionsPer90(tacklesPer90, interceptionsPer90);
        Double passAccuracy = p.hasOfficialStats() ? p.passAccuracy() : null;

        MetricTier ratingTier = classifyRatingTier(avgRating, meetsSampleMinutes);
        MetricTier duelsTier = classifyDuelsTier(duelsWonPct, meetsSampleMinutes);
        MetricTier defActionsTier = classifyDefActionsTier(defActionsPer90, meetsSampleMinutes);
        MetricTier passTier = classifyPassAccuracyTier(passAccuracy, meetsSampleMinutes);

        int filledTechMetricsCount = countNonNull(avgRating, duelsWonPct, defActionsPer90, passAccuracy);
        boolean hasValidTechnicalSample = meetsSampleMinutes && filledTechMetricsCount >= 2;

        int solidOrRegularMetrics = countSolidOrRegular(ratingTier, duelsTier, defActionsTier, passTier);
        boolean meetsStarterTech = (avgRating != null && avgRating >= 6.7) || solidOrRegularMetrics >= 2;

        HierarchyClassification hierarchy = classifyHierarchy(
                p,
                totalMin,
                minPct,
                meetsStarterTech
        );

        String contractDisplayLabel = buildContractDisplayLabel(
                p.availabilityStatus(),
                p.contractUntil(),
                p.contractMonthsRemaining()
        );
        boolean medicalAlert = p.injuryCountRecent() >= MEDICAL_ALERT_THRESHOLD;
        boolean ageLoadMonitor = p.age() != null && p.age() >= AGE_LOAD_MONITOR_THRESHOLD;

        return new DiagnosedPlayerDto(
                p.playerId(),
                p.name(),
                p.photoUrl(),
                p.shirtNumber(),
                p.age(),
                p.preferredFoot(),
                p.heightCm(),
                p.secondaryPosition(),
                p.youthPromoted(),
                hierarchy.role(),
                hierarchy.label(),
                hierarchy.reason(),
                p.hasOfficialStats(),
                hasValidTechnicalSample,
                p.hasOfficialStats() ? p.matchesPlayed() : null,
                p.hasOfficialStats() ? p.matchesStarted() : null,
                totalMin,
                minPct,
                p.hasOfficialStats() ? p.prevSeasonYear() : null,
                p.hasOfficialStats() ? p.prevSeasonMatches() : null,
                p.hasOfficialStats() ? p.prevSeasonMinutes() : null,
                avgRating,
                ratingTier,
                duelsWonPct,
                duelsTier,
                tacklesPer90,
                interceptionsPer90,
                defActionsPer90,
                defActionsTier,
                passAccuracy,
                passTier,
                p.availabilityStatus(),
                p.contractUntil(),
                p.contractMonthsRemaining(),
                contractDisplayLabel,
                p.injuryCountRecent(),
                p.lastInjuryDate(),
                p.lastInjuryReason(),
                medicalAlert,
                ageLoadMonitor,
                p.dataConfidence() != null ? p.dataConfidence() : DataConfidence.UNAVAILABLE,
                p.dataSource(),
                p.sourceNote()
        );
    }

    private record HierarchyClassification(HierarchyRole role, String label, String reason) {}

    private HierarchyClassification classifyHierarchy(
            SquadPlayerDto p,
            Integer totalMin,
            Double minPct,
            boolean meetsStarterTech
    ) {
        if (p.youthPromoted()) {
            return new HierarchyClassification(
                    HierarchyRole.RESERVE_OR_YOUTH,
                    "Reserva / Base Sub-20",
                    "Promovido da Base Sub-20 sem minutagem profissional consolidada."
            );
        }

        int min2026 = totalMin != null ? totalMin : 0;
        double pct2026 = minPct != null ? minPct : 0.0;
        int prevMin = p.prevSeasonMinutes() != null ? p.prevSeasonMinutes() : 0;
        int prevYear = p.prevSeasonYear() != null ? p.prevSeasonYear() : PREV_SEASON_YEAR;

        if (min2026 >= STARTER_MIN_MINUTES_2026
                && pct2026 >= STARTER_MIN_MINUTES_PCT_2026
                && meetsStarterTech) {
            return new HierarchyClassification(
                    HierarchyRole.STARTER,
                    "Titular",
                    String.format(
                            PT_BR,
                            "Titular em 2026 (%,d min · %.0f%%) com entrega técnica validada.",
                            min2026,
                            pct2026
                    )
            );
        }

        if (prevMin >= STARTER_CANDIDATE_PREV_SEASON_MINUTES) {
            return new HierarchyClassification(
                    HierarchyRole.STARTER_CANDIDATE_PREV_SEASON,
                    "Candidato a Titular (lastro " + prevYear + ")",
                    String.format(
                            PT_BR,
                            "Amostra curta em 2026 (%,d min), mas lastro alto em %d (%,d min).",
                            min2026,
                            prevYear,
                            prevMin
                    )
            );
        }

        if (min2026 >= MIN_VALID_SAMPLE_MINUTES || prevMin >= ROTATION_PREV_SEASON_MINUTES) {
            String reason = min2026 >= MIN_VALID_SAMPLE_MINUTES
                    ? String.format(PT_BR, "Opção de rotação profissional (%,d min em 2026).", min2026)
                    : String.format(PT_BR, "Opção de rotação pelo lastro de %d (%,d min).", prevYear, prevMin);
            return new HierarchyClassification(
                    HierarchyRole.ROTATION,
                    "Rotação",
                    reason
            );
        }

        return new HierarchyClassification(
                HierarchyRole.RESERVE_OR_YOUTH,
                "Reserva (baixa minutagem)",
                min2026 > 0
                        ? String.format(PT_BR, "Amostra curta em 2026 (%,d min < 450') e sem lastro forte em %d.", min2026, prevYear)
                        : "Sem minutagem oficial suficiente em 2025/2026 para sustentar rotação imediata."
        );
    }

    private QuantitativeCoverageDto buildQuantitativeCoverage(
            List<DiagnosedPlayerDto> players,
            int versatileCoverCount
    ) {
        int total = players.size();
        int youth = (int) players.stream().filter(DiagnosedPlayerDto::youthPromoted).count();
        int pro = total - youth;
        boolean hasGap = total < IDEAL_ZAG_COUNT || pro < MIN_PRO_ZAG_COUNT;

        String auxPoliv = versatileCoverCount > 0
                ? " (+" + versatileCoverCount + " poliv. fora da contagem principal)"
                : "";

        String summary;
        if (total == 0) {
            summary = "Nenhum zagueiro de ofício cadastrado (meta: 4 zagueiros sendo ao menos 3 profissionais)" + auxPoliv + ".";
        } else if (hasGap) {
            summary = String.format(
                    PT_BR,
                    "%d/%d zagueiros cadastrados (%d %s + %d Base Sub-20) — abaixo do mínimo seguro de %d no setor com %d profissionais%s.",
                    total,
                    IDEAL_ZAG_COUNT,
                    pro,
                    pro == 1 ? "profissional" : "profissionais",
                    youth,
                    IDEAL_ZAG_COUNT,
                    MIN_PRO_ZAG_COUNT,
                    auxPoliv
            );
        } else {
            summary = String.format(
                    PT_BR,
                    "%d/%d na meta numérica (%d profissionais + %d Base Sub-20)%s.",
                    total,
                    IDEAL_ZAG_COUNT,
                    pro,
                    youth,
                    auxPoliv
            );
        }

        return new QuantitativeCoverageDto(
                IDEAL_ZAG_COUNT,
                total,
                pro,
                youth,
                versatileCoverCount,
                hasGap,
                summary
        );
    }

    private SportQualityDto buildSportQuality(List<DiagnosedPlayerDto> players) {
        List<DiagnosedPlayerDto> evaluable = players.stream()
                .filter(DiagnosedPlayerDto::hasValidTechnicalSample)
                .toList();

        int solidOrRegularStarterLevelCount = (int) evaluable.stream()
                .filter(this::deliversStarterOrSolidRegularQuality)
                .count();

        Double weightedRating = computeMinutesWeightedAverageRating(evaluable);
        Double avgDuels = averageNonNull(evaluable.stream().map(DiagnosedPlayerDto::duelsWonPct).toList(), 1);
        Double avgDefActions = averageNonNull(evaluable.stream().map(DiagnosedPlayerDto::defActionsPer90).toList(), 2);
        Double avgPass = averageNonNull(evaluable.stream().map(DiagnosedPlayerDto::passAccuracy).toList(), 1);

        boolean averageBelowReference = !evaluable.isEmpty()
                && weightedRating != null
                && weightedRating < 6.5;

        boolean hasGap = solidOrRegularStarterLevelCount < REQUIRED_STARTERS || averageBelowReference;

        String summary;
        if (players.isEmpty()) {
            summary = "Sem zagueiros cadastrados para avaliação técnica em 2026.";
        } else if (evaluable.isEmpty()) {
            summary = "Nenhum zagueiro possui amostra técnica válida em 2026 (>= 450 min com métricas preenchidas).";
        } else if (hasGap) {
            summary = String.format(
                    PT_BR,
                    "Apenas %d de %d zagueiros tem pacote técnico comprovado (>= 450 min em 2026) em nível titular/regular sólido de Série B.",
                    solidOrRegularStarterLevelCount,
                    players.size()
            );
        } else {
            summary = String.format(
                    PT_BR,
                    "%d zagueiros entregam pacote técnico válido (>= 450 min em 2026) em nível titular/regular sólido.",
                    solidOrRegularStarterLevelCount
            );
        }

        return new SportQualityDto(
                MIN_VALID_SAMPLE_MINUTES,
                evaluable.size(),
                solidOrRegularStarterLevelCount,
                weightedRating,
                avgDuels,
                avgDefActions,
                avgPass,
                hasGap,
                summary
        );
    }

    private boolean deliversStarterOrSolidRegularQuality(DiagnosedPlayerDto p) {
        if (!p.hasValidTechnicalSample()) {
            return false;
        }
        int solidOrRegular = countSolidOrRegular(
                p.avgRatingTier(),
                p.duelsWonTier(),
                p.defActionsTier(),
                p.passAccuracyTier()
        );
        int belowCount = countTier(
                MetricTier.BELOW,
                p.avgRatingTier(),
                p.duelsWonTier(),
                p.defActionsTier(),
                p.passAccuracyTier()
        );
        if (p.avgRating() != null && p.avgRating() < 6.5) {
            return false;
        }
        return (p.avgRating() != null && p.avgRating() >= 6.8 && solidOrRegular >= 2)
                || (solidOrRegular >= 3 && belowCount <= 1)
                || (p.avgRating() != null && p.avgRating() >= 6.65 && solidOrRegular >= 2 && belowCount == 0);
    }

    private DepthHierarchyDto buildDepthHierarchy(List<DiagnosedPlayerDto> players) {
        int starters = (int) players.stream()
                .filter(p -> p.hierarchyRole() == HierarchyRole.STARTER)
                .count();
        int candidatesPrev = (int) players.stream()
                .filter(p -> p.hierarchyRole() == HierarchyRole.STARTER_CANDIDATE_PREV_SEASON)
                .count();
        int rotation = (int) players.stream()
                .filter(p -> p.hierarchyRole() == HierarchyRole.ROTATION)
                .count();
        int reserveOrYouth = (int) players.stream()
                .filter(p -> p.hierarchyRole() == HierarchyRole.RESERVE_OR_YOUTH)
                .count();

        int effectiveStarters = starters;
        int readyProDepth = starters + candidatesPrev + rotation;

        boolean hasGap = effectiveStarters < REQUIRED_STARTERS || readyProDepth < REQUIRED_READY_DEPTH;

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

            if (effectiveStarters < REQUIRED_STARTERS && readyProDepth < REQUIRED_READY_DEPTH) {
                summary = breakdown + " — falta 2º titular comprovado em 2026 e 3ª opção pronta de rotação.";
            } else if (effectiveStarters < REQUIRED_STARTERS) {
                summary = breakdown + " — falta fechar a dupla titular com rendimento comprovado em 2026.";
            } else if (readyProDepth < REQUIRED_READY_DEPTH) {
                summary = breakdown + " — dupla titular definida, mas falta 3º zagueiro pronto de rotação.";
            } else {
                summary = breakdown + " — hierarquia atendida com dupla titular e reposição imediata.";
            }
        }

        return new DepthHierarchyDto(
                REQUIRED_STARTERS,
                REQUIRED_READY_DEPTH,
                starters,
                candidatesPrev,
                rotation,
                reserveOrYouth,
                hasGap,
                summary
        );
    }

    private AvailabilityRiskDto buildAvailabilityRisk(List<DiagnosedPlayerDto> players) {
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
                    ? "1 zagueiro em reta final de contrato (<= 6 meses)."
                    : expiringContracts + " zagueiros em reta final de contrato (<= 6 meses).");
        }
        if (unknownContracts > 0) {
            alerts.add(unknownContracts == players.size()
                    ? "Vigência contratual não informada publicamente para todos os zagueiros ativos."
                    : String.format(PT_BR, "Contrato não informado para %d de %d zagueiros.", unknownContracts, players.size()));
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
                summaryParts.add(ageMonitors + " com 34+ anos (monitorar carga)");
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

    private DataReliabilityDto buildDataReliability(List<DiagnosedPlayerDto> players) {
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

        // User Decision 3: NEWS_RUMOR is purely informational and NEVER triggers INSUFFICIENT_DATA on its own.
        boolean hasInsufficientDataAlert = halfOrMoreMissingTech || allContractsUnknown;

        List<String> missingItems = new ArrayList<>();
        for (DiagnosedPlayerDto p : players) {
            if (!p.hasOfficialStats()) {
                missingItems.add(p.youthPromoted()
                        ? p.name() + ": sem minutagem profissional oficial em 2026 (Base Sub-20)."
                        : p.name() + ": sem estatísticas oficiais sincronizadas em 2026.");
            } else {
                int min2026 = p.totalMinutes() != null ? p.totalMinutes() : 0;
                List<String> nullKpis = collectNullZagKpiLabels(p);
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
            missingItems.add("Data de término de contrato (contractUntil) não divulgada para 100% dos zagueiros ativos.");
        } else {
            long missingContractCount = activeRosterPlayers.stream().filter(p -> p.contractUntil() == null).count();
            if (missingContractCount > 0) {
                missingItems.add(String.format(
                        PT_BR,
                        "Contrato não informado para %d de %d zagueiros ativos.",
                        missingContractCount,
                        activeRosterPlayers.size()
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

    private List<String> collectNullZagKpiLabels(DiagnosedPlayerDto p) {
        List<String> missing = new ArrayList<>();
        if (p.avgRating() == null) missing.add("Nota");
        if (p.duelsWonPct() == null) missing.add("% Duelos");
        if (p.defActionsPer90() == null) missing.add("Desarmes+Interc./90");
        if (p.passAccuracy() == null) missing.add("% Passe");
        return missing;
    }

    private List<DiagnosisIssueDto> buildDiagnosisIssues(
            QuantitativeCoverageDto quantitative,
            SportQualityDto sportQuality,
            DepthHierarchyDto depthHierarchy,
            DataReliabilityDto dataReliability
    ) {
        List<DiagnosisIssueDto> issues = new ArrayList<>();

        if (quantitative.hasGap()) {
            Priority sev = (quantitative.totalPrimaryPlayers() <= 2 || quantitative.professionalCount() < 2)
                    ? Priority.HIGH
                    : Priority.MEDIUM;
            issues.add(new DiagnosisIssueDto(
                    DiagnosisIssueCode.QUANTITATIVE_GAP,
                    "Carência quantitativa",
                    sev,
                    quantitative.summary()
            ));
        }

        if (depthHierarchy.hasGap()) {
            Priority sev = depthHierarchy.starterCount() < REQUIRED_STARTERS ? Priority.HIGH : Priority.MEDIUM;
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
                    buildInsufficientDataDetail(dataReliability)
            ));
        }

        return List.copyOf(issues);
    }

    private String buildInsufficientDataDetail(DataReliabilityDto rel) {
        List<String> causes = new ArrayList<>();
        int missingTech = rel.totalPlayers() - rel.validTechnicalSampleCount();
        if (rel.totalPlayers() > 0 && missingTech * 2 >= rel.totalPlayers()) {
            causes.add(String.format(
                    PT_BR,
                    "%d de %d zagueiros sem pacote técnico completo (>= 450 min + métricas em 2026)",
                    missingTech,
                    rel.totalPlayers()
            ));
        }
        if (rel.allContractsUnknown()) {
            causes.add("vigência contratual não informada nos ativos");
        }
        return "Lacunas de apuração: " + String.join("; ", causes) + ".";
    }

    private Priority computeOverallSeverity(List<DiagnosisIssueDto> issues, AvailabilityRiskDto risk) {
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

    private String buildHeadlineVerdict(
            List<DiagnosedPlayerDto> players,
            List<DiagnosisIssueDto> issues,
            QuantitativeCoverageDto quantitative,
            DepthHierarchyDto depth,
            AvailabilityRiskDto risk
    ) {
        if (players.isEmpty()) {
            return "Setor sem zagueiros cadastrados — prioridade máxima para contratar dupla titular e reposição.";
        }

        boolean hasSportGap = issues.stream().anyMatch(i ->
                i.code() == DiagnosisIssueCode.QUANTITATIVE_GAP
                        || i.code() == DiagnosisIssueCode.DEPTH_GAP
                        || i.code() == DiagnosisIssueCode.QUALITATIVE_GAP
        );

        if (!hasSportGap) {
            if (!issues.isEmpty()) {
                return "Zaga equilibrada em campo, mas com dados contratuais ou técnicos pendentes de apuração.";
            }
            return "Zaga equilibrada em volume, qualidade titular e profundidade para a Série B.";
        }

        StringBuilder sb = new StringBuilder();
        if (!quantitative.hasGap() && depth.starterCount() < REQUIRED_STARTERS) {
            sb.append(String.format(
                    PT_BR,
                    "Meta numérica atingida (%d/%d), mas só %d zagueiro sustenta nível e minutagem de titular em 2026",
                    quantitative.totalPrimaryPlayers(),
                    quantitative.idealCount(),
                    depth.starterCount()
            ));
        } else if (quantitative.hasGap()) {
            sb.append(String.format(
                    PT_BR,
                    "Cobertura curta na zaga (%d/%d cadastrados, %d profissionais)",
                    quantitative.totalPrimaryPlayers(),
                    quantitative.idealCount(),
                    quantitative.professionalCount()
            ));
        } else {
            sb.append("Zaga exige reforço para elevar profundidade e competição interna na Série B");
        }

        if (risk.averageAge() != null && risk.averageAge() >= 30.0) {
            sb.append(String.format(PT_BR, " — média etária de %.1f anos pede reposição pronta até %d anos.", risk.averageAge(), SUGGESTED_MAX_AGE));
        } else {
            sb.append(".");
        }

        return sb.toString();
    }

    private SuggestedNeedPresetDto buildSuggestedNeed(
            ClubSummaryDto club,
            QuantitativeCoverageDto quantitative,
            DepthHierarchyDto depth,
            AvailabilityRiskDto risk,
            List<DiagnosisIssueDto> issues
    ) {
        Priority priority = (quantitative.hasGap() || depth.hasGap()) ? Priority.HIGH : Priority.MEDIUM;
        double minMinutesPct = depth.starterCount() < REQUIRED_STARTERS ? 50.0 : 35.0;

        // User Decision 2: suggested maxAge MUST be 30 (never 28) when avgAge >= 30.0 or as default ready Serie B window target.
        int maxAge = SUGGESTED_MAX_AGE;

        int budget = club.budgetTier() != null ? club.budgetTier() : 2;
        int maxSalaryTier = Math.max(1, Math.min(5, budget));

        List<String> issueLabels = issues.stream()
                .map(DiagnosisIssueDto::label)
                .toList();

        String roleTarget = depth.starterCount() < REQUIRED_STARTERS
                ? "Zagueiro com status de titular imediato para fechar a dupla de Série B"
                : "Zagueiro de rotação pronta para blindar a profundidade do setor";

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
                Position.ZAG,
                priority,
                minMinutesPct,
                maxAge,
                maxSalaryTier,
                finalNotes
        );
    }

    static Double computeDefActionsPer90(Double tacklesPer90, Double interceptionsPer90) {
        if (tacklesPer90 == null && interceptionsPer90 == null) {
            return null;
        }
        double sum = (tacklesPer90 != null ? tacklesPer90 : 0.0)
                + (interceptionsPer90 != null ? interceptionsPer90 : 0.0);
        return Math.round(sum * 100.0) / 100.0;
    }

    static MetricTier classifyRatingTier(Double rating, boolean meetsSampleMinutes) {
        if (rating == null) return MetricTier.UNAVAILABLE;
        if (!meetsSampleMinutes) return MetricTier.INSUFFICIENT_SAMPLE;
        if (rating >= 6.8) return MetricTier.SOLID;
        if (rating >= 6.5) return MetricTier.REGULAR;
        return MetricTier.BELOW;
    }

    static MetricTier classifyDuelsTier(Double duelsWonPct, boolean meetsSampleMinutes) {
        if (duelsWonPct == null) return MetricTier.UNAVAILABLE;
        if (!meetsSampleMinutes) return MetricTier.INSUFFICIENT_SAMPLE;
        if (duelsWonPct >= 60.0) return MetricTier.SOLID;
        if (duelsWonPct >= 50.0) return MetricTier.REGULAR;
        return MetricTier.BELOW;
    }

    static MetricTier classifyDefActionsTier(Double defActionsPer90, boolean meetsSampleMinutes) {
        if (defActionsPer90 == null) return MetricTier.UNAVAILABLE;
        if (!meetsSampleMinutes) return MetricTier.INSUFFICIENT_SAMPLE;
        if (defActionsPer90 >= 2.0) return MetricTier.SOLID;
        if (defActionsPer90 >= 1.5) return MetricTier.REGULAR;
        return MetricTier.BELOW;
    }

    static MetricTier classifyPassAccuracyTier(Double passAccuracy, boolean meetsSampleMinutes) {
        if (passAccuracy == null) return MetricTier.UNAVAILABLE;
        if (!meetsSampleMinutes) return MetricTier.INSUFFICIENT_SAMPLE;
        if (passAccuracy >= 85.0) return MetricTier.SOLID;
        if (passAccuracy >= 78.0) return MetricTier.REGULAR;
        return MetricTier.BELOW;
    }

    private static String buildContractDisplayLabel(
            AvailabilityStatus status,
            java.time.LocalDate contractUntil,
            Integer monthsRemaining
    ) {
        if (status == AvailabilityStatus.FREE_AGENT) {
            return "Livre no mercado";
        }
        if (contractUntil == null) {
            return "Contrato não informado";
        }
        String formattedDate = contractUntil.format(CONTRACT_DATE_FMT);
        if (status == AvailabilityStatus.EXPIRING || (monthsRemaining != null && monthsRemaining <= 6)) {
            return monthsRemaining != null
                    ? "Vence em " + formattedDate + " (" + monthsRemaining + "m)"
                    : "Fim de contrato (" + formattedDate + ")";
        }
        if (status == AvailabilityStatus.LOAN) {
            return "Empréstimo até " + formattedDate;
        }
        return "Contrato até " + formattedDate;
    }

    private static int hierarchySortRank(HierarchyRole role) {
        return switch (role) {
            case STARTER -> 0;
            case STARTER_CANDIDATE_PREV_SEASON -> 1;
            case ROTATION -> 2;
            case RESERVE_OR_YOUTH -> 3;
        };
    }

    private static int countNonNull(Object... values) {
        int c = 0;
        for (Object v : values) {
            if (v != null) c++;
        }
        return c;
    }

    private static int countSolidOrRegular(MetricTier... tiers) {
        int c = 0;
        for (MetricTier t : tiers) {
            if (t == MetricTier.SOLID || t == MetricTier.REGULAR) c++;
        }
        return c;
    }

    private static int countTier(MetricTier target, MetricTier... tiers) {
        int c = 0;
        for (MetricTier t : tiers) {
            if (t == target) c++;
        }
        return c;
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

    private static Double averageNonNull(List<Double> values, int decimals) {
        OptionalDouble avg = values.stream()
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
