# 3. Montar

A empresa já foi criada no começo da etapa 2; aqui só se preenche.

Se o template é `dentista*`, leia `etapas/dentista.md` antes: muda os passos abaixo.

Antes de escrever texto ou mexer em CSS, leia `.claude/skills/impeccable/reference/craft-floor.md`; o pedido do
dono e a referência valem mais que ele.

## Marca

Com logo:

```bash
node isca.mjs logo <slug> "<arquivo ou URL https>"
```

Abra `public/site-isca/<slug>/logo.png` com Read, confirme que é o logo certo, preencha
`"logo": "logo.png"` e tire as cores dele. Sem logo (ou em dúvida): omita o campo e escolha uma paleta
adequada ao ramo. `marca` e `marcaEscura` precisam ser escuras (texto branco por cima).
O fundo do logo (claro ou escuro) é ajustado sozinho pelo template.
Sem logo, mas com "Foto do dentista (arquivo)" no prompt: use a foto como logo
(`node isca.mjs logo <slug> "<arquivo da foto>"`) e confira com Read que ficou legível.

## Textos (`dados.json`)

- Português do Brasil, direto, específico do ramo e da cidade.
- Nada inventado: preço, prazo, anos de mercado, clientes atendidos, garantia, certificação,
  depoimento, superlativo ("o melhor", "líder").
- FAQ: respostas só com dados confirmados; quando não souber, oriente a perguntar pelo WhatsApp.
- Telefone fixo não tem WhatsApp: botões e textos falam em "ligar".
- Troque todo `PREENCHER`. Bloco opcional sem conteúdo bom: apague o campo inteiro
  (`problema`, `comoFunciona`, `sobre`, `faq`). O `blog` é obrigatório: sem ele o `publicar` recusa.

## Fotos

Uma por imagem citada no `dados.json` e nos artigos, com busca em inglês:

```bash
node isca.mjs foto <slug> hero "car mechanic workshop"
node isca.mjs foto <slug> servico-1 "oil change car"
```

Nomes: `hero`, `sobre`, `servico-1` a `servico-6`, `blog-1` a `blog-6`. **Abra cada uma com Read.** Troque
(outro índice no 4º argumento, ou outra busca) se não for do ramo, mostrar marca ou letreiro de outra
empresa, ou parecer ser de outro país de forma evidente.

## Blog

Três artigos em `empresas/<slug>/blog/<slug-do-artigo>.md`:

```
---
titulo: Sem aspas, de 20 a 70 caracteres
resumo: Sem aspas, de 40 a 140 caracteres
imagem: blog-1.webp
data: AAAA-MM-DD
---
Texto com ## subtítulos.
```

Dicas úteis sobre o ramo, sem afirmar nada sobre a empresa e sem aconselhamento médico, jurídico ou
financeiro. Link interno só como `/<slug>/blog/<outro-artigo>/`.

## Repaginação
- Logo do site antigo (`node isca.mjs logo`), fotos dele em `public/site-isca/<slug>/` sem edição; foto que
  faltar ou for pequena demais: `isca.mjs foto`.
- Cores: comece com as do modelo e grave as adaptadas, para o dono comparar na revisão:
  `cd fabrica && node revisao/cores-isca.mjs <slug>`.
- Seção do modelo sem conteúdo: apague o bloco e registre no relatório.
