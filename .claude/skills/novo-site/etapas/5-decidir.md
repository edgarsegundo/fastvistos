# 5. Decidir, aplicar e reconferir

## Parada
```bash
cd fabrica && ./fabricar.sh revisar isca:<slug>
```
Antes, rode `node revisao/passos.mjs <slug>` (dentro de `fabrica/`). Rode a revisão em segundo plano e responda
**neste formato**, em frases simples, sem nome de arquivo nem de ferramenta fora do último bloco:

- **Olhe:** o endereço e, em até 5 linhas, o que ver primeiro.
- **Decida:** cada decisão que só o dono toma (gosto, conflito, dúvida), uma linha cada.
- **Não fiz:** passo não feito, ferramenta que não rodou e o que não deu para conferir. "Nada" se for nada.
- **Corrigi sozinho:** só o que quebrava (o mesmo do `corrigido.md`). "Nada" se for nada.
- **Mudei fora deste site:** arquivos de todos os sites ou das ferramentas, e o que testou. "Nada" se for nada.

**Espere o dono dizer que terminou.** Nunca marque por ele. Tudo começa como "deixar como está": ele aperta
**Corrigir** só no que quer.

Diga que há duas formas de avisar: o botão **"Terminei, aplicar"** da tela ou escrever "finalizei" aqui. O botão
reabre **esta conversa** (o `consolidar` anota a sessão em `revisoes/<slug>/sessao.json`) numa janela nova do
Terminal; peça para fechar a antiga só **depois** de a nova abrir (o servidor da tela roda dentro dela).

## Aplicar
```bash
cd fabrica && ./fabricar.sh final isca:<slug>
```
Ele lista em `revisoes/<slug>/aceitos.md` tudo o que foi aceito (inclusive cores e comentários). Item de
"conserto automático" traz o comando pronto: rode-o, não edite à mão. Faça **só
isso**. Guarde antes uma cópia do que for mudar. Conserto em template vale para todas as empresas que o usam:
rode `node isca.mjs testar-template <nome>` e verifique uma delas. Comentário vira proposta nova se não for
claro.

Feita uma proposta, acrescente `"feito": true` nela em `revisoes/<slug>/propostas.json` (não apague): assim ela
não é listada de novo nem tem a prévia reaplicada por cima. Só marque o que você fez de fato.

## Reconferir
Rode a etapa 4 de novo (automático). Problema novo volta para a revisão.
