# 5. Decidir, aplicar e reconferir

## Parada
```bash
cd fabrica && ./fabricar.sh revisar isca:<slug>
```
Rode em segundo plano, passe o endereço e um resumo: quantos novos, o que você corrigiu sozinho (antes e
depois), o que está "a confirmar", seções que saíram, fotos do Pexels, ferramentas que não rodaram. **Espere o
dono dizer que terminou.** Nunca marque por ele.

Diga que há duas formas de avisar: o botão **"Terminei, aplicar"** da tela ou escrever "finalizei" aqui. O botão
reabre **esta conversa** (o `consolidar` anota a sessão em `revisoes/<slug>/sessao.json`) numa janela nova do
Terminal; peça para fechar a antiga só **depois** de a nova abrir (o servidor da tela roda dentro dela).

## Aplicar
```bash
cd fabrica && ./fabricar.sh final isca:<slug>
```
Ele lista em `revisoes/<slug>/aceitos.md` tudo o que foi aceito (inclusive cores e comentários). Faça **só
isso**. Guarde antes uma cópia do que for mudar. Conserto em template vale para todas as empresas que o usam:
rode `node isca.mjs testar-template <nome>` e verifique uma delas. Comentário vira proposta nova se não for
claro.

Feita uma proposta, acrescente `"feito": true` nela em `revisoes/<slug>/propostas.json` (não apague): assim ela
não é listada de novo nem tem a prévia reaplicada por cima. Só marque o que você fez de fato.

## Reconferir
Rode a etapa 4 de novo (automático). Problema novo volta para a revisão.
