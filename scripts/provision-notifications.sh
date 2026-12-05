#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 <<'SQL'
SELECT 'CREATE ROLE notifications_app LOGIN PASSWORD ''local_notifications_password'''
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'notifications_app') \gexec
SELECT 'CREATE DATABASE notifications_db OWNER notifications_app'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'notifications_db') \gexec
REVOKE CONNECT ON DATABASE notifications_db FROM PUBLIC;
GRANT CONNECT ON DATABASE notifications_db TO notifications_app;
SQL
