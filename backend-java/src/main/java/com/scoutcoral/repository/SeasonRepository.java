package com.scoutcoral.repository;

import com.scoutcoral.domain.Season;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface SeasonRepository extends JpaRepository<Season, Long> {
    @Query("SELECT s FROM Season s JOIN FETCH s.competition WHERE s.isCurrent = true ORDER BY s.competition.tierLevel ASC")
    List<Season> findCurrentSeasonsWithCompetition();
}
