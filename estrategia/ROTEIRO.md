# Roteiro de ligação (dentistas)

**O roteiro do dia a dia é o próprio `vender` (opção 1 guia cada passo).** Ensaio: `vender teste`,
depois `vender limpar`. Este arquivo é a referência; argumentos e objeções em [PITCH.md](PITCH.md).

## Véspera: preparar 5

1. `python3 estrategia/prospectar.py fila` e escolha em "Próximas para gerar o site".
2. Para cada uma, numa sessão do Claude Code:
   `@estrategia/CONTEXTO-LOTES.md Crie o site do cliente <id> e publique.`
3. Abra o link no celular. Confira nome, telefone, endereço e horários.
4. Marque como pronta: `python3 estrategia/prospectar.py resultado <id> publicada --slug <slug>`

## No dia

Rode a `fila`. Faça primeiro os **Retornos**, depois as **Publicadas**.

## A ligação (objetivo: a pessoa abrir o link)

**Se atender a recepção**
> "Bom dia, aqui é o Edgar. Preparei uma prévia de site para o consultório e queria mostrar para
> Dr(a). [nome]. É com você mesmo que falo, ou tem um horário melhor?"

Se pedirem para mandar: "Mando sim. Esse número é WhatsApp? Chega para Dr(a). [nome]?"

**Se atender o dentista**
> "Dr(a). [nome], aqui é o Edgar. Montei uma prévia de site para o seu consultório. Posso mandar o
> link no WhatsApp para você ver? Se gostar, eu coloco no ar e cuido de tudo: você não precisa mexer
> em nada."

**Se perguntarem "onde conseguiu meu número?"**
> "No cadastro público do consultório no Google. Se preferir que eu não ligue mais, eu anoto e tiro a
> prévia do ar."

Não fale preço antes de a pessoa ver o site, a menos que pergunte: "A partir de R$ 29,90 por mês,
sem fidelidade."

## Mensagens de WhatsApp

**Dia 0, logo depois da ligação**
> Olá, Dr(a). [nome]! Aqui é o Edgar, como falamos. Esta é a prévia do site do consultório: [link]
> Ela ainda não é o site oficial e não aparece no Google. Veja no celular e me diga o que achou.

**Dia 2**
> Dr(a). [nome], conseguiu ver a prévia? [link] Se tiver algo para ajustar, me diga.

Se já viu, ligue e faça a conta do paciente (PITCH.md, "A conta").

**Dia 5**
> Dr(a). [nome], ficou alguma dúvida sobre o site? Posso explicar em 2 minutos, por aqui ou por
> telefone.

**Dia 10**
> Dr(a). [nome], vou tirar a prévia do ar nos próximos dias. Se quiser manter, é só me responder.
> Obrigado pela atenção!

## Depois de cada contato, anote

`python3 estrategia/prospectar.py resultado <id> <situação> -n "o que houve" --em <dias>`

| Aconteceu | Situação | `--em` |
|---|---|---|
| Não atendeu | `liguei` | 1 |
| Mandei o link | `liguei` | 2 |
| Retorno do dia 2 | `liguei` | 3 |
| Retorno do dia 5 | `liguei` | 5 |
| Viu e quer pensar | `interessado` | o dia combinado |
| Pagou | `fechou` | |
| Não respondeu ao dia 10, ou disse não | `encerrada` | |
| Pediu para não ligar | `nao_contatar` | |

Em `encerrada` e `nao_contatar`, o comando mostra como remover a prévia. Remova na hora quando
pedirem; no encerramento, alguns dias depois da última mensagem.
