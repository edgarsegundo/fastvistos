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
  `look.mjs`. Grave o resultado dos dois em `fabrica/revisoes/<slug>/critique.md` e `audit.md` (sem o arquivo, o
  passo conta como não feito).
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

## Conferir cada achado (obrigatório)
Para **todo** achado novo, olhe o trecho (print em `revisoes/<slug>/prova/` ou a página) e grave em
`fabrica/revisoes/<slug>/triagem.json`, pelo `id` do `achados.json`:

```json
{"074916a705": {"veredito": "falso", "motivo": "o escurecimento sobre a foto é o que deixa o texto legível"}}
```
`veredito`: `real`, `falso` ou `nao-sei`; `motivo` em uma frase sem jargão. Falso alarme continua na tela, só vai
para o fim. Não chute pelo tipo. Os ids que faltam saem em:

```bash
cd fabrica && node revisao/passos.mjs <slug>
```

## Mexeu fora da empresa?
Mudou `comum/` ou uma ferramenta: rode `node isca.mjs testar-template <nome>` para **cada** visual de
`templates/` e diga o resultado.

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
