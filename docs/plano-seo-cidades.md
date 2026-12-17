# Plano de SEO por cidade — fastvistos.com.br

Escrito em 15/12/2026, a partir da leitura do repositório `/Users/edgar/Repos/fastvistos`. Nenhum código foi alterado. Atualizado no mesmo dia com a leitura do banco (detalhes em `docs/levantamento-artigos-cidade.md`). O que não consegui confirmar no repositório está em **Perguntas abertas** (seção 11), sem inventar resposta.

---

## 1. Resumo

1. **Pilar primeiro.** Um artigo forte de "assessoria / despachante / consultoria de visto americano" reúne as 27 frases de busca (todas têm a mesma intenção). O repositório já tem o agrupamento dessas frases em `docs/REAME-how-to-increase-organic-traffic-fastvistos.md` (grupos 2, 3, 6 e 9).
2. **Cidade não é cópia do artigo com o título trocado.** Isso é o que o Google chama de página-ponte (*doorway*) e conteúdo em escala, e pode rebaixar o site inteiro. Cada cidade usa um **modelo único alimentado por dados**: ~40% de texto fixo e ~60% que muda de verdade com os dados da cidade.
3. **A stack já suporta isso.** O site `emprego` do mesmo repositório faz exatamente esse tipo de SEO programático (`/candidatos/<cargo>/<cidade>/`), com um limite mínimo de dados, hubs e sitemap com lastmod. O plano reaproveita esse desenho no site `fastvistos`.
4. **Gate de qualidade.** Cidade com dados incompletos não gera página (não é nem `noindex`: a rota simplesmente não existe). Lançamento em lotes de 10–20 cidades.
5. **Milhares de cidades:** só se cada uma tiver dados reais. Para a maioria, o certo é aparecer como texto na página do estado, sem página própria.

---

## 2. O que o repositório tem hoje (fatos verificados)


| Tema                                | Como é hoje                                                                                                                                                                                                                                                                                  | Arquivo                                                                      |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Stack                               | Astro 5 estático, monorepo multi-site (`SITE_ID`), Tailwind 4, Node 22                                                                                                                                                                                                                       | `CLAUDE.md`, `astro.config.mjs`                                              |
| Site                                | `fastvistos` em `multi-sites/sites/fastvistos/` (`pages/index.astro`, `pages/blog/`, `pages/410.html`)                                                                                                                                                                                        |                                                                              |
| Artigos                             | Vêm só do banco (`blog_article`), via `core/pages/blog/[...slug].astro` e `entryFromArticle`. Cada artigo tem `faq_json`, `metatitle`, `seo_description`, tópico e artigos relacionados. Não há `.md`                                                                                    | `core/lib/article-entry.ts`, `prisma/schema.prisma`                          |
| Publicar artigo sem rebuild         | `pubart <site> <slug>` / `scripts/publicar-artigo.mjs`. Há renderizador sob demanda do fastvistos na porta 4100                                                                                                                                                                              | `CLAUDE.md`, `docs/render-sob-demanda.md`                                    |
| Sitemap                             | `@astrojs/sitemap` em `astro.config.mjs` com `filter` (blocklist), `serialize` (changefreq, priority, lastmod) e funções `isSeoLanding`/`seoLastmods` hoje específicas do `emprego`. Em RENDER_MODE o blog tem `sitemap-blog.xml` próprio                                                 | `astro.config.mjs`, `core/sitemap-blog.mjs`                                  |
| `noindex`                           | `HeadBasics.astro` aceita `noIndex` (gera `noindex, nofollow`), mas `SharedGenericLayout` fixa `noIndex={false}` e não repassa a prop                                                                                                                                                        | `core/components/HeadBasics.astro`, `core/layouts/SharedGenericLayout.astro` |
| Canonical                           | Passado por página (`canonicalConf`). No blog, `ensureTrailingSlash` só é aplicado ao domínio: o canonical dos artigos sai **sem** barra final e essa URL responde 301 para a versão com barra                                                                                           | `core/pages/blog/[...slug].astro`                                            |
| Dados estruturados                  | `JsonLdHomePageBase`, `JsonLdBlogPost`, `JsonLdBreadcrumbBlock`, `JsonLdWebPageBlock`, FAQ via `faq-json.ts` / `webpage-faq.ts`                                                                                                                                                               | `multi-sites/sites/fastvistos/components/`, `core/lib/`                      |
| Dados do negócio                   | Sede em Campinas (Av. Júlio Diniz, 257),`serviceArea: Brazil`, WhatsApp `+55 19 2042-2785`, horários, `aggregateRating` 5 / 300 avaliações, avaliações em `site-config.ts`                                                                                                              | `multi-sites/sites/fastvistos/site-config.ts`                                |
| **Precedente de SEO programático** | `emprego`: `pages/candidatos/[cargo]/[cidade].astro`, `pages/cidades/[cidade].astro`, hubs, `lib/emprego-seo.ts` (textos gerados dos números reais "é o conteúdo que a torna única"), `fetch-emprego-seo.js` (mínimo de candidatos no Django, mantém o bundle anterior se a API falhar) | `multi-sites/sites/emprego/`                                                 |
| Sincronização                     | `sync-blog.js` sobrescreve páginas de blog, layouts e libs do core em cada site a cada build. Só copia arquivos que não existem para itens "only copy if destination does not exist"                                                                                                       | `sync-blog.js`                                                               |
| Deploy                              | `pub` faz `reset --hard` + `clean -fd` na VPS e build lá. **Arquivos fora do Git não chegam**, e o `rsync --delete` apaga o que não está no build                                                                                                                                         | `CLAUDE.md`                                                                  |
| Palavras-chave                      | Tabelas de temas/consultas em`seo/` (ex.: CASV) e plano de silos de URL em `docs/REAME-how-to-increase-organic-traffic-fastvistos.md`                                                                                                                                                         |                                                                              |
| Backlog                             | Já anota: "se quiser ranquear cidades, crie landing pages por cidade com Service + areaServed e conteúdo real" e "página Sobre para E-E-A-T"                                                                                                                                               | `BACKLOG.md`                                                                 |

**Artigos por cidade que já existem (lidos no banco):** 9, todos publicados em 03/03/2026 no tópico "Dicas Sobre o Visto Americano". Não existe tópico "Assessoria por cidade", e Campinas não tem artigo. Nenhuma cidade está repetida.


| Cidade (SP)          | Slug em`/blog/`                                              | Visualizações* | Palavras exclusivas |
| -------------------- | ------------------------------------------------------------ | ---------------- | ------------------- |
| Vinhedo              | `assessoria-para-visto-americano-em-vinhedo-sp`              | 7                | 465                 |
| Jundiaí             | `assessoria-para-visto-americano-em-jundiai-sp`              | 15               | 362                 |
| Mogi Guaçu          | `assessoria-para-visto-americano-em-mogi-guacu-sp`           | 5                | 310                 |
| Valinhos             | `assessoria-para-visto-americano-na-cidade-de-valinhos-sp`   | 1                | 301                 |
| Piracicaba (região) | `assessoria-para-visto-americano-na-regiao-de-piracicaba-sp` | 10               | 236                 |
| Paulínia            | `assessoria-para-visto-americano-em-paulinia-sp`             | 12               | 230                 |
| Jaguariúna          | `assessoria-para-visto-americano-em-jaguariuna-sp`           | 8                | 173                 |
| Indaiatuba           | `assessoria-para-visto-americano-em-indaiatuba-sp`           | 4                | 166                 |
| Itatiba              | `assessoria-para-visto-americano-em-itatiba-sp`              | 6                | 147                 |

\* Google Analytics importado em 20/07/2026; o banco não guarda o período. Somam 68 de 3.404 visualizações (2%).

Os 9 têm a mesma fórmula de título e a mesma meta description, trocando a cidade. Na prosa, os pares têm em média 13% dos trechos de 5 palavras em comum (máximo 23%), contra 1,4% entre outros artigos do tópico. Não são cópias literais, mas 5 dos 9 ficam abaixo das ~250 palavras exclusivas da seção 5, e nos três que li por inteiro (Itatiba, Jaguariúna e Jundiaí) não há dado local verificável (clientes, depoimento, distância). Nenhum link no texto de outros artigos aponta para eles, só a lista do blog e os relacionados.

---

## 3. Arquitetura de conteúdo (camadas)

```
Pilar nacional (artigo)  ─────────────►  /blog/assessoria-visto-americano/   (sugestão de slug)
        │
Estados (27)             ─────────────►  /visto-americano/sp/
        │
Cidades com dados reais  ─────────────►  /visto-americano/sp/campinas/
        │
Demais cidades           ─────────────►  só listadas como texto na página do estado
```

- **Pilar**: artigo no banco (pipeline atual: admin, `faq_json`, `pubart`, sem mexer em código). Ele linka para as 27 páginas de estado.
- **Estado (27)**: páginas `.astro` novas, geradas dos dados (também com gate: estado só entra com mínimo de conteúdo real).
- **Cidade**: só as que passam no gate (seção 7). Entram em lotes.
- **Demais cidades**: aparecem na página do estado como lista de texto ("Atendemos também Americana, Limeira…") sem link, sem página. É legítimo e não cria página fraca.

Por que URL `/visto-americano/<uf>/<cidade>/` e não `/blog/...`: separa o conteúdo editorial (blog, vindo do banco) das páginas por dados (arquivos do repositório) e permite medir o grupo inteiro no Search Console por prefixo. Não colide com `/blog/<slug>/`.

---

## 4. O pilar (um artigo, todas as 27 frases)

Formato: um único artigo, com a estrutura abaixo. As frases entram como **títulos e perguntas naturais**, não como lista de palavras-chave repetidas.

- **H1**: "Assessoria para visto americano: o que faz, quanto custa e como escolher" (exemplo; ajustar ao termo de maior volume).
- **Abertura (≈100 palavras)**: responde direto o que é assessoria / despachante / consultoria (3 termos usados como sinônimos naturais).
- **H2 "Despachante, assessoria ou consultoria: qual a diferença?"** — cobre o grupo 3 do documento de palavras-chave.
- **H2 "Visto de turista (B1/B2): como funciona o processo"** — DS-160, taxa consular, CASV, entrevista.
- **H2 "O que a Fast Vistos faz e o que não faz"** — E-E-A-T e transparência (não garantimos aprovação).
- **H2 "Atendimento por cidade e estado"** — links para as páginas de estado.
- **FAQ (6–10 perguntas)** escritas como as pessoas perguntam: "Preciso de despachante para tirar o visto?", "Quanto custa uma assessoria?", "Dá para fazer online de outra cidade?". Vai no `faq_json` do artigo (o template do blog já gera o JSON-LD FAQ).
- **CTA WhatsApp** no meio e no fim (o blog já mede `click_whatsapp_cta_blog`).
- **Autor e data de atualização** visíveis.

Regras: nada de "garantia de aprovação"; preços só se forem fixos e atualizados; não repetir a mesma frase exata em muitos H2.

Nota sobre expectativas: pelos dados do Planejador, só "despachante visto americano campinas" e variações têm volume medido (~50/mês no grupo). Páginas por cidade devem ser vistas como cauda longa local de baixo volume por página; o ganho vem da soma e da conversão (a busca por cidade tende a ter alta intenção).

---

## 5. Modelo de página de cidade (40% fixo / 60% variável)

Um único template. O que muda por cidade vem de dados, nunca de "trocar o título".

**Fixo (≈40%)**: passos do processo, o que a assessoria faz, documentos, como contratar, CTA, política de "sem garantia de aprovação".

**Variável (≈60%)**, cada bloco só aparece se o dado existir:

1. **Introdução local**: cidade, UF, região, população (IBGE) e o centro consular de referência (consulado / CASV mais próximo).
2. **Bloco "Como chegar ao CASV/consulado a partir de X"**: distância e tempo de viagem (fonte oficial/mapas, ver pergunta aberta), opções de deslocamento, observação sobre a data da entrevista.
3. **Atendimento Fast Vistos para a cidade**: modelo (online/presencial/visita), quantos clientes reais da cidade/região foram atendidos (número auditável), anos de atuação na cidade.
4. **Depoimento real** de cliente da cidade ou região (com autorização).
5. **3 FAQs locais** escritas por pessoa (ex.: "Moro em Piracicaba, preciso ir a São Paulo?").
6. **Cidades vizinhas atendidas** (links apenas para as que têm página publicada).
7. **Breadcrumb**: Início > Visto americano > UF > Cidade.

Regra prática: se após remover os blocos fixos restarem menos de ~250 palavras exclusivas, a cidade não passa no gate.

### Exemplo prático (valores fictícios, só para mostrar a ideia)


| Campo              | Americana-SP                          | Sorocaba-SP                  |
| ------------------ | ------------------------------------- | ---------------------------- |
| Referência        | CASV/Consulado em São Paulo          | CASV/Consulado em São Paulo |
| Distância e tempo | *(dado a confirmar em fonte oficial)* | *(idem)*                     |
| Clientes atendidos | *(número real do Edgar)*             | *(idem)*                     |
| Depoimento         | *(real, com autorização)*           | *(idem)*                     |
| FAQs locais        | 3 perguntas diferentes                | 3 perguntas diferentes       |

Duas cidades com os mesmos blocos fixos mas dados e FAQs distintos = páginas diferentes. Duas cidades sem dados próprios = a mesma página, e não devem existir.

---

## 6. Fonte de dados (planilha)

**Recomendação inicial: arquivo versionado no Git**, não banco. Motivo: o `pub` faz `reset --hard` + `clean -fd` na VPS; um arquivo gerado fora do Git (como o `seo-bundle.json` do emprego, que vem de uma API do Django) some. Para centenas de cidades, CSV/JSON no repositório é suficiente e dá histórico de mudanças. Se um dia houver milhares com dados vivos (clientes por cidade), aí vale uma API no Django como no emprego.

Caminho sugerido: `multi-sites/sites/fastvistos/data/cidades.csv` (o Edgar edita no Google Sheets e exporta).


| Coluna                                                          | Obrigatória p/ publicar | Observação                                            |
| --------------------------------------------------------------- | ------------------------ | ------------------------------------------------------- |
| `ibge_codigo`                                                   | sim                      | 7 dígitos; base IBGE (lista de municípios, grátis)   |
| `uf`                                                            | sim                      |                                                         |
| `cidade`                                                        | sim                      | nome oficial                                            |
| `slug`                                                          | sim                      | gerado, sem acento no URL (padrão do`emprego`)         |
| `populacao`                                                     | sim                      | IBGE                                                    |
| `regiao_metro`                                                  | não                     |                                                         |
| `centro_referencia`                                             | sim                      | consulado/CASV mais próximo                            |
| `distancia_km`                                                  | sim                      | só com`fonte_distancia` preenchida                     |
| `tempo_viagem`                                                  | sim                      | idem                                                    |
| `fonte_distancia`                                               | sim                      | URL ou "Google Maps, data"                              |
| `clientes_atendidos`                                            | sim                      | número real, com data de apuração                    |
| `modelo_atendimento`                                            | sim                      | `online` / `presencial` / `misto`                       |
| `depoimento_texto`, `depoimento_autor`, `depoimento_autorizado` | sim (autorizado = sim)   |                                                         |
| `faq1_q`, `faq1_a` … `faq3_a`                                  | sim                      | escritas por pessoa                                     |
| `vizinhas`                                                      | não                     | slugs; senão calculado por distância entre publicadas |
| `status`                                                        | sim                      | `rascunho` / `publicar` / `removida`                    |
| `lote`                                                          | sim                      | 1, 2, 3…                                               |
| `atualizado_em`                                                 | sim                      | vira`lastmod` real                                      |

Lista dos 27 estados: arquivo menor `estados.csv` (nome, UF, texto regional, centros de referência).

---

## 7. Gate de qualidade e prevenção de duplicação

**Onde:** `getStaticPaths()` das rotas novas só devolve cidades aprovadas (mesmo desenho do `seoBundle.combos` do emprego). Cidade reprovada = rota inexistente, fora do sitemap e fora dos links. É mais seguro que `noindex`.

**Script de validação** `scripts/seo-cidades-validar.mjs`, rodado antes do build (encadear em `build:fastvistos` no `package.json`):

1. Campos obrigatórios preenchidos, sem placeholders ("PREENCHER", "TODO").
2. `status = publicar` e `lote` já liberado.
3. `fonte_distancia` presente; `depoimento_autorizado = sim`.
4. **Exclusividade**: calcula a similaridade do texto variável de cada cidade com as outras publicadas (comparação de trechos de palavras). Acima do limite (ex.: 60% de sobreposição) → reprova e lista os pares.
5. Mínimo de ~250 palavras exclusivas.
6. Relatório (`CSV`/console) de aprovadas e reprovadas com o motivo; o build **falha** se uma cidade já publicada passar a reprovar (evita sumir página sem ninguém ver; mesma ideia do `EMPREGO_SEO_REQUIRED` do `fetch-emprego-seo.js`).

**Cidade que sai do ar:** `status = removida` → `pages/410.html` já existe no site; a regra de 410 fica no nginx (`sites/000-fastvistos.conf` do repositório `reverse-proxy-config`) e é adicionada à mão, uma por URL.

**Outras proteções:**

- Canonical próprio em cada página, com barra final (aplicar `ensureTrailingSlash` à URL inteira, não só ao domínio como o blog faz hoje).
- Título e meta description montados com dados da cidade (não só `{cidade}` no meio de frase igual).
- Nada de links para cidades sem página.
- Não criar página da mesma cidade em dois formatos (ver os 9 artigos existentes, seções 2 e 11).

---

## 8. Mudanças no código (arquivos e rotas)

**Novos (sem tocar no que existe):**


| Arquivo                                                          | Função                                                                                           |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `multi-sites/sites/fastvistos/data/cidades.csv`, `estados.csv`   | dados (seção 6)                                                                                  |
| `multi-sites/sites/fastvistos/lib/cidades-seo.ts`                | lê o CSV, aplica o gate, monta textos, links vizinhos, URLs (modelo:`emprego/lib/emprego-seo.ts`) |
| `multi-sites/sites/fastvistos/pages/visto-americano/index.astro` | hub nacional (lista os estados)                                                                    |
| `.../pages/visto-americano/[uf]/index.astro`                     | página de estado                                                                                  |
| `.../pages/visto-americano/[uf]/[cidade].astro`                  | página de cidade                                                                                  |
| `.../components/CidadeBloco*.astro` e `JsonLdCidade.astro`       | blocos e dados estruturados                                                                        |
| `scripts/seo-cidades-validar.mjs`                                | gate e relatório                                                                                  |

`sync-blog.js` só sobrescreve páginas de blog, layouts e libs específicos do core; as rotas novas têm nomes que ele não toca (confirmar rodando um build, ver seção 11).

**Alterados (mudanças pequenas):**


| Arquivo                                                                                   | Mudança                                                                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `astro.config.mjs`                                                                        | tratar`/visto-americano/` como landing de SEO no `serialize` (priority, changefreq, **lastmod real** vindo de `atualizado_em`, como `seoLastmods` faz para o emprego). Hoje `isSeoLanding` é específica do emprego                              |
| `package.json`                                                                            | `build:fastvistos` passa a rodar o validador antes do build                                                                                                                                                                                       |
| `multi-sites/core/layouts/SharedGenericLayout.astro` e `core/components/HeadBasics.astro` | **opcional**: repassar `noIndex` e permitir `noindex, follow`. Só é preciso se algum dia houver página que exista mas não deva indexar. Como o gate já impede a rota de existir, pode ficar para depois. Alterar o core afeta todos os sites |
| `multi-sites/sites/fastvistos/components/Footer`/`Navigation`                             | link "Atendimento por estado" para o hub                                                                                                                                                                                                          |
| `CLAUDE.md`                                                                               | documentar a nova seção (regra do próprio arquivo)                                                                                                                                                                                             |

**Dados estruturados da página de cidade:**

- `WebPage` + `BreadcrumbList` + `FAQPage` (as 3 FAQs locais).
- `Service` (Assessoria para visto americano) com `provider` = a organização Fast Vistos e `areaServed` = `City` daquela cidade.
- **Não** colocar `LocalBusiness` com endereço em cidade onde não há escritório: o endereço da sede é Campinas.
- **Não** repetir `aggregateRating` do site nas páginas de cidade (a nota é do negócio, não da cidade; risco de marcação enganosa).
- Depoimento: só marcado como `Review` se for real e verificável.

**Links internos:** pilar → estados → cidades publicadas → vizinhas publicadas → estado → pilar; breadcrumb em todas; os 9 artigos por cidade já existentes seguem a decisão da seção 11, item 1. A home e o rodapé linkam o hub.

**Medição:** CTA WhatsApp das páginas de cidade com identificação da cidade (parâmetro `utm`/`text` da mensagem pré-preenchida e evento GA4 próprio, no padrão do `click_whatsapp_cta_blog`; o tutorial está em `docs/tutorial-rastreamento-cliques-whatsapp-...md`). Search Console: filtro por prefixo `/visto-americano/`, por estado e por lote.

---

## 9. Publicação em lotes


| Fase | O que sai                                                                                                                                             | Critério para avançar                                         |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 0    | Pilar publicado (pelo fluxo atual do blog)                                                                                                            | Indexado; medir 3–4 semanas                                    |
| 1    | Hub + 27 estados (só os com texto real)                                                                                                              | Indexação sem "Rastreada, não indexada" em massa             |
| 2    | Lote 1: Campinas (ainda sem página) e as 9 cidades que já têm artigo, se houver dados reais; completar até 10–20 com as de mais clientes/demanda | 3–4 semanas de dados no Search Console                         |
| 3+   | Lotes de 10–20                                                                                                                                       | Só se o lote anterior estiver sendo indexado e gerando cliques |

Sinal de alerta que **pausa** os lotes: aumento de "Descobertas, não indexadas"/"Rastreada, não indexada" nas páginas novas, ou queda de impressões no site. Reverter = trocar `status` para `removida` e publicar.

Sitemap: as páginas estáticas entram sozinhas no `sitemap-0.xml`; cada lote se acompanha pelo filtro de prefixo no Search Console. O limite de 50 mil URLs por sitemap não é problema neste volume. Dá para pedir indexação do hub e dos estados manualmente; para as cidades, o sitemap basta.

Escala técnica: o build estático dá conta de centenas de páginas sem mudar nada (o `emprego` já faz o mesmo). Milhares só entram se passarem no gate; se um dia forem muitas, o modo sob demanda (`RENDER_MODE`) que já existe para o blog pode ser estendido.

---

## 10. O que o Edgar precisa fornecer

1. **Nome jurídico/fantasia da empresa** como deve aparecer (hoje o site usa "Fast Vistos"; confirmar razão social/CNPJ para a página Sobre e rodapé).
2. **Modelo de atendimento**: online em todo o Brasil? Presencial só em Campinas? Visitas? Isso muda o texto e o schema de todas as páginas.
3. **Lista de cidades prioritárias** (onde há clientes ou demanda) e, para cada uma: nº de clientes reais, período de apuração, depoimento com autorização.
4. **Fonte oficial** para distância/tempo até o consulado/CASV (ou aprovar o uso de rota do Google Maps como fonte, com data).
5. **3 FAQs locais** por cidade (posso rascunhar, mas o Edgar valida os fatos).
6. **Decisão sobre os 9 artigos por cidade atuais** (recomendação na seção 11, item 1) e consulta deles no Search Console (impressões, cliques e posição), que o banco não tem.
7. **Autorização para o plano de lotes** e quem monitora o Search Console.
8. ~~Acesso aos artigos do banco~~ (feito em 15/12/2026).

---

## 11. Perguntas abertas (o repositório não responde)

1. **O que fazer com os 9 artigos por cidade?** Recomendação: manter no ar por enquanto e não criar outros no mesmo modelo. Quando a página `/visto-americano/sp/<cidade>/` passar no gate e for publicada, aproveitar o que o artigo tem de próprio e redirecioná-lo (301) para ela, para cada cidade ter *uma* página principal. Antes, conferir cada URL no Search Console: se alguma já ranqueia bem, deixá-la por último. O artigo de Manaus (`moradores-manaus-passo-a-passo-visto-americano-preparar-viagem`) só entra nessa conta se Manaus ganhar página.
2. **Redirecionamentos e 410** (respondido): são regras por URL em `sites/000-fastvistos.conf`, no repositório `reverse-proxy-config` (`return 301 …` e `return 410`, com `error_page 410 /410/`).
3. **Existe CASV em Campinas?** Há palavras-chave "casv campinas" em `seo/`, mas o arquivo é só de consultas, não de fato oficial. Confirmar no site oficial dos vistos dos EUA antes de escrever qualquer texto.
4. **`sync-blog.js` e rotas novas**: pelo `CLAUDE.md` ele não toca páginas fora de `blog/`, mas só um build confirma que `pages/visto-americano/` e `lib/cidades-seo.ts` não são sobrescritos ou apagados.
5. **Componente WhatsApp** (`components/Whatsapp.astro`) e o evento de clique: não li o conteúdo; confirmar como passar a cidade no evento.
6. **`aggregateRating` 5 / 300** no `site-config.ts`: confirmar que o número é real e atualizado antes de qualquer reaproveitamento em novas páginas.
7. **Página Sobre (E-E-A-T)** está no `BACKLOG.md` e ainda não existe. Recomendo fazê-la antes ou junto da Fase 1, porque páginas locais sem uma página institucional forte perdem credibilidade.
8. **Política do Google**: o risco de conteúdo em escala/doorway é conhecido, mas confirmo o texto atual das políticas antes de lançar o lote 1, se o Edgar quiser.

---

## 12. Ordem de execução sugerida

1. Responder as perguntas 1, 3 e 6 (Edgar) e ver os 9 artigos no Search Console.
2. Publicar o pilar pelo fluxo atual do blog. Antes, definir o papel de dois artigos que disputam a mesma intenção: `fast-vistos-assessoria-de-vistos-que-voce-pode-confiar` e `por-que-esta-mais-dificil-conseguir-o-visto-americano-e-como-um-despachante-pode-ajudar` (reescrever um deles como pilar ou linkar os dois para ele).
3. Fazer a página Sobre.
4. Implementar `cidades-seo.ts`, validador, rotas e template (um PR; sem dados reais ainda, só 2–3 cidades de teste com `status = rascunho`).
5. Preencher o lote 1 (10–20 cidades) e publicar.
6. Medir 3–4 semanas; decidir o lote 2.
