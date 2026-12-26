package com.scoutcoral.service;

import com.scoutcoral.domain.Club;
import com.scoutcoral.domain.MarketRealism;
import com.scoutcoral.domain.PlayerSeasonSummary;
import com.scoutcoral.domain.PlayerStint;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ScoutingProfile;
import com.scoutcoral.domain.ScoutingShortlist;
import com.scoutcoral.domain.ShortlistStatus;
import com.scoutcoral.dto.HeadToHeadComparisonResponse;
import com.scoutcoral.dto.MetricPercentileDto;
import com.scoutcoral.dto.PlayerComparisonResponse;
import com.scoutcoral.dto.RecommendedPlayerDto;
import com.scoutcoral.dto.SquadPlayerDto;
import com.scoutcoral.dto.TacticalArchetypeDto;
import com.scoutcoral.exception.BusinessRuleException;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;

@Service
public class PlayerComparisonService {

    private final ClubRepository clubRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ScoutingShortlistRepository shortlistRepository;
    private final ScoutingRecommendationService recommendationService;

    public PlayerComparisonService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ScoutingShortlistRepository shortlistRepository,
            ScoutingRecommendationService recommendationService
    ) {
        this.clubRepository = clubRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.shortlistRepository = shortlistRepository;
        this.recommendationService = recommendationService;
    }

    @Transactional(readOnly = true)
    public PlayerComparisonResponse compareWithClubSquad(
            Long candidatePlayerId,
            Long targetClubId,
            ScoutingProfile profile,
            Long currentUserId
    ) {
        return compareWithClubSquad(candidatePlayerId, targetClubId, profile, null, currentUserId);
    }

    @Transactional(readOnly = true)
    public PlayerComparisonResponse compareWithClubSquad(
            Long candidatePlayerId,
            Long targetClubId,
            ScoutingProfile profile,
            Position requestedPosition,
            Long currentUserId
    ) {
        Club targetClub = clubRepository.findById(targetClubId)
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + targetClubId));

        PlayerStint candidateStint = stintRepository.findCurrentByPlayerId(candidatePlayerId).stream()
                .findFirst()
                .or(() -> stintRepository.findAllByPlayerIdOrdered(candidatePlayerId).stream().findFirst())
                .orElseThrow(() -> new ResourceNotFoundException("Jogador não encontrado com id: " + candidatePlayerId));

        Position evaluatedPosition = (requestedPosition != null)
                ? requestedPosition
                : candidateStint.getPlayer().getPrimaryPosition();
        List<PlayerStint> clubSquadStints = stintRepository.findCurrentSquadByClubId(targetClubId);
        List<PlayerStint> incumbentStints = clubSquadStints.stream()
                .filter(stint -> !stint.getPlayer().getId().equals(candidatePlayerId))
                .filter(stint -> stint.getPlayer().getPrimaryPosition() == evaluatedPosition
                        || stint.getPlayer().getSecondaryPosition() == evaluatedPosition)
                .toList();

        // Fetch only summaries for the candidate and the incumbents in the same position
        Set<Long> relevantPlayerIds = new HashSet<>();
        relevantPlayerIds.add(candidatePlayerId);
        for (PlayerStint stint : incumbentStints) {
            relevantPlayerIds.add(stint.getPlayer().getId());
        }
        Map<String, PlayerSeasonSummary> summaryIndex =
                PlayerMetricsMapper.indexSummaries(summaryRepository.findCurrentByPlayerIdIn(relevantPlayerIds));

        LocalDate today = LocalDate.now();
        ScoutingShortlist existingShortlist = currentUserId == null
                ? null
                : shortlistRepository.findByUserIdAndClubId(currentUserId, targetClubId).stream()
                .filter(ss -> ss.getPlayer().getId().equals(candidatePlayerId))
                .findFirst()
                .orElse(null);
        ShortlistStatus status = existingShortlist != null ? existingShortlist.getStatus() : null;
        String existingNotes = existingShortlist != null ? existingShortlist.getAnalystNotes() : null;
        String existingVideoUrl = existingShortlist != null ? existingShortlist.getVideoUrl() : null;

        PlayerSeasonSummary candidateSummary = summaryIndex.get(PlayerMetricsMapper.summaryKey(
                candidateStint.getPlayer().getId(),
                candidateStint.getClub().getId(),
                candidateStint.getSeason().getId()
        ));
        if (candidateSummary == null) {
            candidateSummary = summaryRepository.findByPlayerIdAndClubIdAndSeasonId(
                    candidateStint.getPlayer().getId(),
                    candidateStint.getClub().getId(),
                    candidateStint.getSeason().getId()
            ).orElse(null);
        }

        int targetClubTier = recommendationService.resolveTargetClubTier(targetClub, clubSquadStints);
        ScoutingRecommendationService.SectorContext sectorContext = recommendationService.buildSectorContext(
                evaluatedPosition, clubSquadStints, summaryIndex, candidatePlayerId, today
        );
        ScoutingProfile effectiveProfile = profile != null ? profile : ScoutingProfile.BALANCED;

        ScoutingRecommendationService.HistoricalBacking backing = recommendationService
                .buildHistoricalBackingMap(Set.of(candidatePlayerId))
                .getOrDefault(candidatePlayerId, ScoutingRecommendationService.HistoricalBacking.EMPTY);

        RecommendedPlayerDto candidateDto = recommendationService.evaluateCandidate(
                candidateStint,
                candidateSummary,
                evaluatedPosition,
                Math.min(5, targetClub.getBudgetTier() + 1),
                30,
                effectiveProfile,
                targetClubTier,
                sectorContext,
                status,
                today,
                backing.provenSeasons(),
                backing.avgRating()
        );

        List<SquadPlayerDto> incumbents = incumbentStints.stream()
                .map(stint -> PlayerMetricsMapper.toSquadPlayerDto(
                        stint,
                        summaryIndex.get(PlayerMetricsMapper.summaryKey(
                                stint.getPlayer().getId(), stint.getClub().getId(), stint.getSeason().getId()
                        )),
                        today
                ))
                .sorted(Comparator.comparing(SquadPlayerDto::minutesPct, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(SquadPlayerDto::name))
                .toList();

        List<MetricPercentileDto> metricPercentiles = computeMetricPercentiles(
                evaluatedPosition,
                candidateSummary,
                candidateSummary == null ? List.of() : resolvePercentilePeers(evaluatedPosition)
        );
        TacticalArchetypeDto tacticalArchetype = computeTacticalArchetype(evaluatedPosition, candidateSummary);

        return new PlayerComparisonResponse(
                PlayerMetricsMapper.toClubSummary(targetClub),
                candidateDto,
                incumbents,
                existingNotes,
                metricPercentiles,
                tacticalArchetype,
                existingVideoUrl
        );
    }

    @Transactional(readOnly = true)
    public HeadToHeadComparisonResponse compareHeadToHead(
            Long targetClubId,
            Long playerAId,
            Long playerBId,
            ScoutingProfile profile,
            Long currentUserId
    ) {
        return compareHeadToHead(targetClubId, playerAId, playerBId, profile, null, currentUserId);
    }

    @Transactional(readOnly = true)
    public HeadToHeadComparisonResponse compareHeadToHead(
            Long targetClubId,
            Long playerAId,
            Long playerBId,
            ScoutingProfile profile,
            Position requestedPosition,
            Long currentUserId
    ) {
        if (Objects.equals(playerAId, playerBId)) {
            throw new BusinessRuleException("Selecione dois jogadores diferentes para a comparação frente a frente.");
        }
        ScoutingProfile effectiveProfile = profile != null ? profile : ScoutingProfile.BALANCED;
        PlayerComparisonResponse playerA = compareWithClubSquad(
                playerAId, targetClubId, effectiveProfile, requestedPosition, currentUserId
        );
        PlayerComparisonResponse playerB = compareWithClubSquad(
                playerBId, targetClubId, effectiveProfile, requestedPosition, currentUserId
        );
        String executiveVerdict = buildExecutiveVerdict(playerA, playerB);

        return new HeadToHeadComparisonResponse(
                playerA.targetClub(),
                effectiveProfile,
                playerA,
                playerB,
                executiveVerdict
        );
    }

    private List<PlayerSeasonSummary> resolvePercentilePeers(Position evaluatedPosition) {
        List<PlayerSeasonSummary> directPeers = summaryRepository
                .findCurrentByPrimaryPositionAndMinMinutes(evaluatedPosition, MIN_PERCENTILE_MINUTES);
        if (directPeers.size() >= MIN_PEER_SAMPLE_SIZE) {
            return directPeers;
        }
        if (evaluatedPosition == Position.VOL) {
            return resolveRoleFallbackPeers(
                    directPeers,
                    Position.MEI,
                    ScoutingRecommendationService::isDefensiveMidfielderProfile
            );
        }
        if (evaluatedPosition == Position.LAT) {
            return resolveRoleFallbackPeers(
                    directPeers,
                    Position.ZAG,
                    ScoutingRecommendationService::isFullbackProfile
            );
        }
        if (evaluatedPosition == Position.PON) {
            return resolveRoleFallbackPeers(
                    directPeers,
                    Position.ATA,
                    s -> ScoutingRecommendationService.isWingerProfile(s, Position.ATA)
            );
        }
        return directPeers;
    }

    private List<PlayerSeasonSummary> resolveRoleFallbackPeers(
            List<PlayerSeasonSummary> directPeers,
            Position fallbackPrimaryPosition,
            java.util.function.Predicate<PlayerSeasonSummary> rolePredicate
    ) {
        List<PlayerSeasonSummary> fallbackPeers = summaryRepository
                .findCurrentByPrimaryPositionAndMinMinutes(fallbackPrimaryPosition, MIN_PERCENTILE_MINUTES);
        Map<Long, PlayerSeasonSummary> rolePool = new LinkedHashMap<>();
        for (PlayerSeasonSummary s : directPeers) {
            rolePool.put(s.getId(), s);
        }
        for (PlayerSeasonSummary s : fallbackPeers) {
            if (rolePredicate.test(s)) {
                rolePool.putIfAbsent(s.getId(), s);
            }
        }
        if (rolePool.size() >= MIN_PEER_SAMPLE_SIZE) {
            return new ArrayList<>(rolePool.values());
        }
        Map<Long, PlayerSeasonSummary> fullPool = new LinkedHashMap<>(rolePool);
        for (PlayerSeasonSummary s : fallbackPeers) {
            fullPool.putIfAbsent(s.getId(), s);
        }
        return new ArrayList<>(fullPool.values());
    }

    private String buildExecutiveVerdict(PlayerComparisonResponse compA, PlayerComparisonResponse compB) {
        RecommendedPlayerDto a = compA.candidate();
        RecommendedPlayerDto b = compB.candidate();
        Locale ptBr = Locale.forLanguageTag("pt-BR");

        StringBuilder verdict = new StringBuilder();
        double fitDiff = a.fitScore() - b.fitScore();
        if (Math.abs(fitDiff) < 2.0) {
            verdict.append(String.format(
                    ptBr,
                    "Equilíbrio técnico no FitScore entre %s (%.1f) e %s (%.1f).",
                    a.name(), a.fitScore(), b.name(), b.fitScore()
            ));
        } else {
            RecommendedPlayerDto leader = fitDiff > 0 ? a : b;
            RecommendedPlayerDto runnerUp = fitDiff > 0 ? b : a;
            verdict.append(String.format(
                    ptBr,
                    "%s lidera o FitScore (%.1f vs %.1f de %s).",
                    leader.name(), leader.fitScore(), runnerUp.fitScore(), runnerUp.name()
            ));
        }

        // Prontidão (minutagem)
        if (a.minutesPct() != null && b.minutesPct() != null && Math.abs(a.minutesPct() - b.minutesPct()) >= 12.0) {
            RecommendedPlayerDto moreReady = a.minutesPct() > b.minutesPct() ? a : b;
            verdict.append(String.format(
                    ptBr,
                    " %s entrega mais prontidão imediata (%.0f%% dos minutos).",
                    moreReady.name(), moreReady.minutesPct()
            ));
        }

        // Nota média
        if (a.avgRating() != null && b.avgRating() != null && Math.abs(a.avgRating() - b.avgRating()) >= 0.15) {
            RecommendedPlayerDto higherRated = a.avgRating() > b.avgRating() ? a : b;
            verdict.append(String.format(
                    ptBr,
                    " %s apresenta maior nota média oficial (%.2f).",
                    higherRated.name(), higherRated.avgRating()
            ));
        }

        // Potencial / idade
        if (a.age() != null && b.age() != null && Math.abs(a.age() - b.age()) >= 3) {
            RecommendedPlayerDto younger = a.age() < b.age() ? a : b;
            verdict.append(String.format(
                    ptBr,
                    " %s oferece maior margem de evolução/revenda (%d anos).",
                    younger.name(), younger.age()
            ));
        }

        // Realismo de mercado
        if (a.marketRealism() == MarketRealism.REALISTIC && b.marketRealism() != MarketRealism.REALISTIC) {
            verdict.append(" ").append(a.name()).append(" é o alvo mais viável para a realidade do clube.");
        } else if (b.marketRealism() == MarketRealism.REALISTIC && a.marketRealism() != MarketRealism.REALISTIC) {
            verdict.append(" ").append(b.name()).append(" é o alvo mais viável para a realidade do clube.");
        }

        return verdict.toString();
    }

    private static final int MIN_PERCENTILE_MINUTES = 200;
    private static final int MIN_PEER_SAMPLE_SIZE = 5;

    private record MetricSpec(
            String key,
            String label,
            Function<PlayerSeasonSummary, Double> extractor
    ) {}

    List<MetricPercentileDto> computeMetricPercentiles(
            Position position,
            PlayerSeasonSummary candidateSummary,
            List<PlayerSeasonSummary> peers
    ) {
        if (candidateSummary == null || peers == null || peers.isEmpty()) {
            return List.of();
        }

        List<MetricSpec> specs = metricSpecsForPosition(position);
        String posPlural = positionPluralPt(position);
        List<MetricPercentileDto> results = new ArrayList<>();

        for (MetricSpec spec : specs) {
            Double candidateValue = spec.extractor().apply(candidateSummary);
            if (candidateValue == null) {
                continue;
            }
            List<Double> peerValues = peers.stream()
                    .map(spec.extractor())
                    .filter(Objects::nonNull)
                    .toList();
            if (peerValues.isEmpty()) {
                continue;
            }
            int percentile = calculatePercentile(candidateValue, peerValues);
            results.add(new MetricPercentileDto(
                    spec.key(),
                    spec.label(),
                    percentile,
                    buildPercentileSummaryText(percentile, posPlural)
            ));
        }

        return results;
    }

    private List<MetricSpec> metricSpecsForPosition(Position position) {
        MetricSpec avgRating = new MetricSpec("avgRating", "Nota Média",
                s -> PlayerMetricsMapper.toDouble(s.getAvgRating()));
        MetricSpec duelsWonPct = new MetricSpec("duelsWonPct", "Duelos Ganhos",
                s -> PlayerMetricsMapper.toDouble(s.getDuelsWonPct()));
        MetricSpec defensiveActions = new MetricSpec("defensiveActionsPer90", "Ações Defensivas/90",
                PlayerComparisonService::extractDefensiveActionsPer90);
        MetricSpec passAccuracy = new MetricSpec("passAccuracy", "Acerto de Passe",
                s -> PlayerMetricsMapper.toDouble(s.getPassAccuracy()));
        MetricSpec keyPasses = new MetricSpec("keyPassesPer90", "Passes-Chave/90",
                s -> PlayerMetricsMapper.toDouble(s.getKeyPassesPer90()));
        MetricSpec dribbles = new MetricSpec("dribblesPer90", "Dribles/90",
                s -> PlayerMetricsMapper.toDouble(s.getDribblesPer90()));
        MetricSpec shotsOnTarget = new MetricSpec("shotsOnTargetPer90", "Chutes no Alvo/90",
                s -> PlayerMetricsMapper.toDouble(s.getShotsOnTargetPer90()));
        MetricSpec goals = new MetricSpec("goalsPer90", "Gols/90",
                s -> PlayerMetricsMapper.toDouble(s.getGoalsPer90()));
        MetricSpec saves = new MetricSpec("savesPer90", "Defesas/90",
                s -> PlayerMetricsMapper.toDouble(s.getSavesPer90()));

        return switch (position) {
            case GOL -> List.of(avgRating, saves, passAccuracy, duelsWonPct);
            case ZAG -> List.of(avgRating, duelsWonPct, defensiveActions, passAccuracy, keyPasses, goals);
            case LAT -> List.of(avgRating, defensiveActions, duelsWonPct, passAccuracy, keyPasses, dribbles);
            case VOL -> List.of(avgRating, defensiveActions, duelsWonPct, passAccuracy, keyPasses, dribbles);
            case MEI -> List.of(avgRating, keyPasses, passAccuracy, dribbles, shotsOnTarget, goals, duelsWonPct);
            case PON -> List.of(avgRating, goals, shotsOnTarget, dribbles, keyPasses, passAccuracy, duelsWonPct);
            case ATA -> List.of(avgRating, goals, shotsOnTarget, keyPasses, dribbles, duelsWonPct);
        };
    }

    private static Double extractDefensiveActionsPer90(PlayerSeasonSummary summary) {
        Double tackles = PlayerMetricsMapper.toDouble(summary.getTacklesPer90());
        Double interceptions = PlayerMetricsMapper.toDouble(summary.getInterceptionsPer90());
        if (tackles == null && interceptions == null) {
            return null;
        }
        return (tackles != null ? tackles : 0.0) + (interceptions != null ? interceptions : 0.0);
    }

    private static int calculatePercentile(double candidateValue, List<Double> peerValues) {
        int below = 0;
        int equal = 0;
        for (double v : peerValues) {
            if (v < candidateValue) {
                below++;
            } else if (Double.compare(v, candidateValue) == 0) {
                equal++;
            }
        }
        double raw = ((below + 0.5 * equal) / peerValues.size()) * 100.0;
        return Math.max(1, Math.min(99, (int) Math.round(raw)));
    }

    private static String buildPercentileSummaryText(int percentile, String posPlural) {
        if (percentile >= 85) {
            return "Top " + Math.max(1, 100 - percentile) + "% entre " + posPlural + " da Série B";
        }
        if (percentile >= 65) {
            return "Acima da média (Top " + (100 - percentile) + "%)";
        }
        if (percentile >= 40) {
            return "Na média da Série B";
        }
        return "Abaixo da média da Série B";
    }

    private static String positionPluralPt(Position position) {
        return switch (position) {
            case GOL -> "goleiros";
            case ZAG -> "zagueiros";
            case LAT -> "laterais";
            case VOL -> "volantes";
            case MEI -> "meias";
            case PON -> "pontas";
            case ATA -> "atacantes";
        };
    }

    TacticalArchetypeDto computeTacticalArchetype(Position position, PlayerSeasonSummary summary) {
        if (summary == null) {
            return null;
        }

        Double rating = PlayerMetricsMapper.toDouble(summary.getAvgRating());
        Double kp = PlayerMetricsMapper.toDouble(summary.getKeyPassesPer90());
        Double pass = PlayerMetricsMapper.toDouble(summary.getPassAccuracy());
        Double a90 = PlayerMetricsMapper.toDouble(summary.getAssistsPer90());
        Double g90 = PlayerMetricsMapper.toDouble(summary.getGoalsPer90());
        Double sot = PlayerMetricsMapper.toDouble(summary.getShotsOnTargetPer90());
        Double drib = PlayerMetricsMapper.toDouble(summary.getDribblesPer90());
        Double duels = PlayerMetricsMapper.toDouble(summary.getDuelsWonPct());
        Double defActions = extractDefensiveActionsPer90(summary);
        Double saves = PlayerMetricsMapper.toDouble(summary.getSavesPer90());
        Double consistency = PlayerMetricsMapper.toDouble(summary.getConsistencyScore());
        Double minutesPct = PlayerMetricsMapper.toDouble(summary.getMinutesPct());

        String primaryLabel;
        int primaryScore;
        String secondaryLabel;
        int secondaryScore;

        switch (position) {
            case VOL, MEI, LAT -> {
                primaryLabel = "Construtor";
                primaryScore = weightedScore(
                        new double[]{
                                kp != null ? clamp01(kp / 2.0) : -1,
                                pass != null ? clamp01((pass - 60.0) / 32.0) : -1,
                                a90 != null ? clamp01(a90 / 0.30) : -1
                        },
                        new double[]{0.45, 0.35, 0.20}
                );
                secondaryLabel = "Marcador";
                secondaryScore = weightedScore(
                        new double[]{
                                defActions != null ? clamp01(defActions / 4.2) : -1,
                                duels != null ? clamp01((duels - 30.0) / 40.0) : -1
                        },
                        new double[]{0.60, 0.40}
                );
            }
            case ZAG -> {
                primaryLabel = "Duelos & Imposição";
                primaryScore = weightedScore(
                        new double[]{
                                duels != null ? clamp01((duels - 35.0) / 40.0) : -1,
                                defActions != null ? clamp01(defActions / 3.8) : -1
                        },
                        new double[]{0.55, 0.45}
                );
                secondaryLabel = "Saída de Bola";
                secondaryScore = weightedScore(
                        new double[]{
                                pass != null ? clamp01((pass - 65.0) / 28.0) : -1,
                                kp != null ? clamp01(kp / 0.9) : -1,
                                rating != null ? clamp01((rating - 6.0) / 1.5) : -1
                        },
                        new double[]{0.55, 0.20, 0.25}
                );
            }
            case PON, ATA -> {
                primaryLabel = "Finalizador";
                primaryScore = weightedScore(
                        new double[]{
                                g90 != null ? clamp01(g90 / 0.55) : -1,
                                sot != null ? clamp01(sot / 1.6) : -1
                        },
                        new double[]{0.55, 0.45}
                );
                secondaryLabel = "Criador";
                secondaryScore = weightedScore(
                        new double[]{
                                kp != null ? clamp01(kp / 2.0) : -1,
                                a90 != null ? clamp01(a90 / 0.30) : -1,
                                drib != null ? clamp01(drib / 2.5) : -1
                        },
                        new double[]{0.40, 0.30, 0.30}
                );
            }
            case GOL -> {
                primaryLabel = "Volume de Defesas";
                primaryScore = weightedScore(
                        new double[]{
                                saves != null ? clamp01(saves / 4.2) : -1,
                                rating != null ? clamp01((rating - 6.0) / 1.5) : -1
                        },
                        new double[]{0.60, 0.40}
                );
                secondaryLabel = "Regularidade";
                secondaryScore = weightedScore(
                        new double[]{
                                consistency != null ? clamp01(consistency / 100.0) : -1,
                                minutesPct != null ? clamp01(minutesPct / 100.0) : -1
                        },
                        new double[]{0.55, 0.45}
                );
            }
            default -> throw new IllegalStateException("Posição não suportada: " + position);
        }

        String summaryText = buildArchetypeSummary(primaryLabel, primaryScore, secondaryLabel, secondaryScore);
        return new TacticalArchetypeDto(primaryLabel, primaryScore, secondaryLabel, secondaryScore, summaryText);
    }

    private static int weightedScore(double[] norms, double[] weights) {
        double weightedSum = 0.0;
        double activeWeight = 0.0;
        for (int i = 0; i < norms.length; i++) {
            if (norms[i] >= 0.0) {
                weightedSum += norms[i] * weights[i];
                activeWeight += weights[i];
            }
        }
        if (activeWeight <= 0.0) {
            return 50;
        }
        double score = (weightedSum / activeWeight) * 100.0;
        return Math.max(0, Math.min(100, (int) Math.round(score)));
    }

    private static double clamp01(double value) {
        return Math.max(0.0, Math.min(1.0, value));
    }

    private static String buildArchetypeSummary(
            String primaryLabel,
            int primaryScore,
            String secondaryLabel,
            int secondaryScore
    ) {
        int diff = primaryScore - secondaryScore;
        if (Math.abs(diff) <= 8) {
            return "Perfil equilibrado entre " + primaryLabel.toLowerCase(Locale.ROOT)
                    + " (" + primaryScore + "/100) e " + secondaryLabel.toLowerCase(Locale.ROOT)
                    + " (" + secondaryScore + "/100), entregando versatilidade na função.";
        }
        if (diff > 0) {
            return "Perfil predominante de " + primaryLabel + " (" + primaryScore + "/100), com contribuição complementar em "
                    + secondaryLabel.toLowerCase(Locale.ROOT) + " (" + secondaryScore + "/100).";
        }
        return "Perfil predominante de " + secondaryLabel + " (" + secondaryScore + "/100), equilibrando com "
                + primaryLabel.toLowerCase(Locale.ROOT) + " (" + primaryScore + "/100).";
    }
}
