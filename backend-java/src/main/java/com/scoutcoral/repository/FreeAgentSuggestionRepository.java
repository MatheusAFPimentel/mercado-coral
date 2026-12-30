package com.scoutcoral.repository;

import com.scoutcoral.domain.FreeAgentSuggestion;
import com.scoutcoral.domain.FreeAgentSuggestionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;

public interface FreeAgentSuggestionRepository extends JpaRepository<FreeAgentSuggestion, Long> {

    @Query("""
        SELECT s FROM FreeAgentSuggestion s
        JOIN FETCH s.submittedBy u
        WHERE u.id = :userId
        ORDER BY s.createdAt DESC
        """)
    List<FreeAgentSuggestion> findAllBySubmittedByIdOrderByCreatedAtDesc(@Param("userId") Long userId);

    @Query("""
        SELECT s FROM FreeAgentSuggestion s
        JOIN FETCH s.submittedBy u
        LEFT JOIN FETCH s.reviewedBy r
        WHERE s.status = :status
        ORDER BY s.createdAt ASC
        """)
    List<FreeAgentSuggestion> findAllByStatusOrderByCreatedAtAsc(@Param("status") FreeAgentSuggestionStatus status);

    long countBySubmittedByIdAndCreatedAtAfter(Long userId, LocalDateTime since);
}
