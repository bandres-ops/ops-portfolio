#!/usr/bin/env bash
set -eou pipefail

# ==============================================================================
# IdentifiKte SaaS - Production Firewall Setup Script (UFW + Docker Fix)
# ==============================================================================
# Description: Configures UFW to allow only SSH, HTTP, and HTTPS.
# Fixes the known issue where Docker bypasses UFW by manipulating iptables.
# ==============================================================================

function log_info() { echo -e "\e[32m[INFO] $(date +'%Y-%m-%d %H:%M:%S') - $1\e[0m"; }
function log_err()  { echo -e "\e[31m[ERROR] $(date +'%Y-%m-%d %H:%M:%S') - $1\e[0m"; >&2; }

if [[ "$EUID" -ne 0 ]]; then
  log_err "Please run as root (sudo)."
  exit 1
fi

log_info "Starting UFW Firewall Configuration..."

# 1. Install UFW if not present
if ! command -v ufw &> /dev/null; then
  log_info "Installing UFW..."
  apt-get update && apt-get install -y ufw
fi

# 2. Reset UFW to default state
log_info "Resetting UFW rules..."
ufw --force reset
ufw default deny incoming
ufw default allow outgoing

# 3. Allow SSH (Prevent lockout)
log_info "Allowing SSH (Port 22)..."
ufw allow 22/tcp

# 4. Allow HTTP/HTTPS
log_info "Allowing HTTP (80) and HTTPS (443)..."
ufw allow 80/tcp
ufw allow 443/tcp

# 5. Fix Docker bypass issue (UFW Docker Mod)
# Downloading the ufw-docker utility script which safely routes docker via UFW.
# Source: https://github.com/chaifeng/ufw-docker
log_info "Applying Docker UFW Fix to prevent containers exposing public ports bypass..."
if [[ ! -f "/usr/local/bin/ufw-docker" ]]; then
  wget -O /usr/local/bin/ufw-docker https://github.com/chaifeng/ufw-docker/raw/master/ufw-docker
  chmod +x /usr/local/bin/ufw-docker
fi

/usr/local/bin/ufw-docker install

# Restart UFW to apply
log_info "Enabling UFW..."
ufw --force enable
systemctl restart docker

log_info "================================================================="
log_info "FIREWALL SETUP COMPLETE."
log_info "Your server is now protected. Docker ports are isolated."
log_info "Only ports 22, 80, and 443 are open to the world."
log_info "================================================================="
exit 0
