# Painel central: plano

Um app para gerenciar todos os clientes (negócios, usuários, blogs, sites) e disparar o que hoje é feito no Django admin, no `help.sh` e no terminal.

## O que já existe e será aproveitado

| Peça | Onde | Uso |
|---|---|---|
| `Business`, `Profile`, `User` | `microservicesadm/business/models.py` | Base de clientes e usuários, reaproveitada |
| Modelos do blog, editor WYSIWYG, imagens, IA, publicar | `microservicesadm/blogging2/` | A lógica fica; o painel chama por API |
| App Preact com login por `X-Session-Token` | `microservicesadm/radar-pwa/`, `pwa/` | Padrão a copiar |
| `/render-article`, `/render-due`, `/execute-publish-script` | `fastvistos/multi-sites/core/msitesapp` | Botões de publicar |
| Deploy restrito por SSH (`deploybot`), vhost e certbot | `vitrine/vitrine/ops/vitrine-deploy.sh`, `core/nginx_templates.py`, `core/deploy.py` | Publicar domínio de cliente |
| Prévias por pasta (`site.ea.tv.br/<empresa>/`) | `fastvistos` (site-isca) | Referência para a URL temporária |

O Vitrine usa **React** (editor Puck). O padrão em **Preact** é o do `radar-pwa`.

## Desenho

- **Tudo do painel no `microservicesadm`:** tela Preact em `painel-multi-sites-pwa/` (mesmo padrão do `radar-pwa`), API e fila de tarefas num app Django `painel/`. O Django é a peça central e continua.
- **`fastvistos` é a fábrica dos sites:** templates Astro, site-isca, build e publicação. Sem tela nova.
- **Execução na VPS:** `painel → Django → msitesapp → scripts do fastvistos`. A chave do msitesapp nunca vai ao navegador; só rodam ações de uma lista fixa.
- **Promover na VPS:** o executor trabalha numa cópia separada do repo, faz commit e push e publica pelo caminho normal (o `pub` apaga o que não está no Git).
- **Templates e visual novo:** desenhados com o Claude Code no Mac; depois do push, o painel publica.

## Configuração do site (`site-config`)

É o centro do SEO de cada site. Hoje é um `site-config.ts` por site; quase todos são só dados (o `ea` usa algumas constantes).

- **Fonte da verdade: o banco.** Modelo novo `Site` (`site_id`, `business`, domínio, estado, `config` JSON) e `SiteConfigVersion` (histórico, quem mudou, voltar atrás). Não vai em `Business.custom_config` porque um negócio pode ter mais de um site (`fastvistos` e `zapsim`).
- **No build (mudou na implementação):** `scripts/site-config.mjs aplicar <site>` gera o próprio `site-config.ts` a partir do banco, em vez de um JSON importado: vários scripts leem o arquivo por regex. Cada site migra quando a config é salva no painel; o resto segue no arquivo.
- **Motor de formulário:** um JSON Schema descreve os campos (rótulo, ajuda, tipo, obrigatório, limites). A tela monta o formulário a partir dele, por abas (negócio, SEO por página, contato e horários, avaliações, redes, analytics, recursos). Campo novo entra no schema, sem mexer na tela.
- **Validação no Django** com o mesmo schema: cores, URLs, coordenadas, horários, tamanho de título e descrição. Chave que o schema não conhece é preservada e editável na aba "JSON".
- **Aplicar:** salvar não muda o site no ar; o botão "Publicar site" roda o build completo.
- **Migração:** script único que converte os `site-config.ts` atuais para o banco, conferindo que o HTML e o JSON-LD do build não mudaram (`scripts/comparar-build.mjs` cobre o blog; as demais páginas precisam de comparação própria).

## Usuários e acessos

O painel é só seu (`is_superuser`, todas as rotas). Ele **cria e gerencia** os logins dos clientes, que usarão outro dashboard, a fazer depois.

| Papel | Enxerga | Pode |
|---|---|---|
| Super usuário (você) | todos os negócios | tudo, inclusive usuários |
| Dono | o negócio dele | tudo do negócio |
| Colaborador | o negócio dele | só o que for marcado: escrever artigos, publicar, imagens |

- Papéis são **grupos do Django** e o vínculo é o `Profile.business` que já existe: sem tabelas novas. Cada usuário pertence a um negócio.
- Telas: criar, editar papel e permissões, desativar, redefinir senha. O pedido do dono ("crie um login para meu funcionário") é feito por você aqui.
- Senha: link de uso único para a pessoa definir a dela (ou provisória mostrada uma vez; sem troca obrigatória no primeiro acesso). Nunca igual ao nome de usuário; isso também corrige o `create-user-for-business`.
- As regras são aplicadas no Django, para valerem no futuro dashboard do cliente.
- Até esse dashboard existir, o cliente usa o admin do Django. O editor já restringe por negócio; **as demais telas do admin precisam ser conferidas antes de liberar logins**.
- No painel, o negócio de cada operação vem do objeto aberto (artigo, tópico), não do `Profile` de quem está logado. As rotas atuais do editor filtram pelo `Profile` e precisam liberar o super usuário.

## Ciclo de um site: sempre começa como site-isca

Todo site novo nasce como **site-isca** (o que já funciona). Se o cliente fechar, é promovido a site próprio. O `create-site.js` fica fora do painel.

| Etapa | Já existe | Falta para o painel |
|---|---|---|
| Criar | `isca.mjs criar` + skill `/novo-site` (Claude pesquisa e escreve) | executor no Mac |
| Prévia | `isca.mjs publicar` → `site.ea.tv.br/<empresa>/` (`noindex`) | botão |
| Vendido | `isca.mjs promover`: site próprio, negócio, blog, artigos e usuário | botão; gravar a config no modelo `Site`; senha pelo fluxo de usuários |
| Publicado | à mão: conferir, commit, DNS, nginx/certificado, publicar, redirecionar a prévia | um botão (verbos restritos do `deploybot` do Vitrine) |

**O que impede hoje de rodar na VPS:** os dados de cada isca (`empresas/<slug>/`: `dados.json`, `fontes.md`, artigos) e as imagens (`public/site-isca/<slug>/`) ficam fora do Git, só no Mac. Precisam passar para o banco e o `media` do Django; antes de cada build, são exportados para essas pastas, sem mudar os templates.

### Criar o site pelo painel, com o Claude no Mac

- Um executor no Mac (serviço do `launchd`) pergunta ao Django se há pedido. O Mac não abre porta nenhuma.
- Para cada pedido, dispara o Claude Code no repo com `/novo-site` (`claude -p`, ou `--bg` para acompanhar a sessão). A verificar: se o comando roda sem interação.
- Ao terminar, envia dados, imagens, fontes e log para o Django. O painel mostra o andamento. Mac desligado: o pedido fica na fila.
- Segurança: o pedido leva só os dados da empresa em campos, nunca comandos. O Claude lê páginas da web, então roda com permissões limitadas às pastas da isca.

### Pagamento e recorrência (app `assinaturas`)

Só Pix, mensal ou anual, confirmado à mão no extrato. Sem cartão e sem integração com banco.

**Já existe:** `Plano` (Site completo anual R$ 358,80 e mensal R$ 39,90; Site no ar anual R$ 131,88, pelo código), `Pedido` com Pix estático, `/assinar/` e o funil. O mensal está desligado (`ASSINATURAS_PLANO_MENSAL_ATIVO`): ligar.

**Falta a recorrência:**

- `Assinatura` (nova): site, negócio (quando houver), plano, valor combinado, periodicidade, **próximo vencimento**, situação (em dia, vence em breve, atrasada, suspensa, cancelada).
- `Pagamento` (novo): assinatura, data, valor, pedido da página (opcional) ou lançamento manual.
- O vencimento avança 1 mês ou 1 ano a partir do vencimento anterior, não da data do pagamento (hoje `marcar_pago` usa o dia da confirmação).
- Lembrete diário no Discord e fila no painel; botão que copia a cobrança com o Pix para o WhatsApp.
- Nenhum site sai do ar sozinho: suspender é decisão sua.

No painel: a confirmar, vencendo, atrasadas, histórico por cliente, registrar pagamento, funil. Pagamento confirmado sugere promover, mas não dispara. Planos e chave Pix continuam os mesmos.

## Visual: "8-bit suave" (aprovado)

- CSS próprio, sem Tailwind e sem biblioteca de componentes (8bitcn falhou com Preact: Dialog e Select; pixel-ui ficou pesado).
- Base em `docs/painel-tema.css`: paleta creme, azul-noite e roxo; molduras de cantos recortados com sombra dura.
- Fontes: Pixelify Sans em todos os textos e VT323 só nos dígitos (na primeira, 5 parece S). Ligaduras desligadas ("fi" quebrava). Pacotes `@fontsource/pixelify-sans` (400 e 600) e `@fontsource/vt323`.
- Janela e seleção simples usam `<dialog>` e `<select>` nativos; o seletor com busca é nosso.
- Os mockups valem para o conteúdo e a disposição; a aparência é a deste tema.
- Exemplo de tela: `~/Repos/lab/teste-8bit/src/suave.tsx` (pasta de teste, fora do Git).

## Fase 2: CRM de prospecção (prioridade depois de vender)

Vai ser feito. A v1 precisa nascer preparada para ele. Até lá, a venda segue pelo `vender` (SQLite no Mac).

**Fontes desacopladas do CRM.** O CRM não sabe como um potencial cliente foi achado. Cada fonte entrega no mesmo formato, por uma API de entrada no Django:

```
vender · agentes na VPS (sem site, site ruim, site quebrado) · cadastro manual · indicação
        → entrada única (validar, deduplicar) → Lead → fila → ligação → isca → venda
```

- Fonte nova não muda o CRM: só chama a entrada. Os agentes rodam na VPS, no projeto de agentes que já existe (a indicar).
- **Lead** não depende de `Business`. O negócio só nasce na venda.
- Cada registro guarda **de onde veio** (fonte, data, dado bruto). Um mesmo lead pode vir de várias.
- **Sem duplicar:** por `place_id`, telefone e domínio. Uma fonte nunca sobrescreve situação, anotações ou o que você corrigiu à mão.
- Telas no painel: fila ("próximo a ligar"), ficha com histórico das conversas, retornos agendados. O Django Admin serve de apoio.

**Já na v1, para não refazer:**

- App Django `crm` com o modelo `Lead` mínimo (nome, telefone, cidade, categoria, fonte, anotações, `place_id` opcional).
- `Site` tem `lead` opcional e `business` opcional (vazio até a venda).
- "Novo site-isca" é flexível: **buscar um lead** ou **cadastrar na hora** (ex.: um parente, indicação). O cadastro manual já cria o `Lead`, então ele não se perde.
- O formulário pede logo e foto, como o `vender`.

**Refatoração (30/12/2026, no código; falta publicar):** `Lead` + `Entrada` viraram `Prospect` (empresa prospectada, campos em inglês) e `Segment` (ramo). O que varia por fonte fica em `extra_data` e cada chegada em `sources`. Os itens abaixo que citam `Lead` falam do mesmo registro. Depois dela (no código): webhook de entrada com chave por fonte, tela Configurações (integrações e grupos de ramo, com sugestão por IA) e `estrategia/importar_painel.py`, que leva a base do `vender` uma vez. Falta o agente do radar que busca empresas (`radar/docs/BACKLOG.md`).

**Passo 1 feito (no código):** entrada única (`crm/entrada.py`), importação (`manage.py importar_vender`) e a tela Leads (fila, ficha, registrar, novo). **Passo 2 feito (no código):** o `vender` sincroniza com o painel (`estrategia/sincronia.py` ↔ `crm/sincronia.py`); o painel é a fonte da verdade e, fora do ar, o que mudou sobe depois.

**Em aberto (30/12/2026):** o agente do radar que acha empresas sem site; planejar antes (`radar/docs/BACKLOG.md`). A porta de entrada dele já está pronta (ação `cadastrar_lead`). O cadastro manual e por indicação está na tela Leads.

**Na fase 2:** importar as 824 empresas do SQLite (situação e anotações incluídas), fazer o `vender` ler e gravar no Django, ligar os agentes à entrada e, por fim, aposentar o terminal. As iscas já criadas se ligam ao lead pelo id anotado no `fontes.md`.

## Escala das listas e seletores

- Escolher negócio: seletor com busca no servidor (nome ou domínio), 5 recentes ao abrir, no máximo 20 resultados e sem paginação ("refine a busca"). Um componente só, usado em todas as telas, também para site, tópico e artigo.
- Listas (negócios, artigos, usuários): busca, filtros e páginas de 50 no servidor; o filtro fica no endereço.

## Fases

0. **Fechar a API pública.** `/msitesapp/api/` é exposta pelo nginx e várias rotas não pedem chave (excluir e salvar artigo, `publish-article`, `execute-publish-script`, seções). No Django, `/api/blogimage/upload/` também está aberta. Antes de fechar, mapear quem chama cada rota (o uploader de imagens depende de algumas). Verificado só no código, não em produção.
1. **Base:** login, `Lead` mínimo, lista de negócios, gestão de usuários e papéis, lista de artigos com busca e filtro por negócio. **Concluída e no ar em painel.fastvistos.com.br.** Pendências: fazer as permissões de colaborador valerem (quando o cliente usar o editor, fase 2).
2. **Editor:** o Milkdown atual montado dentro do Preact (sem reescrever), com imagens, capa, IA, revisões, publicar e gerar artigo. Depois, tópicos, configurações, blocos e páginas; até lá o admin continua servindo. **Passo 1 feito:** abrir, editar e salvar qualquer artigo, com imagens, capa, IA e preview, numa página própria do app (os scripts do editor não se desmontam dentro do Preact). **Passo 2 feito:** publicar vai para o site do negócio (modelo `painel.Site`, antecipado da fase 3, sem a `config`). O `isca.mjs promover` ainda não cria o `Site`: cadastrar no admin. `emprego` e `ea` ficaram sem `Site` (não são servidos pela VPS). **Passo 3 feito:** ver e restaurar revisões. **Passo 4 feito:** gerar artigo com IA para qualquer negócio. Editor de artigos completo. **Tópicos feitos** (sem imagem e exclusão); **Configurações do blog feitas** (sem imagens); **Blocos feitos** (sem exclusão). **Páginas feitas** (criar e editar as perguntas frequentes; seções e versões ficam no editor do site). Fase 2 concluída no código, ainda sem publicar a partir do passo 2. Depois do plano: excluir tópicos e blocos, imagens de tópico e de blog, logo e foto ao criar a isca, redirecionar a prévia vendida e sugerir promover após o pagamento. **Feito no código.** Seções e versões de página ficaram no editor do site, a planejar.
3. **Configuração do site:** modelo `Site`, migração, schema e formulário. **Concluída no código** (Sites → Configuração); falta publicar e salvar a primeira config.
4. **Ações do `help.sh`:** publicar, agendados, testar site no ar, `pm2`, último log. `dev` local e túnel ficam no terminal. **Concluída no código** (tela Sites), feita antes da fase 3; falta publicar (msitesapp e painel).
5. **Sites-isca no painel:** dados e imagens no Django, listar, editar, publicar prévia, remover, criar com o Claude no Mac, assinaturas e pagamentos. **Assinaturas e pagamentos feitos** (tela Assinaturas; falta publicar, o cron do lembrete e decidir sobre o plano mensal). **Iscas, decisão de 29/12/2026:** por enquanto os dados continuam no Mac e um executor atende o painel (`site-isca/executor.md`); migrar para a VPS só quando houver funcionário. Feitos: lista, publicar, tirar do ar, apagar, editar textos e imagens e criar a partir do lead (abre o Claude no Terminal do Mac). Falta usar com uma empresa real.
6. **Vendeu → publicar:** `promover` e publicação no domínio do cliente, cada um com um botão. **Feito no código** (tela Iscas, pelo executor no Mac); DNS e nginx seguem à mão. Falta a primeira venda real.

Fase 2: CRM de prospecção (seção acima).
