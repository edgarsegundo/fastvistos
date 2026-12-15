#!/bin/bash
# Publica UM artigo na VPS sem rebuild (imagem, páginas afetadas e sitemap-blog.xml).
# Não envia código: usa o que já está na VPS. Para mudança de código/layout use ./publish-from-local.sh <site>.

set -euo pipefail

SITEID="${1:-}"
SLUG="${2:-}"

if [ -z "$SITEID" ] || [ -z "$SLUG" ]; then
  echo "Usage: $0 <siteid> <slug>"
  exit 1
fi

VPS="edgar@72.60.57.150"
REPO="/home/edgar/Repos/fastvistos"
NODE="export PATH=\$PATH:/home/edgar/.nvm/versions/node/v22.0.0/bin"

ssh "$VPS" "$NODE && cd $REPO && node scripts/publicar-artigo.mjs $SITEID '$SLUG'"
