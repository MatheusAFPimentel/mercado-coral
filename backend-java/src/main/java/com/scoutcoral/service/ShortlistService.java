package com.scoutcoral.service;

import com.scoutcoral.domain.*;
import com.scoutcoral.dto.ClubNeedCreateRequest;
import com.scoutcoral.dto.ClubNeedDto;
import com.scoutcoral.dto.ShortlistItemDto;
import com.scoutcoral.dto.ShortlistUpsertRequest;
import com.scoutcoral.exception.BusinessRuleException;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.exception.UnauthorizedException;
import com.scoutcoral.repository.*;
import com.scoutcoral.security.CurrentUserProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class ShortlistService {

    private static final Logger log = LoggerFactory.getLogger(ShortlistService.class);
    private static final Pattern SAFE_HTTPS_VIDEO_URL = Pattern.compile("^https://[^\\s<>\"'\\p{Cntrl}]{4,490}$");

    private final ClubRepository clubRepository;
    private final SeasonRepository seasonRepository;
    private final PlayerRepository playerRepository;
    private final PlayerStintRepository stintRepository;
    private final PlayerSeasonSummaryRepository summaryRepository;
    private final ClubNeedRepository clubNeedRepository;
    private final ScoutingShortlistRepository shortlistRepository;
    private final UserRepository userRepository;
    private final ScoutingRecommendationService recommendationService;
    private final CurrentUserProvider currentUserProvider;

    public ShortlistService(
            ClubRepository clubRepository,
            SeasonRepository seasonRepository,
            PlayerRepository playerRepository,
            PlayerStintRepository stintRepository,
            PlayerSeasonSummaryRepository summaryRepository,
            ClubNeedRepository clubNeedRepository,
            ScoutingShortlistRepository shortlistRepository,
            UserRepository userRepository,
            ScoutingRecommendationService recommendationService,
            CurrentUserProvider currentUserProvider
    ) {
        this.clubRepository = clubRepository;
        this.seasonRepository = seasonRepository;
        this.playerRepository = playerRepository;
        this.stintRepository = stintRepository;
        this.summaryRepository = summaryRepository;
        this.clubNeedRepository = clubNeedRepository;
        this.shortlistRepository = shortlistRepository;
        this.userRepository = userRepository;
        this.recommendationService = recommendationService;
        this.currentUserProvider = currentUserProvider;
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
        log.info("club_need_created clubId={} needId={} position={}", clubId, saved.getId(), saved.getPosition());
        return toClubNeedDto(saved);
    }

    @Transactional
    public ClubNeedDto updateClubNeed(Long clubId, Long needId, ClubNeedCreateRequest request) {
        ClubNeed need = clubNeedRepository.findByIdAndClubId(needId, clubId)
                .orElseThrow(() -> new ResourceNotFoundException("Carência não encontrada para o clube informado."));

        need.setPosition(request.position());
        need.setPriority(request.priority());
        need.setMinMinutesPct(request.minMinutesPct());
        need.setMaxAge(request.maxAge());
        need.setMaxSalaryTier(request.maxSalaryTier());
        need.setNotes(request.notes());

        ClubNeed saved = clubNeedRepository.save(need);
        log.info("club_need_updated clubId={} needId={} position={}", clubId, saved.getId(), saved.getPosition());
        return toClubNeedDto(saved);
    }

    @Transactional
    public void deleteClubNeed(Long clubId, Long needId) {
        ClubNeed need = clubNeedRepository.findByIdAndClubId(needId, clubId)
                .orElseThrow(() -> new ResourceNotFoundException("Carência não encontrada para o clube informado."));

        shortlistRepository.deleteByClubNeedId(need.getId());
        clubNeedRepository.delete(need);
        log.info("club_need_deleted clubId={} needId={}", clubId, needId);
    }

    private ClubNeedDto toClubNeedDto(ClubNeed saved) {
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
    public List<ShortlistItemDto> listShortlistByClub(Long userId, Long clubId) {
        if (!clubRepository.existsById(clubId)) {
            throw new ResourceNotFoundException("Clube não encontrado com id: " + clubId);
        }
        return shortlistRepository.findByUserIdAndClubId(userId, clubId).stream()
                .map(ss -> new ShortlistItemDto(
                        ss.getId(),
                        ss.getClubNeed().getId(),
                        ss.getClubNeed().getPosition(),
                        ss.getPlayer().getId(),
                        ss.getPlayer().getName(),
                        ss.getFitScore().doubleValue(),
                        ss.getStatus(),
                        ss.getAnalystNotes(),
                        ss.getConsultedSalaryRange(),
                        ss.getNegotiationStage(),
                        ss.getUpdatedAt(),
                        ss.getVideoUrl()
                ))
                .toList();
    }

    @Transactional
    public ShortlistItemDto upsertShortlist(Long userId, ShortlistUpsertRequest request) {
        User owner = userRepository.findById(userId)
                .orElseThrow(() -> new UnauthorizedException("Sessão inválida."));
        Player player = playerRepository.findById(request.playerId())
                .orElseThrow(() -> new ResourceNotFoundException("Jogador não encontrado com id: " + request.playerId()));
        ClubNeed clubNeed = resolveClubNeedForUpsert(request, player);

        if (stintRepository.existsByPlayerIdAndClubIdAndSeasonIsCurrentTrue(
                player.getId(), clubNeed.getClub().getId()
        )) {
            throw new BusinessRuleException("Não é possível adicionar um atleta do próprio elenco na shortlist de mercado.");
        }

        double computedFitScore = computeFitScoreForNeed(clubNeed, player);

        ScoutingShortlist entry = shortlistRepository
                .findByUserIdAndClubNeedIdAndPlayerId(userId, clubNeed.getId(), player.getId())
                .orElseGet(ScoutingShortlist::new);

        boolean isExisting = entry.getId() != null;
        entry.setUser(owner);
        entry.setClubNeed(clubNeed);
        entry.setPlayer(player);
        entry.setFitScore(BigDecimal.valueOf(computedFitScore));
        entry.setStatus(request.status());
        entry.setAnalystNotes(request.analystNotes());
        if (!isExisting || request.consultedSalaryRange() != null) {
            entry.setConsultedSalaryRange(blankToNull(request.consultedSalaryRange()));
        }
        if (!isExisting || request.negotiationStage() != null) {
            entry.setNegotiationStage(blankToNull(request.negotiationStage()));
        }
        if (!isExisting || request.videoUrl() != null) {
            entry.setVideoUrl(normalizeAndValidateVideoUrl(request.videoUrl()));
        }
        entry.setUpdatedAt(LocalDateTime.now());

        ScoutingShortlist saved = shortlistRepository.save(entry);
        // Never log consultedSalaryRange, private analystNotes, or videoUrl
        log.info("shortlist_upserted userId={} shortlistId={} clubId={} playerId={} status={}",
                userId, saved.getId(), clubNeed.getClub().getId(), player.getId(), saved.getStatus());
        return new ShortlistItemDto(
                saved.getId(),
                saved.getClubNeed().getId(),
                saved.getClubNeed().getPosition(),
                saved.getPlayer().getId(),
                saved.getPlayer().getName(),
                saved.getFitScore().doubleValue(),
                saved.getStatus(),
                saved.getAnalystNotes(),
                saved.getConsultedSalaryRange(),
                saved.getNegotiationStage(),
                saved.getUpdatedAt(),
                saved.getVideoUrl()
        );
    }

    private ClubNeed resolveClubNeedForUpsert(ShortlistUpsertRequest request, Player player) {
        if (request.clubNeedId() != null) {
            ClubNeed found = clubNeedRepository.findById(request.clubNeedId())
                    .orElseThrow(() -> new ResourceNotFoundException("Carência não encontrada com id: " + request.clubNeedId()));
            if (request.clubId() != null && !found.getClub().getId().equals(request.clubId())) {
                throw new BusinessRuleException("A carência informada não pertence ao clube selecionado.");
            }
            return found;
        }
        if (request.clubId() == null) {
            throw new BusinessRuleException("Informe clubNeedId ou clubId para salvar na shortlist.");
        }
        Club club = clubRepository.findById(request.clubId())
                .orElseThrow(() -> new ResourceNotFoundException("Clube não encontrado com id: " + request.clubId()));
        Position targetPosition = player.getPrimaryPosition();
        return clubNeedRepository.findByClubIdOrdered(club.getId()).stream()
                .filter(n -> n.getPosition() == targetPosition)
                .findFirst()
                .orElseGet(() -> {
                    boolean isAdmin = currentUserProvider.hasRole("ROLE_ADMIN");
                    if (!isAdmin) {
                        throw new BusinessRuleException(
                                "Nenhuma carência oficial cadastrada para " + targetPosition.name()
                                        + ". Escolha um alvo de posição com carência ativa ou solicite ao administrador."
                        );
                    }
                    Season currentSeason = seasonRepository.findCurrentSeasonsWithCompetition().stream()
                            .findFirst()
                            .orElseThrow(() -> new ResourceNotFoundException("Nenhuma temporada ativa encontrada."));
                    ClubNeed created = new ClubNeed();
                    created.setClub(club);
                    created.setSeason(currentSeason);
                    created.setPosition(targetPosition);
                    created.setPriority(Priority.MEDIUM);
                    created.setMinMinutesPct(BigDecimal.valueOf(40));
                    created.setMaxAge(30);
                    int budgetTier = club.getBudgetTier() != null ? Math.max(1, Math.min(5, club.getBudgetTier())) : 3;
                    created.setMaxSalaryTier(budgetTier);
                    created.setNotes("Alvo de " + targetPosition.name() + " salvo via Radar/Dossiê.");
                    created.setCreatedAt(LocalDateTime.now());
                    return clubNeedRepository.save(created);
                });
    }

    private String normalizeAndValidateVideoUrl(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (!SAFE_HTTPS_VIDEO_URL.matcher(trimmed).matches()) {
            throw new BusinessRuleException(
                    "Link de vídeo inválido. Informe uma URL segura iniciada por https:// sem espaços ou caracteres inválidos."
            );
        }
        return trimmed;
    }

    private String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    @Transactional
    public void deleteShortlistEntry(Long userId, Long shortlistId, Long clubId) {
        ScoutingShortlist entry = shortlistRepository.findByIdAndUserId(shortlistId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Item da shortlist não encontrado."));

        Long ownerClubId = entry.getClubNeed().getClub().getId();
        if (!ownerClubId.equals(clubId)) {
            throw new ResourceNotFoundException("Item da shortlist não encontrado para o clube informado.");
        }

        shortlistRepository.delete(entry);
        log.info("shortlist_deleted userId={} shortlistId={} clubId={}", userId, shortlistId, ownerClubId);
    }

    private double computeFitScoreForNeed(ClubNeed clubNeed, Player player) {
        List<PlayerStint> stints = stintRepository.findCurrentByPlayerId(player.getId());
        if (stints.isEmpty()) {
            stints = stintRepository.findAllByPlayerIdOrdered(player.getId());
        }
        if (stints.isEmpty()) {
            return 50.0;
        }
        PlayerStint stint = stints.getFirst();
        List<PlayerStint> clubSquadStints = stintRepository.findCurrentSquadByClubId(clubNeed.getClub().getId());
        java.util.Set<Long> playerIds = new java.util.HashSet<>();
        playerIds.add(player.getId());
        for (PlayerStint s : clubSquadStints) {
            playerIds.add(s.getPlayer().getId());
        }
        Map<String, PlayerSeasonSummary> summaries =
                PlayerMetricsMapper.indexSummaries(summaryRepository.findCurrentByPlayerIdIn(playerIds));
        PlayerSeasonSummary summary = summaries.get(PlayerMetricsMapper.summaryKey(
                player.getId(), stint.getClub().getId(), stint.getSeason().getId()
        ));
        if (summary == null) {
            summary = summaryRepository.findByPlayerIdAndClubIdAndSeasonId(
                    player.getId(), stint.getClub().getId(), stint.getSeason().getId()
            ).orElse(null);
        }
        LocalDate today = LocalDate.now();
        int targetClubTier = recommendationService.resolveTargetClubTier(clubNeed.getClub(), clubSquadStints);
        ScoutingRecommendationService.SectorContext sector = recommendationService.buildSectorContext(
                clubNeed.getPosition(), clubSquadStints, summaries, player.getId(), today
        );
        return recommendationService.evaluateCandidate(
                stint,
                summary,
                clubNeed.getPosition(),
                clubNeed.getMaxSalaryTier(),
                clubNeed.getMaxAge(),
                ScoutingProfile.BALANCED,
                targetClubTier,
                sector,
                null,
                today
        ).fitScore();
    }
}
