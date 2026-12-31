package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.Priority;
import com.scoutcoral.dto.CareerSeasonDto;
import com.scoutcoral.dto.PositionDiagnosisResponse.*;
import com.scoutcoral.service.PositionDiagnosisProfile.MetricSpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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

    public static final int DEFAULT_CURRENT_SEASON_YEAR = PlayerDiagnosisEvaluator.DEFAULT_CURRENT_SEASON_YEAR;
    public static final int MIN_VALID_SAMPLE_MINUTES = PlayerDiagnosisEvaluator.MIN_VALID_SAMPLE_MINUTES;

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

    private final int currentSeasonYear;
    private final int previousSeasonYear;
    private final int historyWindowStartYear;
    private final String historyWindowLabel;

    public SectorNarrativeBuilder() {
        this(DEFAULT_CURRENT_SEASON_YEAR);
    }

    @Autowired
    public SectorNarrativeBuilder(@Value("${scout.season.current-year:2026}") int currentSeasonYear) {
        this.currentSeasonYear = currentSeasonYear;
        this.previousSeasonYear = currentSeasonYear - 1;
        this.historyWindowStartYear = currentSeasonYear - 4;
        this.historyWindowLabel = this.historyWindowStartYear + "–" + this.previousSeasonYear;
    }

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
                ? " (+" + versatileCoverCount + " de outra posição fora dessa conta)"
                : "";

        String summary;
        if (total == 0) {
            summary = String.format(
                    PT_BR,
                    "Nenhum %s cadastrado no elenco (o ideal são %d, com pelo menos %d profissionais)%s.",
                    profile.singularLabel(),
                    profile.idealCount(),
                    profile.minProCount(),
                    auxPoliv
            );
        } else if (hasGap) {
            summary = String.format(
                    PT_BR,
                    "%d de %d %s no elenco (%d %s + %d da Base) — setor curto, o ideal são %d com pelo menos %d profissionais%s.",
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
                    "%d/%d no setor (%d %s + %d da Base) — quantidade ideal preenchida%s.",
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
                    "Sem %s no elenco para avaliar em %d.",
                    profile.pluralLabel(),
                    currentSeasonYear
            );
        } else if (evaluable.isEmpty() && provenHistoryCount == 0) {
            summary = String.format(
                    PT_BR,
                    "Nenhum %s atingiu 450 min em %d com números completos para avaliar.",
                    profile.singularLabel(),
                    currentSeasonYear
            );
        } else if (hasGap) {
            summary = String.format(
                    PT_BR,
                    "Apenas %d de %d %s tem desempenho comprovado (450+ min em %d ou bom histórico %s) para nível de Série B.",
                    solidOrRegularStarterLevelCount,
                    players.size(),
                    profile.pluralLabel(),
                    currentSeasonYear,
                    historyWindowLabel
            );
        } else if (provenHistoryCount > 0 && current2026StarterLevelCount < profile.requiredStarters()) {
            summary = String.format(
                    PT_BR,
                    "%d %s com bom histórico recente (%s, 900+ min e nota ≥ %.2f), mas ainda precisa confirmar ritmo em %d.",
                    solidOrRegularStarterLevelCount,
                    solidOrRegularStarterLevelCount == 1 ? profile.singularLabel() : profile.pluralLabel(),
                    historyWindowLabel,
                    profile.ratingSpec().regularThreshold(),
                    currentSeasonYear
            );
        } else if (provenHistoryCount > 0) {
            summary = String.format(
                    PT_BR,
                    "%d %s em nível titular/regular (%d jogando bem em %d + %d garantidos pelo histórico %s).",
                    solidOrRegularStarterLevelCount,
                    solidOrRegularStarterLevelCount == 1 ? profile.singularLabel() : profile.pluralLabel(),
                    current2026StarterLevelCount,
                    currentSeasonYear,
                    provenHistoryCount,
                    historyWindowLabel
            );
        } else {
            summary = String.format(
                    PT_BR,
                    "%d %s %s em bom nível em %d (450+ min em campo).",
                    solidOrRegularStarterLevelCount,
                    solidOrRegularStarterLevelCount == 1 ? profile.singularLabel() : profile.pluralLabel(),
                    solidOrRegularStarterLevelCount == 1 ? "está" : "estão",
                    currentSeasonYear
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
            summary = "Setor vazio: nenhum titular e nenhum reserva profissional.";
        } else {
            List<String> parts = new ArrayList<>();
            parts.add(starters + (starters == 1 ? " Titular" : " Titulares"));
            if (candidatesPrev > 0) {
                parts.add(candidatesPrev + (candidatesPrev == 1
                        ? " Briga por vaga (" + previousSeasonYear + ")"
                        : " Brigam por vaga (" + previousSeasonYear + ")"));
            }
            parts.add(rotation + " Banco útil");
            parts.add(reserveOrYouth + " Reserva/Base");
            String breakdown = String.join(" · ", parts);

            if (requiredStarters == 2) {
                if (effectiveStarters < requiredStarters && readyProDepth < requiredReadyDepth) {
                    summary = requiredReadyDepth >= 3
                            ? breakdown + " — falta definir o 2º titular e mais uma opção pronta no banco."
                            : breakdown + " — falta fechar a dupla titular e um reserva pronto.";
                } else if (effectiveStarters < requiredStarters) {
                    summary = breakdown + " — falta fechar os 2 titulares com rendimento comprovado.";
                } else if (readyProDepth < requiredReadyDepth) {
                    String starterStatus = starters >= requiredStarters
                            ? "titulares definidos"
                            : "1 titular em " + currentSeasonYear + " + 1 garantido pelo histórico";
                    summary = String.format(
                            PT_BR,
                            "%s — %s, mas falta %dª opção pronta no banco.",
                            breakdown,
                            starterStatus,
                            requiredReadyDepth
                    );
                } else if (starters < requiredStarters) {
                    summary = breakdown + " — titularidade apoiada no histórico recente (" + historyWindowLabel
                            + "); falta confirmar ritmo em " + currentSeasonYear + ".";
                } else {
                    summary = breakdown + " — titulares definidos e banco pronto para entrar.";
                }
            } else {
                if (effectiveStarters < requiredStarters && readyProDepth < requiredReadyDepth) {
                    summary = String.format(
                            PT_BR,
                            "%s — falta um titular comprovado e pelo menos %d opções prontas no setor.",
                            breakdown,
                            requiredReadyDepth
                    );
                } else if (effectiveStarters < requiredStarters) {
                    summary = breakdown + " — falta um titular com rendimento comprovado para assumir a camisa.";
                } else if (readyProDepth < requiredReadyDepth) {
                    String statusPhrase = starters >= requiredStarters
                            ? "titular definido, mas falta chegar a %d opções prontas no setor."
                            : "titular projetado pelo histórico, mas falta chegar a %d opções prontas no setor.";
                    summary = String.format(
                            PT_BR,
                            "%s — " + statusPhrase,
                            breakdown,
                            requiredReadyDepth
                    );
                } else if (starters < requiredStarters) {
                    summary = breakdown + " — titularidade apoiada no histórico recente (" + historyWindowLabel
                            + "); falta confirmar ritmo em " + currentSeasonYear + ".";
                } else {
                    summary = breakdown + " — titular definido e reposição imediata no banco.";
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
            alerts.add(String.format(PT_BR, "Grupo experiente no setor (média de %.1f anos).", averageAge));
        }
        for (DiagnosedPlayerDto p : players) {
            if (p.medicalAlert()) {
                String reason = p.lastInjuryReason() != null && !p.lastInjuryReason().isBlank()
                        ? " (" + p.lastInjuryReason().trim() + ")"
                        : "";
                alerts.add(String.format(
                        PT_BR,
                        "%s passou pelo DM recentemente: %d registros%s.",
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
                        "%s (%d anos): atenção ao desgaste físico e reposição.",
                        p.name(),
                        p.age()
                ));
            }
        }
        if (expiringContracts > 0) {
            alerts.add(expiringContracts == 1
                    ? "1 " + profile.singularLabel() + " em fim de contrato (<= 6 meses)."
                    : expiringContracts + " " + profile.pluralLabel() + " em fim de contrato (<= 6 meses).");
        }
        if (unknownContracts > 0) {
            alerts.add(unknownContracts == players.size()
                    ? "Tempo de contrato não divulgado para os " + profile.pluralLabel() + " do elenco."
                    : String.format(PT_BR, "Contrato não divulgado para %d de %d %s.", unknownContracts, players.size(), profile.pluralLabel()));
        }

        String summary;
        if (players.isEmpty()) {
            summary = "Sem jogadores no elenco para checar contrato ou DM.";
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
                    ? unknownContracts + "/" + players.size() + " sem contrato divulgado"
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
        int officialStatsCount = 0;
        int validTechnicalSampleCount = 0;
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

        List<String> missingItems = new ArrayList<>();
        for (DiagnosedPlayerDto p : players) {
            boolean hasCareerHistory = p.careerHistory() != null && !p.careerHistory().isEmpty();
            CareerSeasonDto currentSeasonDto = findCareerSeason(p, currentSeasonYear);
            CareerSeasonDto prevSeasonDto = findCareerSeason(p, previousSeasonYear);
            int matchesCurrent = hasCareerHistory
                    ? (currentSeasonDto != null ? currentSeasonDto.matchesPlayed() : 0)
                    : (p.hasOfficialStats() ? (p.matchesPlayed() != null && p.matchesPlayed() > 0 ? p.matchesPlayed() : 1) : 0);
            int minCurrent = hasCareerHistory
                    ? (currentSeasonDto != null ? currentSeasonDto.totalMinutes() : 0)
                    : (p.hasOfficialStats() && p.totalMinutes() != null ? p.totalMinutes() : 0);

            if (matchesCurrent <= 0) {
                if (p.youthPromoted()) {
                    missingItems.add(p.name() + ": ainda sem minutos no profissional em " + currentSeasonYear + " (Base Sub-20).");
                } else if (prevSeasonDto != null && prevSeasonDto.matchesPlayed() > 0) {
                    missingItems.add(p.name() + ": sem jogos registrados em " + currentSeasonYear
                            + " até aqui (referência no histórico " + previousSeasonYear + ").");
                } else {
                    missingItems.add(p.name() + ": sem jogos oficiais registrados em " + currentSeasonYear + " até aqui.");
                }
                continue;
            }

            if (minCurrent <= 0) {
                String compLabel = currentSeasonDto.competitionName() != null && !currentSeasonDto.competitionName().isBlank()
                        ? currentSeasonDto.competitionName()
                        : "competições oficiais";
                missingItems.add(String.format(
                        PT_BR,
                        "%s: %d %s em %d (%s) — minutos não divulgados pela fonte.",
                        p.name(),
                        matchesCurrent,
                        matchesCurrent == 1 ? "jogo" : "jogos",
                        currentSeasonYear,
                        compLabel
                ));
                continue;
            }

            officialStatsCount++;
            List<String> nullKpis = p.metrics().stream()
                    .filter(m -> m.value() == null)
                    .map(DiagnosisMetricDto::label)
                    .toList();
            boolean hasCompleteCurrentSample = minCurrent >= MIN_VALID_SAMPLE_MINUTES && p.hasValidTechnicalSample();
            if (hasCompleteCurrentSample) {
                validTechnicalSampleCount++;
            }

            if (minCurrent < MIN_VALID_SAMPLE_MINUTES && !nullKpis.isEmpty()) {
                missingItems.add(String.format(
                        PT_BR,
                        "%s: jogou pouco em %d (%,d min em %d %s < 450') e faltam números completos (%s).",
                        p.name(),
                        currentSeasonYear,
                        minCurrent,
                        matchesCurrent,
                        matchesCurrent == 1 ? "jogo" : "jogos",
                        String.join(", ", nullKpis)
                ));
            } else if (minCurrent < MIN_VALID_SAMPLE_MINUTES) {
                missingItems.add(String.format(
                        PT_BR,
                        "%s: jogou pouco em %d (%,d min em %d %s — precisa de 450' para avaliação completa).",
                        p.name(),
                        currentSeasonYear,
                        minCurrent,
                        matchesCurrent,
                        matchesCurrent == 1 ? "jogo" : "jogos"
                ));
            } else if (!nullKpis.isEmpty()) {
                missingItems.add(String.format(
                        PT_BR,
                        "%s: tem %,d min (%d %s) em %d, mas a fonte não trouxe todos os números (%s).",
                        p.name(),
                        minCurrent,
                        matchesCurrent,
                        matchesCurrent == 1 ? "jogo" : "jogos",
                        currentSeasonYear,
                        String.join(", ", nullKpis)
                ));
            }
        }
        if (allContractsUnknown) {
            missingItems.add("Fim de contrato não divulgado para nenhum dos " + profile.pluralLabel() + " do elenco.");
        } else {
            long missingContractCount = activeRosterPlayers.stream().filter(p -> p.contractUntil() == null).count();
            if (missingContractCount > 0) {
                missingItems.add(String.format(
                        PT_BR,
                        "Fim de contrato não divulgado para %d de %d %s.",
                        missingContractCount,
                        activeRosterPlayers.size(),
                        profile.pluralLabel()
                ));
            }
        }

        int withoutValidTech = total - validTechnicalSampleCount;
        boolean halfOrMoreMissingTech = total > 0 && (withoutValidTech * 2 >= total);
        boolean hasInsufficientDataAlert = halfOrMoreMissingTech;

        String summary;
        if (total == 0) {
            summary = "Temporada " + currentSeasonYear + ": nenhum jogador cadastrado no setor.";
        } else {
            summary = String.format(
                    PT_BR,
                    "Temporada %d + histórico %d: %d/%d com minutos registrados · %d/%d com dados completos (450+ min).",
                    currentSeasonYear,
                    previousSeasonYear,
                    officialStatsCount,
                    total,
                    validTechnicalSampleCount,
                    total
            );
        }

        return new DataReliabilityDto(
                currentSeasonYear,
                previousSeasonYear,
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
        return buildDiagnosisIssues(profile, quantitative, sportQuality, depthHierarchy, dataReliability, null);
    }

    public List<DiagnosisIssueDto> buildDiagnosisIssues(
            PositionDiagnosisProfile profile,
            QuantitativeCoverageDto quantitative,
            SportQualityDto sportQuality,
            DepthHierarchyDto depthHierarchy,
            DataReliabilityDto dataReliability,
            AvailabilityRiskDto availabilityRisk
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

        if (availabilityRisk != null
                && availabilityRisk.averageAge() != null
                && availabilityRisk.averageAge() >= 32.0
                && depthHierarchy.starterCount() == 0
                && !depthHierarchy.hasGap()
                && !quantitative.hasGap()) {
            issues.add(new DiagnosisIssueDto(
                    DiagnosisIssueCode.DEPTH_GAP,
                    "Atenção à idade e ritmo no setor",
                    Priority.MEDIUM,
                    String.format(
                            PT_BR,
                            "Média de %.1f anos no setor e nenhum titular com ritmo consolidado em %d — pede reposição.",
                            availabilityRisk.averageAge(),
                            currentSeasonYear
                    )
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
        List<DiagnosisIssueDto> sportIssues = issues.stream()
                .filter(i -> i.code() != DiagnosisIssueCode.INSUFFICIENT_DATA)
                .toList();
        if (sportIssues.stream().anyMatch(i -> i.severity() == Priority.HIGH)) {
            return Priority.HIGH;
        }
        if (!sportIssues.isEmpty()) {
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
            return String.format(
                    PT_BR,
                    "Setor de %s equilibrado em campo para a Série B.",
                    profile.pluralLabel()
            );
        }

        StringBuilder sb = new StringBuilder();
        if (!quantitative.hasGap() && depth.starterCount() < profile.requiredStarters()) {
            if (depth.starterCount() == 0) {
                sb.append(String.format(
                        PT_BR,
                        "Meta numérica atingida (%d/%d), mas nenhum %s sustenta nível e minutagem de titular em %d",
                        quantitative.totalPrimaryPlayers(),
                        quantitative.idealCount(),
                        profile.singularLabel(),
                        currentSeasonYear
                ));
            } else {
                sb.append(String.format(
                        PT_BR,
                        "Meta numérica atingida (%d/%d), mas só %d %s sustenta nível e minutagem de titular em %d",
                        quantitative.totalPrimaryPlayers(),
                        quantitative.idealCount(),
                        depth.starterCount(),
                        profile.singularLabel(),
                        currentSeasonYear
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

    private String buildInsufficientDataDetail(PositionDiagnosisProfile profile, DataReliabilityDto rel) {
        List<String> causes = new ArrayList<>();
        int missingTech = rel.totalPlayers() - rel.validTechnicalSampleCount();
        if (rel.totalPlayers() > 0 && missingTech * 2 >= rel.totalPlayers()) {
            causes.add(String.format(
                    PT_BR,
                    "%d de %d %s sem pacote técnico completo (>= 450 min + métricas em %d)",
                    missingTech,
                    rel.totalPlayers(),
                    profile.pluralLabel(),
                    currentSeasonYear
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

    boolean hasProvenMultiSeasonHistory(
            PositionDiagnosisProfile profile,
            DiagnosedPlayerDto p
    ) {
        if (p.youthPromoted() || p.careerHistory() == null || p.careerHistory().isEmpty()) {
            return false;
        }
        double ratingFloor = profile.ratingSpec().regularThreshold();
        long provenSeasons = p.careerHistory().stream()
                .filter(cs -> cs.seasonYear() >= historyWindowStartYear && cs.seasonYear() <= previousSeasonYear)
                .filter(cs -> cs.totalMinutes() >= 900)
                .filter(cs -> cs.avgRating() != null && cs.avgRating() >= ratingFloor)
                .count();
        return provenSeasons >= 2;
    }

    private Double computeHistoricalWeightedAverageRating(List<DiagnosedPlayerDto> players) {
        double weightedSum = 0.0;
        long totalWeight = 0L;
        for (DiagnosedPlayerDto p : players) {
            if (p.youthPromoted() || p.careerHistory() == null) {
                continue;
            }
            for (CareerSeasonDto cs : p.careerHistory()) {
                if (cs.seasonYear() >= historyWindowStartYear && cs.seasonYear() <= previousSeasonYear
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

    private static CareerSeasonDto findCareerSeason(DiagnosedPlayerDto player, int seasonYear) {
        if (player.careerHistory() == null) {
            return null;
        }
        return player.careerHistory().stream()
                .filter(cs -> cs.seasonYear() == seasonYear)
                .findFirst()
                .orElse(null);
    }
}
