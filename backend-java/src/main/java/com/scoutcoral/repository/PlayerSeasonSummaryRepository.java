package com.scoutcoral.repository;

import com.scoutcoral.domain.PlayerSeasonSummary;
import com.scoutcoral.domain.Position;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PlayerSeasonSummaryRepository extends JpaRepository<PlayerSeasonSummary, Long> {

    @Query("""
        SELECT pss FROM PlayerSeasonSummary pss
        JOIN FETCH pss.player p
        JOIN FETCH pss.club c
        JOIN FETCH pss.season s
        WHERE s.isCurrent = true
        """)
    List<PlayerSeasonSummary> findAllCurrentSummaries();

    @Query("""
        SELECT pss FROM PlayerSeasonSummary pss
        JOIN FETCH pss.player p
        JOIN FETCH pss.club c
        JOIN FETCH pss.season s
        WHERE p.id = :playerId AND s.isCurrent = true
        """)
    List<PlayerSeasonSummary> findCurrentByPlayerId(@Param("playerId") Long playerId);

    @Query("""
        SELECT pss FROM PlayerSeasonSummary pss
        JOIN FETCH pss.player p
        JOIN FETCH pss.club c
        JOIN FETCH pss.season s
        WHERE c.id = :clubId AND s.isCurrent = true
        """)
    List<PlayerSeasonSummary> findCurrentByClubId(@Param("clubId") Long clubId);

    @Query("""
        SELECT pss FROM PlayerSeasonSummary pss
        JOIN FETCH pss.player p
        JOIN FETCH pss.club c
        JOIN FETCH pss.season s
        WHERE p.id IN :playerIds AND s.isCurrent = true
        """)
    List<PlayerSeasonSummary> findCurrentByPlayerIdIn(@Param("playerIds") Collection<Long> playerIds);

    @Query("""
        SELECT pss FROM PlayerSeasonSummary pss
        JOIN FETCH pss.player p
        JOIN FETCH pss.club c
        JOIN FETCH pss.season s
        WHERE p.id IN :playerIds
        """)
    List<PlayerSeasonSummary> findByPlayerIdIn(@Param("playerIds") Collection<Long> playerIds);

    @Query("""
        SELECT pss FROM PlayerSeasonSummary pss
        JOIN FETCH pss.player p
        JOIN FETCH pss.club c
        JOIN FETCH pss.season s
        JOIN FETCH s.competition comp
        WHERE comp.tierLevel = :tierLevel
          AND s.seasonYear = :seasonYear
        """)
    List<PlayerSeasonSummary> findByCompetitionTierAndSeasonYear(
            @Param("tierLevel") int tierLevel,
            @Param("seasonYear") int seasonYear
    );

    @Query("""
        SELECT pss FROM PlayerSeasonSummary pss
        JOIN FETCH pss.player p
        JOIN FETCH pss.club c
        JOIN FETCH pss.season s
        WHERE p.id = :playerId AND c.id = :clubId AND s.id = :seasonId
        """)
    Optional<PlayerSeasonSummary> findByPlayerIdAndClubIdAndSeasonId(
            @Param("playerId") Long playerId,
            @Param("clubId") Long clubId,
            @Param("seasonId") Long seasonId
    );

    @Query("""
        SELECT pss FROM PlayerSeasonSummary pss
        JOIN FETCH pss.player p
        JOIN FETCH pss.club c
        JOIN FETCH pss.season s
        WHERE s.isCurrent = true
          AND p.primaryPosition = :position
          AND pss.totalMinutes >= :minMinutes
        """)
    List<PlayerSeasonSummary> findCurrentByPrimaryPositionAndMinMinutes(
            @Param("position") Position position,
            @Param("minMinutes") int minMinutes
    );
}
