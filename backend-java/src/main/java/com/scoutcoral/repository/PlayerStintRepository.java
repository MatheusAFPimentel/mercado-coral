package com.scoutcoral.repository;

import com.scoutcoral.domain.PlayerStint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface PlayerStintRepository extends JpaRepository<PlayerStint, Long> {

    @Query("""
        SELECT ps FROM PlayerStint ps
        JOIN FETCH ps.player p
        JOIN FETCH ps.club c
        JOIN FETCH ps.season s
        JOIN FETCH s.competition comp
        WHERE c.id = :clubId AND s.isCurrent = true
        """)
    List<PlayerStint> findCurrentSquadByClubId(@Param("clubId") Long clubId);

    @Query("""
        SELECT ps FROM PlayerStint ps
        JOIN FETCH ps.player p
        JOIN FETCH ps.club c
        JOIN FETCH ps.season s
        JOIN FETCH s.competition comp
        WHERE c.id <> :excludeClubId AND s.isCurrent = true
        """)
    List<PlayerStint> findMarketCandidatesExcludingClub(@Param("excludeClubId") Long excludeClubId);

    @Query("""
        SELECT ps FROM PlayerStint ps
        JOIN FETCH ps.player p
        JOIN FETCH ps.club c
        JOIN FETCH ps.season s
        JOIN FETCH s.competition comp
        WHERE p.id = :playerId AND s.isCurrent = true
        """)
    List<PlayerStint> findCurrentByPlayerId(@Param("playerId") Long playerId);

    boolean existsByPlayerIdAndClubIdAndSeasonIsCurrentTrue(Long playerId, Long clubId);
}
