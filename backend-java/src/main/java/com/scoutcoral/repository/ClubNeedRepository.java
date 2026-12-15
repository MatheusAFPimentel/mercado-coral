package com.scoutcoral.repository;

import com.scoutcoral.domain.ClubNeed;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface ClubNeedRepository extends JpaRepository<ClubNeed, Long> {

    @Query("""
        SELECT cn FROM ClubNeed cn
        JOIN FETCH cn.club c
        JOIN FETCH cn.season s
        WHERE c.id = :clubId
        ORDER BY CASE cn.priority WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END, cn.id ASC
        """)
    List<ClubNeed> findByClubIdOrdered(@Param("clubId") Long clubId);

    Optional<ClubNeed> findByIdAndClubId(Long id, Long clubId);
}
