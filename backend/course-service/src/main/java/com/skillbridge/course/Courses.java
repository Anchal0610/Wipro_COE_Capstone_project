package com.skillbridge.course;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

interface Courses extends JpaRepository<Course, Long>, JpaSpecificationExecutor<Course> {}
