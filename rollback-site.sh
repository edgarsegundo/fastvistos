#!/bin/bash
# Volta o site no ar para um backup feito antes de um deploy (ver publish-from-vps-v2.sh).
# Uso: ./rollback-site.sh <site> [carimbo]   (sem carimbo: o mais recente; lista os disponíveis se o carimbo não existir)
# Atenção: volta TUDO ao estado do backup, inclusive artigos publicados depois dele (rode o pubart de novo se precisar).
set -euo pipefail
SITEID="${1:-}"; ESCOLHA="${2:-}"
[ -n "$SITEID" ] || { echo "Uso: $0 <site> [carimbo]"; exit 1; }
BK_DIR="$HOME/backups-deploy/$SITEID"
[ -d "$BK_DIR" ] || { echo "Sem backups para $SITEID em $BK_DIR"; exit 1; }
if [ -z "$ESCOLHA" ]; then ESCOLHA=$(ls -1 "$BK_DIR" | tail -1); fi
ORIGEM="$BK_DIR/$ESCOLHA"
if [ ! -d "$ORIGEM" ]; then echo "Backup '$ESCOLHA' não existe. Disponíveis:"; ls -1 "$BK_DIR"; exit 1; fi
echo "Voltando /var/www/$SITEID para o backup $ESCOLHA ..."
sudo rsync -a --delete --exclude=/webpage_sections/ --chmod=Dg+ws,Fg+w "$ORIGEM/" "/var/www/$SITEID/"
echo "Pronto. Confira o site no ar."
