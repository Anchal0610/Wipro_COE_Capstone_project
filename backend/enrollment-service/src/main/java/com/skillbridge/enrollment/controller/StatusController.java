package com.skillbridge.enrollment.controller;
  import java.util.Map;
  import org.springframework.web.bind.annotation.*;
  @RestController
  @RequestMapping("/api/enrollments")
  public class StatusController { @GetMapping("/status") public Map<String,String> status() { return Map.of("service","enrollment-service","status","UP"); } }
