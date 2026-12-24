package com.scoutcoral.service;

import com.scoutcoral.domain.Club;
import com.scoutcoral.domain.PlayerSeasonSummary;
import com.scoutcoral.domain.PlayerStint;
import com.scoutcoral.domain.Position;
import com.scoutcoral.dto.ClubNeedDto;
import com.scoutcoral.dto.PositionDiagnosisResponse;
import com.scoutcoral.dto.SquadPlayerDto;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.exception.UnsupportedPositionDiagnosisException;
import com.scoutcoral.repository.ClubNeedRepository;
import com.scoutcoral.repository.ClubRepository;
import com.scoutcoral.repository.PlayerSeasonSummaryRepository;
import com.scoutcoral.repository.PlayerStintRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Orchestrates SPEC-023 positional diagnosis using existing JOIN FETCH queries (zero N+1).
 *
 * <p>Incremental Delivery 1 supports {@link Position#ZAG} exclusively.
 */
@Service
public class PositionDiagnosisService {

    private final ClubRepository clubRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ClubNeedRepository clubNeedRepository;
    private final ZagDiagnosisCalculator zagDiagnosisCalculator;

    public PositionDiagnosisService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ClubNeedRepository clubNeedRepository,
            ZagDiagnosisCalculator zagDiagnosisCalculator
    ) {
        this.clubRepository = clubRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.clubNeedRepository = clubNeedRepository;
        this.zagDiagnosisCalculator = zagDiagnosisCalculator;
    }

    @Transactional(readOnly = true)
    public PositionDiagnosisResponse diagnosePosition(Long clubId, Position position) {
        if (position != Position.ZAG) {
            throw new UnsupportedPositionDiagnosisException(
                    "Diagnóstico detalhado por posição disponível exclusivamente para ZAG nesta entrega (posição recebida: " + position + ")."
            );
        }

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

        List<SquadPlayerDto> primaryZag = squadPlayers.stream()
                .filter(p -> p.primaryPosition() == Position.ZAG)
                .toList();

        List<SquadPlayerDto> secondaryZag = squadPlayers.stream()
                .filter(p -> p.primaryPosition() != Position.ZAG && p.secondaryPosition() == Position.ZAG)
                .toList();

        ClubNeedDto existingZagNeed = clubNeedRepository.findByClubIdOrdered(clubId).stream()
                .filter(cn -> cn.getPosition() == Position.ZAG)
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

        return zagDiagnosisCalculator.calculate(
                PlayerMetricsMapper.toClubSummary(club),
                primaryZag,
                secondaryZag,
                existingZagNeed
        );
    }
}
