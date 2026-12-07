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
