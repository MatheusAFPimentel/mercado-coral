package com.scoutcoral.repository;

import com.scoutcoral.domain.ScoutingShortlist;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface ScoutingShortlistRepository extends JpaRepository<ScoutingShortlist, Long> {

    @Query("""
        SELECT ss FROM ScoutingShortlist ss
        JOIN FETCH ss.clubNeed cn
        JOIN FETCH ss.player p
        WHERE cn.club.id = :clubId
        ORDER BY ss.fitScore DESC
        """)
    List<ScoutingShortlist> findByClubId(@Param("clubId") Long clubId);

    Optional<ScoutingShortlist> findByClubNeedIdAndPlayerId(Long clubNeedId, Long playerId);

    void deleteByClubNeedId(Long clubNeedId);
}
