package com.scoutcoral.repository;

import com.scoutcoral.domain.Club;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ClubRepository extends JpaRepository<Club, Long> {
    Optional<Club> findByExternalId(String externalId);
    Optional<Club> findFirstByNameIgnoreCase(String name);
    List<Club> findAllByOrderByNameAsc();
}
