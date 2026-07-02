#!/bin/sh
# ============================================================================
# entrypoint.sh — PgBouncer Docker Entrypoint for IdentifiKte
# ============================================================================
#
# This script renders the pgbouncer.ini and userlist.txt templates using
# environment variables before starting PgBouncer. This avoids storing
# credentials in the repository.
#
# Required environment variables:
#   PGBOUNCER_DB_HOST       — PostgreSQL hostname (e.g., "db")
#   PGBOUNCER_DB_PORT       — PostgreSQL port (default: 5432)
#   PGBOUNCER_DB_NAME       — Database name
#   DB_USER                 — Application DB user
#   DB_PASSWORD             — Application DB password
#   PGBOUNCER_ADMIN_PASSWORD — Admin user password for pgbouncer console
#   PGBOUNCER_STATS_PASSWORD — Stats user password (read-only monitoring)
# ============================================================================

set -eu

echo "[entrypoint] Rendering pgbouncer.ini from template..."
envsubst < /etc/pgbouncer/pgbouncer.ini.tmpl > /etc/pgbouncer/pgbouncer.ini

echo "[entrypoint] Rendering userlist.txt from template..."
envsubst < /etc/pgbouncer/userlist.txt.tmpl > /etc/pgbouncer/userlist.txt

# Secure the userlist file — it contains credentials
chmod 640 /etc/pgbouncer/userlist.txt

echo "[entrypoint] Starting PgBouncer..."
exec pgbouncer /etc/pgbouncer/pgbouncer.ini
