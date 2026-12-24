package com.scoutcoral.service;

import com.scoutcoral.domain.Position;
import com.scoutcoral.dto.PositionDiagnosisResponse.MetricTier;

import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * SPEC-024: Immutable positional target profile and 4 Serie B benchmark KPIs for each of the 7 positions.
 */
public record PositionDiagnosisProfile(
        Position position,
        String singularLabel,
        String pluralLabel,
        int idealCount,
        int minProCount,
        int requiredStarters,
        int minStarterPlusRotationPro,
        List<MetricSpec> metrics
) {

    public record MetricSpec(
            String key,
            String label,
            double solidThreshold,
            double regularThreshold,
            int decimals,
            String suffix,
            boolean lowerIsBetter
    ) {
        public MetricSpec(
                String key,
                String label,
                double solidThreshold,
                double regularThreshold,
                int decimals,
                String suffix
        ) {
            this(key, label, solidThreshold, regularThreshold, decimals, suffix, false);
        }

        public MetricTier classifyTier(Double value, boolean meetsSampleMinutes) {
            if (value == null) {
                return MetricTier.UNAVAILABLE;
            }
            if (!meetsSampleMinutes) {
                return MetricTier.INSUFFICIENT_SAMPLE;
            }
            if (lowerIsBetter) {
                if (value <= solidThreshold) {
                    return MetricTier.SOLID;
                }
                if (value <= regularThreshold) {
                    return MetricTier.REGULAR;
                }
                return MetricTier.BELOW;
            }
            if (value >= solidThreshold) {
                return MetricTier.SOLID;
            }
            if (value >= regularThreshold) {
                return MetricTier.REGULAR;
            }
            return MetricTier.BELOW;
        }
    }

    private static final Map<Position, PositionDiagnosisProfile> PROFILES = buildProfiles();

    public static PositionDiagnosisProfile forPosition(Position position) {
        Objects.requireNonNull(position, "position must not be null");
        PositionDiagnosisProfile profile = PROFILES.get(position);
        if (profile == null) {
            throw new IllegalArgumentException("No diagnosis profile configured for position: " + position);
        }
        return profile;
    }

    public MetricSpec ratingSpec() {
        return metrics.get(0);
    }

    private static Map<Position, PositionDiagnosisProfile> buildProfiles() {
        Map<Position, PositionDiagnosisProfile> map = new EnumMap<>(Position.class);

        map.put(Position.GOL, new PositionDiagnosisProfile(
                Position.GOL,
                "goleiro",
                "goleiros",
                3,
                2,
                1,
                2,
                List.of(
                        new MetricSpec("avgRating", "Nota Média", 6.90, 6.50, 2, ""),
                        new MetricSpec("savesPer90", "Defesas / 90", 3.20, 2.20, 2, ""),
                        new MetricSpec("goalsConcededPer90", "Gols Sofridos / 90", 0.90, 1.25, 2, "", true),
                        new MetricSpec("passAccuracy", "Acerto de Passe", 72.0, 62.0, 1, "%")
                )
        ));

        map.put(Position.ZAG, new PositionDiagnosisProfile(
                Position.ZAG,
                "zagueiro",
                "zagueiros",
                4,
                3,
                2,
                3,
                List.of(
                        new MetricSpec("avgRating", "Nota Média", 6.80, 6.50, 2, ""),
                        new MetricSpec("duelsWonPct", "Duelos Ganhos", 60.0, 50.0, 1, "%"),
                        new MetricSpec("defActionsPer90", "Des.+Interc. / 90", 2.00, 1.50, 2, ""),
                        new MetricSpec("passAccuracy", "Acerto de Passe", 85.0, 78.0, 1, "%")
                )
        ));

        map.put(Position.LAT, new PositionDiagnosisProfile(
                Position.LAT,
                "lateral",
                "laterais",
                4,
                3,
                2,
                2,
                List.of(
                        new MetricSpec("avgRating", "Nota Média", 6.85, 6.50, 2, ""),
                        new MetricSpec("defActionsPer90", "Des.+Interc. / 90", 3.20, 2.20, 2, ""),
                        new MetricSpec("keyPassesPer90", "Passes-Chave / 90", 1.10, 0.60, 2, ""),
                        new MetricSpec("duelsWonPct", "Duelos Ganhos", 55.0, 48.0, 1, "%")
                )
        ));

        map.put(Position.VOL, new PositionDiagnosisProfile(
                Position.VOL,
                "volante",
                "volantes",
                4,
                3,
                1,
                3,
                List.of(
                        new MetricSpec("avgRating", "Nota Média", 6.90, 6.55, 2, ""),
                        new MetricSpec("duelsWonPct", "Duelos Ganhos", 58.0, 50.0, 1, "%"),
                        new MetricSpec("defActionsPer90", "Des.+Interc. / 90", 3.50, 2.40, 2, ""),
                        new MetricSpec("passAccuracy", "Acerto de Passe", 85.0, 78.0, 1, "%")
                )
        ));

        map.put(Position.MEI, new PositionDiagnosisProfile(
                Position.MEI,
                "meia",
                "meias",
                3,
                2,
                1,
                2,
                List.of(
                        new MetricSpec("avgRating", "Nota Média", 6.95, 6.60, 2, ""),
                        new MetricSpec("keyPassesPer90", "Passes-Chave / 90", 1.80, 1.00, 2, ""),
                        new MetricSpec("passAccuracy", "Acerto de Passe", 82.0, 75.0, 1, "%"),
                        new MetricSpec("goalInvolvementsPer90", "Gols + Assist. / 90", 0.45, 0.25, 2, "")
                )
        ));

        map.put(Position.PON, new PositionDiagnosisProfile(
                Position.PON,
                "ponta",
                "pontas",
                4,
                3,
                2,
                2,
                List.of(
                        new MetricSpec("avgRating", "Nota Média", 6.90, 6.55, 2, ""),
                        new MetricSpec("dribblesPer90", "Dribles / 90", 2.00, 1.10, 2, ""),
                        new MetricSpec("keyPassesPer90", "Passes-Chave / 90", 1.30, 0.70, 2, ""),
                        new MetricSpec("shotsOnTargetPer90", "Chutes no Alvo / 90", 0.90, 0.50, 2, "")
                )
        ));

        map.put(Position.ATA, new PositionDiagnosisProfile(
                Position.ATA,
                "atacante",
                "atacantes",
                3,
                3,
                1,
                3,
                List.of(
                        new MetricSpec("avgRating", "Nota Média", 6.90, 6.55, 2, ""),
                        new MetricSpec("goalsPer90", "Gols / 90", 0.40, 0.22, 2, ""),
                        new MetricSpec("shotsOnTargetPer90", "Chutes no Alvo / 90", 1.00, 0.60, 2, ""),
                        new MetricSpec("duelsWonPct", "Duelos Ganhos", 48.0, 40.0, 1, "%")
                )
        ));

        return Collections.unmodifiableMap(map);
    }
}
