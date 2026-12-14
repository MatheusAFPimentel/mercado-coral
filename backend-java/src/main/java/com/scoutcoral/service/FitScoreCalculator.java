package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Position;
import com.scoutcoral.dto.ScoreBreakdownDto;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Computes a transparent 0-100 FitScore balancing real playing time, positional output,
 * age profile, contractual availability, and budget tier fit.
 */
@Component
public class FitScoreCalculator {

    public record FitScoreInput(
            Position position,
            int age,
            int maxAge,
            double minutesPct,
            double goalsPer90,
            double assistsPer90,
            double cardsPer90,
            double consistencyScore,
            AvailabilityStatus availabilityStatus,
            int salaryTierEstimate,
            int maxSalaryTier,
            int competitionTier
    ) {}

    public record FitScoreResult(double totalScore, ScoreBreakdownDto breakdown) {}

    public FitScoreResult calculate(FitScoreInput in) {
        double minutesScore = scoreMinutes(in.minutesPct());
        double productionScore = scoreProduction(
                in.position(), in.goalsPer90(), in.assistsPer90(), in.cardsPer90(), in.consistencyScore()
        );
        double ageScore = scoreAge(in.age(), in.maxAge());
        double availabilityScore = in.availabilityStatus().getFitPoints();
        double budgetFitScore = scoreBudgetFit(in.salaryTierEstimate(), in.maxSalaryTier(), in.competitionTier());

        double total = clamp(minutesScore + productionScore + ageScore + availabilityScore + budgetFitScore, 0.0, 100.0);
        String explanation = buildExplanation(in, minutesScore, productionScore, budgetFitScore);

        return new FitScoreResult(
                round2(total),
                new ScoreBreakdownDto(
                        round2(minutesScore),
                        round2(productionScore),
                        round2(ageScore),
                        round2(availabilityScore),
                        round2(budgetFitScore),
                        explanation
                )
        );
    }

    private double scoreMinutes(double minutesPct) {
        // 0-35 pts: heavily penalizes low-minute "DVD trap" players below 30%
        double clamped = clamp(minutesPct, 0.0, 100.0);
        if (clamped < 30.0) {
            return (clamped / 30.0) * 10.0;
        }
        return 10.0 + ((clamped - 30.0) / 70.0) * 25.0;
    }

    private double scoreProduction(
            Position position,
            double goalsPer90,
            double assistsPer90,
            double cardsPer90,
            double consistencyScore
    ) {
        // 0-25 pts weighted by tactical role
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

    private double scoreAge(int age, int maxAge) {
        // 0-15 pts: full points within target age ceiling, smooth decay above it
        if (age <= maxAge) {
            return 15.0;
        }
        int over = age - maxAge;
        return clamp(15.0 - (over * 2.5), 0.0, 15.0);
    }

    private double scoreBudgetFit(int salaryTier, int maxSalaryTier, int competitionTier) {
        // 0-10 pts: rewards players inside club budget ceiling, especially proven in Série B (tier 2)
        if (salaryTier > maxSalaryTier) {
            int gap = salaryTier - maxSalaryTier;
            return clamp(4.0 - (gap * 3.0), 0.0, 10.0);
        }
        double base = 8.0;
        double compBonus = competitionTier <= 2 ? 2.0 : 1.0;
        return clamp(base + compBonus, 0.0, 10.0);
    }

    private String buildExplanation(
            FitScoreInput in,
            double minutesScore,
            double productionScore,
            double budgetFitScore
    ) {
        List<String> notes = new ArrayList<>();
        if (in.minutesPct() >= 65.0) {
            notes.add("alta minutagem (" + Math.round(in.minutesPct()) + "%)");
        } else if (in.minutesPct() < 35.0) {
            notes.add("alerta de baixa minutagem (" + Math.round(in.minutesPct()) + "%)");
        }
        if (productionScore >= 18.0) {
            notes.add("forte entrega na função");
        }
        if (in.availabilityStatus() == AvailabilityStatus.FREE_AGENT) {
            notes.add("livre no mercado");
        } else if (in.availabilityStatus() == AvailabilityStatus.EXPIRING) {
            notes.add("contrato perto do fim");
        }
        if (budgetFitScore < 5.0) {
            notes.add("acima do teto salarial");
        }
        if (notes.isEmpty() && minutesScore >= 15.0) {
            notes.add("perfil equilibrado dentro do orçamento");
        }
        return String.join(" · ", notes);
    }

    private static double clamp(double val, double min, double max) {
        return Math.max(min, Math.min(max, val));
    }

    private static double round2(double val) {
        return Math.round(val * 100.0) / 100.0;
    }
}
