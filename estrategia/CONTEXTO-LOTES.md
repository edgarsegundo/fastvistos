# Contexto: gerar sites-isca de dentistas em lote

Documento para uma sessão nova do Claude Code. Escrito em 08/12/2026.

## Objetivo
Gerar prévias de site para dentistas sem site que estão na base de prospecção, publicar e ligar para
eles oferecendo hospedagem por assinatura. Começar por um **piloto de 10**, só nesta máquina, sem
publicar. Mostre o plano antes de implementar.

## Pedido avulso: site de um cliente pelo código
Quando o usuário passar o código de um cliente para criar o site (para ligar em seguida), faça direto,
sem apresentar plano (o plano é só para o lote).

1. O código é o `id` da empresa na base: `python3 estrategia/prospectar.py ver <id>`. Se não existir,
   ou a empresa estiver como "não contatar", avise e pare.
2. Crie o site com o template `dentista`, seguindo `.claude/skills/novo-site/SKILL.md` (etapas 2, 3 e
   `dentista`) e usando os dados da base. Neste pedido avulso, pule a revisão (etapa 5): vale o passo 4 abaixo. Em `fontes.md`, a origem é a base de prospecção. Se o slug já existir, não
   sobrescreva: pergunte.
3. **Imagem anexada = logo da empresa do dentista** (não é foto do profissional nem hero), salvo se o
   usuário disser outra coisa.
4. Rode `node isca.mjs verificar <slug>` e confira os screenshots.
5. **O mais importante: entregar o site rodando, para o usuário testar antes de ligar.** Se a porta
   3900 não estiver ativa, rode `npm run dev:site-isca` em segundo plano. Confirme que
   `http://localhost:3900/<slug>/` responde.
6. Se o pedido disser "publique", rode `node isca.mjs publicar <slug>`. Dúvidas sobre o cliente
   (clínica, categoria, já ter site) não impedem: avise na resposta. Se não conseguir publicar, diga
   o motivo logo no começo.
7. Resposta curta, nesta ordem: **link clicável** (o público, se publicou, e o local), telefone para
   a ligação e no máximo 3 pontos a conferir.

### Recriar um site que já existe
Pedido "Recrie o site do cliente X (slug Y)" (menu `vender`, opção de recriar). O pedido já autoriza
substituir, sem perguntar:
1. **Não use `remover`** (tira do ar). Mova `empresas/<slug>/` e `public/site-isca/<slug>/` para uma
   pasta de cópia no scratchpad e rode `node isca.mjs criar <slug> --template <modelo do pedido>`
   ("manter o atual" = o `template` do `dados.json` antigo).
2. Traga da cópia o que já foi conferido: dados do negócio, `fontes.md`, cores, logo, foto e blog
   próprio. Logo, foto ou mudanças do pedido valem sobre a cópia.
3. Siga os passos 4 a 7 acima. Se falhar, devolva a cópia ao lugar.

### Cor padrão pelo gênero do dentista
Só vale quando o usuário indicar (por exemplo "dentista mulher", "Dra.", "ele"); sem indicação, não
presuma pelo nome e mantenha a paleta sorteada pelo `criar`.
- **Mulher:** use a paleta rosa `#b8326b`, que já está em `templates/dentista/paletas.json`. Copie os
  5 valores dela para `cores` em `dados.json`: `marca` `#b8326b`, `marcaEscura` `#8a1f4c`, `destaque`
  `#ffc2d4`, `textoDestaque` `#4a0c25`, `titulo` `#6a1a3d`.
- **Homem:** use a paleta azul `#2b4c9b` (`marcaEscura` `#1a2f63`, `destaque` `#9cc9ff`,
  `textoDestaque` `#0c1e44`, `titulo` `#17295a`).
- Em ambos os casos o texto do site usa o gênero indicado ("Dra." / "Dr.", "sua dentista" / "seu
  dentista"), sem inventar o nome.
- **Logo com cor vence:** havendo logo colorido, as cores saem dele (seção abaixo) e o gênero só
  decide se não houver logo ou se o logo for preto, branco ou cinza.

### Com logo
- `node isca.mjs logo <slug> "<arquivo>"`, abra o `logo.png` gerado para conferir e preencha
  `negocio.logo: "logo.png"`. Se o anexo não tiver um caminho de arquivo acessível, peça o caminho.
- Defina `cores` a partir da cor principal do logo (ignore o fundo branco, preto ou transparente):
  `marca` é essa cor, escurecida se preciso para o texto branco ficar legível; `marcaEscura` e
  `titulo` são tons mais escuros dela; `destaque` é um tom claro que combine e `textoDestaque` é
  escuro, para ler sobre o `destaque`.
- Logo sem cor (preto, branco ou cinza): mantenha a paleta sorteada e avise.

### Logo que é avatar (foto de perfil redonda ou quadrada)
Se a imagem for um avatar (quadrada ou já redonda, com o símbolo ou foto centralizado, sem texto
largo), mostre-o **dentro de um círculo**. Em vez de `node isca.mjs logo`, gere o `logo.png`
quadrado, recortado em círculo e com cantos transparentes (rode da raiz do repositório):

```bash
node -e "
const sharp=require('sharp');const [o,d]=process.argv.slice(1);
sharp(o).rotate().resize(256,256,{fit:'cover'})
 .composite([{input:Buffer.from('<svg width=\"256\" height=\"256\"><circle cx=\"128\" cy=\"128\" r=\"128\"/></svg>'),blend:'dest-in'}])
 .png().toFile(d).then(()=>console.log('ok'))" "<arquivo>" public/site-isca/<slug>/logo.png
```

Abra o resultado para conferir (rosto ou símbolo não pode ficar cortado; senão use `fit:'contain'` com
fundo branco) e preencha `negocio.logo: "logo.png"`. Cores: mesma regra de "Com logo". Logo
horizontal, com nome da marca escrito, continua sem círculo.

### Sem logo
Nem sempre haverá. Não procure logo na web nem peça um: omita `negocio.logo` e mantenha as cores
sorteadas pelo `criar`.

## Prompts para copiar
Troque `123` pelo código do cliente. Com logo, anexe a imagem na mesma mensagem.

Criar o site:

```
@estrategia/CONTEXTO-LOTES.md
Crie o site do cliente 123.
```

Criar e já publicar (para ligar em seguida):

```
@estrategia/CONTEXTO-LOTES.md
Crie o site do cliente 123 e publique.
```

Com informações extras (apague as linhas que não usar):

```
@estrategia/CONTEXTO-LOTES.md
Crie o site do cliente 123 e publique.
Nome do dentista:
CRO:
Tratamentos confirmados:
Observações:
```

## O que o usuário decidiu
- O usuário mesmo liga, 20 ligações por dia (SMS e e-mail só em último caso).
- Preço ainda indefinido: baixo no início, perto do que se paga para hospedar um site.
- Usar a base de `estrategia/` e o template `dentista`.
- Esta frente fica numa sessão separada da que evolui o template.

## Sugestões ainda não confirmadas (confirme no plano)
- Gerar o `dados.json` direto da base, por script, em vez de um `/novo-site` por empresa.
- Lotes de 50 por semana depois do piloto (cerca de 10 a 12 empresas novas por dia).
- Prioridade: sem site, com WhatsApp provável, muitas avaliações; clínicas depois (o template é para
  um profissional só).
- Tratamentos extras (implante, aparelho, odontopediatria) só se categoria ou nome indicarem.
- Mostrar a nota só se for 4,5 ou mais, com 10 avaliações ou mais.
- Etapas: gerar lote → revisão rápida com miniaturas → publicar aprovados → "fila do dia" (retornos
  primeiro, telefone, link e resultado em `situacao`: publicada, liguei, interessado, fechou,
  não contatar). Para começar a ligar bastam gerar, publicar e fila.
- Preço a testar: R$ 49/mês ou R$ 490/ano (hospedagem, domínio, 1 pequena alteração por mês); blog à
  parte. Não houve pesquisa de mercado.

## A base (`estrategia/dados/prospeccao.db`, código em `estrategia/prospectar.py`)
Sem site: 448 · com WhatsApp provável: 267 · só fixo: 152 · sem telefone: 29 · com horários: 405 ·
com coordenadas: 448 · com nota: 421 · categoria "Clínica odontológica": 125 · nomes começando com
"Dr": 153 · nomes com mais de 40 caracteres: 88 · telefones repetidos (na base toda): 36.
- `horarios` é JSON com dias em português (`"segunda-feira": "08:00–18:00"` ou `"Fechado"`). Confira
  na base os outros formatos antes de converter.
- `rede_social`/`website` podem ter links úteis; "sem site" e "WhatsApp" são estimativas.
- O banco só existe neste Mac: faça backup antes de alterar o esquema.

## O template `dentista` (`multi-sites/sites/site-isca/templates/dentista/`)
- `node isca.mjs criar <slug> --template dentista` já traz tratamentos, FAQ, 3 artigos com fotos,
  paleta e imagem do hero (sorteadas pelo slug). Faltam: nome, cidade, UF, telefone, SEO, título e
  subtítulo do hero.
- Dados vão em `empresas/<slug>/dados.json`; limites em `schema.mjs` (nome 40, nenhuma palavra com
  mais de 18 caracteres, hero.titulo 12–48).
- `fontes.md` é obrigatório, uma linha `- campo: origem`, para `negocio.logradouro`,
  `negocio.coordenadas`, `negocio.horarios`, `negocio.avaliacao`, `profissional.nome` e
  `profissional.cro`.
- CRO nunca é inventado. Sem foto, o site mostra iniciais. Publicidade odontológica: sem preço,
  promessa de resultado ou especialidade não confirmada.
- Não usar fotos nem textos de avaliações do Google. O mapa nunca busca pelo nome.
- Regras completas em `.claude/skills/novo-site/etapas/dentista.md`.

## Comandos
`verificar <slug>` (build + navegador + screenshots), `publicar <slug> [--ensaio]`, `listar`,
`remover <slug> --sim`, `escolhas <slug> [--aplicar]` (o que o dentista salvou em "Personalize seu
site"), `promover` (cliente pagou; ainda nunca rodou no banco real). Tudo via `node isca.mjs`.
`publicar` e `verificar` são um por empresa; lote precisa de comando novo.

## Pendências antes da primeira ligação
- Preencher `vendasWhatsapp` em `multi-sites/sites/site-isca/site-config.ts`.
- Configurar o receptor no VPS (última seção de `site-isca/servidor.md`).
- Imagens em `templates/dentista/heros/` são provisórias.

## Cuidados
- Não altere `templates/dentista/` sem combinar: outra sessão cuida dele.
- As duas sessões dividem `dist/` e o servidor local (portas 3900 e 3911): não rodar builds juntas.
- Não gaste buscas do SerpApi sem o usuário pedir.
- Quem pedir para sair: `remover` e marcar "não contatar".
