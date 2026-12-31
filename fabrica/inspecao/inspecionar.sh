#!/bin/sh
# Uso: ./inspecionar.sh URL rotulo   -> um relatório por ferramenta em historico/
cd "$(dirname "$0")" || exit 1
URL="$1"; OUT="historico/$(date +%Y-%m-%d-%H%M)-$2"; mkdir -p "$OUT"
node regras.mjs "$URL" > "$OUT/regras-e-axe.txt" 2>&1
(cd vendor && npx --no-install uilint "$URL") > "$OUT/uilint.txt" 2>&1
"$(node node-novo.mjs)" vendor/vlint/dist/cli.js look "$URL" --at phone,desktop > "$OUT/vlint.txt" 2>&1
uv run --project vendor/layout-inspector --no-sync layout-inspector check "$URL" --viewport 375x812,1280x900 > "$OUT/layout-inspector.txt" 2>&1
echo "$OUT"
(cd vendor && DO_NOT_TRACK=1 npx --no-install impeccable detect "$URL") > "$OUT/impeccable.txt" 2>&1
