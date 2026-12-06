package com.skillbridge.enrollment;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

interface EnrollmentRepository extends JpaRepository<EnrollmentRow, Long> {
    List<EnrollmentRow> findTop100ByUserIdOrderByEnrolledAtDescIdDesc(long userId);
}
