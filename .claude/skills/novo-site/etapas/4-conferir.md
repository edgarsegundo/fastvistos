# 4. Conferir

## Automático
```bash
node isca.mjs verificar <slug>
```
Corrija e repita até aprovar (nas pastas da empresa). Depois:

```bash
cd fabrica && node revisao/consolidar.mjs isca:<slug>
```
Roda regras, axe, uilint, vlint, layout-inspector, `impeccable detect` e o verificar. Ferramenta que "não
rodou" precisa ser dita no relatório.

Depois compara com a **linha de base do modelo** (`templates/<nome>/linha-de-base/`): achado que o modelo
também tem vai para o fim da lista, marcado (conserto é no modelo, com o aceite do dono); recusado no modelo
entra em "já recusados"; e a tela mostra as seções que saíram, encurtaram ou entraram, com o botão "Modelo".
Se o consolidar avisar que não há base, rode `node fabrica/revisao/linha-de-base.mjs <nome>`.

## Gosto e olhar (você roda e escreve)
- `impeccable critique` e `impeccable audit` (skill `impeccable`) sobre a prévia; `design-taste-frontend` com
  `look.mjs`.
- Abra com Read, em `dist/site-isca-verificacao/<slug>/`, `home-1280.png`, `home-360.png` e `blog-360.png`:
  logo, cortes de foto e rostos, nome longo, cores. Aprovação automática não julga se está bonito ou coerente.
- Repaginação: `cd fabrica && node inspecao/fatos.mjs isca:<slug>` (todo achado é corrigido ou explicado).

Cada sugestão vira um item em `fabrica/revisoes/<slug>/propostas.json`, uma mudança por item:

```json
[{"id": "titulo-menor", "grupo": "Abertura", "titulo": "Diminuir o título", "motivo": "4 linhas no celular",
  "origem": "critique", "alvo": "h1", "conserto": "o que mudar no código",
  "ops": [{"tipo": "css", "css": "h1{font-size:2rem}"}], "confianca": "gosto", "conflito": "tamanho-titulo"}]
```
`ops` (css, remover, atributo) é a prévia na tela; `conflito` igual marca os lados A e B. Não proponha de
novo o que o dono já recusou (os `decisoes.json` de `fabrica/`).

## O que mais rodar
| Quando | O que |
|---|---|
| Sempre | tudo acima e `fontes.md` |
| Se for repaginação | `fatos.mjs` |
| Seção saiu ou encurtou, ou a paleta mudou muito | agente `inspetor-layout`, `planta.mjs`, `look.mjs` |
| Modelo novo | também `inspetor-layout`, `planta.mjs` (original x nosso) e `testar-template` |
| Modelo já validado | não roda `dembrandt`, `designlang`, ficha de direção nem `testar-template` |

Em cada emenda entre seções (ainda mais onde algo saiu): fundos que se misturam, painel colado, respiro em
dobro ou sumido. Defeito que passou e o dono apontou vira regra em `fabrica/inspecao/regras.mjs` (teste que
pega o caso) e entrada em `inspecao/HISTORICO.md`; se for do modelo, corrija no modelo.
