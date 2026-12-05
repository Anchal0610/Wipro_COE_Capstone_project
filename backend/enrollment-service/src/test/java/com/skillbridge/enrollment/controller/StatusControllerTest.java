package com.skillbridge.enrollment.controller;
  import org.junit.jupiter.api.Test;
  import org.springframework.test.web.servlet.setup.MockMvcBuilders;
  import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
  import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
  class StatusControllerTest { @Test void statusIsUp() throws Exception { MockMvcBuilders.standaloneSetup(new StatusController()).build().perform(get("/api/enrollments/status")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP")); } }
