package com.scoutcoral.service;

import com.scoutcoral.domain.*;
import com.scoutcoral.dto.ClubNeedCreateRequest;
import com.scoutcoral.dto.ClubNeedDto;
import com.scoutcoral.dto.ShortlistItemDto;
import com.scoutcoral.dto.ShortlistUpsertRequest;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
public class ShortlistService {

    private final ClubRepository clubRepository;
    private final SeasonRepository seasonRepository;
    private final PlayerRepository playerRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ClubNeedRepository clubNeedRepository;
    private final ScoutingShortlistRepository shortlistRepository;
    private final ScoutingRecommendationService recommendationService;

    public ShortlistService(
            ClubRepository clubRepository,
            SeasonRepository seasonRepository,
            PlayerRepository playerRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ClubNeedRepository clubNeedRepository,
            ScoutingShortlistRepository shortlistRepository,
            ScoutingRecommendationService recommendationService
    ) {
        this.clubRepository = clubRepository;
        this.seasonRepository = seasonRepository;
        this.playerRepository = playerRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.clubNeedRepository = clubNeedRepository;
        this.shortlistRepository = shortlistRepository;
        this.recommendationService = recommendationService;
    }

    @Transactional
    public ClubNeedDto createClubNeed(Long clubId, ClubNeedCreateRequest request) {
        Club club = clubRepository.findById(clubId)
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + clubId));
        Season currentSeason = seasonRepository.findCurrentSeasonsWithCompetition().stream()
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Nenhuma temporada ativa encontrada."));

        ClubNeed need = new ClubNeed();
        need.setClub(club);
        need.setSeason(currentSeason);
        need.setPosition(request.position());
        need.setPriority(request.priority());
        need.setMinMinutesPct(request.minMinutesPct());
        need.setMaxAge(request.maxAge());
        need.setMaxSalaryTier(request.maxSalaryTier());
        need.setNotes(request.notes());
        need.setCreatedAt(LocalDateTime.now());

        ClubNeed saved = clubNeedRepository.save(need);
        return new ClubNeedDto(
                saved.getId(),
                saved.getClub().getId(),
                saved.getSeason().getId(),
                saved.getPosition(),
                saved.getPriority(),
                saved.getMinMinutesPct(),
                saved.getMaxAge(),
                saved.getMaxSalaryTier(),
                saved.getNotes()
        );
    }

    @Transactional(readOnly = true)
    public List<ShortlistItemDto> listShortlistByClub(Long clubId) {
        if (!clubRepository.existsById(clubId)) {
            throw new ResourceNotFoundException("Clube não encontrado com id: " + clubId);
        }
        return shortlistRepository.findByClubId(clubId).stream()
                .map(ss -> new ShortlistItemDto(
                        ss.getId(),
                        ss.getClubNeed().getId(),
                        ss.getClubNeed().getPosition(),
                        ss.getPlayer().getId(),
                        ss.getPlayer().getName(),
                        ss.getFitScore().doubleValue(),
                        ss.getStatus(),
                        ss.getAnalystNotes(),
                        ss.getUpdatedAt()
                ))
                .toList();
    }

    @Transactional
    public ShortlistItemDto upsertShortlist(ShortlistUpsertRequest request) {
        ClubNeed clubNeed = clubNeedRepository.findById(request.clubNeedId())
                .orElseThrow(() -> new ResourceNotFoundException("Carência não encontrada com id: " + request.clubNeedId()));
        Player player = playerRepository.findById(request.playerId())
                .orElseThrow(() -> new ResourceNotFoundException("Jogador não encontrado com id: " + request.playerId()));

        double computedFitScore = computeFitScoreForNeed(clubNeed, player);

        ScoutingShortlist entry = shortlistRepository
                .findByClubNeedIdAndPlayerId(clubNeed.getId(), player.getId())
                .orElseGet(ScoutingShortlist::new);

        entry.setClubNeed(clubNeed);
        entry.setPlayer(player);
        entry.setFitScore(BigDecimal.valueOf(computedFitScore));
        entry.setStatus(request.status());
        entry.setAnalystNotes(request.analystNotes());
        entry.setUpdatedAt(LocalDateTime.now());

        ScoutingShortlist saved = shortlistRepository.save(entry);
        return new ShortlistItemDto(
                saved.getId(),
                saved.getClubNeed().getId(),
                saved.getClubNeed().getPosition(),
                saved.getPlayer().getId(),
                saved.getPlayer().getName(),
                saved.getFitScore().doubleValue(),
                saved.getStatus(),
                saved.getAnalystNotes(),
                saved.getUpdatedAt()
        );
    }

    private double computeFitScoreForNeed(ClubNeed clubNeed, Player player) {
        List<PlayerStint> stints = stintRepository.findCurrentByPlayerId(player.getId());
        if (stints.isEmpty()) {
            return 50.0;
        }
        PlayerStint stint = stints.getFirst();
        Map<String, PlayerSeasonSummary> summaries =
                PlayerMetricsMapper.indexSummaries(summaryRepository.findCurrentByPlayerId(player.getId()));
        PlayerSeasonSummary summary = summaries.get(PlayerMetricsMapper.summaryKey(
                player.getId(), stint.getClub().getId(), stint.getSeason().getId()
        ));
        return recommendationService.evaluateCandidate(
                stint,
                summary,
                clubNeed.getPosition(),
                clubNeed.getMaxSalaryTier(),
                clubNeed.getMaxAge(),
                null,
                LocalDate.now()
        ).fitScore();
    }
}
