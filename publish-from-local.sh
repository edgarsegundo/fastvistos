#!/bin/bash
# Publica um site: envia o código e dispara o deploy completo na VPS.
# Quem decide entre build estático e RENDER_MODE (blog sob demanda) é o publish-from-vps-v2.sh.
# Para publicar só um artigo (conteúdo, sem mudar código): ./publish-article-from-local.sh <site> <slug>

set -euo pipefail

SITEID="${1:-}"
FULL_OR_SLUG="${2:-}" # ignorado: o blog vem direto do banco (mantido por compatibilidade com quem chama)

if [ -z "$SITEID" ]; then
  echo "Usage: $0 <siteid>"
  exit 1
fi

LOG_DIR="$HOME/deploy_logs"
mkdir -p "$LOG_DIR"
TIMESTAMP=$(date '+%Y%m%d_%H%M%S')
LOG_FILE="$LOG_DIR/deploy_${SITEID}_${TIMESTAMP}.log"

VPS="edgar@72.60.57.150"
REPO="/home/edgar/Repos/fastvistos"
NODE="export PATH=\$PATH:/home/edgar/.nvm/versions/node/v22.0.0/bin"

echo "===== START DEPLOY: $SITEID at $(date) =====" | tee -a "$LOG_FILE"

# SEM_PUSH=1: quem chamou já commitou e enviou só o que devia (o pu.sh faz `git add .`)
if [ "${SEM_PUSH:-}" != "1" ]; then
  echo "Pushing changes to repo..." | tee -a "$LOG_FILE"
  if ! ~/Repos/pu.sh 2>&1 | tee -a "$LOG_FILE"; then
    echo "ERROR: Failed to push changes." | tee -a "$LOG_FILE"
    exit 1
  fi
fi

# A VPS é só destino de deploy: espelha o origin/main. O status antes do reset registra o que seria perdido.
echo "Updating code on VPS..." | tee -a "$LOG_FILE"
ssh "$VPS" "cd $REPO && git status --short && git fetch origin && git reset --hard origin/main && git clean -fd" 2>&1 | tee -a "$LOG_FILE"

echo "Running deploy on VPS..." | tee -a "$LOG_FILE"
ssh "$VPS" "$NODE && cd $REPO && ./publish-from-vps-v2.sh $SITEID" 2>&1 | tee -a "$LOG_FILE"

# Teste de fumaça em produção: avisa (não aborta, o deploy já foi feito) se a home ou o blog não responderem 200.
DOMAIN=$(sed -n "s/.*domain: *['\"]\([^'\"]*\)['\"].*/\1/p" "$(dirname "$0")/multi-sites/sites/$SITEID/site-config.ts" | head -1)
if [ -n "$DOMAIN" ]; then
  for P in "/" "/blog/"; do
    CODE=$(curl -s -o /dev/null -w '%{http_code}' "https://$DOMAIN$P" || echo "000")
    if [ "$CODE" = "200" ]; then echo "OK   $CODE https://$DOMAIN$P" | tee -a "$LOG_FILE"
    else echo "ATENÇÃO $CODE https://$DOMAIN$P (confira o site!)" | tee -a "$LOG_FILE"; fi
  done
fi

echo "===== DEPLOY COMPLETE (local): $SITEID at $(date) =====" | tee -a "$LOG_FILE"
