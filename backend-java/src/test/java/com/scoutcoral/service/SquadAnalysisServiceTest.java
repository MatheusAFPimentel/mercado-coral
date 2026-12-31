package com.scoutcoral.service;

import com.scoutcoral.domain.*;
import com.scoutcoral.dto.PositionGapDto;
import com.scoutcoral.dto.SquadAnalysisResponse;
import com.scoutcoral.repository.ClubNeedRepository;
import com.scoutcoral.repository.ClubRepository;
import com.scoutcoral.repository.PlayerSeasonSummaryRepository;
import com.scoutcoral.repository.PlayerStintRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SquadAnalysisServiceTest {

    @Mock
    private ClubRepository clubRepository;

    @Mock
    private PlayerStintRepository stintRepository;

    @Mock
    private PlayerSeasonSummaryRepository summaryRepository;

    @Mock
    private ClubNeedRepository clubNeedRepository;

    private SquadAnalysisService squadAnalysisService;

    @BeforeEach
    void setUp() {
        squadAnalysisService = new SquadAnalysisService(
                clubRepository,
                stintRepository,
                summaryRepository,
                clubNeedRepository
        );
    }

    @Test
    void centralSpinePositionsShouldRequireThreeReliableOptionsForLowSeverityWhileKeepingSingleRequiredStarterForAtaAndVol() {
        // ATA with 0 reliable -> HIGH
        PositionGapDto ataZero = analyzePositionWithReliableCount(Position.ATA, 0, 1);
        assertThat(ataZero.reliablePlayers()).isZero();
        assertThat(ataZero.gapSeverity()).isEqualTo(Priority.HIGH);

        // ATA with 1 reliable and only 1 total -> HIGH (quantitative gap: 1 < 3)
        PositionGapDto ataOne = analyzePositionWithReliableCount(Position.ATA, 1, 1);
        assertThat(ataOne.reliablePlayers()).isEqualTo(1);
        assertThat(ataOne.gapSeverity()).isEqualTo(Priority.HIGH);

        // ATA with 2 reliable -> MEDIUM (Eixo Central Blindado requires balancedThreshold = 3)
        PositionGapDto ataTwo = analyzePositionWithReliableCount(Position.ATA, 2, 2);
        assertThat(ataTwo.reliablePlayers()).isEqualTo(2);
        assertThat(ataTwo.gapSeverity()).isEqualTo(Priority.MEDIUM);
        assertThat(ataTwo.diagnosis()).isNotBlank();

        // ATA with 3 reliable (< 30.5 avg age) -> LOW
        PositionGapDto ataThree = analyzePositionWithReliableCount(Position.ATA, 3, 3);
        assertThat(ataThree.reliablePlayers()).isEqualTo(3);
        assertThat(ataThree.gapSeverity()).isEqualTo(Priority.LOW);

        // VOL with 2 reliable out of 3 -> MEDIUM; 3 reliable -> LOW
        PositionGapDto volTwo = analyzePositionWithReliableCount(Position.VOL, 2, 3);
        assertThat(volTwo.gapSeverity()).isEqualTo(Priority.MEDIUM);

        PositionGapDto volFour = analyzePositionWithReliableCount(Position.VOL, 4, 4);
        assertThat(volFour.gapSeverity()).isEqualTo(Priority.LOW);
    }

    private PositionGapDto analyzePositionWithReliableCount(Position position, int reliableCount, int totalCount) {
        Club club = mock(Club.class);
        lenient().when(club.getId()).thenReturn(1L);
        lenient().when(club.getExternalId()).thenReturn("club-sta");
        lenient().when(club.getName()).thenReturn("Santa Cruz FC");
        lenient().when(club.getShortName()).thenReturn("STA");
        lenient().when(club.getState()).thenReturn("PE");
        lenient().when(club.getBudgetTier()).thenReturn(2);

        Competition comp = mock(Competition.class);
        lenient().when(comp.getName()).thenReturn("Brasileirão Série B");

        Season season = mock(Season.class);
        lenient().when(season.getId()).thenReturn(10L);
        lenient().when(season.getCompetition()).thenReturn(comp);

        List<PlayerStint> stints = new ArrayList<>();
        List<PlayerSeasonSummary> summaries = new ArrayList<>();

        for (int i = 0; i < totalCount; i++) {
            long pid = 100L + i;
            boolean isReliable = i < reliableCount;

            Player player = mock(Player.class);
            lenient().when(player.getId()).thenReturn(pid);
            lenient().when(player.getName()).thenReturn("Atleta " + position + " " + (i + 1));
            lenient().when(player.getBirthDate()).thenReturn(LocalDate.now().minusYears(26));
            lenient().when(player.getPrimaryPosition()).thenReturn(position);
            lenient().when(player.getDataConfidence()).thenReturn(DataConfidence.OFFICIAL);
            lenient().when(player.getDataSource()).thenReturn("API-Football v3");
            lenient().when(player.isYouthPromoted()).thenReturn(false);
            lenient().when(player.getInjuryCountRecent()).thenReturn(0);

            PlayerStint stint = mock(PlayerStint.class);
            lenient().when(stint.getPlayer()).thenReturn(player);
            lenient().when(stint.getClub()).thenReturn(club);
            lenient().when(stint.getSeason()).thenReturn(season);
            lenient().when(stint.getAvailabilityStatus()).thenReturn(AvailabilityStatus.ACTIVE);
            lenient().when(stint.getDataConfidence()).thenReturn(DataConfidence.OFFICIAL);
            stints.add(stint);

            PlayerSeasonSummary summary = mock(PlayerSeasonSummary.class);
            lenient().when(summary.getPlayer()).thenReturn(player);
            lenient().when(summary.getClub()).thenReturn(club);
            lenient().when(summary.getSeason()).thenReturn(season);
            lenient().when(summary.getMatchesPlayed()).thenReturn(isReliable ? 24 : 5);
            lenient().when(summary.getMatchesStarted()).thenReturn(isReliable ? 22 : 1);
            lenient().when(summary.getTotalMinutes()).thenReturn(isReliable ? 1980 : 180);
            lenient().when(summary.getMinutesPct()).thenReturn(BigDecimal.valueOf(isReliable ? 68.0 : 12.0));
            lenient().when(summary.getGoals()).thenReturn(5);
            lenient().when(summary.getAssists()).thenReturn(2);
            lenient().when(summary.getGoalsPer90()).thenReturn(BigDecimal.valueOf(0.25));
            lenient().when(summary.getAssistsPer90()).thenReturn(BigDecimal.valueOf(0.10));
            lenient().when(summary.getCardsPer90()).thenReturn(BigDecimal.valueOf(0.15));
            lenient().when(summary.getConsistencyScore()).thenReturn(BigDecimal.valueOf(72.0));
            lenient().when(summary.getAvgRating()).thenReturn(BigDecimal.valueOf(isReliable ? 7.05 : 6.10));
            lenient().when(summary.getShotsOnTargetPer90()).thenReturn(BigDecimal.valueOf(isReliable ? 0.90 : 0.20));
            lenient().when(summary.getDuelsWonPct()).thenReturn(BigDecimal.valueOf(isReliable ? 55.0 : 35.0));
            lenient().when(summary.getTacklesPer90()).thenReturn(BigDecimal.valueOf(isReliable ? 2.40 : 0.80));
            lenient().when(summary.getInterceptionsPer90()).thenReturn(BigDecimal.valueOf(isReliable ? 1.50 : 0.40));
            lenient().when(summary.getPassAccuracy()).thenReturn(BigDecimal.valueOf(isReliable ? 86.0 : 70.0));
            lenient().when(summary.getStatsSeasonYear()).thenReturn(2026);
            summaries.add(summary);
        }

        when(clubRepository.findById(1L)).thenReturn(Optional.of(club));
        when(stintRepository.findCurrentSquadByClubId(1L)).thenReturn(stints);
        when(summaryRepository.findCurrentByClubId(1L)).thenReturn(summaries);
        when(clubNeedRepository.findByClubIdOrdered(1L)).thenReturn(List.of());

        SquadAnalysisResponse response = squadAnalysisService.analyzeClubSquad(1L);
        return response.positionGaps().stream()
                .filter(g -> g.position() == position)
                .findFirst()
                .orElseThrow();
    }
}
