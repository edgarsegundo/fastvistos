# 0. Entrada

- Empresa: obrigatórios **nome, categoria, cidade/UF e telefone**. Falta algum: pergunte e não crie nada.
- Sem slug: gere do nome (minúsculas, sem acento, hífens, até 40 caracteres).
- Slug já existe (`node isca.mjs listar`): não sobrescreva; avise e pergunte.
- O que a pessoa informou vale mais que a web. Divergências vão para o relatório.
- Formato do pedido: `site-isca/prompt-modelo.md`.

## Qual modelo

Catálogo = `multi-sites/sites/site-isca/templates/`. Se o pedido diz o `Template`, use-o. Sem indicação:

- `dentista2`: consultório de um só cirurgião-dentista (o `dentista`, v1, e o `dentista3` só se pedidos);
- `fastvistos`: o resto (topo na cor da marca, formas arredondadas);
- `ea`: visual de tecnologia (topo branco, cantos retos); `mostruario`: genérico com muitos blocos
  opcionais (**não pode ser promovido** a site próprio por enquanto).

Os modelos em HTML de `fabrica/001-avelune` e `003-colherada` ainda não são templates: se pedirem um deles,
converta antes (etapa 1, usando `fabrica/NNN/final/` como referência).
