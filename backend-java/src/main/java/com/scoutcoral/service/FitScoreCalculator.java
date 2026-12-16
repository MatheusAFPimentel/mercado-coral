package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ScoutingProfile;
import com.scoutcoral.dto.ScoreBreakdownDto;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Computes a transparent 0-100 FitScore balancing real playing time, positional output
 * (including modern API-Football v3 KPIs), age profile, contractual availability,
 * budget tier fit, and squad complementarity.
 *
 * Honest weight redistribution: when budget (salaryTierEstimate) or contract data is missing,
 * no fake neutral score is fabricated — the missing weight is redistributed proportionally
 * across minutes, production, and age so active weights always sum to 100.0.
 */
@Component
public class FitScoreCalculator {

    public static final int MIN_RELIABLE_SAMPLE_MINUTES = 450;
    public static final int MIN_HIGHER_TIER_SAMPLE_MINUTES = 300;

    public record ModernKpis(
            Double avgRating,
            Double shotsOnTargetPer90,
            Double keyPassesPer90,
            Double passAccuracy,
            Double tacklesPer90,
            Double interceptionsPer90,
            Double duelsWonPct,
            Double dribblesPer90,
            Double savesPer90
    ) {
        public static ModernKpis empty() {
            return new ModernKpis(null, null, null, null, null, null, null, null, null);
        }
    }

    public record FitScoreInput(
            Position position,
            Integer age,
            int maxAge,
            boolean hasOfficialStats,
            Double minutesPct,
            Integer totalMinutes,
            Double goalsPer90,
            Double assistsPer90,
            Double cardsPer90,
            Double consistencyScore,
            ModernKpis modernKpis,
            AvailabilityStatus availabilityStatus,
            LocalDate contractUntil,
            Integer salaryTierEstimate,
            int maxSalaryTier,
            int candidateCompTier,
            int targetClubTier,
            ScoutingProfile profile,
            boolean isSecondaryPositionMatch,
            Double sectorAvgAge,
            boolean sectorHasLeftFooted,
            Foot preferredFoot,
            Double deltaProduction
    ) {}

    public record FitScoreResult(double totalScore, ScoreBreakdownDto breakdown) {}

    public FitScoreResult calculate(FitScoreInput in) {
        ScoutingProfile profile = in.profile() != null ? in.profile() : ScoutingProfile.BALANCED;
        ModernKpis kpis = in.modernKpis() != null ? in.modernKpis() : ModernKpis.empty();

        List<String> strengths = new ArrayList<>();
        List<String> riskAlerts = new ArrayList<>();
        List<String> missingDataNotes = new ArrayList<>();

        boolean hasBudgetData = in.salaryTierEstimate() != null;
        boolean hasContractData = in.contractUntil() != null
                || in.availabilityStatus() == AvailabilityStatus.FREE_AGENT
                || in.availabilityStatus() == AvailabilityStatus.LOAN
                || in.availabilityStatus() == AvailabilityStatus.EXPIRING;

        // Honest weight redistribution: never assign fake neutral points to missing data axes
        double baseMin = profile.getMinutesWeight();
        double baseProd = profile.getProductionWeight();
        double baseAge = profile.getAgeWeight();
        double baseAvail = profile.getAvailabilityWeight();
        double baseBudget = profile.getBudgetWeight();

        double availabilityMaxWeight = hasContractData ? baseAvail : 0.0;
        double budgetMaxWeight = hasBudgetData ? baseBudget : 0.0;
        double missingWeight = (hasContractData ? 0.0 : baseAvail) + (hasBudgetData ? 0.0 : baseBudget);

        double fieldBaseSum = baseMin + baseProd + baseAge;
        double scale = fieldBaseSum > 0.0 ? (fieldBaseSum + missingWeight) / fieldBaseSum : 1.0;

        double minutesMaxWeight = round2(baseMin * scale);
        double productionMaxWeight = round2(baseProd * scale);
        double ageMaxWeight = round2(100.0 - minutesMaxWeight - productionMaxWeight - availabilityMaxWeight - budgetMaxWeight);

        if (!hasBudgetData) {
            missingDataNotes.add("Salário não divulgado — peso redistribuído para desempenho em campo");
        }
        if (!hasContractData) {
            missingDataNotes.add("Fim de contrato não público — validar no BID/CBF ou com agente");
        }

        double minutesScore;
        double productionScore;

        if (!in.hasOfficialStats()) {
            minutesScore = 0.0;
            productionScore = 0.0;
            riskAlerts.add("Sem estatísticas oficiais sincronizadas — aguardar ingestão API-Football.");
        } else {
            double minutesPctVal = in.minutesPct() != null ? in.minutesPct() : 0.0;
            int totalMinutesVal = in.totalMinutes() != null ? in.totalMinutes() : 0;
            double g90 = in.goalsPer90() != null ? in.goalsPer90() : 0.0;
            double a90 = in.assistsPer90() != null ? in.assistsPer90() : 0.0;
            double c90 = in.cardsPer90() != null ? in.cardsPer90() : 0.0;
            double consistency = in.consistencyScore() != null ? in.consistencyScore() : 0.0;

            boolean fromHigherTier = in.candidateCompTier() < in.targetClubTier();
            double minutesRatio = scoreMinutesRatio(minutesPctVal, fromHigherTier, totalMinutesVal);
            minutesScore = round2(minutesRatio * minutesMaxWeight);

            double baseProd25 = calculateBaseProductionScore(in.position(), g90, a90, c90, consistency, kpis);
            int minReliableSample = fromHigherTier ? MIN_HIGHER_TIER_SAMPLE_MINUTES : MIN_RELIABLE_SAMPLE_MINUTES;
            double sampleConfidence = 1.0;
            if (totalMinutesVal < minReliableSample) {
                sampleConfidence = Math.min(1.0, Math.max(0, totalMinutesVal) / (double) minReliableSample);
                riskAlerts.add("Poucos minutos na temporada (< " + minReliableSample + " min) — números por 90 min podem enganar.");
            }

            double tierFactor = computeTierTransitionFactor(in.candidateCompTier(), in.targetClubTier());
            if (in.candidateCompTier() > in.targetClubTier()) {
                riskAlerts.add("Números feitos em divisão abaixo — validar adaptação.");
            }

            double adjustedProdRatio = clamp((baseProd25 * sampleConfidence * tierFactor) / 25.0, 0.0, 1.0);
            productionScore = round2(adjustedProdRatio * productionMaxWeight);
        }

        double ageRatio;
        if (in.age() == null) {
            ageRatio = 0.5;
            riskAlerts.add("Data de nascimento não confirmada — idade avaliada em neutro.");
            missingDataNotes.add("Data de nascimento não confirmada — validar idade oficial");
        } else {
            ageRatio = scoreAgeRatio(in.age(), in.maxAge(), profile);
        }
        double ageScore = round2(ageRatio * ageMaxWeight);

        Double availabilityScore = null;
        if (hasContractData) {
            double availabilityRatio = clamp(in.availabilityStatus().getFitPoints() / 15.0, 0.0, 1.0);
            availabilityScore = round2(availabilityRatio * availabilityMaxWeight);
            if (in.availabilityStatus() == AvailabilityStatus.ACTIVE) {
                riskAlerts.add("Contrato vigente — exige negociação com o clube atual.");
            }
        }

        Double budgetFitScore = null;
        if (hasBudgetData) {
            double budgetRatio = scoreBudgetFit10(in.salaryTierEstimate(), in.maxSalaryTier(), in.candidateCompTier()) / 10.0;
            budgetFitScore = round2(budgetRatio * budgetMaxWeight);
        }

        double squadFitAdjustment = computeSquadFitAdjustment(in, riskAlerts);

        // Sum already-rounded components to guarantee exact total == sum(breakdown) without 0.01 drift
        double totalScore = round2(clamp(
                minutesScore
                        + productionScore
                        + ageScore
                        + (availabilityScore != null ? availabilityScore : 0.0)
                        + (budgetFitScore != null ? budgetFitScore : 0.0)
                        + squadFitAdjustment,
                0.0,
                100.0
        ));

        populateStrengths(in, kpis, productionScore, productionMaxWeight, squadFitAdjustment, strengths);
        String explanation = buildExplanation(
                in, minutesScore, minutesMaxWeight, productionScore, productionMaxWeight,
                budgetFitScore, budgetMaxWeight, squadFitAdjustment
        );

        return new FitScoreResult(
                totalScore,
                new ScoreBreakdownDto(
                        minutesScore,
                        productionScore,
                        ageScore,
                        availabilityScore,
                        budgetFitScore,
                        squadFitAdjustment,
                        minutesMaxWeight,
                        productionMaxWeight,
                        ageMaxWeight,
                        availabilityMaxWeight,
                        budgetMaxWeight,
                        profile,
                        List.copyOf(strengths),
                        List.copyOf(riskAlerts),
                        List.copyOf(missingDataNotes),
                        explanation
                )
        );
    }

    /**
     * Pure 0-25 positional production score (legacy signature without modern KPIs).
     */
    public double calculateBaseProductionScore(
            Position position,
            double goalsPer90,
            double assistsPer90,
            double cardsPer90,
            double consistencyScore
    ) {
        return calculateBaseProductionScore(position, goalsPer90, assistsPer90, cardsPer90, consistencyScore, ModernKpis.empty());
    }

    /**
     * Pure 0-25 positional production score combining classic output with modern API-Football v3 KPIs
     * when available, falling back cleanly to classic metrics when modern KPIs are null.
     */
    public double calculateBaseProductionScore(
            Position position,
            double goalsPer90,
            double assistsPer90,
            double cardsPer90,
            double consistencyScore,
            ModernKpis kpis
    ) {
        double normalizedConsistency = clamp(consistencyScore / 100.0, 0.0, 1.0);
        double disciplineBonus = clamp(1.0 - (cardsPer90 / 1.2), 0.0, 1.0);

        double legacy25 = switch (position) {
            case ATA -> clamp((goalsPer90 / 0.55) * 17.0 + (assistsPer90 / 0.25) * 5.0 + normalizedConsistency * 3.0, 0.0, 25.0);
            case PON -> clamp((goalsPer90 / 0.40) * 12.0 + (assistsPer90 / 0.35) * 10.0 + normalizedConsistency * 3.0, 0.0, 25.0);
            case MEI -> clamp((assistsPer90 / 0.35) * 13.0 + (goalsPer90 / 0.30) * 9.0 + normalizedConsistency * 3.0, 0.0, 25.0);
            case LAT -> clamp((assistsPer90 / 0.30) * 12.0 + normalizedConsistency * 10.0 + disciplineBonus * 3.0, 0.0, 25.0);
            case VOL -> clamp(normalizedConsistency * 14.0 + (assistsPer90 / 0.20) * 6.0 + disciplineBonus * 5.0, 0.0, 25.0);
            case ZAG, GOL -> clamp(normalizedConsistency * 18.0 + disciplineBonus * 7.0, 0.0, 25.0);
        };

        if (kpis == null) {
            return legacy25;
        }

        Double modern25 = computeModernPositionalScore25(position, kpis);
        if (modern25 == null) {
            return legacy25;
        }

        return clamp(legacy25 * 0.45 + modern25 * 0.55, 0.0, 25.0);
    }

    public double calculateAdjustedProduction25(
            Position position,
            int totalMinutes,
            double goalsPer90,
            double assistsPer90,
            double cardsPer90,
            double consistencyScore,
            int candidateCompTier,
            int targetClubTier
    ) {
        return calculateAdjustedProduction25(
                position, totalMinutes, goalsPer90, assistsPer90, cardsPer90, consistencyScore,
                ModernKpis.empty(), candidateCompTier, targetClubTier
        );
    }

    public double calculateAdjustedProduction25(
            Position position,
            int totalMinutes,
            double goalsPer90,
            double assistsPer90,
            double cardsPer90,
            double consistencyScore,
            ModernKpis kpis,
            int candidateCompTier,
            int targetClubTier
    ) {
        double base = calculateBaseProductionScore(position, goalsPer90, assistsPer90, cardsPer90, consistencyScore, kpis);
        boolean fromHigherTier = candidateCompTier < targetClubTier;
        int minReliableSample = fromHigherTier ? MIN_HIGHER_TIER_SAMPLE_MINUTES : MIN_RELIABLE_SAMPLE_MINUTES;
        double sampleConfidence = totalMinutes < minReliableSample
                ? Math.min(1.0, Math.max(0, totalMinutes) / (double) minReliableSample)
                : 1.0;
        double tierFactor = computeTierTransitionFactor(candidateCompTier, targetClubTier);
        return round2(Math.min(25.0, base * sampleConfidence * tierFactor));
    }

    private Double computeModernPositionalScore25(Position position, ModernKpis k) {
        double weightedSum = 0.0;
        double totalWeight = 0.0;

        switch (position) {
            case GOL -> {
                if (k.savesPer90() != null) { weightedSum += norm(k.savesPer90(), 3.5) * 0.45; totalWeight += 0.45; }
                if (k.avgRating() != null) { weightedSum += ratingNorm(k.avgRating()) * 0.35; totalWeight += 0.35; }
                if (k.passAccuracy() != null) { weightedSum += pctNorm(k.passAccuracy(), 55.0, 85.0) * 0.20; totalWeight += 0.20; }
            }
            case ZAG -> {
                if (k.duelsWonPct() != null) { weightedSum += pctNorm(k.duelsWonPct(), 45.0, 70.0) * 0.30; totalWeight += 0.30; }
                if (k.tacklesPer90() != null) { weightedSum += norm(k.tacklesPer90(), 2.2) * 0.20; totalWeight += 0.20; }
                if (k.interceptionsPer90() != null) { weightedSum += norm(k.interceptionsPer90(), 1.8) * 0.20; totalWeight += 0.20; }
                if (k.passAccuracy() != null) { weightedSum += pctNorm(k.passAccuracy(), 70.0, 92.0) * 0.15; totalWeight += 0.15; }
                if (k.avgRating() != null) { weightedSum += ratingNorm(k.avgRating()) * 0.15; totalWeight += 0.15; }
            }
            case LAT -> {
                if (k.tacklesPer90() != null) { weightedSum += norm(k.tacklesPer90(), 2.5) * 0.25; totalWeight += 0.25; }
                if (k.keyPassesPer90() != null) { weightedSum += norm(k.keyPassesPer90(), 1.5) * 0.25; totalWeight += 0.25; }
                if (k.duelsWonPct() != null) { weightedSum += pctNorm(k.duelsWonPct(), 45.0, 65.0) * 0.20; totalWeight += 0.20; }
                if (k.dribblesPer90() != null) { weightedSum += norm(k.dribblesPer90(), 1.5) * 0.15; totalWeight += 0.15; }
                if (k.avgRating() != null) { weightedSum += ratingNorm(k.avgRating()) * 0.15; totalWeight += 0.15; }
            }
            case VOL -> {
                if (k.tacklesPer90() != null) { weightedSum += norm(k.tacklesPer90(), 3.0) * 0.25; totalWeight += 0.25; }
                if (k.interceptionsPer90() != null) { weightedSum += norm(k.interceptionsPer90(), 2.0) * 0.20; totalWeight += 0.20; }
                if (k.duelsWonPct() != null) { weightedSum += pctNorm(k.duelsWonPct(), 45.0, 68.0) * 0.20; totalWeight += 0.20; }
                if (k.passAccuracy() != null) { weightedSum += pctNorm(k.passAccuracy(), 75.0, 92.0) * 0.20; totalWeight += 0.20; }
                if (k.avgRating() != null) { weightedSum += ratingNorm(k.avgRating()) * 0.15; totalWeight += 0.15; }
            }
            case MEI -> {
                if (k.keyPassesPer90() != null) { weightedSum += norm(k.keyPassesPer90(), 2.2) * 0.30; totalWeight += 0.30; }
                if (k.passAccuracy() != null) { weightedSum += pctNorm(k.passAccuracy(), 72.0, 90.0) * 0.20; totalWeight += 0.20; }
                if (k.dribblesPer90() != null) { weightedSum += norm(k.dribblesPer90(), 2.0) * 0.20; totalWeight += 0.20; }
                if (k.shotsOnTargetPer90() != null) { weightedSum += norm(k.shotsOnTargetPer90(), 1.2) * 0.15; totalWeight += 0.15; }
                if (k.avgRating() != null) { weightedSum += ratingNorm(k.avgRating()) * 0.15; totalWeight += 0.15; }
            }
            case PON -> {
                if (k.dribblesPer90() != null) { weightedSum += norm(k.dribblesPer90(), 2.5) * 0.30; totalWeight += 0.30; }
                if (k.keyPassesPer90() != null) { weightedSum += norm(k.keyPassesPer90(), 1.8) * 0.25; totalWeight += 0.25; }
                if (k.shotsOnTargetPer90() != null) { weightedSum += norm(k.shotsOnTargetPer90(), 1.4) * 0.20; totalWeight += 0.20; }
                if (k.duelsWonPct() != null) { weightedSum += pctNorm(k.duelsWonPct(), 40.0, 62.0) * 0.10; totalWeight += 0.10; }
                if (k.avgRating() != null) { weightedSum += ratingNorm(k.avgRating()) * 0.15; totalWeight += 0.15; }
            }
            case ATA -> {
                if (k.shotsOnTargetPer90() != null) { weightedSum += norm(k.shotsOnTargetPer90(), 1.6) * 0.35; totalWeight += 0.35; }
                if (k.duelsWonPct() != null) { weightedSum += pctNorm(k.duelsWonPct(), 38.0, 60.0) * 0.25; totalWeight += 0.25; }
                if (k.keyPassesPer90() != null) { weightedSum += norm(k.keyPassesPer90(), 1.2) * 0.15; totalWeight += 0.15; }
                if (k.avgRating() != null) { weightedSum += ratingNorm(k.avgRating()) * 0.25; totalWeight += 0.25; }
            }
        }

        if (totalWeight <= 0.0) {
            return null;
        }
        return clamp((weightedSum / totalWeight) * 25.0, 0.0, 25.0);
    }

    private void populateStrengths(
            FitScoreInput in,
            ModernKpis k,
            double productionScore,
            double productionMaxWeight,
            double squadFitAdjustment,
            List<String> strengths
    ) {
        if (in.hasOfficialStats()) {
            if (in.candidateCompTier() < in.targetClubTier()) {
                strengths.add("Atuou na Série A (nível competitivo acima da Série B)");
            }
            double minutesPctVal = in.minutesPct() != null ? in.minutesPct() : 0.0;
            if (minutesPctVal >= 65.0) {
                strengths.add("Alta minutagem na temporada (" + Math.round(minutesPctVal) + "% dos minutos)");
            }
            if (k.avgRating() != null && k.avgRating() >= 6.85) {
                strengths.add("Nota média sólida (" + fmt2(k.avgRating()) + ") em competição oficial");
            }
            switch (in.position()) {
                case GOL -> {
                    if (k.savesPer90() != null && k.savesPer90() >= 2.2) {
                        strengths.add("Bom volume de defesas (" + fmt2(k.savesPer90()) + "/90)");
                    }
                    if (k.passAccuracy() != null && k.passAccuracy() >= 80.0) {
                        strengths.add("Boa saída com os pés (" + Math.round(k.passAccuracy()) + "% de acerto)");
                    }
                }
                case ZAG, VOL -> {
                    if (k.duelsWonPct() != null && k.duelsWonPct() >= 58.0) {
                        strengths.add("Alta eficiência em duelos (" + Math.round(k.duelsWonPct()) + "%)");
                    }
                    if (k.tacklesPer90() != null && k.tacklesPer90() >= 1.8) {
                        strengths.add("Forte poder de marcação (" + fmt2(k.tacklesPer90()) + " desarmes/90)");
                    }
                    if (k.passAccuracy() != null && k.passAccuracy() >= 84.0) {
                        strengths.add("Qualidade na saída de bola (" + Math.round(k.passAccuracy()) + "% de passe)");
                    }
                }
                case LAT -> {
                    if (k.keyPassesPer90() != null && k.keyPassesPer90() >= 1.2) {
                        strengths.add("Apoio ofensivo relevante (" + fmt2(k.keyPassesPer90()) + " passes-chave/90)");
                    }
                    if (k.tacklesPer90() != null && k.tacklesPer90() >= 1.8) {
                        strengths.add("Consistência defensiva (" + fmt2(k.tacklesPer90()) + " desarmes/90)");
                    }
                }
                case MEI, PON -> {
                    if (k.keyPassesPer90() != null && k.keyPassesPer90() >= 1.3) {
                        strengths.add("Boa criação de jogadas (" + fmt2(k.keyPassesPer90()) + " passes-chave/90)");
                    }
                    if (k.dribblesPer90() != null && k.dribblesPer90() >= 1.5) {
                        strengths.add("Desequilíbrio no 1x1 (" + fmt2(k.dribblesPer90()) + " dribles/90)");
                    }
                    if (in.goalsPer90() != null && in.goalsPer90() >= 0.30) {
                        strengths.add("Entrega ofensiva direta (" + fmt2(in.goalsPer90()) + " gols/90)");
                    }
                }
                case ATA -> {
                    if (in.goalsPer90() != null && in.goalsPer90() >= 0.40) {
                        strengths.add("Entrega goleadora (" + fmt2(in.goalsPer90()) + " gols/90)");
                    }
                    if (k.shotsOnTargetPer90() != null && k.shotsOnTargetPer90() >= 1.1) {
                        strengths.add("Presença ofensiva (" + fmt2(k.shotsOnTargetPer90()) + " chutes no alvo/90)");
                    }
                    if (k.duelsWonPct() != null && k.duelsWonPct() >= 50.0) {
                        strengths.add("Boa sustentação física (" + Math.round(k.duelsWonPct()) + "% de duelos ganhos)");
                    }
                }
            }
            if (strengths.isEmpty() && productionMaxWeight > 0 && productionScore >= productionMaxWeight * 0.70) {
                strengths.add("Entrega técnica consistente na função");
            }
        }

        if (in.availabilityStatus() == AvailabilityStatus.FREE_AGENT) {
            strengths.add("Livre no mercado (custo zero de transferência)");
        } else if (in.availabilityStatus() == AvailabilityStatus.EXPIRING) {
            strengths.add("Contrato próximo do fim — janela favorável para pré-contrato");
        }
        if (in.deltaProduction() != null && in.deltaProduction() >= 2.5) {
            strengths.add("Supera a produção do titular atual na função");
        }
        if (squadFitAdjustment >= 3.0) {
            strengths.add("Complementaridade positiva com o elenco atual");
        }
        if (in.age() != null && in.age() <= 24) {
            strengths.add("Perfil jovem (" + in.age() + " anos) com potencial de valorização");
        }
    }

    private double computeTierTransitionFactor(int candidateCompTier, int targetClubTier) {
        if (candidateCompTier < targetClubTier) {
            return 1.15;
        }
        int gap = candidateCompTier - targetClubTier;
        if (gap == 1) {
            return 0.88;
        }
        if (gap >= 2) {
            return 0.78;
        }
        return 1.0;
    }

    private double scoreMinutesRatio(double minutesPct, boolean fromHigherTier, int totalMinutes) {
        double clamped = clamp(minutesPct, 0.0, 100.0);
        if (fromHigherTier && totalMinutes >= 250) {
            return clamped >= 20.0
                    ? Math.min(1.0, 0.65 + ((clamped - 20.0) / 40.0) * 0.35)
                    : (clamped / 20.0) * 0.65;
        }
        // Heavily penalizes low-minute "DVD trap" players below 30%
        double pts35 = clamped < 30.0
                ? (clamped / 30.0) * 10.0
                : 10.0 + ((clamped - 30.0) / 70.0) * 25.0;
        return clamp(pts35 / 35.0, 0.0, 1.0);
    }

    private double scoreAgeRatio(int age, int maxAge, ScoutingProfile profile) {
        if (profile == ScoutingProfile.YOUTH_UPSIDE) {
            if (age <= 23) {
                return 1.0;
            }
            if (age <= maxAge) {
                int span = Math.max(1, maxAge - 23);
                double progress = (double) (age - 23) / span;
                return clamp(1.0 - progress * 0.45, 0.55, 1.0);
            }
            int over = age - maxAge;
            return clamp(0.55 - (over * (2.5 / 15.0)), 0.0, 1.0);
        }

        if (age <= 25 && age <= maxAge) {
            return 1.0;
        }
        if (age <= maxAge) {
            int span = Math.max(1, maxAge - 25);
            double progress = (double) (age - 25) / span;
            return clamp(1.0 - progress * 0.12, 0.88, 1.0);
        }
        int over = age - maxAge;
        return clamp(0.88 - (over * (2.5 / 15.0)), 0.0, 1.0);
    }

    private double scoreBudgetFit10(int salaryTier, int maxSalaryTier, int competitionTier) {
        // 0-10 pts: rewards players inside club budget ceiling, especially proven in Série B (tier 2)
        if (salaryTier > maxSalaryTier) {
            int gap = salaryTier - maxSalaryTier;
            return clamp(4.0 - (gap * 3.0), 0.0, 10.0);
        }
        double base = 8.0;
        double compBonus = competitionTier <= 2 ? 2.0 : 1.0;
        return clamp(base + compBonus, 0.0, 10.0);
    }

    private double computeSquadFitAdjustment(FitScoreInput in, List<String> riskAlerts) {
        double adj = 0.0;
        if (in.sectorAvgAge() != null && in.sectorAvgAge() >= 30.0 && in.age() != null && in.age() <= 25) {
            adj += 3.0;
        }
        boolean leftFootValuablePosition =
                in.position() == Position.ZAG || in.position() == Position.LAT || in.position() == Position.PON;
        if (leftFootValuablePosition
                && !in.sectorHasLeftFooted()
                && (in.preferredFoot() == Foot.LEFT || in.preferredFoot() == Foot.BOTH)) {
            adj += 3.0;
        }
        if (in.deltaProduction() != null && in.deltaProduction() >= 2.5) {
            adj += 3.0;
        }
        if (in.isSecondaryPositionMatch()) {
            adj -= 4.0;
            riskAlerts.add("Atua aqui como posição secundária — validar encaixe tático.");
        }
        return round2(clamp(adj, -6.0, 6.0));
    }

    private String buildExplanation(
            FitScoreInput in,
            double minutesScore,
            double minutesMaxWeight,
            double productionScore,
            double productionMaxWeight,
            Double budgetFitScore,
            double budgetMaxWeight,
            double squadFitAdjustment
    ) {
        List<String> notes = new ArrayList<>();
        if (!in.hasOfficialStats()) {
            notes.add("aguardando estatísticas oficiais");
        } else {
            double minutesPctVal = in.minutesPct() != null ? in.minutesPct() : 0.0;
            boolean fromHigherTier = in.candidateCompTier() < in.targetClubTier();
            if (minutesPctVal >= 65.0) {
                notes.add("alta minutagem (" + Math.round(minutesPctVal) + "%)");
            } else if (minutesPctVal < 35.0 && !(fromHigherTier && minutesPctVal >= 15.0)) {
                notes.add("alerta de baixa minutagem (" + Math.round(minutesPctVal) + "%)");
            }
            if (productionMaxWeight > 0 && productionScore >= productionMaxWeight * 0.72) {
                notes.add("forte entrega na função");
            }
        }
        if (in.availabilityStatus() == AvailabilityStatus.FREE_AGENT) {
            notes.add("livre no mercado");
        } else if (in.availabilityStatus() == AvailabilityStatus.EXPIRING) {
            notes.add("contrato perto do fim");
        }
        if (budgetFitScore != null && budgetMaxWeight > 0 && budgetFitScore < budgetMaxWeight * 0.5) {
            notes.add("acima do teto salarial");
        }
        if (squadFitAdjustment >= 3.0) {
            notes.add("bom encaixe no elenco atual");
        } else if (squadFitAdjustment <= -3.0) {
            notes.add("atua como posição secundária");
        }
        if (notes.isEmpty() && in.hasOfficialStats() && minutesMaxWeight > 0 && minutesScore >= minutesMaxWeight * 0.42) {
            notes.add("perfil equilibrado em campo");
        }
        return String.join(" · ", notes);
    }

    private static double norm(double val, double target) {
        return target > 0.0 ? clamp(val / target, 0.0, 1.0) : 0.0;
    }

    private static double pctNorm(double pct, double floor, double ceiling) {
        return ceiling > floor ? clamp((pct - floor) / (ceiling - floor), 0.0, 1.0) : 0.0;
    }

    private static double ratingNorm(double rating) {
        return clamp((rating - 6.0) / 1.5, 0.0, 1.0);
    }

    private static String fmt2(double val) {
        return String.format(Locale.US, "%.2f", val);
    }

    private static double clamp(double val, double min, double max) {
        return Math.max(min, Math.min(max, val));
    }

    public static double round2(double val) {
        return Math.round(val * 100.0) / 100.0;
    }
}
