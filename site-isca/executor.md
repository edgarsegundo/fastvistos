# Executor dos pedidos do painel

A tela **Iscas** do painel só enfileira pedidos (publicar, tirar do ar, apagar). Quem executa é
`scripts/executor-iscas.mjs`, hoje no Mac: envia o espelho das iscas e roda o `isca.mjs`.

## Venda (fase 6)

- **Vendeu → Ensaiar / Promover:** roda o `isca.mjs promover` (sem e com `--sim`). O executor abre o túnel `fv-db` se
  precisar. A senha do usuário novo não é guardada: gere outra em Usuários. O painel cadastra o `Site` sozinho.
- **Publicar no domínio:** faz commit e push **só** de `multi-sites/sites/<id>/`, `public/<id>/` e dos scripts do
  `package.json`, e roda `SEM_PUSH=1 ./publish-from-local.sh <id>`. Recusa se a `main` estiver diferente da `origin/main`.
- Antes dele, à mão: DNS e nginx/certificado (`reverse-proxy-config`). Depois: redirecionar a prévia.

## Criar e editar pelo painel

- **Criar:** tela **Criar site** (ou Leads → Criar o site-isca, que já leva o lead): as três perguntas (URL de
  inspiração? é para uma empresa? já tem site?) e o modelo. O executor abre o Claude Code no Terminal com o
  `/novo-site` preenchido; você acompanha e aprova. Opcionais: logo, foto e outras fotos (arquivo ou `Cmd+V`),
  links sobre a empresa e informações extras (vão ao Claude em arquivos, como dado; regras na etapa 2 da skill). Publicada a prévia, o lead passa sozinho para "falta ligar".
- **Catálogo:** o executor envia os `templates/` com `schema.mjs`, a descrição de `templates/catalogo.json`
  (`"promovivel": false` mostra o aviso) e a `miniatura.jpg` de cada um (`node fabrica/revisao/miniaturas.mjs`).
- **Revisão:** Iscas → Abrir revisão roda `fabricar.sh revisar isca:<slug>` no Terminal e abre a tela no navegador
  do Mac; o botão **Terminei, aplicar** da tela volta para a conversa do Claude que fez o site.
  "Aguardando sua revisão (N)" = achados novos sem decisão em `fabrica/revisoes/<slug>/`.
- Mudou o executor: reinicie o serviço (`launchctl unload` e `load`).
- **Editar** (Iscas → Editar): textos e imagens (até 4 MB). O `isca.mjs editar|imagem` valida e desfaz se reprovar.
  Depois, publique a prévia de novo.

## Studio (ajuste visual)

Iscas → **Abrir studio** (`painel.../studio.html?slug=`) abre a página inicial no editor avançado (GrapesJS, copiado do
`vitrine`). O painel pede a página ao executor (`studio`), que a gera com CSS e imagens dentro dela; **Salvar**
(`studio_grava`) grava `empresas/<slug>/studio.html` e as fotos novas em `public/site-isca/<slug>/studio-*`.

- Com `studio.html`, o `build`, o `verificar` e o **Publicar** usam essa página no lugar da home gerada. Mudanças no
  `dados.json` (Editar, "Personalize seu site", kit ou modelo) **não aparecem na home** até **Descartar ajustes do studio**.
- O `promover` não leva os ajustes (o site vendido sai do modelo).
- Depois de salvar, publique a prévia de novo. Não apague o `noindex` nem o aviso "Prévia de demonstração".

## Testar no painel local

```bash
~/Repos/microservicesadm/painel-multi-sites-pwa/dev.sh
```

Sobe o Django, o painel (`http://localhost:5177`) e um segundo executor, com chave só daquele teste. Se já houver um
Django na 8001, feche antes (senão não há executor local). Atendendo `localhost`, o executor só **cria, revisa e
edita**; publicar, tirar do ar, apagar e vender são recusados. O de sempre continua atendendo o painel da VPS.

## Ligar no Mac

1. Gere uma chave (`openssl rand -hex 32`) e coloque `ISCA_EXECUTOR_KEY=<chave>` no `.env` do Django
   (`microservicesadm`, local e/ou VPS).
2. No `.env` do fastvistos: `PAINEL_URL=https://painel.fastvistos.com.br` (local: `http://localhost:8001`)
   e a mesma `ISCA_EXECUTOR_KEY`.
3. Teste uma passada: `node scripts/executor-iscas.mjs --uma-vez`.
4. Para ficar sempre ligado:

```bash
node scripts/executor-iscas.mjs --plist > ~/Library/LaunchAgents/br.tv.ea.executor-iscas.plist
launchctl load ~/Library/LaunchAgents/br.tv.ea.executor-iscas.plist
```

Log em `~/Library/Logs/executor-iscas.log`. Desligar: `launchctl unload` no mesmo arquivo.

## Migrar para a VPS (opção B, quando precisar delegar)

O painel não muda. Falta:

1. O Django passar a ser o dono dos dados: hoje `Isca.dados` e `Isca.fontes` são espelho; faltam
   guardar os artigos (`blog/*.md`) e as imagens (`public/site-isca/<slug>/`).
2. O executor baixar esses arquivos antes do build, em vez de enviar o espelho.
3. Instalar o Chrome na VPS (o `verificar` usa o navegador) e rodar o executor como serviço lá.
4. `ISCA_DESTINO`/`ISCA_ENVIOS` apontando para pastas locais da VPS (já são variáveis de ambiente).

O `promover` e o "Publicar no domínio" podem continuar no Mac: gravam código no repositório.
