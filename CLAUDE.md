# fastvistos

## Visão geral
Monorepo Astro **multi-site**: um único repo gera vários sites estáticos (um build por `SITE_ID`), com SEO/JSON-LD como prioridade. Sites em `multi-sites/sites/`: fastvistos, centraldevistos, revistadoturismo, zenith, zapsim, flyfred, criacurriculo, emprego, contratar, ea, site-isca (especial, ver seção Site-isca).

## Stack
- Node 22 (`.nvmrc`), Astro 5 + MDX (`@astrojs/node` 9.4.4 fixo: a 9.5 sobe o Astro para 5.18), Tailwind 4 (via `@tailwindcss/vite`), Prettier (+ plugin astro).
- Prisma + better-sqlite3, Express (`app/`, `multi-sites/core/msitesapp/`), OpenAI e Pexels para conteúdo/imagens.
- Deploy em VPS (nginx + rsync + PM2). Dados dinâmicos de emprego/blog vêm de um backend Django (ver `fetch-emprego-seo.js`, `sync-blog.js`).

## Comandos
Troque `<site>` pelo ID da pasta em `multi-sites/sites/`.
- `npm run dev:<site>` / `npm run dev:watch:<site>` (com auto-sync do blog)
- `npm run build:<site>` → saída em `dist/<site>/`; `npm run preview:<site>`
- `npm run download-images:<site>`; `node generate-responsive-images.js <site> [--arquivo x.jpg]` (blog: só WebP em 320/640/1280, sem ampliar, nome `<base>-<largura>.webp`; helpers `blogImageUrl`/`blogImageSrcset` em `multi-sites/core/lib/utils.ts`); `node scripts/limpar-imagens-antigas.mjs <site> [--apagar]` remove o formato antigo (`-<n>-<1|2>x.*`)
- `node create-site.js` cria um site novo (depois adicione os scripts dev/build/preview ao package.json no mesmo padrão)
- `npm run format:check` / `npm run format`
- Publicar: `./publish-from-local.sh <site>` (alias `pub`): push, espelha o `origin/main` na VPS (`reset --hard` + `clean -fd`, registra o `git status` no log) e roda `publish-from-vps-v2.sh`, que decide RENDER_MODE × estático. Um artigo só (conteúdo, sem código): `./publish-article-from-local.sh <site> <slug>` (alias `pubart`) ou, na VPS, `node scripts/publicar-artigo.mjs <site> <slug>`. `node deploy-site.js <site>` só faz rsync do `dist/<site>/client` (ou do `dist/<site>` em build estático). Logs em `~/deploy_logs/`.
- Banco remoto: abra o túnel `ssh -N fv-db` (porta 3307) antes de trabalhar; `.vscode/tasks.json` faz isso ao abrir o projeto; no terminal (Ghostty), `scripts/tunel-db.zsh`, carregado pelo `~/.zshrc`, faz ao entrar na pasta.

## Arquitetura
- `astro.config.mjs`: `SITE_ID` (padrão `fastvistos`) define `srcDir=multi-sites/sites/<id>`, `publicDir=public/<id>`, `outDir=dist/<id>`. Sem `SITE_ID`, você builda o site errado.
- `multi-sites/sites/<id>/`: `pages/`, `components/`, `layouts/`, `site-config.ts` (domínio, nome; lido pelo astro.config).
- `multi-sites/core/`: componentes/layouts/libs compartilhados (SEO, OpenGraph, JSON-LD em `components/ld+json/`). Mudou o core → afeta todos os sites.
- `sync-blog.js` roda antes de dev/build e copia as páginas/componentes/libs do core para cada site. As páginas de artigo (`pages/blog/[...slug].astro`, só em site com `features.blogArticles: true` no `site-config.ts`: fastvistos, centraldevistos, emprego, ea, revistadoturismo e todo site-isca promovido) saem direto do banco via `core/lib/article-entry.ts` (`entryFromArticle`: mesmos campos do antigo frontmatter dos `.md`). Não existem mais `.md` de blog, coleção `content` nem `generate-blog-content.js`: artigo novo é só banco. Site novo com artigos próprios precisa de `blogArticles: true`; sem a flag a página não gera nada (zapsim divide o business_id com o fastvistos).
- `scripts/emprego-*.sh`: rebuild semanal do emprego na VPS (+ IndexNow), pois `/candidatos/` e `/cidades/` dependem de dados do Django.
- `docs/` e `specs/`: documentação; comece por `docs/⭐ README-multi-site.md` e `docs/⭐ README-multi-site-starting-a-new-site.md`.
- **Configuração pelo painel:** se `painel_site.config` tem JSON, o `publish-from-vps-v2.sh` gera o `site-config.ts` (`scripts/site-config.mjs aplicar`) só para aquele build e devolve o do Git no fim; editar o arquivo no repo não muda esse site. Vazio, vale o arquivo. O gerado continua TypeScript porque vários scripts o leem por regex. Mudou o script: `node scripts/site-config.mjs conferir`.
- Estilos/Tailwind: `docs/⭐ README-css-tailwind-no-projeto.md`.
- `site-isca/`: documentos da linha de sites-isca (`plano.md`, `listas-blocos.md`).
- `docs/fabrica-de-sites-fluxo.html`: plano (ainda não implementado) para unir o `~/Repos/templates-lab` e o site-isca numa skill `/novo-site`; leia antes de mexer nisso.

### Blog: do banco ao ar (sem rebuild por artigo)
- Fonte única: o banco (`blog_article`). Não há mais `.md`, coleção `content` nem `generate-blog-content.js`; artigo novo é só banco.
- Blog sob demanda (`RENDER_MODE=1`): `client/` estático + `server/` Astro que renderiza uma página por vez; `scripts/render-pages.mjs`, `ecosystem.render.config.cjs` e `core/render-config.mjs`. Renderize para dentro do `client/` ANTES do deploy (rsync `--delete`). Roteiro e regras em `docs/render-sob-demanda.md`.
- Publicar UM artigo sem rebuild: `node scripts/publicar-artigo.mjs <site> <slug>` (imagem só dele, páginas afetadas, `sitemap-blog.xml`; despublica se removido) e `scripts/publicar-vencidos.mjs <site>` (agendados). O msitesapp expõe `POST /render-article {site_id,slug}` e `POST /render-due {site_id}` (API key; um por site por vez). Em RENDER_MODE o blog tem sitemap próprio (`core/sitemap-blog.mjs`, ligado por `customSitemaps`); o `/blog/` segue no sitemap-0.
- Conferência: `node scripts/comparar-build.mjs <pastaA> <pastaB> [--so-ld]` compara o HTML/JSON-LD das páginas de blog de dois builds (ex.: build estático × `render-pages`).
- Publicação completa (layout/CSS mudou): `publish-from-vps-v2.sh <site>` → download das imagens → build (`RENDER_MODE=1` se há `pm2 render-<site>`, senão estático) → `render-pages --todas` dentro de `dist/<site>/client` → `deploy-site.js` (recusa deploy sem o `client/` renderizado) → sync de imagens. O `msitesapp` chama este script em `POST /execute-publish-script`.
- Em RENDER_MODE o `sitemap-index` lista o `sitemap-blog.xml` (`core/sitemap-blog.mjs`, gerado do banco com `lastmod`); o `/blog/` segue no `sitemap-0`.
- Ativar RENDER_MODE num site na VPS (uma vez): `RENDER_MODE=1 npm run build:<site>` ANTES do `pm2 start ecosystem.render.config.cjs --only render-<site> && pm2 save` (o `server/entry.mjs` só existe após esse build; menu `help.sh` opção 8 faz só o start). `RENDER_MODE` vai só na linha de comando, nunca no `.env` (`!!process.env`: até `0` liga). Sem `pm2 render-<site>` o publish cai no build estático.
- Permissões na VPS: o usuário do Node (`edgar`) precisa estar no grupo `www-data` (reconectar o SSH depois do `usermod`) e `/var/www/<site>` ser `g+w` com `g+s`; `deploy-site.js` e `sync-site-images.sh` já aplicam isso. Sem isso `publicar-artigo` e `limpar-imagens-antigas` dão `EACCES`.
- A tela Sites do painel usa, além das rotas de publicação, `GET /ops/pm2` e `GET /ops/deploy-log?site_id=` (só leitura) do msitesapp; `execute-publish-script` recusa com 409 um segundo build do mesmo site.
- O "Publicar" do admin e do painel (`microservicesadm`) acha o site pelo modelo `painel.Site` do negócio (campo `renderizador` = há `pm2 render-<site>`). Site novo com blog (inclusive isca promovida) precisa de um `Site` no admin; ligou um renderizador na VPS, marque o campo.
- Renderizadores (PM2, `127.0.0.1`): fastvistos 4100, centraldevistos 4101, emprego 4102, ea 4103 (`core/render-config.mjs`). Site novo com blog em RENDER_MODE entra aí e em `ecosystem.render.config.cjs`.
- Imagens do blog: 3 WebP por imagem (320/640/1280) em `assets/images/blog/resized/`; a página do artigo, relacionados e "mais lidos" usam `srcset` dessas; `og:image` e JSON-LD continuam com o original. Limpeza das versões antigas: `scripts/limpar-imagens-antigas.mjs <site> [--apagar]`.

## Site-isca
Prévias para vender hospedagem, em `site.ea.tv.br/<empresa>/`. Um único `SITE_ID` (`site-isca`) para todas as empresas. Plano e etapas em `site-isca/plano.md`.
- `node isca.mjs criar <slug> [--template dentista2|dentista|fastvistos|ea] [--demo]` (sem `--template` abre o `dentista2`; para outro negócio indique o template) (sem `--demo` nasce em branco, ou dos textos de `base.json`, e o build recusa campo `PREENCHER`; `--demo` traz conteúdo fictício), `npm run dev:site-isca`, `node isca.mjs build <slug>`.
- Não use `create-site.js` nem `sync-blog.js` aqui; nada vai para o banco até o cliente pagar (blog em `empresas/<slug>/blog/*.md`).
- `empresas/<slug>/dados.json` (formato em `comum/tipos.ts`) e `public/site-isca/<slug>/` ficam fora do Git.
- Templates em `multi-sites/sites/site-isca/templates/<nome>/` (`fastvistos`, `ea`, `dentista`, `dentista2`; registrar em `templates/index.ts`); links sempre com `/<slug>/`. O `ea` reaproveita o schema do `fastvistos` e é uma cópia adaptada do site `ea` (não importa dele).
- `dentista` (um só profissional): `base.json`, `paletas.json`, `tratamentos.json` e `heros/` (cor e hero sorteados pelo slug; qualquer jpg/png/webp na pasta entra). Sem foto mostra iniciais; "Sua foto aqui" (`data-previa`) sai no `promover`, que exige `profissional.nome` e `profissional.cro` (`PARA_PROMOVER` no schema). Textos sem promessa de resultado ou preço (publicidade regulada pelo CFO). Os artigos de `exemplo/blog/` são o banco usado em toda isca; o `promover` avisa se continuarem iguais (conteúdo duplicado) e troca `BlogHome.astro` por um que lê os 3 mais recentes do banco.
- `dentista2` (padrão para consultório de um só profissional; v2 do dentista, direção da Taste Skill; mesmos dados, schema, paletas, heros, Personalizar, assinatura e `promover` do `dentista`, que segue intacto): título grande à esquerda, foto com canto assimétrico, nota do Google como prova, tratamentos em lista com o ícone ao lado do título (sem cartões), faixa escura da profissional, "Como agendar", dúvidas, onde fica, dicas e CTA final (8 seções, `hero.chamada` não aparece). Fontes Bricolage Grotesque (títulos) + Albert Sans (texto; Plus Jakarta e Instrument Sans são marcadas como "muito usadas" pelo detector do Impeccable). Sem rótulo acima de título, sem ícone em quadradinho, no máximo dois movimentos por vez e nada com "reduzir movimento". Para ver com dados reais: copie `empresas/<slug>/` e `public/site-isca/<slug>/` para um slug `zz-...` e troque `template` no `dados.json`. Critérios de aprovação: `testar-template dentista2`, `verificar`, `impeccable detect` com 0 problemas (1280 e 390) e a conferência `look.mjs` da Taste sem avisos (ferramentas de terceiros, só em pasta descartável).
- `dentista3` (v3 do dentista2, tema extraído do Avelune com o designlang; mesmos dados, schema, paletas, Personalizar e `promover`): títulos em Newsreader (serifa), passos e dúvidas em cartões brancos de 28px com sombra quente, fundo creme `#fbf8f4`. Não é o padrão do `criar` (use `--template dentista3`); o `dentista2` segue como padrão até você validar. Classes `.dentista3`/`d3-*`.
- CSS de template vai para todas as empresas (rota única): escope sob a classe do template (`.ea`, `.dentista`, `.dentista2`).
- "Personalize seu site" (só `dentista`): foto, cor e hero ficam no navegador do visitante; ao salvar vão para `ferramentas/receber.mjs` (sem dependências; no VPS em container; o `dev` sobe um local na 3911). Nada salvo volta a ser exibido. `node isca.mjs escolhas <slug> [--aplicar] [--local]` traz e aplica; `remover` apaga; `promover` retira o painel. `vendasWhatsapp` no `site-config.ts` liga o botão de contato (botão, não link: a verificação recusa telefone diferente do da empresa).
- Assinatura: o `dentista` convida a assinar (`CtaAssinar.astro` no rodapé e botão no painel) levando a `/assinar/?site=<slug>` (`assinaturaUrl` no `site-config.ts`; vazio esconde; `ISCA_ASSINAR_URL` troca em local). O link leva `&empresa=<nome>` (título da página) e, no clique, `&cor=<hex>` (cor na tela, usada como tema). `promover` remove; `assinar` é slug reservado e o único link fora de `/<slug>/` que a verificação aceita. A página (planos, Pix estático, avisos no Discord) é o app `assinaturas` do repo `microservicesadm`, com baixa manual no admin; fluxo e depuração em `site-isca/pagamento.md`, deploy em `site-isca/servidor.md`.
- O mapa busca por coordenadas ou endereço, nunca pelo nome (o Google listaria concorrentes).
- Sempre `noindex`, sem sitemap, sem `aggregateRating`, formulário apenas de demonstração.
- Tailwind usa `source(none)` + `@source`: classes só em `comum/`, `templates/` e `pages/`.
- `node isca.mjs verificar <slug>`: restrições + build + navegador (Brave, senão Chrome, sem janela; 360/768/1280/1440) + screenshots em `dist/site-isca-verificacao/<slug>/`. `listar`; `remover <slug> --sim`.
- Restrições de cada template em `templates/<nome>/schema.mjs` (textos, itens, imagens, contraste); ferramentas em `ferramentas/`. Mudou template ou limite → `node isca.mjs testar-template <nome>` (extremos mínimo e máximo).
- Todo fato sensível (endereço, coordenadas, horários, avaliação, atributos) exige a fonte em `empresas/<slug>/fontes.md`, no formato `- campo: origem`.
- `node isca.mjs publicar <slug> [--ensaio]`: verifica e envia por rsync para `/var/www/site-isca/<slug>/`; recusa `demo`. `remover` também retira do ar. `--delete` só na pasta da empresa (`_astro/` nunca). Ensaio local: `ISCA_DESTINO=<pasta> ISCA_URL=<url>`.
- `node isca.mjs promover <slug> --dominio <d> [--site-id <id>] [--email <e>] [--sim]` (cliente pagou): sem `--sim` só mostra o que fará. Gera um site autocontido (`multi-sites/sites/<id>/home/` é cópia do template, indexável, sem formulário; cabeçalho/rodapé próprios no blog padrão), grava negócio, blog e artigos no banco numa transação e cria o usuário pela API (senha provisória mostrada uma vez no terminal). Passos em `empresas/<slug>/promocao.json`; rodar de novo continua (`--email` novo vale até o usuário ser criado; `--dominio` diferente é recusado depois de gerar o site). Mudou template, `comum/` ou o blog do core → o `promover` pode precisar de ajuste.
- Testar o `promover` só contra um MySQL descartável (`DATABASE_URL`, `ISCA_API` e `API_KEY` sobrescritos), nunca no banco real.
- `node isca.mjs redirecionar <slug>` (depois do site no ar no domínio) troca a prévia vendida por um redirecionamento; `publicar` passa a recusar até `retirar`.
- `node isca.mjs retirar <slug>` tira do ar sem apagar. O painel (tela Iscas) só enfileira pedidos; `scripts/executor-iscas.mjs` (no Mac, `site-isca/executor.md`) envia o espelho das iscas e roda o `isca.mjs`. Ele fala com o painel só por HTTP, para poder ir para a VPS depois. O painel também edita textos e imagens (`isca.mjs editar <slug> <dados.json>` e `imagem <slug> <campo> <arquivo>`, que desfazem se a validação reprovar) e cria isca a partir do lead (o executor abre o `claude "/novo-site ..."` no Terminal). Também roda o `promover` e o "Publicar no domínio" (commit só do site vendido + `SEM_PUSH=1 publish-from-local.sh`, que sem isso chama o `pu.sh` com `git add .`).
- Preparação única do VPS em `site-isca/servidor.md` (nginx no repo `reverse-proxy-config`).
- Criar um site-isca é a skill `/novo-site` (`.claude/skills/novo-site/SKILL.md`), com o modelo em `site-isca/prompt-modelo.md`. `node isca.mjs foto|logo` prepara as imagens. Mudou o fluxo ou o schema → atualize a skill.
- Estado: as 6 etapas do plano estão implementadas (visual do `ea` e do `dentista` aguardam validação; fotos de `dentista/heros/` são provisórias, do Pexels). VPS preparado (`site.ea.tv.br` no ar). Falta testar `/novo-site` numa sessão nova com empresa real e o primeiro `promover` no banco real.

## Prospecção
`python3 estrategia/prospectar.py` (menu) ou `buscar "Cidade, UF" <nicho> [--paginas N] [--forcar]`, `consultas`, `empresas [filtros] [--conferir] [--csv]`, `ver <id>`, `site <id> sim|nao`, `reclassificar`.
- Base em `estrategia/dados/prospeccao.db` (fora do Git; `PROSPECCAO_DB` troca o caminho). Precisa de `SERP_API` no `.env`; cada página gasta 1 busca.
- Consulta = cidade + nicho normalizados; repetir continua da próxima página (teto 6). Empresa é única por `place_id`; atualizar nunca mexe em `situacao` e `anotacoes`.
- Site em três estados (`proprio`/`sem`/`conferir`), regras em `estrategia/classificar_site.py`; `site <id> sim|nao` fixa a decisão; `reclassificar` reavalia sem gastar cota.
- Dia a dia: `python3 estrategia/help.py` (menu por números; o usuário prefere isso a comandos). Rotina de venda em `estrategia/ROTEIRO.md`: `fila [--sugerir N]` e `resultado <id> <situacao> [-n] [--em dias] [--slug]` (situações em `SITUACOES`). Listas coladas (menu, opção 4, `importar` ou `/selecionar`) acumulam na fila (situação `selecionada`), ordenada na hora por `pontos`/`FORA` em `prospectar.py`; o menu mostra as 10 melhores. A opção "COMEÇAR" guia a ligação passo a passo; "Recriar um site já criado" (e `r` no passo 1 da ligação) copia o pedido para o Claude refazer no mesmo endereço (regras em `estrategia/CONTEXTO-LOTES.md`). `vender teste` cria uma empresa fictícia com o número do usuário para ensaiar (`vender limpar` apaga).
- CRM no painel (tela Leads, app `crm` do `microservicesadm`): é a fonte da verdade do funil. Com `PAINEL_URL` e `ISCA_EXECUTOR_KEY` no `.env`, o `vender` sincroniza nos dois sentidos (`estrategia/sincronia.py`; a primeira sincronização já leva a base inteira); sem eles, só SQLite. A empresa de `vender teste` não sobe. No painel o registro é `Prospect` e quem é de fora entra pelo webhook (ver CLAUDE.md do `microservicesadm`); `python3 estrategia/importar_painel.py [--ensaio] [--url]` copia a base para o CRM uma vez (SQLite só leitura, `ISCA_EXECUTOR_KEY` no ambiente). Ordem e situações são copiadas em `crm/fila.py`: mudou aqui, mude lá.
- Ainda não há geração de sites em lote nem de prompts. Para retomar o trabalho, leia `estrategia/RETOMAR.md`.

## Convenções
- Prettier: 2 espaços, aspas simples, ponto e vírgula, `printWidth` 100.
- Cada site tem estilos, componentes e imagens próprios; não importe componentes de um site em outro, promova para `multi-sites/core/`.
- Todo conteúdo/página prioriza dados estruturados (JSON-LD, Schema.org).
- Commits em português, no imperativo (skill `/commit`).
- **emprego (empregoaqui.com.br)** NÃO é portal de vagas: conecta pequenos empresários urgentes a candidatos via WhatsApp, sem currículo e sem anúncio. Todo texto/SEO deve refletir urgência e contato direto; nunca linguagem de portal de vagas.

- **Stay22** (afiliados): `core/components/Stay22Head.astro`, usado só no `SharedBlogLayout`; liga por site com `analytics.stay22LmaId` no `site-config.ts` (hoje só fastvistos).

## Armadilhas
- O editor de seções grava em `/var/www/<site>/webpage_sections/`: todo `rsync --delete` para essa pasta precisa de `--exclude=/webpage_sections/`. O `emprego-deploy` instalado em `/usr/local/sbin` é uma cópia: reinstale quando o script mudar.
- msitesapp: toda rota exige `MYSITESAPP_API_KEY` (`x-api-key` ou `?token=`), menos a lista em `msitesapp/api/auth.js`. Rota pública nova entra nessa lista. A mesma chave vai no `.env` do msitesapp e do Django (web e worker); sem ela, nada passa. O `index_updatable.html` também precisa de `?token=`.
- `.env` não é versionado (use `.env.example`/`.env.template`). Nunca commite segredos.
- `multi-sites.config.mjs` está vazio e `generate-site-registry` não existe; docs/READMEs antigos citam isso, além de `conceptvistos`, `vibecode` e `publish-from-remote.sh` (obsoletos).
- `npm test` aponta para `test-blog-service.js` na raiz, mas o arquivo está em `test/`; não há suíte de testes confiável.
- `lixo/`, `docs/*trash*`, `*temp*` e `*.deprecated.astro` são legado; não use como referência.
- `dist/` e `.astro/` são artefatos de build.
- Páginas de blog, `llms.txt` e imagens do blog: edite SEMPRE em `multi-sites/core/`; o `sync-blog.js` sobrescreve as cópias de cada site em todo build.
- `export const prerender` nas páginas de blog tem de ser literal (o `sync-blog` troca o valor por site); `import.meta.env` ali não funciona.
- O `rsync --delete` do deploy apaga o que não está em `dist/<site>/client`: nunca renderize páginas só no `/var/www` e depois rode um deploy; `client/` e `server/` precisam sair do mesmo build (hashes de `_astro/`).
- `features.blogArticles` é obrigatório para o site gerar `/blog/<slug>/` (zapsim divide o `business_id` com o fastvistos e fica sem). Site com artigos no banco e sem a flag perde o blog no próximo build.
- Após cada build, `git checkout -- multi-sites/sites/<site>/lib/updatable-editor.js` (o `postbuild-updatable.js` o esvazia).
- Slugs podem ter acento; qualquer validação de slug deve aceitar letras Unicode.
- VPS é só destino de deploy: nunca edite arquivos lá (o `pub` faz `reset --hard` + `clean -fd`). Arquivo gerado pelo `sync-blog` (ex.: `sites/<id>/components/Stay22Head.astro`) que passa a ser versionado trava o `git pull` com "untracked would be overwritten": apague a cópia local e puxe.
- `limpar-imagens-antigas.mjs` limpa `public/` E `/var/www/<site>`; só rode `--apagar` depois de um publish completo, senão o HTML no ar perde as imagens antigas.
- Slug alterado: a pasta do slug antigo fica em `/var/www/<site>/blog/` até o próximo build completo.

## Como trabalhar aqui
- Antes de codar: leia o CLAUDE.md, planeje em poucos passos e só então implemente. Em tarefas grandes, proponha o plano antes.
- Mudanças pequenas e focadas; não refatore o que não foi pedido.
- Ao terminar qualquer mudança relevante (feature, pasta, dependência, comando, decisão de arquitetura, convenção ou armadilha), atualize o CLAUDE.md de forma concisa: edite a seção certa em vez de só acrescentar no fim, e remova o que ficou obsoleto. Quando o projeto ganhar comandos ou estrutura ainda não documentados, adicione as seções que faltam.
- Se eu corrigir um erro seu, registre a regra em Armadilhas ou Convenções.
- Em dúvida real de requisito, pergunte; senão, decida e siga.

## Estado atual
- Último trabalho: landing page do site `ea` (componentes `Ea*.astro` em `multi-sites/sites/ea/components/`), fase MVP.
- `contratar`: landing reformulada em torno de busca por cargo e cidade.
- Pendências conhecidas em `BACKLOG.md` (ex.: página "Sobre" para E-E-A-T no fastvistos; logos/ícone de busca da revistadoturismo).
