package com.scoutcoral.service;

import com.scoutcoral.domain.Club;
import com.scoutcoral.domain.ClubNeed;
import com.scoutcoral.domain.Player;
import com.scoutcoral.domain.Position;
import com.scoutcoral.domain.Priority;
import com.scoutcoral.domain.Season;
import com.scoutcoral.domain.ShortlistStatus;
import com.scoutcoral.domain.User;
import com.scoutcoral.dto.ShortlistItemDto;
import com.scoutcoral.dto.ShortlistUpsertRequest;
import com.scoutcoral.exception.BusinessRuleException;
import com.scoutcoral.repository.ClubNeedRepository;
import com.scoutcoral.repository.ClubRepository;
import com.scoutcoral.repository.PlayerRepository;
import com.scoutcoral.repository.PlayerSeasonSummaryRepository;
import com.scoutcoral.repository.PlayerStintRepository;
import com.scoutcoral.repository.ScoutingShortlistRepository;
import com.scoutcoral.repository.SeasonRepository;
import com.scoutcoral.repository.UserRepository;
import com.scoutcoral.security.CurrentUserProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ShortlistServiceTest {

    @Mock private ClubRepository clubRepository;
    @Mock private SeasonRepository seasonRepository;
    @Mock private PlayerRepository playerRepository;
    @Mock private PlayerStintRepository stintRepository;
    @Mock private PlayerSeasonSummaryRepository summaryRepository;
    @Mock private ClubNeedRepository clubNeedRepository;
    @Mock private ScoutingShortlistRepository shortlistRepository;
    @Mock private UserRepository userRepository;
    @Mock private ScoutingRecommendationService recommendationService;
    @Mock private CurrentUserProvider currentUserProvider;

    private ShortlistService shortlistService;

    private User user;
    private Club club;
    private Season season;
    private Player player;
    private ShortlistUpsertRequest requestWithoutNeed;

    @BeforeEach
    void setUp() {
        shortlistService = new ShortlistService(
                clubRepository,
                seasonRepository,
                playerRepository,
                stintRepository,
                summaryRepository,
                clubNeedRepository,
                shortlistRepository,
                userRepository,
                recommendationService,
                currentUserProvider
        );

        user = new User();
        ReflectionTestUtils.setField(user, "id", 10L);

        club = new Club();
        ReflectionTestUtils.setField(club, "id", 1L);
        ReflectionTestUtils.setField(club, "budgetTier", 2);

        season = new Season();
        ReflectionTestUtils.setField(season, "id", 5L);
        ReflectionTestUtils.setField(season, "seasonYear", 2027);

        player = new Player();
        ReflectionTestUtils.setField(player, "id", 99L);
        player.setName("Atleta Teste");
        player.setPrimaryPosition(Position.ZAG);

        requestWithoutNeed = new ShortlistUpsertRequest(
                null,
                1L,
                99L,
                ShortlistStatus.WATCHING,
                "Observado",
                null,
                null,
                null
        );

        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(playerRepository.findById(99L)).thenReturn(Optional.of(player));
        when(clubRepository.findById(1L)).thenReturn(Optional.of(club));
        when(clubNeedRepository.findByClubIdOrdered(1L)).thenReturn(List.of());
    }

    @Test
    void upsertWithoutExistingNeedShouldRejectNonAdminUserWithoutTouchingStaticSecurityContext() {
        when(currentUserProvider.hasRole("ROLE_ADMIN")).thenReturn(false);

        assertThatThrownBy(() -> shortlistService.upsertShortlist(10L, requestWithoutNeed))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Nenhuma carência oficial cadastrada para ZAG");

        verify(clubNeedRepository, never()).save(any());
        verify(shortlistRepository, never()).save(any());
    }

    @Test
    void upsertWithoutExistingNeedShouldCreateImplicitNeedWhenUserHasAdminRole() {
        when(currentUserProvider.hasRole("ROLE_ADMIN")).thenReturn(true);
        when(seasonRepository.findCurrentSeasonsWithCompetition()).thenReturn(List.of(season));
        when(clubNeedRepository.save(any(ClubNeed.class))).thenAnswer(inv -> {
            ClubNeed need = inv.getArgument(0);
            ReflectionTestUtils.setField(need, "id", 77L);
            return need;
        });
        when(stintRepository.existsByPlayerIdAndClubIdAndSeasonIsCurrentTrue(99L, 1L)).thenReturn(false);
        when(stintRepository.findCurrentByPlayerId(99L)).thenReturn(List.of());
        when(stintRepository.findAllByPlayerIdOrdered(99L)).thenReturn(List.of());
        when(shortlistRepository.findByUserIdAndClubNeedIdAndPlayerId(10L, 77L, 99L)).thenReturn(Optional.empty());
        when(shortlistRepository.save(any())).thenAnswer(inv -> {
            var entry = inv.getArgument(0, com.scoutcoral.domain.ScoutingShortlist.class);
            ReflectionTestUtils.setField(entry, "id", 501L);
            entry.setFitScore(BigDecimal.valueOf(50.0));
            return entry;
        });

        ShortlistItemDto result = shortlistService.upsertShortlist(10L, requestWithoutNeed);

        assertThat(result.id()).isEqualTo(501L);
        assertThat(result.clubNeedId()).isEqualTo(77L);
        assertThat(result.position()).isEqualTo(Position.ZAG);
        verify(clubNeedRepository).save(any(ClubNeed.class));
    }
}
