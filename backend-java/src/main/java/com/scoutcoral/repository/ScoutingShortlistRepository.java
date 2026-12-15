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
        WHERE ss.user.id = :userId AND cn.club.id = :clubId
        ORDER BY ss.fitScore DESC
        """)
    List<ScoutingShortlist> findByUserIdAndClubId(@Param("userId") Long userId, @Param("clubId") Long clubId);

    Optional<ScoutingShortlist> findByUserIdAndClubNeedIdAndPlayerId(Long userId, Long clubNeedId, Long playerId);

    Optional<ScoutingShortlist> findByIdAndUserId(Long id, Long userId);

    void deleteByClubNeedId(Long clubNeedId);
}
