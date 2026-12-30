#!/bin/sh
# Ordem fixa da fábrica. Uso:
#   ./fabricar.sh planta NNN-nome URL_ORIGINAL   (1: antes de criar)
#   ./fabricar.sh erros  NNN-nome [pasta]        (3: trava se houver erro)
#   ./fabricar.sh gosto  NNN-nome                (4: só depois de erros limpos; não altera nada)
#   ./fabricar.sh revisar NNN-nome | isca:SLUG   (6: junta os achados e abre a tela de revisão)
#   ./fabricar.sh final  NNN-nome                (7: aplica o aceito e confere de novo)
#   ./fabricar.sh limites NNN-nome               (8: textos no limite não podem quebrar)
#   ./fabricar.sh editor NNN-nome [cliente]      (9: abre o site com o editor do cliente)
#   ./fabricar.sh cliente NNN-nome [cliente]     (10: gera o site com o que o cliente enviou)
# Repaginar em HTML, fluxo antigo (pasta clientes/slug); nas iscas, use a skill /novo-site:
#   ./fabricar.sh capturar clientes/slug URL     (lê o site antigo)
#   ./fabricar.sh cores    clientes/slug         (paleta adaptada; confere erros nas duas)
#   ./fabricar.sh comparar clientes/slug         (tela: antigo, modelo, cores do modelo, adaptadas)
cd "$(dirname "$0")" || exit 1
FASE="$1"; M="$2"; export DO_NOT_TRACK=1
SKILLS="$(pwd)/../.claude/skills"   # as skills ficam na raiz do repositório
[ "$FASE" = capturar ] && mkdir -p "$M"
# isca:<slug> = revisar a prévia de uma empresa (pasta de trabalho em revisoes/<slug>)
case "$M" in isca:*) ALVO="$M"; M="revisoes/${M#isca:}"; mkdir -p "$M"
  case "$FASE" in revisar|final) ;; *) echo "isca: só em revisar e final"; exit 1 ;; esac ;;
  *) ALVO="$M" ;;
esac
[ -d "$M" ] || { echo "modelo não encontrado: $M"; exit 1; }
servir() { python3 -m http.server 4340 --bind 127.0.0.1 --directory "$M/$1" >/dev/null 2>&1 & PID=$!; trap 'kill $PID 2>/dev/null' EXIT; sleep 1; URL=http://127.0.0.1:4340/index.html; }
erros() {
  servir "$1"
  ROTULO=$(echo "$M-$1" | tr / -)
  ./inspecao/inspecionar.sh "$URL" "$ROTULO" >/dev/null
  R=$(ls -d inspecao/historico/*"$ROTULO" | tail -1); cat "$R/regras-e-axe.txt"
  grep -q '^## 375px' "$R/regras-e-axe.txt" || { echo "PAROU: a inspeção não rodou ($R)"; return 1; }
  if grep -qE '^(R[0-9]|axe )' "$R/regras-e-axe.txt"; then echo "PAROU: há erros. Corrigir e rodar de novo."; return 1; fi
  echo "Sem erros pelas nossas regras e axe. Outros relatórios (avisos a conferir) em $R"
}
case "$FASE" in
  planta) mkdir -p "$M/referencia"; node inspecao/planta.mjs "$3" | tee "$M/referencia/planta.txt" ;;
  erros) erros "${3:-site}" ;;
  gosto) erros site || exit 1
    "$SKILLS/impeccable/scripts/impeccable" detect "$URL" > "$M/referencia/gosto-impeccable.txt" 2>&1
    (cd "$M/site" && node "$SKILLS/design-taste-frontend/scripts/look.mjs" index.html --kind site --full) > "$M/referencia/gosto-taste.txt" 2>&1
    echo "Avisos de gosto em $M/referencia/gosto-*.txt. Virar propostas em $M/propostas.json." ;;
  revisar) node revisao/consolidar.mjs "$ALVO" || exit 1; exec python3 revisao/servidor.py "$M" ;;
  comparar) exec python3 revisao/servidor.py "$M" ;;
  capturar) node inspecao/conteudo.mjs "$3" "$M" ;;
  cores) node editor/cores.mjs "$M" || exit 1
    echo "== cores do modelo"; erros site; A=$?; kill $PID 2>/dev/null; wait $PID 2>/dev/null
    echo "== cores adaptadas"; erros adaptada; B=$?; [ $A = 0 ] && [ $B = 0 ] ;;
  final) node revisao/aplicar.mjs "$M" || exit 1; if [ -d "$M/site" ]; then erros final; A=$?; echo "Para reconferir o final com todas as ferramentas: ./fabricar.sh revisar $ALVO"; exit $A; fi ;;
  limites) node editor/testar.mjs "$M" ;;
  editor) C="${3:-demo}"
    [ -f "$M/previa/$C/index.html" ] || node editor/preparar.mjs "$M" "$C" || exit 1
    echo "Abra http://127.0.0.1:3912/$C/"
    SERVIR=1 SITE_DIR="$M/previa" ENVIOS_DIR="$M/envios" exec node editor/servidor.mjs ;;
  cliente) node editor/aplicar.mjs "$M" "${3:-demo}" ;;
  *) sed -n 2,15p "$0"; exit 1 ;;
esac
