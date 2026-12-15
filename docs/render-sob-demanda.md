# Blog renderizado sob demanda (RENDER_MODE)

Publicar/editar um artigo não deve exigir `astro build` do site inteiro. Com `RENDER_MODE=1` o build gera
`dist/<site>/client` (site estático, sem as páginas de blog) e `dist/<site>/server` (Astro em modo servidor, `@astrojs/node`).
O servidor renderiza **uma página** em ~0,2 s; `scripts/render-pages.mjs` pede cada página e grava o HTML (atômico) no site publicado.
O nginx continua servindo só arquivos estáticos. Só sites com `features.blogArticles: true` e porta em `core/render-config.mjs`.

## Regras que não podem quebrar
1. `client/` e `server/` são do **mesmo build** (os hashes de `/_astro/*` mudam entre builds). Nunca misture.
2. O servidor escuta só em `127.0.0.1` (portas em `core/render-config.mjs` e `ecosystem.render.config.cjs`, mantenha as duas iguais).
3. **Renderize para dentro de `dist/<site>/client` antes do deploy**: o `rsync --delete` do `deploy-site.js` apagaria o blog do ar.
   O `deploy-site.js` recusa publicar um build `RENDER_MODE` sem `client/blog/index.html`.
4. Páginas de blog sob demanda: `sync-blog.js` troca `export const prerender` para `false` em `RENDER_MODE` (o Astro só aceita literal).

## Local
```bash
RENDER_MODE=1 npm run build:fastvistos                      # túnel do banco aberto (ssh -N fv-db)
HOST=127.0.0.1 PORT=4100 node --env-file=.env dist/fastvistos/server/entry.mjs &
node scripts/render-pages.mjs fastvistos --todas --destino /tmp/teste-render
node scripts/comparar-build.mjs <build-estatico> /tmp/teste-render        # HTML e JSON-LD (--so-ld)
```

## VPS (uma vez, por site)
```bash
cd /home/edgar/Repos/fastvistos && git pull && npm ci
RENDER_MODE=1 npm run build:<site>
pm2 start ecosystem.render.config.cjs --only render-<site> && pm2 save
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:<porta>/blog/       # 200
```
A partir daí `publish-from-vps-v2.sh <site>` detecta `pm2 describe render-<site>` e usa o fluxo novo
(build `RENDER_MODE` → `pm2 restart` → `render-pages --destino dist/<site>/client` → deploy).
Memória: ~100–150 MB por renderizador (`free -m` antes). Para voltar ao fluxo antigo: `pm2 delete render-<site>`.

## Publicar um artigo sem rebuild (Parte 4)
- `node scripts/publicar-artigo.mjs <site> <slug> [--destino <pasta>] [--sem-imagens]`: baixa/redimensiona só a imagem do artigo,
  copia para `/var/www/<site>/assets/images/blog/` (só adiciona), renderiza o artigo, `/blog/`, `llms.txt` e os relacionados
  (nos dois sentidos) e regrava `sitemap-blog.xml`. Se o artigo foi removido/despublicado, apaga `blog/<slug>/` e re-renderiza as listas.
- `node scripts/publicar-vencidos.mjs <site>`: publica agendados cuja data chegou e que ainda não têm página.
- msitesapp: `POST /render-article` `{site_id, slug}` e `POST /render-due` `{site_id}` (header `x-api-key`). Respondem 409 se já há
  publicação do mesmo site em andamento. Para testar fora da VPS: `FASTVISTOS_DIR=$PWD RENDER_DESTINO=<pasta temporária>`.
- Pré-requisito: renderizador no ar (`pm2 start ecosystem.render.config.cjs --only render-<site>`) e o último build completo feito em RENDER_MODE.
- Limites: a seção "Mais lidos" e o carrossel de páginas antigas só atualizam no próximo build completo; imagens em subpasta usam o original.
- Medido localmente (fastvistos): artigo novo ≈ 6 s (a maior parte é baixar a imagem), 3 páginas renderizadas em 1,8 s.

## Outros sites e limpeza (Parte 5)
- Paridade medida (build estático × `render-pages --todas`, HTML idêntico): fastvistos 352/352, emprego 192/192, centraldevistos 106/106, ea 2/2.
  Para ativar um site na VPS basta o `pm2 start ecosystem.render.config.cjs --only render-<site>` (portas em `core/render-config.mjs`); sem o processo no PM2 o `publish-from-vps-v2.sh` continua no build estático.
- revistadoturismo (8 artigos) ganhou `blogArticles: true` e continua estático (sem renderizador). Sites-isca promovidos (`promover.mjs`) nascem com a flag.
- Removidos: `generate-blog-content.js`, `content-config-template.ts`, `content/config.ts` dos sites, scripts `generate-blog*` e os passos de `.md` dos `publish-*.sh`.
- `sitemap-blog.xml` usa como base o `sitemap-index.xml` já publicado (mesma URL do Astro). O `ea` ainda tem domínio de teste no site-config (fastvistos.com.br).
