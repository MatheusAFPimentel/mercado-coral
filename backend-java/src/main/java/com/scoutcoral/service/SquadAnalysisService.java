package com.scoutcoral.service;

import com.scoutcoral.domain.*;
import com.scoutcoral.dto.*;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

@Service
public class SquadAnalysisService {

    private record CachedEntry<T>(T value, long expiresAtMillis) {
        boolean isExpired(long nowMillis) {
            return nowMillis >= expiresAtMillis;
        }
    }

    public static final String FOCUS_CLUB_EXTERNAL_ID = "club-sta";
    public static final int DEFAULT_CURRENT_SEASON_YEAR = PlayerMetricsMapper.DEFAULT_CURRENT_SEASON_YEAR;

    private final ClubRepository clubRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ClubNeedRepository clubNeedRepository;
    private final PlayerCareerSeasonRepository careerSeasonRepository;
    private final PositionDiagnosisCalculator positionDiagnosisCalculator;
    private final long cacheTtlMillis;
    private final int currentSeasonYear;
    private final int previousSeasonYear;
    private final Map<Long, CachedEntry<SquadAnalysisResponse>> squadCache = new ConcurrentHashMap<>();
    private volatile CachedEntry<ClubSummaryDto> focusClubCache;

    public SquadAnalysisService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ClubNeedRepository clubNeedRepository
    ) {
        this(clubRepository, stintRepository, summaryRepository, clubNeedRepository, null, 0L, DEFAULT_CURRENT_SEASON_YEAR);
    }

    public SquadAnalysisService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ClubNeedRepository clubNeedRepository,
            long cacheTtlSeconds
    ) {
        this(clubRepository, stintRepository, summaryRepository, clubNeedRepository, null, cacheTtlSeconds, DEFAULT_CURRENT_SEASON_YEAR);
    }

    @Autowired
    public SquadAnalysisService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ClubNeedRepository clubNeedRepository,
            PlayerCareerSeasonRepository careerSeasonRepository,
            @Value("${app.cache.market-ttl-seconds:0}") long cacheTtlSeconds,
            @Value("${scout.season.current-year:2026}") int currentSeasonYear
    ) {
        this.clubRepository = clubRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.clubNeedRepository = clubNeedRepository;
        this.careerSeasonRepository = careerSeasonRepository;
        this.cacheTtlMillis = Math.max(0L, cacheTtlSeconds) * 1000L;
        this.currentSeasonYear = currentSeasonYear;
        this.previousSeasonYear = currentSeasonYear - 1;
        this.positionDiagnosisCalculator = new PositionDiagnosisCalculator(
                new PlayerDiagnosisEvaluator(currentSeasonYear),
                new SectorNarrativeBuilder(currentSeasonYear),
                new MarketRecommendationBuilder()
        );
    }

    public void evictClubCache(Long clubId) {
        if (clubId != null) {
            squadCache.remove(clubId);
        }
        focusClubCache = null;
    }

    @Transactional(readOnly = true)
    public List<ClubSummaryDto> listClubs() {
        return clubRepository.findAllByOrderByNameAsc().stream()
                .map(PlayerMetricsMapper::toClubSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public ClubSummaryDto getFocusClub() {
        long now = System.currentTimeMillis();
        CachedEntry<ClubSummaryDto> cached = focusClubCache;
        if (cacheTtlMillis > 0 && cached != null && !cached.isExpired(now)) {
            return cached.value();
        }
        Club focus = clubRepository.findByExternalId(FOCUS_CLUB_EXTERNAL_ID)
                .orElseThrow(() -> new ResourceNotFoundException("Clube foco (Santa Cruz FC) não encontrado."));
        ClubSummaryDto dto = PlayerMetricsMapper.toClubSummary(focus);
        if (cacheTtlMillis > 0) {
            focusClubCache = new CachedEntry<>(dto, now + cacheTtlMillis);
        }
        return dto;
    }

    @Transactional(readOnly = true)
    public SquadAnalysisResponse analyzeClubSquad(Long clubId) {
        long now = System.currentTimeMillis();
        if (cacheTtlMillis > 0) {
            CachedEntry<SquadAnalysisResponse> cached = squadCache.get(clubId);
            if (cached != null && !cached.isExpired(now)) {
                return cached.value();
            }
        }
        SquadAnalysisResponse response = computeSquadAnalysis(clubId);
        if (cacheTtlMillis > 0) {
            squadCache.put(clubId, new CachedEntry<>(response, now + cacheTtlMillis));
        }
        return response;
    }

    private SquadAnalysisResponse computeSquadAnalysis(Long clubId) {
        Club club = clubRepository.findById(clubId)
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + clubId));

        List<PlayerStint> stints = stintRepository.findCurrentSquadByClubId(clubId);
        Map<String, PlayerSeasonSummary> summaryIndex =
                PlayerMetricsMapper.indexSummaries(summaryRepository.findCurrentByClubId(clubId));

        LocalDate today = LocalDate.now();
        List<SquadPlayerDto> squadPlayers = stints.stream()
                .map(stint -> {
                    String key = PlayerMetricsMapper.summaryKey(
                            stint.getPlayer().getId(), stint.getClub().getId(), stint.getSeason().getId()
                    );
                    return PlayerMetricsMapper.toSquadPlayerDto(stint, summaryIndex.get(key), today, currentSeasonYear);
                })
                .sorted(Comparator.comparing(SquadPlayerDto::primaryPosition)
                        .thenComparing(SquadPlayerDto::minutesPct, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(SquadPlayerDto::name))
                .toList();

        OptionalDouble avgAgeOpt = squadPlayers.stream()
                .map(SquadPlayerDto::age)
                .filter(Objects::nonNull)
                .mapToInt(Integer::intValue)
                .average();
        Double averageAge = avgAgeOpt.isPresent() ? Math.round(avgAgeOpt.getAsDouble() * 10.0) / 10.0 : null;

        Map<Long, List<PlayerCareerSeason>> careerByPlayerId = Map.of();
        if (careerSeasonRepository != null && !squadPlayers.isEmpty()) {
            List<Long> playerIds = squadPlayers.stream().map(SquadPlayerDto::playerId).toList();
            careerByPlayerId = careerSeasonRepository.findByPlayerIdInOrderBySeasonYearDesc(playerIds).stream()
                    .collect(Collectors.groupingBy(cs -> cs.getPlayer().getId()));
        }

        double weightedRatingSum = 0.0;
        long ratingMinutesWeight = 0L;
        int averageRatingSampleCount = 0;
        for (SquadPlayerDto player : squadPlayers) {
            if (player.hasOfficialStats()
                    && player.avgRating() != null
                    && player.avgRating() >= 5.0
                    && player.totalMinutes() != null
                    && player.totalMinutes() >= 450) {
                weightedRatingSum += player.avgRating() * player.totalMinutes();
                ratingMinutesWeight += player.totalMinutes();
                averageRatingSampleCount++;
            } else {
                PlayerCareerSeason fallbackSeason = careerByPlayerId
                        .getOrDefault(player.playerId(), List.of())
                        .stream()
                        .filter(cs -> cs.getSeasonYear() != null && cs.getSeasonYear() <= previousSeasonYear)
                        .filter(cs -> cs.getTotalMinutes() >= 450 && cs.getAvgRating() != null && cs.getAvgRating().doubleValue() >= 5.0)
                        .findFirst()
                        .orElse(null);
                if (fallbackSeason != null) {
                    long fallbackWeight = Math.max(1L, Math.round(fallbackSeason.getTotalMinutes() * 0.65));
                    weightedRatingSum += fallbackSeason.getAvgRating().doubleValue() * fallbackWeight;
                    ratingMinutesWeight += fallbackWeight;
                    averageRatingSampleCount++;
                }
            }
        }
        Double averageRating = ratingMinutesWeight > 0
                ? Math.round((weightedRatingSum / ratingMinutesWeight) * 100.0) / 100.0
                : null;

        int officialStatsCount = (int) squadPlayers.stream()
                .filter(SquadPlayerDto::hasOfficialStats)
                .count();

        int expiringCount = (int) squadPlayers.stream()
                .filter(p -> p.availabilityStatus() == AvailabilityStatus.EXPIRING)
                .count();

        int youthCount = (int) squadPlayers.stream()
                .filter(SquadPlayerDto::youthPromoted)
                .count();

        int medicalAlertCount = (int) squadPlayers.stream()
                .filter(p -> p.injuryCountRecent() >= 2)
                .count();

        Map<Position, List<SquadPlayerDto>> byPosition = squadPlayers.stream()
                .collect(Collectors.groupingBy(SquadPlayerDto::primaryPosition));

        ClubSummaryDto clubSummary = PlayerMetricsMapper.toClubSummary(club);
        Map<Long, List<CareerSeasonDto>> historyByPlayer = loadCareerHistoryMap(squadPlayers);

        int readyXiCount = 0;
        List<PositionGapDto> positionGaps = new ArrayList<>();
        for (Position pos : Position.values()) {
            List<SquadPlayerDto> posPlayers = byPosition.getOrDefault(pos, List.of());
            List<SquadPlayerDto> secondaryPlayers = squadPlayers.stream()
                    .filter(p -> p.primaryPosition() != pos && p.secondaryPosition() == pos)
                    .toList();
            PositionDiagnosisResponse diag = positionDiagnosisCalculator.calculate(
                    clubSummary,
                    pos,
                    posPlayers,
                    secondaryPlayers,
                    null,
                    historyByPlayer
            );
            int readyInPos = diag.depthHierarchy().starterCount()
                    + diag.depthHierarchy().starterCandidatePrevSeasonCount();
            readyXiCount += Math.min(slotsIn433(pos), readyInPos);
            positionGaps.add(toPositionGapDto(pos, posPlayers, diag));
        }

        List<ClubNeedDto> needs = clubNeedRepository.findByClubIdOrdered(clubId).stream()
                .map(cn -> new ClubNeedDto(
                        cn.getId(),
                        cn.getClub().getId(),
                        cn.getSeason().getId(),
                        cn.getPosition(),
                        cn.getPriority(),
                        cn.getMinMinutesPct(),
                        cn.getMaxAge(),
                        cn.getMaxSalaryTier(),
                        cn.getNotes()
                ))
                .toList();

        return new SquadAnalysisResponse(
                clubSummary,
                squadPlayers.size(),
                averageAge,
                averageRating,
                averageRatingSampleCount,
                officialStatsCount,
                expiringCount,
                positionGaps,
                squadPlayers,
                needs,
                readyXiCount,
                youthCount,
                medicalAlertCount
        );
    }

    private Map<Long, List<CareerSeasonDto>> loadCareerHistoryMap(List<SquadPlayerDto> squadPlayers) {
        if (careerSeasonRepository == null || squadPlayers.isEmpty()) {
            return Map.of();
        }
        List<Long> playerIds = squadPlayers.stream().map(SquadPlayerDto::playerId).toList();
        return careerSeasonRepository.findByPlayerIdInOrderBySeasonYearDesc(playerIds).stream()
                .collect(Collectors.groupingBy(
                        cs -> cs.getPlayer().getId(),
                        Collectors.mapping(cs -> new CareerSeasonDto(
                                cs.getSeasonYear(),
                                cs.getClubName(),
                                cs.getCompetitionName(),
                                cs.getMatchesPlayed(),
                                cs.getTotalMinutes(),
                                cs.getGoals(),
                                cs.getAssists(),
                                PlayerMetricsMapper.toDouble(cs.getAvgRating())
                        ), Collectors.toList())
                ));
    }

    private PositionGapDto toPositionGapDto(
            Position position,
            List<SquadPlayerDto> players,
            PositionDiagnosisResponse diag
    ) {
        int total = players.size();
        int expiring = (int) players.stream()
                .filter(p -> p.availabilityStatus() == AvailabilityStatus.EXPIRING)
                .count();
        List<SquadPlayerDto> playersWithStats = players.stream()
                .filter(p -> p.hasOfficialStats() && !isUnprovenYouth(p))
                .toList();
        OptionalDouble avgMinOpt = playersWithStats.stream()
                .map(SquadPlayerDto::minutesPct)
                .filter(Objects::nonNull)
                .mapToDouble(Double::doubleValue)
                .average();
        Double avgMinutes = avgMinOpt.isPresent() ? Math.round(avgMinOpt.getAsDouble() * 10.0) / 10.0 : null;
        int reliable = diag.depthHierarchy().starterCount()
                + diag.depthHierarchy().starterCandidatePrevSeasonCount();
        return new PositionGapDto(
                position,
                PositionDiagnosisProfile.forPosition(position).pluralLabel(),
                total,
                reliable,
                expiring,
                diag.availabilityRisk().averageAge(),
                avgMinutes,
                diag.overallSeverity(),
                diag.headlineVerdict()
        );
    }

    private int slotsIn433(Position position) {
        return switch (position) {
            case GOL, VOL, ATA -> 1;
            case ZAG, LAT, MEI, PON -> 2;
        };
    }

    private boolean isUnprovenYouth(SquadPlayerDto player) {
        return player.youthPromoted()
                && (!player.hasOfficialStats() || player.totalMinutes() == null || player.totalMinutes() <= 0);
    }
}
