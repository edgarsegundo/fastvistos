# 6. Publicar e relatar

## Antes
```bash
node isca.mjs verificar <slug>
```
Repaginação: `fatos.mjs` de novo.

## Parada
Pergunte "Posso publicar?" e só publique com o "sim". "Publicar: não" no pedido: nem pergunte.
**Repaginação só é publicada com autorização do cliente** (pergunte ao dono se ele a tem). Empresa de
demonstração nunca é publicada.

```bash
node isca.mjs publicar <slug>
```
Sem blog o `publicar` recusa. Falha de conexão ou servidor: não improvise comandos no VPS; relate o erro
(`site-isca/servidor.md`). Nunca rode `remover` sem pedido explícito.

## Relatório
Curto, nesta ordem:
1. Link no ar (ou por que não publicou).
2. Caminho dos screenshots.
3. **O que conferir antes de enviar:** fatos vindos da web (com a fonte) e divergências.
4. Blocos desligados por falta de dado e consertos feitos sem perguntar.
5. Repaginação: quantos endereços antigos estão em `redirecionamentos.json` e se o domínio antigo é o mesmo
   que o cliente vai usar.
