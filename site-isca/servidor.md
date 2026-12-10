# Preparar o VPS para os sites-isca (uma única vez)

O DNS de `site.ea.tv.br` já aponta para `72.60.57.150`.

**Atenção:** o passo 2 recria o container do nginx, então todos os sites ficam fora do ar por alguns segundos. Escolha um horário tranquilo.

## 1. Entrar no VPS e criar a pasta

```bash
ssh edgar@72.60.57.150
sudo mkdir -p /var/www/site-isca
sudo chown edgar:www-data /var/www/site-isca
echo ok > /var/www/site-isca/index.html
```

## 2. Certificado, nginx e volume

Na pasta do `reverse-proxy-config` no VPS (ajuste o caminho se for outro):

```bash
cd ~/Repos/reverse-proxy-config
git pull
./create-astro-site-conf.sh
```

Quando o script perguntar:

- domínio: `site.ea.tv.br`
- pasta: `/var/www/site-isca`

Se o certificado falhar, o script para antes de mudar o nginx.

## 3. Conferir

```bash
docker compose exec nginx nginx -t
curl -s https://site.ea.tv.br/          # deve responder: ok
```

## 4. Guardar a configuração

```bash
git add docker-compose.yml sites/site.ea.tv.br.conf
git commit -m "Adiciona site.ea.tv.br para os sites-isca"
git push
```

O `index.html` de teste é substituído na primeira publicação.

## Receber o "Personalize seu site" (uma única vez)

Sem isto o site funciona, mas o botão "Salvar" responde "Não foi possível salvar".

### 1. Pastas e programa (do seu computador)

```bash
ssh edgar@72.60.57.150 'sudo mkdir -p /var/www/site-isca-envios /var/www/site-isca-app && sudo chown edgar:edgar /var/www/site-isca-envios /var/www/site-isca-app && chmod 750 /var/www/site-isca-envios && id'
scp multi-sites/sites/site-isca/ferramentas/receber.mjs edgar@72.60.57.150:/var/www/site-isca-app/
```

Anote o `uid` e o `gid` que o `id` mostrar.

### 2. Container (no `docker-compose.yml` do reverse-proxy-config)

Acrescente em `services:`, trocando `1000:1000` pelo `uid:gid` anotado. Se o serviço `nginx` tiver
`networks:`, repita as mesmas redes aqui. Não publique porta: só o nginx fala com ele.

```yaml
  isca-envios:
    image: node:22-alpine
    command: node /app/receber.mjs
    user: '1000:1000'
    restart: unless-stopped
    environment:
      SITE_DIR: /site
      ENVIOS_DIR: /envios
    volumes:
      - /var/www/site-isca-app:/app:ro
      - /var/www/site-isca:/site:ro
      - /var/www/site-isca-envios:/envios
```

### 3. nginx (no `sites/site.ea.tv.br.conf`, dentro do bloco `listen 443`)

O `set` faz o nginx subir mesmo com o container parado, sem derrubar os outros sites.

```nginx
    location /_envio/ {
        resolver 127.0.0.11 valid=30s;
        set $envios http://isca-envios:3911;
        proxy_pass $envios;
        proxy_set_header X-Real-IP $remote_addr;
        client_max_body_size 2m;
    }
```

### 4. Ligar e conferir

```bash
docker compose up -d isca-envios
docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://site.ea.tv.br/_envio/nao-existe -H 'Content-Type: application/json' -d '{}'   # 404
```

Depois publique uma prévia, salve uma escolha e rode `node isca.mjs escolhas <slug>`.
Se mudar o `receber.mjs`: repita o `scp` e rode `docker compose restart isca-envios`.

## Página de assinatura (`site.ea.tv.br/assinar/`) (uma única vez)

Servida pelo Django do `microservicesadm` (app `assinaturas`). **Faça antes de publicar prévias do
`dentista`**: elas já trazem o convite "Coloque o site no ar".

### 1. Django

No `.env` de produção do `microservicesadm`, acrescente `ASSINATURAS_DISCORD_WEBHOOK_URL=<webhook>`
(em Discord: canal > Integrações > Webhooks). Depois de enviar o código (commit e push):

```bash
./rebuild.sh        # responda sim para as migrações
```

No admin (`sys.fastvistos.com.br/admin/`, seção "Assinaturas de sites"):
- **Configuração de pagamento:** chave Pix, nome do recebedor como o banco mostra, WhatsApp.
- **Planos:** um anual e um mensal com o **mesmo nome** (a página calcula a economia).

### 2. nginx (no `sites/site.ea.tv.br.conf`, dentro do bloco `listen 443`)

O `resolver` e o `set` fazem o nginx subir mesmo com o Django parado. Se já houver `resolver` no
bloco, não repita.

```nginx
    location = /assinar {
        return 301 /assinar/;
    }

    location /assinar/ {
        resolver 127.0.0.11 valid=30s;
        set $django http://microservicesadm:8000;
        proxy_pass $django;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        client_max_body_size 64k;
    }
```

```bash
docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload
curl -s -o /dev/null -w '%{http_code}\n' https://site.ea.tv.br/assinar/   # 200
```

### 3. Conferir o recebimento

Faça um pedido com um plano de teste de R$ 1,00 e pague pelo seu banco: confira o nome do
recebedor, a chegada no extrato e os avisos no Discord. Depois desative o plano de teste.

### No dia a dia

O Pix não avisa o sistema. Ao receber o aviso no Discord, confira o extrato, abra o pedido no admin
e use a ação **Confirmar pagamento**. No plano mensal, a cobrança dos meses seguintes é manual
(veja "válido até").
