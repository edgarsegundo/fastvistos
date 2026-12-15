#!/bin/bash
# Menu único do projeto. Detecta onde está rodando:
#   - no seu Mac  → menu LOCAL  (publicar, dev, conferir produção)
#   - na VPS      → menu VPS    (deploy, renderizador, msitesapp, banco)
# Cada opção mostra o comando real antes de rodar, para você ir aprendendo.
# Atalho antigo preservado: ./help.sh dbshell

cd "$(dirname "$0")" || exit 1

# ---------- cores ----------
B=$'\033[1m'; D=$'\033[2m'; R=$'\033[0m'
G=$'\033[32m'; Y=$'\033[33m'; C=$'\033[36m'; M=$'\033[35m'; E=$'\033[31m'

VPS="edgar@72.60.57.150"
REPO="/home/edgar/Repos/fastvistos"
NODE_PATH_CMD="export PATH=\$PATH:/home/edgar/.nvm/versions/node/v22.0.0/bin"

# ---------- dbshell (atalho antigo) ----------
db_shell() {
  export $(grep '^DB_USER=' .env | xargs)
  export $(grep '^DB_PASSWORD=' .env | xargs)
  export $(grep '^DB_NAME=' .env | xargs)
  DB_USER=$(echo "$DB_USER" | tr -d '"')
  DB_PASSWORD=$(echo "$DB_PASSWORD" | tr -d '"')
  DB_NAME=$(echo "$DB_NAME" | tr -d '"')
  docker exec -it mysql bash -c "mysql -u$DB_USER -p$DB_PASSWORD $DB_NAME"
}
if [ "$1" = "dbshell" ]; then db_shell; exit $?; fi

# ---------- helpers ----------
is_vps() { [ "$(hostname)" = "srv978843" ] || [ -d /var/www/fastvistos ]; }

# Mostra o comando (esmaecido) e executa.
run() { echo "${D}▶ $*${R}"; "$@"; }
# Igual, mas para comandos remotos (string única).
run_vps() { echo "${D}▶ ssh $VPS \"$1\"${R}"; ssh "$VPS" "$NODE_PATH_CMD && cd $REPO && $1"; }

confirm() { read -r -p "${Y}$1 (s/N): ${R}" a; [ "$a" = "s" ] || [ "$a" = "S" ]; }

SITE=""
pick_site() {
  local sites=() i=1 n
  for d in multi-sites/sites/*/; do sites+=("$(basename "$d")"); done
  echo "${B}Qual site?${R}"
  for s in "${sites[@]}"; do printf "  ${C}%2d${R}) %s\n" "$i" "$s"; i=$((i+1)); done
  read -r -p "Número (ou nome): " n
  if [[ "$n" =~ ^[0-9]+$ ]] && [ "$n" -ge 1 ] && [ "$n" -le "${#sites[@]}" ]; then
    SITE="${sites[$((n-1))]}"
  elif [ -d "multi-sites/sites/$n" ]; then
    SITE="$n"
  else
    echo "${E}Site inválido.${R}"; SITE=""; return 1
  fi
}

site_domain() { sed -n "s/.*domain: *['\"]\([^'\"]*\)['\"].*/\1/p" "multi-sites/sites/$1/site-config.ts" | head -1; }

# Lista processos do PM2 com cor: online = verde, qualquer outro estado = vermelho. Lê o JSON de stdin.
pm2_colorido() {
  node -e '
    let d=""; process.stdin.on("data",c=>d+=c).on("end",()=>{
      const l=JSON.parse(d); let ruim=0;
      for(const p of l){ const ok=p.pm2_env.status==="online"; if(!ok) ruim++;
        const mb=Math.round((p.monit.memory||0)/1048576);
        console.log("  "+(ok?"\x1b[32m● online \x1b[0m":"\x1b[31m✖ "+p.pm2_env.status+"\x1b[0m")+"  "+p.name.padEnd(22)+" "+String(mb).padStart(4)+" MB  reinícios: "+p.pm2_env.restart_time); }
      const f=l.map(p=>p.name).filter(n=>n.startsWith("render-"));
      console.log(f.length? "\n  Renderizadores: "+f.join(", ") : "\n  \x1b[33m⚠ Nenhum render-<site> no PM2 (blog sob demanda desligado).\x1b[0m");
      if(ruim) console.log("  \x1b[31m⚠ "+ruim+" processo(s) fora do ar.\x1b[0m");
    });'
}

pause() { echo; read -r -p "${D}Enter para voltar ao menu…${R}" _; }

# Uma linha de saúde da VPS: renderizadores, PM2 no boot e idade do último backup.
health_line() {
  local out="" st nomes n ts ep agora h
  # renderizadores (do PM2)
  nomes=$(pm2 jlist 2>/dev/null | node -e '
    let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{
      const l=JSON.parse(d).filter(p=>p.name.startsWith("render-"));
      console.log(l.map(p=>(p.pm2_env.status==="online"?"OK:":"FALHA:")+p.name+(p.pm2_env.status==="online"?"":"("+p.pm2_env.status+")")).join(" "));
    }catch(e){console.log("")}})')
  if [ -z "$nomes" ]; then out="${Y}⚠ sem renderizador no PM2${R}"
  else for n in $nomes; do
         case $n in OK:*) out="$out${G}✔ ${n#OK:} online${R}  " ;; FALHA:*) out="$out${E}✖ ${n#FALHA:}${R}  " ;; esac
       done; fi
  # PM2 no boot
  if systemctl is-enabled "pm2-$USER" >/dev/null 2>&1; then out="$out${G}✔ PM2 no boot${R}  "; else out="$out${E}✖ PM2 NÃO volta após reboot${R}  "; fi
  # último backup (carimbo no nome da pasta: AAAAMMDD_HHMMSS, hora do servidor)
  ts=$(ls -1d "$HOME"/backups-deploy/*/*/ 2>/dev/null | xargs -n1 basename 2>/dev/null | sort | tail -1)
  if [ -n "$ts" ]; then
    ep=$(date -d "${ts:0:4}-${ts:4:2}-${ts:6:2} ${ts:9:2}:${ts:11:2}:${ts:13:2}" +%s 2>/dev/null)
    if [ -n "$ep" ]; then agora=$(date +%s); h=$(( (agora - ep) / 3600 ))
      if [ "$h" -lt 1 ]; then out="$out${G}✔ último backup: há $(( (agora - ep) / 60 )) min${R}"; else out="$out${G}✔ último backup: há ${h}h${R}"; fi
    fi
  else out="$out${Y}⚠ sem backup ainda${R}"; fi
  echo "  $out"
}

banner() {
  clear
  echo "${M}${B}"
  echo "  ╭──────────────────────────────────────────────╮"
  echo "  │   ⚡ fastvistos · central de comandos        │"
  echo "  ╰──────────────────────────────────────────────╯${R}"
  if is_vps; then echo "  ${Y}📍 você está na VPS${R}  ${D}branch: $(git rev-parse --abbrev-ref HEAD 2>/dev/null)${R}"; health_line
  else echo "  ${G}📍 você está no seu Mac${R}  ${D}branch: $(git rev-parse --abbrev-ref HEAD 2>/dev/null)${R}"; fi
  echo
}

item() { printf "  ${C}${B}%2s${R}  ${B}%s${R}\n      ${D}%s${R}\n" "$1" "$2" "$3"; }
section() { echo; echo "  ${M}${B}$1${R}"; }

# =====================================================================
#                           MENU LOCAL (Mac)
# =====================================================================
menu_local() {
  while true; do
    banner
    section "📤 PUBLICAR"
    item 1 "Publicar o site inteiro            (alias: pub)" "Mudou código, layout ou CSS. Faz push + deploy completo na VPS. Demora alguns minutos."
    item 2 "Publicar UM artigo                 (alias: pubart)" "Só mudou conteúdo no banco. Renderiza só esse artigo (segundos, sem rebuild)."
    item 3 "Publicar artigos agendados vencidos" "Publica o que estava agendado e já passou da hora."
    section "🛠  DESENVOLVER"
    item 4 "Abrir o site local (dev)" "USE NO DIA A DIA: mexer em layout, CSS ou componente e ver na hora. Só local, não toca na produção."
    item 5 "Dev com imagens novas             (alias: pubpre)" "USE QUANDO criou/editou artigo com imagem nova. ⚠ também ENVIA as imagens para a VPS (escreve em produção)."
    item 6 "Túnel do banco: ver estado / religar" "O VS Code já abre ao entrar no projeto; use se cair (Broken pipe). Religa em segundo plano."
    item 7 "Checar formatação (Prettier)" "Roda npm run format:check."
    section "🔎 CONFERIR PRODUÇÃO"
    item 8 "Testar site no ar" "Status HTTP da home, /blog/, sitemap-index e sitemap-blog."
    item 9 "Ver processos da VPS (pm2)" "Renderizadores, msitesapp etc. online ou caído."
    item 10 "Ver o último log de deploy" "Últimas linhas do ~/deploy_logs mais recente na VPS."
    echo
    echo "  ${D}h) cola de quando usar pub × pubart     q) sair${R}"
    echo
    read -r -p "${B}Escolha: ${R}" opt
    case $opt in
      1) pick_site && {
           echo "${D}Vai fazer: push → espelhar origin/main na VPS (reset --hard) → publish-from-vps-v2.sh${R}"
           confirm "Publicar $SITE em produção?" && run ./publish-from-local.sh "$SITE"; }; pause ;;
      2) pick_site && { read -r -p "Slug do artigo: " slug
           [ -n "$slug" ] && run ./publish-article-from-local.sh "$SITE" "$slug"; }; pause ;;
      3) pick_site && run_vps "node scripts/publicar-vencidos.mjs $SITE"; pause ;;
      4) pick_site && run npm run "dev:$SITE" ;;
      5) pick_site && run ./publish-pre.sh "$SITE" ;;
      6) if lsof -iTCP:3307 -sTCP:LISTEN >/dev/null 2>&1; then echo "${G}✔ Túnel ativo na 3307.${R}"
         else echo "${Y}Túnel caído. Religando em segundo plano…${R}"; run ssh -f -N fv-db \
              && sleep 1 && lsof -iTCP:3307 -sTCP:LISTEN >/dev/null 2>&1 && echo "${G}✔ Túnel ativo na 3307.${R}" \
              || echo "${E}Não subiu. Teste: ssh -N fv-db (veja o erro).${R}"; fi; pause ;;
      7) run npm run format:check; pause ;;
      8) pick_site && { d=$(site_domain "$SITE")
           for p in "/" "/blog/" "/sitemap-index.xml" "/sitemap-blog.xml"; do
             code=$(curl -s -o /dev/null -w '%{http_code}' "https://$d$p")
             [ "$code" = "200" ] && c=$G || c=$E
             printf "  ${c}%s${R}  https://%s%s\n" "$code" "$d" "$p"
           done
           echo "${D}(sitemap-blog.xml só existe em sites com renderizador; 404 nos outros é normal)${R}"; }; pause ;;
      9) echo "${D}▶ ssh $VPS pm2 jlist${R}"; echo; ssh "$VPS" "$NODE_PATH_CMD && pm2 jlist" | pm2_colorido; pause ;;
      10) echo "${D}▶ ssh $VPS (tail do log mais recente)${R}"
          ssh "$VPS" 'tail -n 40 "$(ls -t ~/deploy_logs/deploy_* | head -1)"'; pause ;;
      h|H) cola_local; pause ;;
      q|Q) echo "Até mais! 👋"; exit 0 ;;
      *) echo "${E}Opção inválida.${R}"; sleep 1 ;;
    esac
  done
}

cola_local() {
  echo
  echo "  ${B}Ver o site na minha máquina (dev):${R}"
  echo "   ${G}4${R}  → só quero VER uma mudança de layout/código. Rápido, seguro, só local."
  echo "   ${G}5${R}  → acabei de criar/editar ${B}artigo com imagem nova${R} e quero ver com as imagens."
  echo "       Faz: gera imagens → baixa → ${Y}envia imagens para a VPS${R} → sobe o dev com auto-sync."
  echo "       ${D}Não é só local: o passo da VPS escreve em produção. Hoje o pub/pubart já fazem isso${R}"
  echo "       ${D}na VPS, então o 5 só vale para VER localmente antes de publicar.${R}"
  echo
  echo "  ${B}Qual usar?${R}"
  echo "   ${G}pubart${R}  → escrevi/editei um ${B}artigo${R} (está no banco). Não mexe em código."
  echo "   ${G}pub${R}     → mudei ${B}código, layout, CSS${R} ou componente. Precisa commitar antes."
  echo
  echo "  ${B}Antes do pub:${R} commitou? O pub só leva o que está na ${B}main${R} (origin/main)."
  echo "  ${B}Nunca${R} edite arquivo direto na VPS: o próximo pub apaga."
  echo
  echo "  ${D}Como virar alias no ~/.zshrc:  alias h='./help.sh'  (e use só 'h')${R}"
}

# =====================================================================
#                              MENU VPS
# =====================================================================
menu_vps() {
  while true; do
    banner
    section "🚀 DEPLOY"
    item 1 "Deploy completo de um site" "Download de imagens → build → render → deploy → sync. Escolhe RENDER_MODE sozinho."
    item 2 "Publicar UM artigo" "node scripts/publicar-artigo.mjs <site> <slug>. Sem rebuild."
    item 3 "Publicar agendados vencidos" "node scripts/publicar-vencidos.mjs <site>."
    section "🧩 RENDERIZADOR (blog sob demanda)"
    item 4 "Ligar render-<site> (1ª vez)" "Faz o build RENDER_MODE (se faltar o entry.mjs) e o pm2 start + save."
    item 16 "ATIVAR blog sob demanda num site novo" "Um comando só: build RENDER_MODE + liga o render-<site> + deploy + grava o PM2. Só para site que ainda não tem."
    item 5 "Status dos processos (pm2) + memória" "pm2 list e free -m."
    section "🗄  msitesapp & banco"
    item 6 "Publicar msitesapp" "git pull, npm install, build, pm2 restart."
    item 7 "Ver logs do msitesapp" "pm2 logs msitesapp."
    item 8 "Limpar logs do msitesapp" "pm2 flush."
    item 9 "Shell MySQL" "Entra no container mysql com as credenciais do .env."
    item 10 "Corrigir imagens de artigo faltando" "scripts/fix-missing-article-images.js (com opção dry-run)."
    section "🧹 MANUTENÇÃO"
    item 11 "Limpar imagens antigas (ensaio)" "Só lista o que seria apagado em public/ e /var/www."
    item 12 "Limpar imagens antigas (APAGA)" "Só depois de um publish completo e de conferir o site."
    item 15 "Voltar o site ao deploy anterior (rollback)" "Restaura o backup salvo antes do último deploy (guarda os 3 últimos). Lista os disponíveis."
    item 13 "Ver o último log de deploy" "Tail do ~/deploy_logs mais recente."
    item 14 "Git commit and push (auto)" "git add . + commit \"Auto-commit\" + push. Evite na VPS."
    echo
    echo "  ${D}q) sair${R}"
    echo
    read -r -p "${B}Escolha: ${R}" opt
    case $opt in
      1) pick_site && run ./publish-from-vps-v2.sh "$SITE"; pause ;;
      2) pick_site && { read -r -p "Slug do artigo: " slug
           [ -n "$slug" ] && run node scripts/publicar-artigo.mjs "$SITE" "$slug"; }; pause ;;
      3) pick_site && run node scripts/publicar-vencidos.mjs "$SITE"; pause ;;
      4) pick_site && {
           disp=$(free -m | awk '/^Mem:/{print $7}')
           if [ -n "$disp" ] && [ "$disp" -lt 300 ]; then
             echo "${E}⚠ Só ${disp} MB de memória disponível; cada renderizador usa ~100–150 MB (teto 400 MB).${R}"
             confirm "Ligar mesmo assim?" || { pause; continue; }
           fi
           if [ ! -f "dist/$SITE/server/entry.mjs" ]; then
             echo "${Y}Sem dist/$SITE/server/entry.mjs: fazendo o build RENDER_MODE antes (túnel do banco precisa estar aberto).${R}"
             echo "${D}▶ RENDER_MODE=1 npm run build:$SITE${R}"
             RENDER_MODE=1 npm run "build:$SITE" || { echo "${E}Build falhou.${R}"; pause; continue; }
             git checkout -- "multi-sites/sites/$SITE/lib/updatable-editor.js" 2>/dev/null
           fi
           run pm2 start ecosystem.render.config.cjs --only "render-$SITE" && run pm2 save; }; pause ;;
      5) pm2 jlist | pm2_colorido; echo; free -m; echo
         if systemctl is-enabled "pm2-$USER" >/dev/null 2>&1; then echo "  ${G}✔ PM2 volta sozinho depois de reiniciar a VPS.${R}"
         else echo "  ${E}⚠ PM2 NÃO volta sozinho após reboot. Rode: pm2 startup (copie e execute a linha que ele mostrar) e depois pm2 save.${R}"; fi
         pause ;;
      6) echo "Publishing msitesapp..."; git pull; npm install; npm run build:msitesapp
         pm2 restart msitesapp; pm2 save; npx prisma generate; pm2 logs msitesapp ;;
      7) pm2 logs msitesapp ;;
      8) pm2 flush msitesapp; pause ;;
      9) db_shell ;;
      10) read -r -p "site_id (centraldevistos, emprego, fastvistos, flyfred, revistadoturismo, zapsim, zenith): " sid
          read -r -p "Dry run? (s/n): " dry
          if [ "$dry" = "s" ]; then node scripts/fix-missing-article-images.js "$sid" --dry-run
          else node scripts/fix-missing-article-images.js "$sid"; fi; pause ;;
      11) pick_site && run node scripts/limpar-imagens-antigas.mjs "$SITE"; pause ;;
      12) pick_site && confirm "APAGAR imagens antigas de $SITE (public/ e /var/www)?" \
            && run node scripts/limpar-imagens-antigas.mjs "$SITE" --apagar; pause ;;
      16) pick_site && confirm "ATIVAR o blog sob demanda em $SITE (build + pm2 start + deploy completo)?" \
            && ATIVAR_RENDER=1 run ./publish-from-vps-v2.sh "$SITE"; pause ;;
      15) pick_site && { echo "${D}Backups de $SITE:${R}"; ls -1 "$HOME/backups-deploy/$SITE" 2>/dev/null || echo "  (nenhum ainda)"
            read -r -p "Carimbo (Enter = mais recente): " ts
            confirm "VOLTAR $SITE ao backup ${ts:-mais recente}? Artigos publicados depois dele somem até um novo pubart." \
              && run ./rollback-site.sh "$SITE" $ts; }; pause ;;
      13) tail -n 40 "$(ls -t ~/deploy_logs/deploy_* | head -1)"; pause ;;
      14) confirm "Commitar tudo na VPS e dar push?" && { git add .; git commit -m "Auto-commit"; git push; }; pause ;;
      q|Q) echo "Até mais! 👋"; exit 0 ;;
      *) echo "${E}Opção inválida.${R}"; sleep 1 ;;
    esac
  done
}

if is_vps; then menu_vps; else menu_local; fi
