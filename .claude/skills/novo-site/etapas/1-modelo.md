# 1. Criar um modelo (template Astro) a partir de um link

O modelo **não leva nenhum dado de cliente**.

## Entender a referência
Pasta de trabalho: `fabrica/revisoes/zz-<modelo>/referencia/` (fora do Git). Se o link for uma vitrine
(ex.: TemplateMonster), use o endereço de dentro do iframe.

```bash
node fabrica/inspecao/planta.mjs URL > fabrica/revisoes/zz-<modelo>/referencia/planta.txt
```

Dentro de `referencia/` (os comandos rodam de `fabrica/inspecao/vendor`, ajuste o caminho de saída):
`npx --no-install dembrandt URL --save-output --design-md --screenshot dembrandt.png` e
`npx --no-install designlang URL -o designlang --system-chrome --no-prompts --screenshots`.
Olhe o print da página inteira. Se `dembrandt` e `designlang` discordarem (cor, fonte), é um conflito: mostre.

## Ficha de direção
Skill `design-taste-frontend` (`ui-ux-pro-max` só sem referência): cores, fontes, ordem das seções. A
referência vale mais que o gosto das ferramentas. Siga sem pedir aprovação da ficha (o dono pode ligar isso).

## Montar
Antes de escrever CSS ou texto, leia `.claude/skills/impeccable/reference/craft-floor.md` e siga: evita o erro em
vez de consertar depois. O pedido do dono e a referência valem mais que ele.

- Copie `templates/fastvistos/` para `templates/<nome>/` (estrutura que o `promover` entende) e registre em
  `templates/index.ts`. `templates/mostruario/` é o exemplo de HTML convertido com blocos opcionais.
- Obrigatório para o `promover`: `paginas/{Home,Blog,Artigo,Privacidade}.astro` (e `Base.astro` se houver),
  `blocos/Rodape.astro` com o parágrafo "Prévia de demonstração", `blocos/BlogHome.astro`.
- Editor, convite de assinatura e `noindex` vêm do `comum/Layout.astro`: não repita no template.
- CSS só sob a classe do template (a rota é única para todas as empresas).
- `schema.mjs` (limites, imagens, `export const AREA` se for de um ramo com kit) e `exemplo/` fictício.
- Bloco novo: campo opcional em `comum/tipos.ts` e o nome do bloco em `comum/editaveis.mjs` (senão o cliente
  não consegue editá-lo).
- **Todas as seções do original, sem resumir**, com a mesma contagem de itens; liste e confira uma a uma.
  Inspirar-se sem copiar: nada de HTML, CSS, textos, imagens ou logo do original.
- Fotos: só Pexels, só adultos (olhe todas), anotando a origem. Números e depoimentos entram como exemplo.
- Menu visível no celular; foto horizontal em caixa horizontal.
- **Só é link o que tem destino próprio.** Item de lista, tag, área de atuação ou nome em coluna é texto
  (`<span>`/`<li>`), mesmo que no original pareça link: não copie o `href`. Nada de `href="#"` nem vários
  itens apontando para a mesma âncora (`regras.mjs` R6 acusa; é erro, não gosto).

## Conferir
```bash
node fabrica/inspecao/planta.mjs URL http://localhost:3900/zz-<modelo>/
node isca.mjs criar zz-<modelo> --template <nome> --demo
node isca.mjs testar-template <nome>
```
Ponha a descrição em `templates/catalogo.json` e gere a miniatura:
`node fabrica/revisao/miniaturas.mjs <nome>` (de novo se o desenho mudar).
Com o modelo aprovado, grave a linha de base dele: `node fabrica/revisao/linha-de-base.mjs <nome>` (leva as
recusas de `revisoes/zz-<nome>/`; refaça sempre que o modelo mudar).

O modelo aprovado fica no catálogo; a empresa de demonstração `zz-<modelo>` é a vitrine dele (não publique).

## Sem empresa
Etapa 4 (alvo `isca:zz-<modelo>`) e etapa 5.

## Com empresa: uma revisão só
1. Etapa 4 na demonstração `zz-<modelo>`, **sem parar para o dono** e com `critique` e `polish`: conserte só o que
   quebra. O resto fica como proposta.
2. Grave a base provisória: `node fabrica/revisao/linha-de-base.mjs <nome>`.
3. Siga para o site da empresa (etapas 2 a 5). A revisão é a dele; o que também está no modelo aparece marcado, e
   as propostas da demonstração (polish e
   critique) vão junto para o `propostas.json` da empresa, e o `corrigido.md` também.
4. O dono aprovando, vale o modelo: aplique os consertos aceitos no template e grave a base de novo.
