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

# Proteção: site que já teve renderizador e agora não tem (pm2 delete, VPS refeita...) NÃO pode cair em silêncio no
# build estático (o sitemap-blog.xml sumiria e o blog voltaria a ser pré-renderizado inteiro). Para forçar: FORCE_STATIC=1.
REGISTRO="$HOME/.render-sites" # sites que já tiveram renderizador (preenchido sozinho abaixo; só existe na VPS)
if ! pm2 describe "render-$SITEID" >/dev/null 2>&1 && grep -qx "$SITEID" "$REGISTRO" 2>/dev/null && [ "${FORCE_STATIC:-}" != "1" ]; then
  {
    echo ""
    echo "############################################################"
    echo "#  ABORTADO: render-$SITEID NÃO está no PM2                 "
    echo "#  Este site já usava o blog sob demanda. Um build estático "
    echo "#  tiraria o sitemap-blog.xml do ar.                        "
    echo "#                                                           "
    echo "#  Religue:  ./help.sh → opção 4 (Ligar render-<site>)      "
    echo "#  Ou, se for de propósito: FORCE_STATIC=1 $0 $SITEID       "
    echo "############################################################"
  } 2>&1 | tee -a "$LOG_FILE"
  exit 1
fi

# Configuração editada no painel: gera o site-config.ts só para este build e devolve o do Git no fim (a VPS fica limpa).
node scripts/site-config.mjs aplicar "$SITEID" 2>&1 | tee -a "$LOG_FILE"
trap 'git checkout -q -- "multi-sites/sites/$SITEID/site-config.ts" 2>/dev/null || true' EXIT

echo "Downloading images..." | tee -a "$LOG_FILE"
npm run "download-images:$SITEID" 2>&1 | tee -a "$LOG_FILE"

echo "Generating responsive images..." | tee -a "$LOG_FILE"
node generate-responsive-images.js "$SITEID" 2>&1 | tee -a "$LOG_FILE"

# Ativar o blog sob demanda num site que ainda não tem renderizador, num comando só:
#   ATIVAR_RENDER=1 ./publish-from-vps-v2.sh <site>      (pelo Mac: ATIVAR_RENDER=1 pub <site> não repassa; use o menu da VPS ou ssh)
# Faz o build RENDER_MODE, liga o render-<site> no PM2 e segue o deploy normal (que grava o PM2 no fim).
JA_BUILDADO=0
if [ "${ATIVAR_RENDER:-}" = "1" ] && ! pm2 describe "render-$SITEID" >/dev/null 2>&1; then
  PORTA_ATIVAR=$(node -e "import('./core/render-config.mjs').then(m=>console.log(m.PORTAS[process.argv[1]]||''))" "$SITEID")
  if [ -z "$PORTA_ATIVAR" ]; then
    echo "ERRO: $SITEID não tem porta em core/render-config.mjs (e ecosystem.render.config.cjs). Adicione lá antes de ativar." | tee -a "$LOG_FILE"; exit 1
  fi
  if ! grep -q "blogArticles: true" "multi-sites/sites/$SITEID/site-config.ts"; then
    echo "ERRO: $SITEID não tem features.blogArticles: true no site-config.ts; sem isso não há artigos para renderizar." | tee -a "$LOG_FILE"; exit 1
  fi
  if [ "$SITEID" = "emprego" ]; then
    echo "ERRO: emprego tem rebuild semanal estático próprio (scripts/emprego-daily-rebuild.sh) que apagaria o server/ e o sitemap-blog.xml. Adapte esse script antes de ativar." | tee -a "$LOG_FILE"; exit 1
  fi
  DISP=$(free -m | awk '/^Mem:/{print $7}')
  if [ -n "$DISP" ] && [ "$DISP" -lt 300 ]; then
    echo "ERRO: só ${DISP} MB de memória disponível; cada renderizador usa ~100-150 MB (teto 400). Libere memória antes." | tee -a "$LOG_FILE"; exit 1
  fi
  echo "Ativando blog sob demanda em $SITEID (build RENDER_MODE + pm2 start)..." | tee -a "$LOG_FILE"
  RENDER_MODE=1 npm run "build:$SITEID" 2>&1 | tee -a "$LOG_FILE"
  pm2 start ecosystem.render.config.cjs --only "render-$SITEID" 2>&1 | tee -a "$LOG_FILE"
  JA_BUILDADO=1
fi

if pm2 describe "render-$SITEID" >/dev/null 2>&1; then
  # Site com renderizador (ver ecosystem.render.config.cjs): artigos, /blog/ e llms.txt são renderizados sob demanda.
  # Ordem importa: renderizar para dentro do client/ ANTES do deploy (o rsync usa --delete).
  if [ "$JA_BUILDADO" != "1" ]; then
    echo "Building site (RENDER_MODE)..." | tee -a "$LOG_FILE"
    RENDER_MODE=1 npm run "build:$SITEID" 2>&1 | tee -a "$LOG_FILE"
  fi

  grep -qx "$SITEID" "$REGISTRO" 2>/dev/null || echo "$SITEID" >> "$REGISTRO"

  echo "Restarting renderer..." | tee -a "$LOG_FILE"
  pm2 restart "render-$SITEID" 2>&1 | tee -a "$LOG_FILE"

  # Proteção: o renderizador precisa responder antes de seguir (render-pages e publicar-artigo dependem dele).
  PORTA=$(node -e "import('./core/render-config.mjs').then(m=>console.log(m.PORTAS[process.argv[1]]||''))" "$SITEID")
  OK=0
  for i in $(seq 1 30); do
    CODE=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORTA/blog/" || true)
    if [ "$CODE" = "200" ]; then OK=1; break; fi
    sleep 1
  done
  if [ "$OK" != "1" ]; then
    echo "ERRO: render-$SITEID não respondeu 200 em 127.0.0.1:$PORTA/blog/ (último código: $CODE). Veja: pm2 logs render-$SITEID" | tee -a "$LOG_FILE"
    exit 1
  fi
  echo "Renderer OK (porta $PORTA)." | tee -a "$LOG_FILE"
  # Grava a lista do PM2 só agora que o renderizador está comprovadamente saudável: o reboot da VPS restaura este estado.
  pm2 save 2>&1 | tee -a "$LOG_FILE"

  echo "Rendering blog pages into dist..." | tee -a "$LOG_FILE"
  node scripts/render-pages.mjs "$SITEID" --todas --destino "dist/$SITEID/client" 2>&1 | tee -a "$LOG_FILE"
else
  echo "Building site..." | tee -a "$LOG_FILE"
  npm run "build:$SITEID" 2>&1 | tee -a "$LOG_FILE"
fi

# Rede de segurança: cópia do site no ar ANTES do rsync --delete (hard links: quase não ocupa espaço extra).
# Guarda as 3 últimas em ~/backups-deploy/<site>/. Voltar atrás: ./rollback-site.sh <site>
if [ -d "/var/www/$SITEID" ]; then
  BK_DIR="$HOME/backups-deploy/$SITEID"
  mkdir -p "$BK_DIR"
  ANTERIOR=$(ls -1d "$BK_DIR"/*/ 2>/dev/null | tail -1 || true)
  NOVO="$BK_DIR/$TIMESTAMP"
  if rsync -a ${ANTERIOR:+--link-dest="$ANTERIOR"} "/var/www/$SITEID/" "$NOVO/" 2>&1 | tee -a "$LOG_FILE"; then
    echo "Backup salvo em $NOVO" | tee -a "$LOG_FILE"
    ls -1d "$BK_DIR"/*/ | head -n -3 | xargs -r rm -rf
  else
    echo "AVISO: não consegui salvar o backup (seguindo sem ele)." | tee -a "$LOG_FILE"
  fi
fi

echo "Deploying site..." | tee -a "$LOG_FILE"
node deploy-site.js "$SITEID" 2>&1 | tee -a "$LOG_FILE"

echo "Syncing site images..." | tee -a "$LOG_FILE"
sudo ./sync-site-images.sh "$SITEID" 2>&1 | tee -a "$LOG_FILE"

# Proteção pós-deploy: em modo renderizador o sitemap do blog e o índice do blog têm de estar no ar.
if pm2 describe "render-$SITEID" >/dev/null 2>&1; then
  FALTA=""
  for f in sitemap-blog.xml blog/index.html; do [ -s "/var/www/$SITEID/$f" ] || FALTA="$FALTA $f"; done
  if [ -n "$FALTA" ]; then
    echo "ATENÇÃO: faltando em /var/www/$SITEID:$FALTA (o deploy terminou, mas o blog não está completo)" | tee -a "$LOG_FILE"
    exit 1
  fi
  echo "Verificação pós-deploy OK (sitemap-blog.xml e blog/index.html presentes)." | tee -a "$LOG_FILE"
fi

echo "===== DEPLOY COMPLETE: $SITEID at $(date) =====" | tee -a "$LOG_FILE"
