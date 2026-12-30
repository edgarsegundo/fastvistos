# 2. Conteúdo

## Primeiro: criar a empresa

**Antes de escrever qualquer arquivo dela**: o `criar` recusa se a pasta já existir. Se o template é
`dentista*`, leia `etapas/dentista.md` agora (muda as etapas 2 e 3).

```bash
node isca.mjs criar <slug> --template <template>
```

Nunca use `--demo`, `create-site.js` nem
`sync-blog.js`.

Sem kit próprio do ramo, o `criar` usa o genérico: leia `multi-sites/sites/site-isca/areas/generico/regras.md`.

Montando o site de uma empresa, você só edita `multi-sites/sites/site-isca/empresas/<slug>/`,
`public/site-isca/<slug>/` e `fabrica/revisoes/<slug>/`. Nunca altere templates, ferramentas, core ou outros
sites para fazer a verificação passar (conserto de template é a etapa 5, com o aceite do dono).

Leia antes de escrever:

- `multi-sites/sites/site-isca/templates/<template>/schema.mjs`: campos, limites de caracteres,
  quantidade de itens e contraste. É a regra.
- `multi-sites/sites/site-isca/templates/<template>/exemplo/`: formato de `dados.json` e dos artigos.
  Serve para entender a estrutura; **não copie textos, números nem fotos**.

Anote em `empresas/<slug>/fontes.md` (dentro de `multi-sites/sites/site-isca/`) uma linha por fato.

## Com site antigo (repaginar)
```bash
cd fabrica && node inspecao/conteudo.mjs URL_DO_CLIENTE revisoes/<slug>
```
Leia `revisoes/<slug>/conteudo/conteudo.json` e olhe `site-antigo.png` e o logo (se não veio ou está errado,
procure no print; ao trocar, atualize `logo` no JSON). Escreva `revisoes/<slug>/mapa.md`: o que entra em cada
bloco, o que sobrou e o que falta. Depois liste os endereços antigos (captura + `sitemap.xml`), que serão
redirecionados se a venda sair:
```bash
node isca.mjs enderecos <slug>
```
Ajuste os destinos em `empresas/<slug>/redirecionamentos.json` (ex.: `/#sobre`; vazio não redireciona).
Mostre o resumo e siga.

- O texto do cliente vence o do kit: corrija só ortografia e caixa alta, sem mudar o sentido.
- O kit não afirma nada que a empresa não tenha dito. Publicidade regulada continua valendo.
- Fonte no `fontes.md`: a URL da página antiga.
- Foto do cliente com pessoa que possa ter menos de 18 anos: só se já era do site dele, e **avise o dono**.

## Sem site: pesquisar

Busque o que falta (WebSearch e páginas públicas). Não raspe o Google Maps nem use avaliações,
comentários ou fotos de lá. Cuidado com empresas de mesmo nome: confira cidade e telefone.

Anote em `empresas/<slug>/fontes.md` uma linha por fato, neste formato exato:

```
- negocio.logradouro: informado no prompt
- negocio.horarios: https://pagina-onde-achei
```

O build exige essa linha para `negocio.logradouro`, `negocio.coordenadas`, `negocio.horarios`,
`negocio.avaliacao`, `sobre.atributos`, `profissional.nome` e `profissional.cro`. Sem fonte, **remova o campo**.

- `negocio.avaliacao`: só se a pessoa informou nota e total no prompt.
- `negocio.horarios`: só com a semana confirmada; dia ausente aparece como "Fechado".
- Pessoas: não publique nome de dono ou funcionário (exceção: o dentista, ver "Dentista").

`python3 estrategia/prospectar.py ver <id>` traz o que a base de prospecção já tem.
