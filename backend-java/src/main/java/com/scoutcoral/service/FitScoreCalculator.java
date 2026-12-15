package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Foot;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ScoutingProfile;
import com.scoutcoral.dto.ScoreBreakdownDto;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Computes a transparent 0-100 FitScore balancing real playing time, positional output,
 * age profile, contractual availability, budget tier fit, and squad complementarity.
 * Gracefully handles NULL values without inventing data.
 */
@Component
public class FitScoreCalculator {

    public static final int MIN_RELIABLE_SAMPLE_MINUTES = 450;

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
            AvailabilityStatus availabilityStatus,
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
        List<String> riskAlerts = new ArrayList<>();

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

            double minutesRatio = scoreMinutesRatio(minutesPctVal);
            minutesScore = round2(minutesRatio * profile.getMinutesWeight());

            double baseProd25 = calculateBaseProductionScore(in.position(), g90, a90, c90, consistency);
            double sampleConfidence = 1.0;
            if (totalMinutesVal < MIN_RELIABLE_SAMPLE_MINUTES) {
                sampleConfidence = Math.min(1.0, Math.max(0, totalMinutesVal) / (double) MIN_RELIABLE_SAMPLE_MINUTES);
                riskAlerts.add("Poucos minutos na temporada (< 450 min) — números por 90 min podem enganar.");
            }

            double tierFactor = computeTierTransitionFactor(in.candidateCompTier(), in.targetClubTier());
            if (in.candidateCompTier() > in.targetClubTier()) {
                riskAlerts.add("Números feitos em divisão abaixo — validar adaptação.");
            }

            double adjustedProdRatio = clamp((baseProd25 * sampleConfidence * tierFactor) / 25.0, 0.0, 1.0);
            productionScore = round2(adjustedProdRatio * profile.getProductionWeight());
        }

        double ageRatio;
        if (in.age() == null) {
            ageRatio = 0.5;
            riskAlerts.add("Data de nascimento não confirmada — idade avaliada em neutro.");
        } else {
            ageRatio = scoreAgeRatio(in.age(), in.maxAge(), profile);
        }
        double ageScore = round2(ageRatio * profile.getAgeWeight());

        double availabilityRatio = clamp(in.availabilityStatus().getFitPoints() / 15.0, 0.0, 1.0);
        double availabilityScore = round2(availabilityRatio * profile.getAvailabilityWeight());
        if (in.availabilityStatus() == AvailabilityStatus.ACTIVE) {
            riskAlerts.add("Contrato vigente — exige negociação com o clube atual.");
        }

        double budgetRatio;
        if (in.salaryTierEstimate() == null) {
            budgetRatio = 0.5;
            riskAlerts.add("Faixa salarial não divulgada — orçamento avaliado em neutro.");
        } else {
            budgetRatio = scoreBudgetFit10(in.salaryTierEstimate(), in.maxSalaryTier(), in.candidateCompTier()) / 10.0;
        }
        double budgetFitScore = round2(budgetRatio * profile.getBudgetWeight());

        double squadFitAdjustment = computeSquadFitAdjustment(in, riskAlerts);

        // Sum already-rounded components to guarantee exact total == sum(breakdown) without 0.01 drift
        double totalScore = round2(clamp(
                minutesScore + productionScore + ageScore + availabilityScore + budgetFitScore + squadFitAdjustment,
                0.0,
                100.0
        ));

        String explanation = buildExplanation(in, minutesScore, productionScore, budgetFitScore, squadFitAdjustment, profile);

        return new FitScoreResult(
                totalScore,
                new ScoreBreakdownDto(
                        minutesScore,
                        productionScore,
                        ageScore,
                        availabilityScore,
                        budgetFitScore,
                        squadFitAdjustment,
                        profile.getMinutesWeight(),
                        profile.getProductionWeight(),
                        profile.getAgeWeight(),
                        profile.getAvailabilityWeight(),
                        profile.getBudgetWeight(),
                        profile,
                        List.copyOf(riskAlerts),
                        explanation
                )
        );
    }

    /**
     * Pure 0-25 positional production score before profile weight scaling.
     * Shared with services to compare candidate production against the club's benchmark incumbent.
     */
    public double calculateBaseProductionScore(
            Position position,
            double goalsPer90,
            double assistsPer90,
            double cardsPer90,
            double consistencyScore
    ) {
        double normalizedConsistency = clamp(consistencyScore / 100.0, 0.0, 1.0);
        double disciplineBonus = clamp(1.0 - (cardsPer90 / 1.2), 0.0, 1.0);

        return switch (position) {
            case ATA -> clamp((goalsPer90 / 0.55) * 17.0 + (assistsPer90 / 0.25) * 5.0 + normalizedConsistency * 3.0, 0.0, 25.0);
            case PON -> clamp((goalsPer90 / 0.40) * 12.0 + (assistsPer90 / 0.35) * 10.0 + normalizedConsistency * 3.0, 0.0, 25.0);
            case MEI -> clamp((assistsPer90 / 0.35) * 13.0 + (goalsPer90 / 0.30) * 9.0 + normalizedConsistency * 3.0, 0.0, 25.0);
            case LAT -> clamp((assistsPer90 / 0.30) * 12.0 + normalizedConsistency * 10.0 + disciplineBonus * 3.0, 0.0, 25.0);
            case VOL -> clamp(normalizedConsistency * 14.0 + (assistsPer90 / 0.20) * 6.0 + disciplineBonus * 5.0, 0.0, 25.0);
            case ZAG, GOL -> clamp(normalizedConsistency * 18.0 + disciplineBonus * 7.0, 0.0, 25.0);
        };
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
        double base = calculateBaseProductionScore(position, goalsPer90, assistsPer90, cardsPer90, consistencyScore);
        double sampleConfidence = totalMinutes < MIN_RELIABLE_SAMPLE_MINUTES
                ? Math.min(1.0, Math.max(0, totalMinutes) / (double) MIN_RELIABLE_SAMPLE_MINUTES)
                : 1.0;
        double tierFactor = computeTierTransitionFactor(candidateCompTier, targetClubTier);
        return round2(base * sampleConfidence * tierFactor);
    }

    private double computeTierTransitionFactor(int candidateCompTier, int targetClubTier) {
        int gap = candidateCompTier - targetClubTier;
        if (gap == 1) {
            return 0.88;
        }
        if (gap >= 2) {
            return 0.78;
        }
        return 1.0;
    }

    private double scoreMinutesRatio(double minutesPct) {
        // Heavily penalizes low-minute "DVD trap" players below 30%
        double clamped = clamp(minutesPct, 0.0, 100.0);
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
            double productionScore,
            double budgetFitScore,
            double squadFitAdjustment,
            ScoutingProfile profile
    ) {
        List<String> notes = new ArrayList<>();
        if (!in.hasOfficialStats()) {
            notes.add("aguardando estatísticas oficiais");
        } else {
            double minutesPctVal = in.minutesPct() != null ? in.minutesPct() : 0.0;
            if (minutesPctVal >= 65.0) {
                notes.add("alta minutagem (" + Math.round(minutesPctVal) + "%)");
            } else if (minutesPctVal < 35.0) {
                notes.add("alerta de baixa minutagem (" + Math.round(minutesPctVal) + "%)");
            }
            if (productionScore >= profile.getProductionWeight() * 0.72) {
                notes.add("forte entrega na função");
            }
        }
        if (in.availabilityStatus() == AvailabilityStatus.FREE_AGENT) {
            notes.add("livre no mercado");
        } else if (in.availabilityStatus() == AvailabilityStatus.EXPIRING) {
            notes.add("contrato perto do fim");
        }
        if (in.salaryTierEstimate() != null && budgetFitScore < profile.getBudgetWeight() * 0.5) {
            notes.add("acima do teto salarial");
        }
        if (squadFitAdjustment >= 3.0) {
            notes.add("bom encaixe no elenco atual");
        } else if (squadFitAdjustment <= -3.0) {
            notes.add("atua como posição secundária");
        }
        if (notes.isEmpty() && in.hasOfficialStats() && minutesScore >= profile.getMinutesWeight() * 0.42) {
            notes.add("perfil equilibrado dentro do orçamento");
        }
        return String.join(" · ", notes);
    }

    private static double clamp(double val, double min, double max) {
        return Math.max(min, Math.min(max, val));
    }

    public static double round2(double val) {
        return Math.round(val * 100.0) / 100.0;
    }
}
