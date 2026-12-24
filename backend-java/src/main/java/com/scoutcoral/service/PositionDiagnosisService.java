package com.scoutcoral.service;

import com.scoutcoral.domain.Club;
import com.scoutcoral.domain.PlayerSeasonSummary;
import com.scoutcoral.domain.PlayerStint;
import com.scoutcoral.domain.Position;
import com.scoutcoral.dto.CareerSeasonDto;
import com.scoutcoral.dto.ClubNeedDto;
import com.scoutcoral.dto.PositionDiagnosisResponse;
import com.scoutcoral.dto.PositionDiagnosisResponse.DiagnosedPlayerDto;
import com.scoutcoral.dto.SquadPlayerDto;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.ClubNeedRepository;
import com.scoutcoral.repository.ClubRepository;
import com.scoutcoral.repository.PlayerCareerSeasonRepository;
import com.scoutcoral.repository.PlayerSeasonSummaryRepository;
import com.scoutcoral.repository.PlayerStintRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * Orchestrates SPEC-024 positional diagnosis across all 7 positions ({@code GOL}, {@code ZAG},
 * {@code LAT}, {@code VOL}, {@code MEI}, {@code PON}, {@code ATA}) using existing {@code JOIN FETCH}
 * queries (zero N+1).
 */
@Service
public class PositionDiagnosisService {

    private final ClubRepository clubRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ClubNeedRepository clubNeedRepository;
    private final PlayerCareerSeasonRepository careerSeasonRepository;
    private final PositionDiagnosisCalculator positionDiagnosisCalculator;

    public PositionDiagnosisService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ClubNeedRepository clubNeedRepository,
            PlayerCareerSeasonRepository careerSeasonRepository,
            PositionDiagnosisCalculator positionDiagnosisCalculator
    ) {
        this.clubRepository = clubRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.clubNeedRepository = clubNeedRepository;
        this.careerSeasonRepository = careerSeasonRepository;
        this.positionDiagnosisCalculator = positionDiagnosisCalculator;
    }

    @Transactional(readOnly = true)
    public PositionDiagnosisResponse diagnosePosition(Long clubId, Position position) {
        Objects.requireNonNull(position, "position must not be null");

        Club club = clubRepository.findById(clubId)
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + clubId));

        List<PlayerStint> stints = stintRepository.findCurrentSquadByClubId(clubId);
        Map<String, PlayerSeasonSummary> summaryIndex =
                PlayerMetricsMapper.indexSummaries(summaryRepository.findCurrentByClubId(clubId));

        LocalDate today = LocalDate.now();
        List<SquadPlayerDto> squadPlayers = stints.stream()
                .map(stint -> {
                    String key = PlayerMetricsMapper.summaryKey(
                            stint.getPlayer().getId(),
                            stint.getClub().getId(),
                            stint.getSeason().getId()
                    );
                    return PlayerMetricsMapper.toSquadPlayerDto(stint, summaryIndex.get(key), today);
                })
                .toList();

        List<SquadPlayerDto> primaryPlayers = squadPlayers.stream()
                .filter(p -> p.primaryPosition() == position)
                .toList();

        List<SquadPlayerDto> secondaryPlayers = squadPlayers.stream()
                .filter(p -> p.primaryPosition() != position && p.secondaryPosition() == position)
                .toList();

        ClubNeedDto existingNeed = clubNeedRepository.findByClubIdOrdered(clubId).stream()
                .filter(cn -> cn.getPosition() == position)
                .findFirst()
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
                .orElse(null);

        PositionDiagnosisResponse raw = positionDiagnosisCalculator.calculate(
                PlayerMetricsMapper.toClubSummary(club),
                position,
                primaryPlayers,
                secondaryPlayers,
                existingNeed
        );

        List<Long> playerIds = raw.players().stream().map(DiagnosedPlayerDto::playerId).toList();
        Map<Long, List<CareerSeasonDto>> historyByPlayer = playerIds.isEmpty()
                ? Map.of()
                : careerSeasonRepository.findByPlayerIdInOrderBySeasonYearDesc(playerIds).stream()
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

        List<DiagnosedPlayerDto> enrichedPlayers = raw.players().stream()
                .map(p -> p.withCareerHistory(historyByPlayer.getOrDefault(p.playerId(), List.of())))
                .toList();

        return new PositionDiagnosisResponse(
                raw.club(),
                raw.position(),
                raw.positionLabel(),
                raw.overallSeverity(),
                raw.headlineVerdict(),
                raw.issues(),
                raw.quantitativeCoverage(),
                raw.sportQuality(),
                raw.depthHierarchy(),
                raw.availabilityRisk(),
                raw.dataReliability(),
                enrichedPlayers,
                raw.versatileCoverPlayers(),
                raw.suggestedNeed(),
                raw.existingNeed()
        );
    }
}
