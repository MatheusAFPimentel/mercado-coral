package com.scoutcoral.repository;

import com.scoutcoral.domain.Player;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface PlayerRepository extends JpaRepository<Player, Long> {
    Optional<Player> findFirstByNameIgnoreCase(String name);
}
