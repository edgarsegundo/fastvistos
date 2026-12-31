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

## Receber o "Personalize seu site"

**Já instalado em 30/12/2026**, não precisa repetir. Sem isto o botão "Salvar" responde "Não foi possível salvar".

- Container `isca-envios` no `docker-compose.yml` do `reverse-proxy-config` (usuário `1001:1001`, rede
  `proxy-network`, sem porta publicada) e rota `/_envio/` em `sites/site.ea.tv.br.conf`.
- Programa em `~/site-isca-app/receber.mjs`; envios em `~/site-isca-envios/<slug>/`. Ficam na home para não
  precisar de `sudo` (o `ISCA_ENVIOS` troca o caminho).

Conferir se está de pé (responde 404):

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://site.ea.tv.br/_envio/nao-existe -H 'Content-Type: application/json' -d '{}'
```

Para ver o que um cliente salvou: `node isca.mjs escolhas <slug>`.

Se mudar o `receber.mjs`, copie de novo e reinicie:

```bash
scp multi-sites/sites/site-isca/ferramentas/receber.mjs edgar@72.60.57.150:site-isca-app/
ssh edgar@72.60.57.150 'docker restart isca-envios'
```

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
