# Fábrica de modelos

Veio do `~/Repos/templates-lab` (fase 1 de `docs/fabrica-de-sites-fluxo.html`). Uso: `./fabricar.sh` (sem fase
mostra a ajuda), pela skill `/novo-site`. Modelos em `NNN-nome/`, clientes em `clientes/`
(fora do Git). O envio ao vitrine saiu.

## Instalar numa máquina nova

```bash
npm ci && (cd inspecao/vendor && npm ci && npx playwright install chromium)
(cd inspecao/vendor && git clone https://github.com/vaportown/vlint.git && cd vlint && git checkout f748211 && npm install && npm run build)
(cd inspecao/vendor && git clone https://github.com/Rixmerz/layout-inspector.git && cd layout-inspector && git checkout bbfc57b && uv sync && uv run playwright install chromium)
```

Essa sequência ainda não foi testada do zero: nesta máquina as pastas foram copiadas prontas. `vlint` e
`layout-inspector` não são os pacotes do npm de mesmo nome. Precisa de Node 22.18+ e `uv`.

## Repaginar (nas iscas)

`node inspecao/conteudo.mjs URL revisoes/<slug>` captura o site antigo; `node revisao/cores-isca.mjs <slug>` grava
as cores do modelo e as adaptadas (a tela mostra os botões e o "Site antigo"); `node inspecao/fatos.mjs
isca:<slug>` confere números, e-mails e links contra o antigo. Os comandos `capturar`, `cores`, `comparar`,
`editor` e `cliente` do `fabricar.sh` são do fluxo antigo, em HTML, e não entram na `/novo-site`.

## Revisão (consolidador)

`./fabricar.sh revisar NNN-nome` (modelo) ou `./fabricar.sh revisar isca:<slug>` (prévia de empresa) roda
regras, axe, uilint, vlint, layout-inspector, `impeccable detect` e, na empresa, o `isca verificar`; junta tudo
em `achados.json` e abre a tela. Três grupos: novos, já recusados antes e ruído conhecido
(`inspecao/ruido.json`, só por inteiro: um item com qualquer sinal fora do ruído fica em "novos"). Ferramenta
que não rodar aparece em vermelho. Sugeridos para aceitar: só erro confirmado (regra objetiva ou duas
ferramentas); nada é marcado sem clique.

Gosto (Taste, `impeccable critique`/`audit`, agente inspetor) não roda sozinho: a skill escreve em
`propostas.json` da pasta revisada. Campos opcionais: `ops` (prévia na tela), `conserto`, `confianca`,
`gravidade`, `conflito` (mesma chave = lados A e B, só um pode ser aceito), `feito` (a skill marca depois de
fazer no código; a tela deixa de reaplicar a prévia).

`./fabricar.sh final <alvo>` aplica as `ops` aceitas (modelos) e lista em `aceitos.md` o que precisa de
conserto no código (sempre, na prévia de empresa). Rodar `revisar` de novo reconfere: nos modelos ele passa a ler
`final/` (até `site/` mudar de novo; a tela diz qual página está aberta). Aceito que sumiu aparece em "Aceitos
que sumiram", e o que continua volta marcado.
