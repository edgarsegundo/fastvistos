# Histórico das ferramentas de inspeção
Nenhuma ferramenta sai por causa de uma rodada só. Acrescentar uma entrada por modelo inspecionado.
Relatórios completos em `historico/`. Rodar: `./inspecionar.sh URL rotulo`.

## 2026-12-28, modelo 001 (cópia com 7 defeitos conhecidos em `teste/`)
| Defeito | regras+axe | uilint | vlint | layout-inspector |
|---|---|---|---|---|
| D1 bloco colado (real) | sim | não | não | não |
| D2 texto vazando | sim | sim | sim | sim |
| D3 cartão 3px desalinhado | não | sim | não | não |
| D4 espaço diferente | não | sim | não | não |
| D5 contraste fraco | sim | sim | sim | não |
| D6 imagem quebrada | sim | não | sim | não |
| D7 cartões sobrepostos | não | não | não | sim |

Ruído na versão sem defeitos plantados:
- uilint: 20 erros e 4 avisos, em boa parte diferenças de espaço que são intencionais (não conferidos um a um).
- layout-inspector: 32 avisos, os vistos são legenda sobre foto (intencional).
- vlint: 5 achados no celular; 3 de contraste reais, 1 de alinhamento falso, 1 porque ele bloqueia as fontes do Google (mede com fonte substituta; liberar com `--allow fonts.googleapis.com` e `fonts.gstatic.com`).
- regras+axe: só contraste (real). A regra R1 deu 2 alarmes falsos na primeira versão; corrigida contando o respiro interno da seção vizinha.

Cuidados: `vlint` e `layout-inspector` no npm são outros projetos; usar os de `vendor/`.

## 2026-12-28, modelo 001, agente inspetor
- Achou 11 defeitos reais (menu sumindo no celular, legenda sobre rosto, rosto cortado, foto de aparência jovem demais, mesma pessoa com dois nomes, respiro dobrado, fotos gigantes em 768px, contraste, link morto, frase repetida). Todos por olho, medição ou leitura do HTML.
- Nenhum aviso de uilint, layout-inspector, vlint ou axe apontou defeito nesta rodada.
- Ruído conhecido: uilint acusa vazamento em `<details>` fechado; layout-inspector acusa legenda sobre foto; vlint acusa a faixa de aviso de ponta a ponta.
- Regra: aviso só vira conserto depois de confirmado no print ou por medida; guardar cópia antes.
- Ainda aberto: foto3 é horizontal (900x506) usada em caixa vertical.

## 2026-12-29, cliente Zenith (/repaginar), apontado pelo Edgar
- Painel da abertura encostado na faixa seguinte, da mesma cor. Causa: a faixa de marcas do modelo 002 foi retirada por falta de conteúdo, e era ela que dava o respiro.
- Passou porque R4 compara só o fundo das seções e R1 só blocos de primeiro nível.
- Criada a R5 (painel com fundo próprio a menos de 32px da borda da faixa). Pega a Zenith; não acusa 001, 002, 003 nem o teste da padaria.

## 2026-12-30, cliente Zenith, apontado pelo Edgar
- Os itens do painel da abertura eram links, todos para `#servicos`: pareciam ter página própria e não tinham.
  Causa: o modelo `mostruario` herdou os links do HTML original. Viraram texto.
- Criada a R6 (link sem destino, âncora inexistente ou 3+ textos diferentes para a mesma âncora).
