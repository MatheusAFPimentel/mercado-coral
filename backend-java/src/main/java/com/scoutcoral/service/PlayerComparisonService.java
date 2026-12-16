package com.scoutcoral.service;

import com.scoutcoral.domain.Club;
import com.scoutcoral.domain.PlayerSeasonSummary;
import com.scoutcoral.domain.PlayerStint;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.ScoutingProfile;
import com.scoutcoral.domain.ScoutingShortlist;
import com.scoutcoral.domain.ShortlistStatus;
import com.scoutcoral.dto.PlayerComparisonResponse;
import com.scoutcoral.dto.RecommendedPlayerDto;
import com.scoutcoral.dto.SquadPlayerDto;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;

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
        Club targetClub = clubRepository.findById(targetClubId)
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + targetClubId));

        PlayerStint candidateStint = stintRepository.findCurrentByPlayerId(candidatePlayerId).stream()
                .findFirst()
                .or(() -> stintRepository.findAllByPlayerIdOrdered(candidatePlayerId).stream().findFirst())
                .orElseThrow(() -> new ResourceNotFoundException("Jogador não encontrado com id: " + candidatePlayerId));

        Position targetPosition = candidateStint.getPlayer().getPrimaryPosition();
        List<PlayerStint> clubSquadStints = stintRepository.findCurrentSquadByClubId(targetClubId);
        List<PlayerStint> incumbentStints = clubSquadStints.stream()
                .filter(stint -> !stint.getPlayer().getId().equals(candidatePlayerId))
                .filter(stint -> stint.getPlayer().getPrimaryPosition() == targetPosition
                        || stint.getPlayer().getSecondaryPosition() == targetPosition)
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
                targetPosition, clubSquadStints, summaryIndex, candidatePlayerId, today
        );
        ScoutingProfile effectiveProfile = profile != null ? profile : ScoutingProfile.BALANCED;

        RecommendedPlayerDto candidateDto = recommendationService.evaluateCandidate(
                candidateStint,
                candidateSummary,
                targetPosition,
                Math.min(5, targetClub.getBudgetTier() + 1),
                29,
                effectiveProfile,
                targetClubTier,
                sectorContext,
                status,
                today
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

        return new PlayerComparisonResponse(
                PlayerMetricsMapper.toClubSummary(targetClub),
                candidateDto,
                incumbents,
                existingNotes
        );
    }
}
