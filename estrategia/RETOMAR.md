# Como retomar a prospecção

## Próximo trabalho: ligar
A rotina está em `estrategia/ROTEIRO.md` (comandos `fila` e `resultado`, 5 por dia). Geração em
lote fica para depois das primeiras ligações; contexto em `estrategia/CONTEXTO-LOTES.md`.

## Para começar a sessão
Abra o Claude Code neste repositório e cole:

```
Leia estrategia/RETOMAR.md e continue o trabalho de prospecção.
Hoje eu quero: <escolha um dos pedidos abaixo>
```

## Onde paramos (08/12/2026)
- Branch `feature/sites-templates`. **Sem commit:** `estrategia/*.py`, este arquivo, `.gitignore` e `CLAUDE.md`.
- Base: 824 empresas (dentistas de Campinas), 448 sem site, 267 delas com WhatsApp provável, 14 para conferir.
- SerpApi: sobravam 148 buscas do mês (confira antes de gastar).
- O banco fica só neste Mac, em `estrategia/dados/prospeccao.db`. Faça backup.

## Pedidos prontos

**Criar os lotes (recomendado como próximo passo)**
```
Crie os lotes no prospectar: montar um lote a partir de um filtro, ver, mudar a situação
das empresas e gerar o prompt do /novo-site de cada uma. Me mostre o plano antes.
```

**Gastar mais buscas**
```
Rode o nicho "<nicho>" nos bairros: <lista>. Máximo de <N> buscas.
Confira o saldo antes e mostre o resultado por bairro no final.
```

**Tentar de novo o que falhou**
```
Tente de novo "dentista" em Campo Grande e Swiss Park, e as páginas que faltam
em Jardim Garcia, Amarais e Sousas. Pare se der o mesmo erro.
```

**Fazer os primeiros sites**
```
Escolha 3 empresas boas da base (sem site, com WhatsApp, muitas avaliações) e me entregue
o prompt do /novo-site preenchido para cada uma, com Publicar: não.
```

## Bairros já buscados com "dentista"
Cidade toda, Ouro Verde, DIC I, Vila União, Jardim Garcia, Parque Valença, Barão Geraldo,
Padre Anchieta, Amarais, Mansões Santo Antônio, São Quirino, Vila Nova, Parque Prado, Sousas,
Jardim Flamboyant, Centro, Cambuí, Jardim Guanabara, Taquaral, Jardim Chapadão, Nova Campinas,
Ponte Preta.

Sem resultado por erro do SerpApi: Campo Grande, Swiss Park.

## Comandos úteis
```bash
prospectar                # menu (rode `szsh` se o alias não existir no terminal)
prospectar consultas
prospectar empresas --sem-site --celular --cidade campinas --avaliacoes-min 20
prospectar empresas --conferir
prospectar ver <id>
prospectar site <id> sim|nao
```

## Pendências dos sites-isca
- Site `godoy-vitorino-advogados`: gerado e não publicado; o logo fica ilegível no cabeçalho.
- Skill `/novo-site`: falta a regra "logo ilegível → usar o nome em texto".
- Skill `/novo-site`: falta a exceção para publicar o nome quando o profissional é a própria marca
  (muito comum em dentistas).
- `promover` nunca rodou no banco real: fazer a primeira vez com calma, começando sem `--sim`.

## Cuidados
- Cada página buscada gasta 1 crédito. Peça sempre um limite.
- "Sem site" e "WhatsApp" são estimativas: abra o link e confira o número antes de enviar.
- Não use fotos nem textos de avaliações do Google.
