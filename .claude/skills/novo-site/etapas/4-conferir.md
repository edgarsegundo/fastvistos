# 4. Conferir

## Automático
```bash
node isca.mjs verificar <slug>
```
Corrija e repita até aprovar (nas pastas da empresa). Depois:

```bash
cd fabrica && node revisao/consolidar.mjs isca:<slug>
```
Roda regras, axe, uilint, vlint, layout-inspector, `impeccable detect` (computador e celular), o conserto
automático do Impeccable (só mostra) e o verificar. Ferramenta que "não rodou" precisa ser dita no relatório.

Depois compara com a **linha de base do modelo** (`templates/<nome>/linha-de-base/`): achado que o modelo
também tem vai para o fim da lista, marcado (conserto é no modelo, com o aceite do dono); recusado no modelo
entra em "já recusados"; e a tela mostra as seções que saíram, encurtaram ou entraram, com o botão "Modelo".
Se o consolidar avisar que não há base, rode `node fabrica/revisao/linha-de-base.mjs <nome>`.

## Só o que quebra você conserta sem perguntar
Quebra: não compila, imagem não aparece, rolagem lateral, e o que o `verificar` exige para publicar. **Todo o
resto fica como está** e vai para a revisão, mesmo que você ache melhor mudar. Anote cada conserto, com antes e
depois em uma frase sem jargão, em `fabrica/revisoes/<slug>/corrigido.md` (a tela mostra).

## Olhar
Abra com Read, em `dist/site-isca-verificacao/<slug>/`, `home-1280.png`, `home-360.png` e `blog-360.png`:
logo, cortes de foto e rostos, nome longo, cores. Aprovação automática não julga se está bonito ou coerente.
Rode também `design-taste-frontend` com `look.mjs` sobre a prévia; o que ele sugerir vira proposta sem `ops`.
Repaginação: `cd fabrica && node inspecao/fatos.mjs isca:<slug>` (todo achado é corrigido ou explicado).

## Critique e polish: só em modelo novo, na demonstração `zz-<modelo>`
Modelo já existente não roda nenhum dos dois. Nesta ordem, com a skill `impeccable`:
1. `critique` sobre a prévia; grave o resultado em `fabrica/revisoes/zz-<modelo>/critique.md`.
2. `polish`, partindo do critique, **sem editar nenhum arquivo**: cada mudança que ele faria vira um item de
   `propostas.json` com `"origem": "polish"` e a prévia em `ops` (obrigatória quando a mudança é visual; o que
   muda estrutura ou texto e não cabe em `ops` diz isso no `motivo`). Resumo em `polish.md`.

## Propostas
Vão em `fabrica/revisoes/<slug>/propostas.json`, uma mudança por item:

```json
[{"id": "titulo-menor", "grupo": "Abertura", "titulo": "Diminuir o título", "motivo": "4 linhas no celular",
  "origem": "polish", "alvo": "h1", "conserto": "o que mudar no código",
  "ops": [{"tipo": "css", "css": "h1{font-size:2rem}"}], "confianca": "gosto", "conflito": "tamanho-titulo"}]
```
`ops` (css, remover, atributo) é a prévia na tela e **só vai no `polish`**; sugestão de outra origem (critique,
inspetor, o seu olhar) vai sem `ops`. `conflito` igual marca os lados A e B. Não proponha de novo o que o dono
já recusou (os `decisoes.json` de `fabrica/`).

## Mexeu fora da empresa?
Mudou `comum/` ou uma ferramenta: rode `node isca.mjs testar-template <nome>` para **cada** visual de
`templates/` e diga o resultado.

## O que mais rodar
| Quando | O que |
|---|---|
| Sempre | verificar, consolidar, olhar e `fontes.md` |
| Se for repaginação | `fatos.mjs` |
| Seção saiu ou encurtou, ou a paleta mudou muito | agente `inspetor-layout`, `planta.mjs`, `look.mjs` |
| Modelo novo | também `critique`, `polish`, `inspetor-layout`, `planta.mjs` (original x nosso) e `testar-template` |
| Modelo já validado | não roda `critique`, `polish`, `dembrandt`, `designlang`, ficha de direção nem `testar-template` |

Em cada emenda entre seções (ainda mais onde algo saiu): fundos que se misturam, painel colado, respiro em
dobro ou sumido. Defeito que passou e o dono apontou vira regra em `fabrica/inspecao/regras.mjs` (teste que
pega o caso) e entrada em `inspecao/HISTORICO.md`; se for do modelo, corrija no modelo.
