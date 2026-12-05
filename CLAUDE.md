# fastvistos

## Visão geral
Monorepo Astro **multi-site**: um único repo gera vários sites estáticos (um build por `SITE_ID`), com SEO/JSON-LD como prioridade. Sites em `multi-sites/sites/`: fastvistos, centraldevistos, revistadoturismo, zenith, zapsim, flyfred, criacurriculo, emprego, contratar, ea.

## Stack
- Node 22 (`.nvmrc`), Astro 5 + MDX, Tailwind 4 (via `@tailwindcss/vite`), Prettier (+ plugin astro).
- Prisma + better-sqlite3, Express (`app/`, `multi-sites/core/msitesapp/`), OpenAI e Pexels para conteúdo/imagens.
- Deploy em VPS (nginx + rsync + PM2). Dados dinâmicos de emprego/blog vêm de um backend Django (ver `fetch-emprego-seo.js`, `sync-blog.js`).

## Comandos
Troque `<site>` pelo ID da pasta em `multi-sites/sites/`.
- `npm run dev:<site>` / `npm run dev:watch:<site>` (com auto-sync do blog)
- `npm run build:<site>` → saída em `dist/<site>/`; `npm run preview:<site>`
- `npm run download-images:<site>`; `node generate-responsive-images.js <site>`
- `node create-site.js` cria um site novo (depois adicione os scripts dev/build/preview ao package.json no mesmo padrão)
- `npm run format:check` / `npm run format`
- Publicar: `./publish-from-local.sh <site>` (fluxo completo); `node deploy-site.js <site>` só faz rsync do `dist/`.
- Banco remoto: abra o túnel `ssh -N fv-db` (porta 3307) antes de trabalhar; `.vscode/tasks.json` faz isso ao abrir o projeto.

## Arquitetura
- `astro.config.mjs`: `SITE_ID` (padrão `fastvistos`) define `srcDir=multi-sites/sites/<id>`, `publicDir=public/<id>`, `outDir=dist/<id>`. Sem `SITE_ID`, você builda o site errado.
- `multi-sites/sites/<id>/`: `pages/`, `components/`, `layouts/`, `content/`, `site-config.ts` (domínio, nome; lido pelo astro.config).
- `multi-sites/core/`: componentes/layouts/libs compartilhados (SEO, OpenGraph, JSON-LD em `components/ld+json/`). Mudou o core → afeta todos os sites.
- `sync-blog.js` roda antes de dev/build e traz os artigos para `content/blog/` de cada site.
- `scripts/emprego-*.sh`: rebuild semanal do emprego na VPS (+ IndexNow), pois `/candidatos/` e `/cidades/` dependem de dados do Django.
- `docs/` e `specs/`: documentação; comece por `docs/⭐ README-multi-site.md` e `docs/⭐ README-multi-site-starting-a-new-site.md`.
- Estilos/Tailwind: `docs/⭐ README-css-tailwind-no-projeto.md`.
- `site-gratis/`: projeto de prospecção (empresas sem site, via Google Maps) e geração automática de sites com 7 dias grátis. `site-gratis/listas-blocos.md` define as listas de blocos (lista 1 grátis, lista 2 paga). Não é um dos sites do `multi-sites/`.

## Convenções
- Prettier: 2 espaços, aspas simples, ponto e vírgula, `printWidth` 100.
- Cada site tem estilos, componentes e imagens próprios; não importe componentes de um site em outro, promova para `multi-sites/core/`.
- Todo conteúdo/página prioriza dados estruturados (JSON-LD, Schema.org).
- Commits em português, no imperativo (skill `/commit`).
- **emprego (empregoaqui.com.br)** NÃO é portal de vagas: conecta pequenos empresários urgentes a candidatos via WhatsApp, sem currículo e sem anúncio. Todo texto/SEO deve refletir urgência e contato direto; nunca linguagem de portal de vagas.

- **Stay22** (afiliados): `core/components/Stay22Head.astro`, usado só no `SharedBlogLayout`; liga por site com `analytics.stay22LmaId` no `site-config.ts` (hoje só fastvistos).

## Armadilhas
- `.env` não é versionado (use `.env.example`/`.env.template`). Nunca commite segredos.
- `multi-sites/sites/*/content/blog/` é gerado e está no `.gitignore`; não edite à mão nem versione.
- `multi-sites.config.mjs` está vazio e `generate-site-registry` não existe; docs/READMEs antigos citam isso, além de `conceptvistos`, `vibecode` e `publish-from-remote.sh` (obsoletos).
- `npm test` aponta para `test-blog-service.js` na raiz, mas o arquivo está em `test/`; não há suíte de testes confiável.
- `lixo/`, `docs/*trash*`, `*temp*` e `*.deprecated.astro` são legado; não use como referência.
- `dist/` e `.astro/` são artefatos de build.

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
