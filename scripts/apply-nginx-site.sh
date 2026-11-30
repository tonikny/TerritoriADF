#!/usr/bin/env bash
#
# Instal·la al nginx del host el lloc renderitzat des de la plantilla i el
# recarrega. És l'única passa de local-doc/ops/deploy.md §8 que necessita root.
#
#   sudo bash scripts/apply-nginx-site.sh
#   sudo bash scripts/apply-nginx-site.sh --domain exemple.org
#   bash scripts/apply-nginx-site.sh --dry-run    # sense root; mostra el diff
#
# El domini no s'escriu aquí: el resol scripts/render-nginx.sh a partir de
# --domain, APP_DOMAIN o BASE_DOMAIN_URL (entorn o back/.env).
#
# Renderitza a un temporal (no deixa fitxers de root al repositori), desa la
# versió instal·lada a <lloc>.bak-<data>, l'instal·la, passa `nginx -t` i
# recarrega. Si `nginx -t` falla, restaura la còpia i no recarrega.

set -Eeuo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEMPLATE="$PROJECT_DIR/config/site-docker.nginx.example"
RENDER="$PROJECT_DIR/scripts/render-nginx.sh"

SITE_NAME="${NGINX_SITE_NAME:-territoriadf}"
AVAILABLE="/etc/nginx/sites-available/$SITE_NAME"
ENABLED="/etc/nginx/sites-enabled/$SITE_NAME"

DOMAIN="${APP_DOMAIN:-}"
DRY_RUN=0

log() { echo "[INFO] $*"; }
warn() { echo "[WARN] $*" >&2; }
die() {
  echo "[ERROR] $*" >&2
  exit 1
}

usage() {
  sed -n '2,/^$/p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  exit 0
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain)
      [[ -n "${2:-}" ]] || die "--domain necessita un valor."
      DOMAIN="$2"
      shift 2
      ;;
    --domain=*)
      DOMAIN="${1#*=}"
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h|--help) usage ;;
    *) die "Opció desconeguda: $1 (usa --help)" ;;
  esac
done

[[ -f "$TEMPLATE" ]] || die "falta la plantilla $TEMPLATE"
[[ -f "$RENDER" ]] || die "falta $RENDER"

if (( ! DRY_RUN )); then
  [[ ${EUID} -eq 0 ]] || die "cal root: usa sudo bash scripts/apply-nginx-site.sh"
  command -v nginx >/dev/null || die "nginx no és al PATH."
  command -v systemctl >/dev/null || die "systemctl no és al PATH."
fi

NEW_SITE="$(mktemp)"
trap 'rm -f "$NEW_SITE"' EXIT

APP_DOMAIN="$DOMAIN" NGINX_SITE_OUTPUT="$NEW_SITE" bash "$RENDER" >/dev/null

if (( DRY_RUN )); then
  if [[ ! -f "$AVAILABLE" ]]; then
    log "[dry-run] $AVAILABLE no existeix; s'hi instal·laria el lloc renderitzat"
  elif cmp -s "$NEW_SITE" "$AVAILABLE"; then
    log "[dry-run] $AVAILABLE ja és idèntic a la plantilla"
  else
    log "[dry-run] diferències entre $AVAILABLE i la plantilla:"
    diff -u "$AVAILABLE" "$NEW_SITE" || true
  fi
  exit 0
fi

BACKUP=""
if [[ -f "$AVAILABLE" ]] && ! cmp -s "$NEW_SITE" "$AVAILABLE"; then
  BACKUP="$AVAILABLE.bak-$(date +%Y%m%d_%H%M%S)"
  cp -p "$AVAILABLE" "$BACKUP"
  log "Versió anterior desada a $BACKUP"
fi

install -d -m 0755 "$(dirname "$AVAILABLE")" "$(dirname "$ENABLED")"
install -m 0644 "$NEW_SITE" "$AVAILABLE"
ln -sfn "$AVAILABLE" "$ENABLED"
log "Lloc instal·lat a $AVAILABLE"

if ! nginx -t; then
  if [[ -n "$BACKUP" ]]; then
    cp -p "$BACKUP" "$AVAILABLE"
    warn "nginx -t ha fallat: s'ha restaurat la versió anterior i no s'ha recarregat."
  else
    warn "nginx -t ha fallat: no s'ha recarregat nginx."
  fi
  exit 1
fi

systemctl reload nginx || die "no s'ha pogut recarregar nginx."
log "nginx recarregat"
