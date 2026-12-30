# Dentista (templates `dentista`, `dentista2`, `dentista3`)

Leia `multi-sites/sites/site-isca/areas/dentista/regras.md`. O `criar --template dentista2` (passe `--template` sempre) já entrega tratamentos, FAQ, textos, cores e a imagem do hero. Não
reescreva o que veio pronto; troque os `PREENCHER` (nome, cidade, UF, telefone, SEO, título e
subtítulo do hero) e acrescente os dados confirmados.

- `profissional.nome` e `profissional.cro` (só números): preencha apenas se vieram no prompt ou de
  fonte que confira cidade e telefone, e anote em `fontes.md`. Na dúvida, omita. Nunca invente CRO.
  Sem eles a prévia funciona; o `promover` os exige.
- `profissional.foto`: só se a pessoa enviou a foto (ou o prompt traz "Foto do dentista (arquivo)") (retrato 4:5, mínimo 600x750, em
  `public/site-isca/<slug>/`). Sem ela o site mostra as iniciais. Nunca use foto de banco ou da web.
- Hero, cores: não rode `foto <slug> hero` e não troque as cores, a menos que o prompt peça ou haja logo.
- Tratamentos: os 6 de `areas/dentista/tratamentos.json` → `padrao` já vêm. Itens de
  `soSeConfirmado` (implante, aparelho, odontopediatria) só entram com fonte, substituindo um padrão
  (use 3 ou 6 itens).
- Publicidade odontológica é regulada: sem preço, "grátis", promessa de resultado, "sem dor",
  superlativo, antes e depois, depoimento ou especialidade não confirmada.
- Blog: os 3 artigos e as fotos já vêm prontos. Pule "Fotos" e "Blog" da etapa 3 (não baixe fotos nem escreva
  artigos). Os cards de tratamento usam ícones.

Os três templates têm os mesmos passos e dados; o `dentista2` é o padrão, aprovado pelo dono.
