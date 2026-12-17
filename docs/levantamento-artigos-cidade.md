# Levantamento: artigos por cidade — fastvistos

Feito em 15/12/2026 por leitura do banco (só `SELECT`, pelo túnel `fv-db`) e consulta às páginas no ar. Nada foi alterado no banco, no código ou no site. Complementa `docs/plano-seo-cidades.md`.

## 1. Artigos de assessoria por cidade (9)

Todos estão no tópico "Dicas Sobre o Visto Americano", `type = public`, com `faq_json` de 4 perguntas, no `sitemap-blog.xml` e respondendo 200. O tópico "Assessoria por cidade" **não existe** no banco. Datas em UTC. O `modified` é igual em todos (20/07/2026) e coincide, em segundos, com a importação do Analytics: não indica revisão do texto.

"Palavras" é a contagem bruta de `content_md`; "prosa" tira o bloco HTML de avaliações e os blocos `RelatedArticle`.

| Cidade | Título | URL | Publicado | Modificado | Palavras | Prosa | FAQ |
|---|---|---|---|---|---|---|---|
| Indaiatuba | Assessoria para Visto Americano em Indaiatuba-SP | https://fastvistos.com.br/blog/assessoria-para-visto-americano-em-indaiatuba-sp/ | 2026-03-03 | 2026-07-20 | 911 | 722 | 4 |
| Itatiba | Assessoria para Visto Americano em Itatiba-SP | https://fastvistos.com.br/blog/assessoria-para-visto-americano-em-itatiba-sp/ | 2026-03-03 | 2026-07-20 | 894 | 705 | 4 |
| Jaguariúna | Assessoria para Visto Americano em Jaguariúna-SP | https://fastvistos.com.br/blog/assessoria-para-visto-americano-em-jaguariuna-sp/ | 2026-03-03 | 2026-07-20 | 937 | 748 | 4 |
| Jundiaí | Assessoria para Visto Americano em Jundiaí-SP | https://fastvistos.com.br/blog/assessoria-para-visto-americano-em-jundiai-sp/ | 2026-03-03 | 2026-07-20 | 862 | 673 | 4 |
| Mogi Guaçu | Assessoria para Visto Americano em Mogi Guaçu-SP | https://fastvistos.com.br/blog/assessoria-para-visto-americano-em-mogi-guacu-sp/ | 2026-03-03 | 2026-07-20 | 870 | 705 | 4 |
| Paulínia | Assessoria para Visto Americano em Paulínia-SP | https://fastvistos.com.br/blog/assessoria-para-visto-americano-em-paulinia-sp/ | 2026-03-03 | 2026-07-20 | 931 | 742 | 4 |
| Piracicaba | Assessoria para Visto Americano na região de Piracicaba-SP | https://fastvistos.com.br/blog/assessoria-para-visto-americano-na-regiao-de-piracicaba-sp/ | 2026-03-03 | 2026-07-20 | 876 | 755 | 4 |
| Valinhos | Assessoria para Visto Americano na cidade de Valinhos/SP | https://fastvistos.com.br/blog/assessoria-para-visto-americano-na-cidade-de-valinhos-sp/ | 2026-03-03 | 2026-07-20 | 961 | 772 | 4 |
| Vinhedo | Assessoria para Visto Americano em Vinhedo/SP | https://fastvistos.com.br/blog/assessoria-para-visto-americano-em-vinhedo-sp/ | 2026-03-03 | 2026-07-20 | 1048 | 859 | 4 |

Campinas, a cidade da sede, **não tem** artigo próprio.

## 2. Outros artigos que citam cidade ou serviço no título

| Artigo | URL | Tópico | Publicado | Modificado | Palavras | FAQ | Observação |
|---|---|---|---|---|---|---|---|
| Moradores de Manaus: Passo a Passo para Preparar o Visto Americano Antes da Viagem | https://fastvistos.com.br/blog/moradores-manaus-passo-a-passo-visto-americano-preparar-viagem/ | Notícias | 2026-05-14 | 2026-07-20 | 1040 | não | Manaus: guia voltado a moradores, a única sobreposição possível com uma futura página de cidade |
| Porto Alegre concentra a maior fila para visto americano no Brasil | https://fastvistos.com.br/blog/porto-alegre-concentra-maior-fila-para-visto-americano-no-brasil/ | Notícias | 2026-09-24 | 2026-09-24 | 1788 | não | Porto Alegre: notícia |
| Agendamento do visto dos EUA em São Paulo pode exigir espera de 176 dias | https://fastvistos.com.br/blog/agendamento-visto-eua-sao-paulo-espera-176-dias/ | Notícias | 2026-11-11 | 2026-11-11 | 1375 | não | São Paulo: notícia |
| Entrevista para visto dos EUA em São Paulo só tem datas para abril de 2027 | https://fastvistos.com.br/blog/entrevista-visto-eua-sao-paulo-datas-abril-2027/ | Notícias | 2026-11-06 | 2026-11-06 | 1485 | não | São Paulo: notícia |
| EUA voltam a atender em Brasília e nos consulados no Brasil após suspensão por segurança | https://fastvistos.com.br/blog/eua-voltam-atender-em-brasilia-e-nos-consulados-no-brasil-apos-suspensao-por-seguranca/ | Notícias | 2026-10-05 | 2026-10-05 | 2092 | não | Brasília: notícia |
| Nova sede do Consulado dos EUA no Rio deve começar a atender em 2028 | https://fastvistos.com.br/blog/nova-sede-consulado-eua-rio-atendimento-2028/ | Notícias | 2026-10-16 | 2026-10-16 | 1333 | não | Rio de Janeiro: notícia |
| Tempo para conseguir visto americano no Brasil muda conforme a cidade e vai de 15 a 75 dias | https://fastvistos.com.br/blog/tempo-para-conseguir-visto-americano-no-brasil-muda-conforme-a-cidade-e-vai-de-15-a-75-dias/ | Notícias | 2026-09-21 | 2026-09-21 | 1622 | não | Várias cidades: notícia |
| Fast Vistos: Assessoria de Vistos que Você Pode Confiar | https://fastvistos.com.br/blog/fast-vistos-assessoria-de-vistos-que-voce-pode-confiar/ | Dicas Sobre Viagem | 2025-11-12 | 2026-07-20 | 973 | sim | Sem cidade: institucional, concorre com o pilar |
| Por Que Está Mais Difícil Conseguir o Visto Americano — e Como um Despachante Pode Ajudar | https://fastvistos.com.br/blog/por-que-esta-mais-dificil-conseguir-o-visto-americano-e-como-um-despachante-pode-ajudar/ | Dicas Sobre o Visto Americano | 2025-10-22 | 2026-07-20 | 1520 | sim | Sem cidade: "despachante", concorre com o pilar |
| Brasileiros podem obter visto americano em 30 dias com ajuda de agência especializada | https://fastvistos.com.br/blog/brasileiros-visto-americano-30-dias-agencia-agiliza/ | Notícias | 2026-07-16 | 2026-07-16 | 1327 | não | Sem cidade: notícia sobre agência |

Ficaram de fora os textos sobre destinos (Orlando, Nova York, etc.), que não são de cidade de origem do cliente. Há também um artigo removido, "Fechamento do Consulado de Porto Alegre".

## 3. Tópicos do blog (`blog_topic`)

| Tópico | Slug | Artigos não removidos | Com data de publicação já vencida | Removidos | Situação do tópico |
|---|---|---|---|---|---|
| Últimas Notícias | ultimas-noticias | 0 | 0 | 2 | removido |
| Notícias | noticias-fast | 209 | 203 | 1 | ativo |
| Dicas Sobre o Visto Americano | dicas-sobre-o-visto-americano | 34 | 31 | 14 | ativo |
| Dicas Sobre o Visto Mexicano | dicas-sobre-o-visto-mexicano | 2 | 2 | 0 | ativo |
| Dicas Sobre Viagem | dicas-sobre-viagem | 7 | 7 | 0 | ativo |
| Disney + Orlando | disney-orlando-fast | 110 | 110 | 0 | ativo |

Total: 362 artigos não removidos.

## 4. Visualizações

Há dados do Google Analytics em `blog_article.analytics_metadata`, importados em 13/07/2026 e 20/07/2026 (abaixo, a segunda). O banco **não guarda o período** coberto pelo relatório, e não há nada depois de julho. `vt_visitor` e `vt_lead` aparecem vazias na estimativa do MySQL; `blog_analytics_query` só guarda a configuração da consulta.

| Cidade | Visualizações | Usuários | Engajamento médio por usuário (s) |
|---|---|---|---|
| Jundiaí | 15 | 10 | 61 |
| Paulínia | 12 | 8 | 36 |
| Piracicaba | 10 | 5 | 57 |
| Jaguariúna | 8 | 6 | 21 |
| Vinhedo | 7 | 6 | 60 |
| Itatiba | 6 | 4 | 54 |
| Mogi Guaçu | 5 | 2 | 79 |
| Indaiatuba | 4 | 3 | 2 |
| Valinhos | 1 | 1 | 0 |

Soma das 9 cidades: **68** de 3404 visualizações dos 141 artigos com dados (2.0%). Para comparar: o artigo de status do visto tem 996; o de Manaus, 2; "Fast Vistos: Assessoria de Vistos que Você Pode Confiar", 3; "…Como um Despachante Pode Ajudar", 3. Os demais da seção 2 não têm dados. Impressões e posição no Google não estão no banco: só no Search Console.

## 5. Duplicatas e similaridade

Nenhuma cidade tem mais de um artigo de assessoria. Os 9 títulos seguem a mesma fórmula ("Assessoria para Visto Americano em/na … SP"), e as 9 meta descriptions são idênticas, exceto pelo nome da cidade.

Método: trechos de 5 palavras seguidas, sem acento e em minúsculas, só na prosa. "Em comum" = trechos comuns ÷ união dos dois textos; "do menor" = comuns ÷ trechos do texto menor. São 36 pares.

- Média: **12.8%** em comum (23.2% do menor). Entre os outros artigos do mesmo tópico com "visto" no slug, a média é 1,4%.
- Com o texto bruto, incluindo o bloco de avaliações e os links relacionados iguais em quase todos, a média sobe para 27,9% (máximo 39,3%).

| Par | Em comum | Do menor |
|---|---|---|
| Jaguariúna × Itatiba | 23.2% | 39.0% |
| Paulínia × Jaguariúna | 22.3% | 36.9% |
| Indaiatuba × Jaguariúna | 22.0% | 36.9% |
| Paulínia × Indaiatuba | 21.5% | 35.8% |
| Piracicaba × Itatiba | 18.1% | 31.8% |
| Indaiatuba × Itatiba | 17.7% | 30.5% |
| Valinhos × Itatiba | 17.6% | 31.4% |
| Paulínia × Itatiba | 17.5% | 30.6% |
| Piracicaba × Jaguariúna | 17.1% | 29.3% |
| Valinhos × Piracicaba | 14.7% | 26.0% |
| Valinhos × Indaiatuba | 14.6% | 26.5% |
| Piracicaba × Indaiatuba | 14.2% | 25.5% |
| Piracicaba × Paulínia | 14.1% | 25.0% |
| Mogi Guaçu × Jaguariúna | 14.0% | 25.4% |
| Mogi Guaçu × Itatiba | 13.8% | 24.3% |
| Valinhos × Paulínia | 13.3% | 24.0% |
| Valinhos × Jaguariúna | 13.0% | 23.2% |
| Piracicaba × Mogi Guaçu | 12.0% | 22.1% |
| Mogi Guaçu × Indaiatuba | 11.5% | 20.8% |
| Vinhedo × Itatiba | 11.0% | 22.3% |
| Vinhedo × Piracicaba | 11.0% | 21.3% |
| Paulínia × Mogi Guaçu | 11.0% | 20.2% |
| Jundiaí × Itatiba | 10.5% | 19.3% |
| Vinhedo × Valinhos | 10.1% | 19.5% |
| Jundiaí × Jaguariúna | 9.8% | 18.9% |
| Jundiaí × Mogi Guaçu | 9.5% | 17.7% |
| Valinhos × Mogi Guaçu | 9.2% | 17.7% |
| Vinhedo × Indaiatuba | 8.5% | 17.4% |
| Vinhedo × Jaguariúna | 8.5% | 16.9% |
| Jundiaí × Paulínia | 8.3% | 16.1% |
| Vinhedo × Mogi Guaçu | 8.1% | 16.8% |
| Jundiaí × Indaiatuba | 7.8% | 14.9% |
| Vinhedo × Paulínia | 7.6% | 15.4% |
| Piracicaba × Jundiaí | 5.9% | 11.8% |
| Valinhos × Jundiaí | 5.8% | 11.8% |
| Vinhedo × Jundiaí | 5.0% | 11.0% |

Quanto de cada artigo se repete em pelo menos um dos outros 8. "Exclusivas" são as palavras fora de qualquer trecho repetido; a última coluna compara com a regra de ~250 do plano.

| Cidade | Trechos repetidos | Palavras exclusivas | ≥ 250? |
|---|---|---|---|
| Indaiatuba | 49% | 166 | não |
| Itatiba | 60% | 147 | não |
| Jaguariúna | 56% | 173 | não |
| Jundiaí | 25% | 362 | sim |
| Mogi Guaçu | 34% | 310 | sim |
| Paulínia | 47% | 230 | não |
| Piracicaba | 44% | 236 | não |
| Valinhos | 40% | 301 | sim |
| Vinhedo | 26% | 465 | sim |

**Avaliação (minha leitura, não um limite do Google):** não são cópias literais, mas repetem a estrutura e boa parte das frases. Li por inteiro Itatiba, Jaguariúna e Jundiaí: o que muda é um perfil genérico da cidade, sem número de clientes, depoimento local, distância ou endereço. O risco é mais de página-ponte do que de cópia. O grupo mais parecido é Itatiba, Jaguariúna, Paulínia e Indaiatuba; os mais próprios são Vinhedo e Jundiaí.

FAQ: "A assessoria garante aprovação?" aparece nos 9; "Quanto tempo leva o processo para quem mora em …?" em 7; "Preciso ir até Campinas para contratar a assessoria?" em 6.

## 6. Links internos

- No texto dos artigos, **nenhum** link aponta para os 9 (nem por slug, nem por bloco `RelatedArticle`). A home também não os cita.
- Eles recebem links pelo `/blog/` e pelos "artigos relacionados" (tabela `blog_article_related_articles`):

| Artigo de origem | Cidades ligadas |
|---|---|
| Guia Completo para Obter o Visto Americano | Indaiatuba, Itatiba, Jaguariúna, Jundiaí, Mogi Guaçu, Paulínia, Piracicaba, Valinhos, Vinhedo |
| Por Que Está Mais Difícil Conseguir o Visto Americano — e Como um Despachante Pode Ajudar | Indaiatuba, Itatiba, Jaguariúna, Jundiaí, Mogi Guaçu, Paulínia, Piracicaba, Valinhos, Vinhedo |
| Guia Completo do CASV para Solicitação de Visto Americano em 2026 | Jaguariúna, Mogi Guaçu, Paulínia, Vinhedo |
| Quais documentos levar no CASV em 2026 | Indaiatuba, Piracicaba, Valinhos |
| Como Acompanhar a Entrega do Passaporte Após Aprovação do Visto Americano (interno, sem data) | Jundiaí |
| Como Salvar e Imprimir a Confirmação do DS-160 Corretamente | Itatiba |
| Dicas Valiosas para Aumentar suas Chances de Aprovação do Visto Americano | Paulínia |
| Documentos, Entrevista e Retirada de Passaporte no CASV: Guia Completo e Atualizado | Jundiaí |

- Nenhum artigo de cidade se relaciona com outro artigo de cidade. Todos apontam para "Guia Completo para Obter o Visto Americano" e para "Por Que Está Mais Difícil…", entre outros guias.

## 7. Observações

1. **Canonical sem barra final.** Nos 9 artigos, o `canonical` no ar é a URL sem `/`, enquanto o sitemap usa a versão com `/`. Testei Itatiba e Jundiaí: a URL sem `/` responde 301 para a com `/`. O código que monta a URL é comum a todos os artigos (`multi-sites/core/pages/blog/[...slug].astro:81`). Vale corrigir à parte.
2. **`metatitle` com código sem sentido** (ex.: `SSRPRVSTMRKNMTTBSP`) nos 9 artigos e em 51 no total. Nas 9 páginas o `<title>` sai certo, com o título do artigo.
3. **"299 avaliações" fixo no texto**, enquanto o `site-config.ts` usa 300.
4. **Frases a validar:** a meta description promete "retirada de passaporte em domicílio", e 8 dos 9 textos (todos menos Vinhedo) falam em "alto índice de aprovação" sem número.
5. **Artigo de teste:** "TESTE DIAGNOSTICO - pode apagar" (`teste-diagnostico-pode-apagar`) ainda está no banco, como interno e sem data.
