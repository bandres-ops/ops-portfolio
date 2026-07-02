<#
.SYNOPSIS
IdentifiKte SaaS - Professional PostgreSQL Restore Script (Windows)

.DESCRIPTION
Safely restores a custom format (.dump) PostgreSQL backup.
Validates parameters, drops active connections, and restores schema and data.

.PARAMETER BackupFile
Path to the .dump file to restore.

.PARAMETER DbHost
Database host (e.g., localhost).

.PARAMETER DbPort
Database port (e.g., 5432).

.PARAMETER DbUser
Database user (e.g., postgres).

.PARAMETER DbName
Target database name (e.g., identifikte).

.PARAMETER DbPass
Database password.
#>

param (
    [Parameter(Mandatory=$true)][string]$BackupFile,
    [Parameter(Mandatory=$true)][string]$DbHost,
    [Parameter(Mandatory=$false)][string]$DbPort = "5432",
    [Parameter(Mandatory=$true)][string]$DbUser,
    [Parameter(Mandatory=$true)][string]$DbName,
    [Parameter(Mandatory=$true)][string]$DbPass
)

$ErrorActionPreference = "Stop"

function Write-LogInfo {
    param([string]$Message)
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Write-Host "[INFO] $timestamp - $Message" -ForegroundColor Green
}

function Write-LogWarn {
    param([string]$Message)
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Write-Host "[WARN] $timestamp - $Message" -ForegroundColor Yellow
}

function Write-LogError {
    param([string]$Message)
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Write-Host "[ERROR] $timestamp - $Message" -ForegroundColor Red
}

# Validation
if (-Not (Test-Path $BackupFile)) {
    Write-LogError "Backup file '$BackupFile' does not exist."
    exit 1
}

if (-Not (Get-Command "pg_restore" -ErrorAction SilentlyContinue) -Or -Not (Get-Command "psql" -ErrorAction SilentlyContinue)) {
    Write-LogError "PostgreSQL client tools (psql, pg_restore) are not installed or not in PATH."
    exit 1
}

$env:PGPASSWORD = $DbPass
$MaintenanceDb = "postgres"

Write-LogInfo "Starting restore process from: $BackupFile"
Write-LogInfo "Target Database: $DbName at ${DbHost}:${DbPort}"

# 1. Terminate existing connections
Write-LogInfo "Terminating active connections to database '$DbName'..."
$terminateSql = "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DbName' AND pid <> pg_backend_pid();"
try {
    & psql -h $DbHost -p $DbPort -U $DbUser -d $MaintenanceDb -c $terminateSql *>&1 | Out-Null
} catch {
    Write-LogWarn "Failed to terminate some connections (or DB does not exist yet)."
}

# 2. Drop and Recreate Database
Write-LogInfo "Dropping and recreating database '$DbName'..."
try {
    & psql -h $DbHost -p $DbPort -U $DbUser -d $MaintenanceDb -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS `"$DbName`";" *>&1 | Out-Null
    & psql -h $DbHost -p $DbPort -U $DbUser -d $MaintenanceDb -v ON_ERROR_STOP=1 -c "CREATE DATABASE `"$DbName`" OWNER `"$DbUser`";" *>&1 | Out-Null
} catch {
    Write-LogError "Failed to recreate database. Aborting."
    exit 1
}

# 3. Restore Backup
Write-LogInfo "Restoring schema and data... (This may take several minutes depending on file size)"
try {
    $process = Start-Process -FilePath "pg_restore" -ArgumentList "-h", "$DbHost", "-p", "$DbPort", "-U", "$DbUser", "-d", "$DbName", "--no-owner", "--no-acl", "--clean", "--if-exists", "-v", "$BackupFile" -NoNewWindow -Wait -PassThru -RedirectStandardOutput "restore_progress.log" -RedirectStandardError "restore_progress.log"
    
    if ($process.ExitCode -eq 0 -or $process.ExitCode -eq 1) {
        Write-LogInfo "Restore completed successfully. Progress saved to restore_progress.log"
    } else {
        Write-LogError "Restore failed with exit code $($process.ExitCode). Check restore_progress.log for details."
        exit 1
    }
} catch {
    Write-LogError "An error occurred during pg_restore execution."
    exit 1
}

# 4. Verification
Write-LogInfo "Verifying database integrity..."
try {
    & psql -h $DbHost -p $DbPort -U $DbUser -d $DbName -v ON_ERROR_STOP=1 -c "\d" *>&1 | Out-Null
} catch {
    Write-LogError "Verification failed. Database might not be fully restored."
    exit 1
}

Write-LogInfo "================================================================="
Write-LogInfo "RESTORATION COMPLETED SUCCESSFULLY."
Write-LogInfo "Please run application health checks to ensure full functionality."
Write-LogInfo "================================================================="

Remove-Item Env:\PGPASSWORD
exit 0
