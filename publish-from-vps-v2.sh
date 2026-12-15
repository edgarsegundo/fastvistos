#!/bin/bash

set -euo pipefail

SITEID="$1"
FULL_OR_SLUG="${2:-}" # ignorado: o blog vem direto do banco (mantido por compatibilidade com quem chama)

if [ -z "$SITEID" ]; then
  echo "Usage: $0 <siteid> [all|slug]"
  exit 1
fi

LOG_DIR="$HOME/deploy_logs"
mkdir -p "$LOG_DIR"
TIMESTAMP=$(date '+%Y%m%d_%H%M%S')
LOG_FILE="$LOG_DIR/deploy_${SITEID}_${TIMESTAMP}.log"

REPO="/home/edgar/Repos/fastvistos"

echo "===== START DEPLOY: $SITEID at $(date) =====" | tee -a "$LOG_FILE"

cd "$REPO"

echo "Downloading images..." | tee -a "$LOG_FILE"
npm run "download-images:$SITEID" 2>&1 | tee -a "$LOG_FILE"

echo "Generating responsive images..." | tee -a "$LOG_FILE"
node generate-responsive-images.js "$SITEID" 2>&1 | tee -a "$LOG_FILE"

if pm2 describe "render-$SITEID" >/dev/null 2>&1; then
  # Site com renderizador (ver ecosystem.render.config.cjs): artigos, /blog/ e llms.txt são renderizados sob demanda.
  # Ordem importa: renderizar para dentro do client/ ANTES do deploy (o rsync usa --delete).
  echo "Building site (RENDER_MODE)..." | tee -a "$LOG_FILE"
  RENDER_MODE=1 npm run "build:$SITEID" 2>&1 | tee -a "$LOG_FILE"

  echo "Restarting renderer..." | tee -a "$LOG_FILE"
  pm2 restart "render-$SITEID" 2>&1 | tee -a "$LOG_FILE"

  echo "Rendering blog pages into dist..." | tee -a "$LOG_FILE"
  node scripts/render-pages.mjs "$SITEID" --todas --destino "dist/$SITEID/client" 2>&1 | tee -a "$LOG_FILE"
else
  echo "Building site..." | tee -a "$LOG_FILE"
  npm run "build:$SITEID" 2>&1 | tee -a "$LOG_FILE"
fi

echo "Deploying site..." | tee -a "$LOG_FILE"
node deploy-site.js "$SITEID" 2>&1 | tee -a "$LOG_FILE"

echo "Syncing site images..." | tee -a "$LOG_FILE"
sudo ./sync-site-images.sh "$SITEID" 2>&1 | tee -a "$LOG_FILE"

echo "===== DEPLOY COMPLETE: $SITEID at $(date) =====" | tee -a "$LOG_FILE"
