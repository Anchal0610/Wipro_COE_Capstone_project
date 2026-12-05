package com.skillbridge.auth.controller;
  import java.util.Map;
  import org.springframework.web.bind.annotation.*;
  @RestController
  @RequestMapping("/api/auth")
  public class StatusController { @GetMapping("/status") public Map<String,String> status() { return Map.of("service","auth-service","status","UP"); } }
