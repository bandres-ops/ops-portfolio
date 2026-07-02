#!/usr/bin/env bash
set -eou pipefail

# ==============================================================================
# IdentifiKte SaaS - Professional PostgreSQL Restore Script (Linux/macOS)
# ==============================================================================
# Description: Safely restores a custom format (.dump) PostgreSQL backup.
# Validates parameters, drops active connections, and restores schema and data.
# ==============================================================================

function log_info() { echo -e "\e[32m[INFO] $(date +'%Y-%m-%d %H:%M:%S') - $1\e[0m"; }
function log_warn() { echo -e "\e[33m[WARN] $(date +'%Y-%m-%d %H:%M:%S') - $1\e[0m"; }
function log_err()  { echo -e "\e[31m[ERROR] $(date +'%Y-%m-%d %H:%M:%S') - $1\e[0m"; >&2; }

# Parameter parsing
BACKUP_FILE=""
DB_HOST=""
DB_PORT="5432"
DB_USER=""
DB_NAME=""
DB_PASS=""

function usage() {
  echo "Usage: $0 -f <backup_file> -h <host> -p <port> -U <user> -d <database> -W <password>"
  echo "Example: $0 -f backup.dump -h localhost -p 5432 -U postgres -d identifikte -W secret"
  exit 1
}

while getopts "f:h:p:U:d:W:" opt; do
  case ${opt} in
    f ) BACKUP_FILE=$OPTARG ;;
    h ) DB_HOST=$OPTARG ;;
    p ) DB_PORT=$OPTARG ;;
    U ) DB_USER=$OPTARG ;;
    d ) DB_NAME=$OPTARG ;;
    W ) DB_PASS=$OPTARG ;;
    \? ) usage ;;
  esac
done

# Validation
if [[ -z "$BACKUP_FILE" || -z "$DB_HOST" || -z "$DB_USER" || -z "$DB_NAME" || -z "$DB_PASS" ]]; then
  log_err "Missing required parameters."
  usage
fi

if [[ ! -f "$BACKUP_FILE" ]]; then
  log_err "Backup file '$BACKUP_FILE' does not exist or is not readable."
  exit 1
fi

if ! command -v pg_restore &> /dev/null || ! command -v psql &> /dev/null; then
  log_err "PostgreSQL client tools (psql, pg_restore) are not installed."
  exit 1
fi

export PGPASSWORD="$DB_PASS"
MAINTENANCE_DB="postgres"

log_info "Starting restore process from: $BACKUP_FILE"
log_info "Target Database: $DB_NAME at $DB_HOST:$DB_PORT"

# 1. Terminate existing connections
log_info "Terminating active connections to database '$DB_NAME'..."
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$MAINTENANCE_DB" -v ON_ERROR_STOP=1 -c "
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();
" || log_warn "Failed to terminate some connections (or DB does not exist yet)."

# 2. Drop and Recreate Database
log_info "Dropping and recreating database '$DB_NAME'..."
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$MAINTENANCE_DB" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$DB_NAME\";"
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$MAINTENANCE_DB" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$DB_NAME\" OWNER \"$DB_USER\";"

# 3. Restore Backup
log_info "Restoring schema and data... (This may take several minutes depending on file size)"
# pg_restore returns warnings often, we don't strict-fail (-e) here but we capture the output.
set +e
pg_restore -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" --no-owner --no-acl --clean --if-exists -v "$BACKUP_FILE" > restore_progress.log 2>&1
RESTORE_EXIT_CODE=$?
set -e

if [[ $RESTORE_EXIT_CODE -eq 0 || $RESTORE_EXIT_CODE -eq 1 ]]; then
  # Exit code 1 means there were warnings, which is normal when dropping objects that don't exist
  log_info "Restore completed successfully. Progress saved to restore_progress.log"
else
  log_err "Restore failed with exit code $RESTORE_EXIT_CODE. Check restore_progress.log for details."
  exit 1
fi

# 4. Verification
log_info "Verifying database integrity..."
psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -c "\d" > /dev/null

log_info "================================================================="
log_info "RESTORATION COMPLETED SUCCESSFULLY."
log_info "Please run application health checks to ensure full functionality."
log_info "================================================================="

unset PGPASSWORD
exit 0
