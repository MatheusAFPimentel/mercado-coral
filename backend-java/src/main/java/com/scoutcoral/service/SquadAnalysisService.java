package com.scoutcoral.service;

import com.scoutcoral.domain.*;
import com.scoutcoral.dto.*;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class SquadAnalysisService {

    public static final String FOCUS_CLUB_EXTERNAL_ID = "club-sta";
    private static final double RELIABLE_MINUTES_THRESHOLD = 45.0;

    private final ClubRepository clubRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ClubNeedRepository clubNeedRepository;

    public SquadAnalysisService(
            ClubRepository clubRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ClubNeedRepository clubNeedRepository
    ) {
        this.clubRepository = clubRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.clubNeedRepository = clubNeedRepository;
    }

    @Transactional(readOnly = true)
    public List<ClubSummaryDto> listClubs() {
        return clubRepository.findAllByOrderByNameAsc().stream()
                .map(PlayerMetricsMapper::toClubSummary)
                .toList();
    }

    @Transactional(readOnly = true)
    public ClubSummaryDto getFocusClub() {
        Club focus = clubRepository.findByExternalId(FOCUS_CLUB_EXTERNAL_ID)
                .orElseThrow(() -> new ResourceNotFoundException("Clube foco (Santa Cruz FC) não encontrado."));
        return PlayerMetricsMapper.toClubSummary(focus);
    }

    @Transactional(readOnly = true)
    public SquadAnalysisResponse analyzeClubSquad(Long clubId) {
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
                    return PlayerMetricsMapper.toSquadPlayerDto(stint, summaryIndex.get(key), today);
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

        int officialStatsCount = (int) squadPlayers.stream()
                .filter(SquadPlayerDto::hasOfficialStats)
                .count();

        int expiringCount = (int) squadPlayers.stream()
                .filter(p -> p.availabilityStatus() == AvailabilityStatus.EXPIRING)
                .count();

        Map<Position, List<SquadPlayerDto>> byPosition = squadPlayers.stream()
                .collect(Collectors.groupingBy(SquadPlayerDto::primaryPosition));

        List<PositionGapDto> positionGaps = Arrays.stream(Position.values())
                .map(pos -> buildPositionGap(pos, byPosition.getOrDefault(pos, List.of())))
                .toList();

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
                PlayerMetricsMapper.toClubSummary(club),
                squadPlayers.size(),
                averageAge,
                officialStatsCount,
                expiringCount,
                positionGaps,
                squadPlayers,
                needs
        );
    }

    private PositionGapDto buildPositionGap(Position position, List<SquadPlayerDto> players) {
        int total = players.size();
        int expiring = (int) players.stream()
                .filter(p -> p.availabilityStatus() == AvailabilityStatus.EXPIRING)
                .count();

        OptionalDouble avgAgeOpt = players.stream()
                .map(SquadPlayerDto::age)
                .filter(Objects::nonNull)
                .mapToInt(Integer::intValue)
                .average();
        Double avgAge = avgAgeOpt.isPresent() ? Math.round(avgAgeOpt.getAsDouble() * 10.0) / 10.0 : null;

        List<SquadPlayerDto> playersWithStats = players.stream()
                .filter(SquadPlayerDto::hasOfficialStats)
                .toList();

        int reliable = (int) playersWithStats.stream()
                .filter(p -> p.minutesPct() != null && p.minutesPct() >= RELIABLE_MINUTES_THRESHOLD)
                .count();

        OptionalDouble avgMinOpt = playersWithStats.stream()
                .map(SquadPlayerDto::minutesPct)
                .filter(Objects::nonNull)
                .mapToDouble(Double::doubleValue)
                .average();
        Double avgMinutes = avgMinOpt.isPresent() ? Math.round(avgMinOpt.getAsDouble() * 10.0) / 10.0 : null;

        Priority severity;
        String diagnosis;
        if (total == 0) {
            severity = Priority.HIGH;
            diagnosis = "Nenhum atleta cadastrado nesta posição.";
        } else if (playersWithStats.isEmpty()) {
            if (total == 1) {
                severity = Priority.HIGH;
                diagnosis = "Apenas 1 atleta listado no setor; aguardando sincronização de estatísticas oficiais (API-Football).";
            } else {
                severity = Priority.MEDIUM;
                diagnosis = total + " atletas listados no setor; aguardando sincronização de estatísticas oficiais (API-Football) para avaliar minutagem.";
            }
        } else if (reliable == 0) {
            severity = Priority.HIGH;
            diagnosis = "Sem titular consolidado (>=45% min) nesta posição.";
        } else {
            double secondBestMinutes = playersWithStats.stream()
                    .map(SquadPlayerDto::minutesPct)
                    .filter(Objects::nonNull)
                    .sorted(Comparator.reverseOrder())
                    .skip(1)
                    .findFirst()
                    .orElse(0.0);

            if (reliable == 1) {
                if (total < 2 || expiring >= 1 || (avgAge != null && avgAge >= 30.0) || secondBestMinutes < 30.0) {
                    severity = Priority.HIGH;
                    diagnosis = "Dependência de 1 jogador confiável; reposição curta (<30% min) ou contrato expirando.";
                } else {
                    severity = Priority.MEDIUM;
                    diagnosis = "Apenas 1 jogador acima de 45% de minutagem; monitorar reposição imediata.";
                }
            } else if ((avgAge != null && avgAge >= 30.5) || expiring >= 2) {
                severity = Priority.MEDIUM;
                diagnosis = "Setor envelhecido ou com contratos vencendo na temporada.";
            } else {
                severity = Priority.LOW;
                diagnosis = "Setor equilibrado em minutagem e reposição.";
            }
        }

        return new PositionGapDto(
                position,
                position.getLabelPt(),
                total,
                reliable,
                expiring,
                avgAge,
                avgMinutes,
                severity,
                diagnosis
        );
    }
}
