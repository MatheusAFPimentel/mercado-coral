package com.scoutcoral.service;

import com.scoutcoral.domain.AvailabilityStatus;
import com.scoutcoral.domain.Club;
import com.scoutcoral.domain.DataConfidence;
import com.scoutcoral.domain.FreeAgentSuggestion;
import com.scoutcoral.domain.FreeAgentSuggestionStatus;
import com.scoutcoral.domain.Player;
import com.scoutcoral.domain.PlayerStint;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Season;
import com.scoutcoral.domain.User;
import com.scoutcoral.exception.BusinessRuleException;
import com.scoutcoral.exception.ResourceNotFoundException;
import com.scoutcoral.repository.ClubRepository;
import com.scoutcoral.repository.FreeAgentSuggestionRepository;
import com.scoutcoral.repository.PlayerRepository;
import com.scoutcoral.repository.PlayerStintRepository;
import com.scoutcoral.repository.SeasonRepository;
import com.scoutcoral.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class FreeAgentSuggestionService {

    public static final int MAX_DAILY_SUGGESTIONS = 3;
    public static final String COMMUNITY_NO_STATS_NOTE = "Dados da comunidade - sem stats oficiais";

    public record SubmitRequest(
            String playerName,
            Position position,
            String lastClubName,
            String sourceUrl,
            String notes
    ) {}

    public record ReviewRequest(String reviewNote) {}

    public record SuggestionDto(
            Long id,
            String playerName,
            Position position,
            String lastClubName,
            String sourceUrl,
            String notes,
            FreeAgentSuggestionStatus status,
            String submittedByName,
            String reviewNote,
            LocalDateTime createdAt,
            LocalDateTime reviewedAt
    ) {}

    private final FreeAgentSuggestionRepository suggestionRepository;
    private final UserRepository userRepository;
    private final PlayerRepository playerRepository;
    private final PlayerStintRepository stintRepository;
    private final ClubRepository clubRepository;
    private final SeasonRepository seasonRepository;
    private final ScoutingRecommendationService recommendationService;

    public FreeAgentSuggestionService(
            FreeAgentSuggestionRepository suggestionRepository,
            UserRepository userRepository,
            PlayerRepository playerRepository,
            PlayerStintRepository stintRepository,
            ClubRepository clubRepository,
            SeasonRepository seasonRepository,
            ScoutingRecommendationService recommendationService
    ) {
        this.suggestionRepository = suggestionRepository;
        this.userRepository = userRepository;
        this.playerRepository = playerRepository;
        this.stintRepository = stintRepository;
        this.clubRepository = clubRepository;
        this.seasonRepository = seasonRepository;
        this.recommendationService = recommendationService;
    }

    @Transactional
    public SuggestionDto submit(Long userId, SubmitRequest req) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Usuário não encontrado."));

        String playerName = req.playerName() == null ? "" : req.playerName().trim();
        String lastClub = req.lastClubName() == null ? "" : req.lastClubName().trim();
        String sourceUrl = req.sourceUrl() == null ? "" : req.sourceUrl().trim();
        String notes = req.notes() == null ? null : req.notes().trim();
        if (notes != null && notes.isEmpty()) {
            notes = null;
        }

        if (playerName.length() < 2 || playerName.length() > 140) {
            throw new BusinessRuleException("Informe o nome completo do atleta (entre 2 e 140 caracteres).");
        }
        if (req.position() == null) {
            throw new BusinessRuleException("Selecione a posição do atleta.");
        }
        if (lastClub.length() < 2 || lastClub.length() > 140) {
            throw new BusinessRuleException("Informe o último clube do atleta.");
        }
        if (!isValidHttpsUrl(sourceUrl)) {
            throw new BusinessRuleException("Informe um link de comprovação válido começando com https://.");
        }
        if (notes != null && notes.length() > 240) {
            throw new BusinessRuleException("A observação deve ter no máximo 240 caracteres.");
        }

        LocalDateTime since = LocalDateTime.now().minusHours(24);
        long countLast24h = suggestionRepository.countBySubmittedByIdAndCreatedAtAfter(userId, since);
        if (countLast24h >= MAX_DAILY_SUGGESTIONS) {
            throw new BusinessRuleException(
                    "Limite diário atingido: você pode enviar até " + MAX_DAILY_SUGGESTIONS + " sugestões a cada 24 horas."
            );
        }

        FreeAgentSuggestion entity = new FreeAgentSuggestion();
        entity.setSubmittedBy(user);
        entity.setPlayerName(playerName);
        entity.setPosition(req.position());
        entity.setLastClubName(lastClub);
        entity.setSourceUrl(sourceUrl);
        entity.setNotes(notes);
        entity.setStatus(FreeAgentSuggestionStatus.PENDING);
        entity.setCreatedAt(LocalDateTime.now());

        return toDto(suggestionRepository.save(entity));
    }

    @Transactional(readOnly = true)
    public List<SuggestionDto> listMine(Long userId) {
        return suggestionRepository.findAllBySubmittedByIdOrderByCreatedAtDesc(userId).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SuggestionDto> listPendingForAdmin() {
        return suggestionRepository.findAllByStatusOrderByCreatedAtAsc(FreeAgentSuggestionStatus.PENDING).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public SuggestionDto approve(Long suggestionId, Long adminUserId, String reviewNote) {
        FreeAgentSuggestion suggestion = suggestionRepository.findById(suggestionId)
                .orElseThrow(() -> new ResourceNotFoundException("Sugestão não encontrada."));
        if (suggestion.getStatus() != FreeAgentSuggestionStatus.PENDING) {
            throw new BusinessRuleException("Esta sugestão já foi avaliada.");
        }

        User admin = userRepository.findById(adminUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Administrador não encontrado."));

        suggestion.setStatus(FreeAgentSuggestionStatus.APPROVED);
        suggestion.setReviewedBy(admin);
        suggestion.setReviewNote(trimToNull(reviewNote, 240));
        suggestion.setReviewedAt(LocalDateTime.now());

        publishFreeAgent(suggestion);
        recommendationService.evictMarketCaches();

        return toDto(suggestionRepository.save(suggestion));
    }

    @Transactional
    public SuggestionDto reject(Long suggestionId, Long adminUserId, String reviewNote) {
        FreeAgentSuggestion suggestion = suggestionRepository.findById(suggestionId)
                .orElseThrow(() -> new ResourceNotFoundException("Sugestão não encontrada."));
        if (suggestion.getStatus() != FreeAgentSuggestionStatus.PENDING) {
            throw new BusinessRuleException("Esta sugestão já foi avaliada.");
        }

        User admin = userRepository.findById(adminUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Administrador não encontrado."));

        suggestion.setStatus(FreeAgentSuggestionStatus.REJECTED);
        suggestion.setReviewedBy(admin);
        suggestion.setReviewNote(trimToNull(reviewNote, 240));
        suggestion.setReviewedAt(LocalDateTime.now());

        return toDto(suggestionRepository.save(suggestion));
    }

    private void publishFreeAgent(FreeAgentSuggestion suggestion) {
        LocalDate today = LocalDate.now();
        Player existing = playerRepository.findFirstByNameIgnoreCase(suggestion.getPlayerName()).orElse(null);

        if (existing != null) {
            List<PlayerStint> stints = stintRepository.findAllByPlayerIdOrdered(existing.getId());
            if (!stints.isEmpty()) {
                for (PlayerStint stint : stints) {
                    stint.setAvailabilityStatus(AvailabilityStatus.FREE_AGENT);
                    stint.setLastTransferDate(today);
                    stint.setLastTransferClub("Sem clube");
                    stint.setLastTransferNote("Comunidade: " + suggestion.getSourceUrl());
                }
                stintRepository.saveAll(stints);
                return;
            }
        }

        Player player = existing;
        if (player == null) {
            player = new Player();
            player.setExternalId("community-fa-" + suggestion.getId());
            player.setName(suggestion.getPlayerName());
            player.setNationality("Brasil");
            player.setPrimaryPosition(suggestion.getPosition());
            player.setDataConfidence(DataConfidence.NEWS_RUMOR);
            player.setDataSource("Comunidade");
            player.setSourceNote(COMMUNITY_NO_STATS_NOTE);
            player.setCreatedAt(LocalDateTime.now());
            player = playerRepository.save(player);
        }

        Season currentSeason = seasonRepository.findCurrentSeasonsWithCompetition().stream()
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Nenhuma temporada ativa encontrada para vincular o atleta."));

        Club referenceClub = clubRepository.findFirstByNameIgnoreCase(suggestion.getLastClubName())
                .filter(c -> !"sta".equalsIgnoreCase(c.getExternalId()) && !"Santa Cruz".equalsIgnoreCase(c.getShortName()))
                .orElseGet(() -> clubRepository.findAllByOrderByNameAsc().stream()
                        .filter(c -> !"sta".equalsIgnoreCase(c.getExternalId()) && !"Santa Cruz".equalsIgnoreCase(c.getShortName()))
                        .findFirst()
                        .orElseThrow(() -> new IllegalStateException("Nenhum clube de referência disponível.")));

        PlayerStint stint = new PlayerStint();
        stint.setPlayer(player);
        stint.setClub(referenceClub);
        stint.setSeason(currentSeason);
        stint.setAvailabilityStatus(AvailabilityStatus.FREE_AGENT);
        stint.setDataConfidence(DataConfidence.NEWS_RUMOR);
        stint.setDataSource("Comunidade");
        stint.setSourceNote(COMMUNITY_NO_STATS_NOTE + " · Último clube: " + suggestion.getLastClubName());
        stint.setLastTransferDate(today);
        stint.setLastTransferClub("Sem clube");
        stint.setLastTransferNote("Comunidade: " + suggestion.getSourceUrl());
        stintRepository.save(stint);
    }

    private SuggestionDto toDto(FreeAgentSuggestion s) {
        return new SuggestionDto(
                s.getId(),
                s.getPlayerName(),
                s.getPosition(),
                s.getLastClubName(),
                s.getSourceUrl(),
                s.getNotes(),
                s.getStatus(),
                s.getSubmittedBy().getName(),
                s.getReviewNote(),
                s.getCreatedAt(),
                s.getReviewedAt()
        );
    }

    private static boolean isValidHttpsUrl(String url) {
        if (url == null || url.length() > 500 || !url.startsWith("https://")) {
            return false;
        }
        try {
            URI uri = URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null && !uri.getHost().isBlank();
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    private static String trimToNull(String value, int maxLen) {
        if (value == null) return null;
        String trimmed = value.trim();
        if (trimmed.isEmpty()) return null;
        return trimmed.length() <= maxLen ? trimmed : trimmed.substring(0, maxLen);
    }
}
