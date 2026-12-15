package com.scoutcoral.repository;

import com.scoutcoral.domain.PlayerSeasonSummary;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;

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
}
