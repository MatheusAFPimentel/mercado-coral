package com.scoutcoral.repository;

import com.scoutcoral.domain.PlayerCareerSeason;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface PlayerCareerSeasonRepository extends JpaRepository<PlayerCareerSeason, Long> {
    List<PlayerCareerSeason> findByPlayerIdInOrderBySeasonYearDesc(Collection<Long> playerIds);
}
