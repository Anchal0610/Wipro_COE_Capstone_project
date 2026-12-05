# Architecture
React → Nginx or Vite proxy → Gateway → Auth, Course, Enrollment. Service ports 8081–8083 are private by default. PostgreSQL uses three database owners. Enrollment-to-course REST business communication is planned, not implemented.
