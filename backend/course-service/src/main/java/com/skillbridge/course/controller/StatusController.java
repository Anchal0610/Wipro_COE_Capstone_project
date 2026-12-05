package com.skillbridge.course.controller;
  import java.util.Map;
  import org.springframework.web.bind.annotation.*;
  @RestController
  @RequestMapping("/api/courses")
  public class StatusController { @GetMapping("/status") public Map<String,String> status() { return Map.of("service","course-service","status","UP"); } }
