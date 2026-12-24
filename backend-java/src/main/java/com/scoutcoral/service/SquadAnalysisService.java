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
    private static final int PROVEN_PREV_SEASON_MINUTES_THRESHOLD = 1500;
    private static final double STARTER_RATE_THRESHOLD = 0.70;
    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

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

        double weightedRatingSum = 0.0;
        long ratingMinutesWeight = 0L;
        for (SquadPlayerDto player : squadPlayers) {
            if (player.avgRating() != null && player.totalMinutes() != null && player.totalMinutes() > 0) {
                weightedRatingSum += player.avgRating() * player.totalMinutes();
                ratingMinutesWeight += player.totalMinutes();
            }
        }
        Double averageRating;
        if (ratingMinutesWeight > 0) {
            averageRating = Math.round((weightedRatingSum / ratingMinutesWeight) * 100.0) / 100.0;
        } else {
            OptionalDouble avgRatingOpt = squadPlayers.stream()
                    .map(SquadPlayerDto::avgRating)
                    .filter(Objects::nonNull)
                    .mapToDouble(Double::doubleValue)
                    .average();
            averageRating = avgRatingOpt.isPresent() ? Math.round(avgRatingOpt.getAsDouble() * 100.0) / 100.0 : null;
        }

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

        int readyXiCount = 0;
        for (Position pos : Position.values()) {
            int slots = slotsIn433(pos);
            int readyInPos = (int) byPosition.getOrDefault(pos, List.of()).stream()
                    .filter(this::isReadyXiStarter)
                    .count();
            readyXiCount += Math.min(slots, readyInPos);
        }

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
                averageRating,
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

        int youthWithoutProMinutes = (int) players.stream()
                .filter(this::isUnprovenYouth)
                .count();
        int proTotal = total - youthWithoutProMinutes;

        List<SquadPlayerDto> playersWithStats = players.stream()
                .filter(p -> p.hasOfficialStats() && !isUnprovenYouth(p))
                .toList();
        int proWithoutStats = Math.max(0, proTotal - playersWithStats.size());

        List<SquadPlayerDto> reliableCurrentPlayers = playersWithStats.stream()
                .filter(this::isReliableCurrent)
                .sorted(Comparator.comparing(SquadPlayerDto::minutesPct, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        List<SquadPlayerDto> provenHistoryPlayers = playersWithStats.stream()
                .filter(this::isProvenHistoryWithLow2026)
                .sorted(Comparator.comparing(SquadPlayerDto::prevSeasonMinutes, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(SquadPlayerDto::minutesPct, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        int reliableCurrent = reliableCurrentPlayers.size();
        int provenHistoryWithLow2026 = provenHistoryPlayers.size();
        int reliable = reliableCurrent + provenHistoryWithLow2026;

        int requiredStarters = isTwoStarterPosition(position) ? 2 : 1;
        int balancedThreshold = isCentralSpinePosition(position) ? 3 : requiredStarters + 1;

        OptionalDouble avgMinOpt = playersWithStats.stream()
                .map(SquadPlayerDto::minutesPct)
                .filter(Objects::nonNull)
                .mapToDouble(Double::doubleValue)
                .average();
        Double avgMinutes = avgMinOpt.isPresent() ? Math.round(avgMinOpt.getAsDouble() * 10.0) / 10.0 : null;

        String suffix = diagnosisSuffix(proWithoutStats, youthWithoutProMinutes);

        Priority severity;
        String diagnosis;
        if (total == 0) {
            severity = Priority.HIGH;
            diagnosis = "Nenhum atleta cadastrado nesta posição.";
        } else if (playersWithStats.isEmpty()) {
            if (proTotal < balancedThreshold) {
                severity = Priority.HIGH;
                diagnosis = proTotal == 0
                        ? "Apenas atletas da Base Sub-20 sem minutagem profissional; exige titular pronto para a Série B" + suffix
                        : proTotal + " profissional listado no setor sem estatísticas oficiais; aguardando sincronização (API-Football)" + suffix;
            } else {
                severity = Priority.MEDIUM;
                diagnosis = proTotal + " profissionais listados no setor; aguardando sincronização de estatísticas oficiais (API-Football)" + suffix;
            }
        } else if (reliable < requiredStarters) {
            severity = Priority.HIGH;
            if (reliable == 0) {
                SquadPlayerDto best2026 = playersWithStats.stream()
                        .max(Comparator.comparing(SquadPlayerDto::minutesPct, Comparator.nullsFirst(Comparator.naturalOrder())))
                        .orElse(playersWithStats.get(0));
                diagnosis = String.format(
                        PT_BR,
                        "Nenhum titular confiável para a Série B em 2025–2026 (melhor em 2026: %s com %.1f%%)%s",
                        best2026.name(),
                        best2026.minutesPct() != null ? best2026.minutesPct() : 0.0,
                        suffix
                );
            } else {
                SquadPlayerDto lead = !reliableCurrentPlayers.isEmpty()
                        ? reliableCurrentPlayers.get(0)
                        : provenHistoryPlayers.get(0);
                diagnosis = String.format(
                        PT_BR,
                        "Apenas 1 titular confiável (%s) para setor de %d vagas na Série B; falta titular para fechar a dupla%s",
                        lead.name(),
                        requiredStarters,
                        suffix
                );
            }
        } else if (reliable < balancedThreshold) {
            severity = Priority.MEDIUM;
            if (reliableCurrent == 0 && provenHistoryWithLow2026 > 0) {
                SquadPlayerDto lead = provenHistoryPlayers.get(0);
                int prevYear = lead.prevSeasonYear() != null ? lead.prevSeasonYear() : 2025;
                diagnosis = String.format(
                        PT_BR,
                        "%s tem histórico de titular (%dJ · %,d min em %d), mas jogou pouco em 2026 (%dJ · %.1f%%). Validar ritmo físico%s",
                        lead.name(),
                        lead.prevSeasonMatches(),
                        lead.prevSeasonMinutes(),
                        prevYear,
                        lead.matchesPlayed(),
                        lead.minutesPct(),
                        suffix
                );
            } else if (requiredStarters == 2) {
                diagnosis = String.format(
                        PT_BR,
                        "2 titulares confiáveis no setor, mas sem reserva pronto de Série B (meta: %d confiáveis)%s",
                        balancedThreshold,
                        suffix
                );
            } else if (reliable >= 2) {
                diagnosis = String.format(
                        PT_BR,
                        "%d opções confiáveis no eixo central, mas falta 3ª opção pronta para a Série B (meta: %d confiáveis)%s",
                        reliable,
                        balancedThreshold,
                        suffix
                );
            } else {
                SquadPlayerDto lead = !reliableCurrentPlayers.isEmpty()
                        ? reliableCurrentPlayers.get(0)
                        : provenHistoryPlayers.get(0);
                diagnosis = String.format(
                        PT_BR,
                        "1 titular confiável (%s · %.1f%% min em 2026); falta reposição pronta para a Série B%s",
                        lead.name(),
                        lead.minutesPct() != null ? lead.minutesPct() : 0.0,
                        suffix
                );
            }
        } else if ((avgAge != null && avgAge >= 30.5) || expiring >= 2) {
            severity = Priority.MEDIUM;
            diagnosis = String.format(
                    PT_BR,
                    "%d atletas confiáveis no setor, mas com média etária elevada ou contratos vencendo%s",
                    reliable,
                    suffix
            );
        } else if (provenHistoryWithLow2026 > 0) {
            String currentLabel = reliableCurrent == 1
                    ? "1 titular em 2026"
                    : reliableCurrent + " titulares em 2026";
            String historyLabel = provenHistoryWithLow2026 == 1
                    ? "1 com histórico comprovado em 2025"
                    : provenHistoryWithLow2026 + " com histórico comprovado em 2025";
            severity = Priority.LOW;
            diagnosis = String.format(
                    PT_BR,
                    "Setor equilibrado (%s + %s)%s",
                    currentLabel,
                    historyLabel,
                    suffix
            );
        } else {
            severity = Priority.LOW;
            diagnosis = "Setor equilibrado em minutagem e reposição" + suffix;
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

    private boolean isTwoStarterPosition(Position position) {
        return position == Position.ZAG || position == Position.LAT || position == Position.PON;
    }

    private boolean isCentralSpinePosition(Position position) {
        return position == Position.ZAG || position == Position.VOL || position == Position.ATA;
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

    private boolean isReadyXiStarter(SquadPlayerDto player) {
        if (isUnprovenYouth(player) || !player.hasOfficialStats()) {
            return false;
        }
        if (player.injuryCountRecent() >= 3) {
            return false;
        }
        return isReliableCurrent(player) || isProvenHistoryWithLow2026(player);
    }

    private boolean isReliableCurrent(SquadPlayerDto player) {
        if (isUnprovenYouth(player)) {
            return false;
        }
        return player.minutesPct() != null && player.minutesPct() >= RELIABLE_MINUTES_THRESHOLD;
    }

    private boolean isProvenHistoryWithLow2026(SquadPlayerDto player) {
        if (isUnprovenYouth(player) || isReliableCurrent(player)) {
            return false;
        }
        if (player.prevSeasonMinutes() == null || player.prevSeasonMinutes() < PROVEN_PREV_SEASON_MINUTES_THRESHOLD) {
            return false;
        }
        if (player.matchesPlayed() == null || player.matchesPlayed() <= 0 || player.matchesStarted() == null) {
            return false;
        }
        double starterRate = (double) player.matchesStarted() / player.matchesPlayed();
        return starterRate >= STARTER_RATE_THRESHOLD;
    }

    private String diagnosisSuffix(int proWithoutStats, int youthWithoutProMinutes) {
        StringBuilder sb = new StringBuilder();
        if (proWithoutStats > 0) {
            sb.append("; ").append(proWithoutStats).append(" sem stats 2026");
        }
        if (youthWithoutProMinutes > 0) {
            sb.append("; ").append(youthWithoutProMinutes).append(" Base Sub-20 (rotação)");
        }
        sb.append(".");
        return sb.toString();
    }
}
