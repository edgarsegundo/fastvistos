// Envia uma empresa já gerada para o VPS e retira do ar quando preciso.
// ISCA_DESTINO e ISCA_URL permitem ensaiar tudo numa pasta local.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ } from './conteudo.mjs';

const DESTINO = process.env.ISCA_DESTINO || 'edgar@72.60.57.150:/var/www/site-isca';
export const URL_BASE = process.env.ISCA_URL || 'https://site.ea.tv.br';
// o que os clientes salvam em "Personalize seu site"; fica fora da pasta publicada
export const ENVIOS = process.env.ISCA_ENVIOS || 'edgar@72.60.57.150:/home/edgar/site-isca-envios';
const SLUG = /^[a-z0-9][a-z0-9-]{1,40}$/;

function rodar(comando, args) {
  const { status } = spawnSync(comando, args, { stdio: 'inherit' });
  if (status !== 0) throw new Error(`${comando} falhou (código ${status})`);
}

// O rsync -a mantém a permissão local, e o nginx precisa conseguir ler (644 / 755).
function liberarLeitura(alvo) {
  const pasta = fs.statSync(alvo).isDirectory();
  fs.chmodSync(alvo, pasta ? 0o755 : 0o644);
  if (pasta) for (const nome of fs.readdirSync(alvo)) liberarLeitura(path.join(alvo, nome));
}

export function enviar(slug, { ensaio = false } = {}) {
  // slug vazio ou inválido faria o --delete atingir a pasta de todas as empresas
  if (!SLUG.test(slug)) throw new Error(`Slug inválido: "${slug}"`);
  const dist = path.join(RAIZ, 'dist/site-isca');
  if (!fs.existsSync(path.join(dist, slug, 'index.html')))
    throw new Error(`Build de "${slug}" não encontrado`);
  for (const nome of ['_astro', 'index.html', 'robots.txt', slug])
    liberarLeitura(path.join(dist, nome));
  const opcoes = ensaio ? ['-azv', '--dry-run'] : ['-az'];
  // CSS/JS primeiro e sem --delete: páginas de outras empresas usam versões anteriores
  rodar('rsync', [...opcoes, `${dist}/_astro/`, `${DESTINO}/_astro/`]);
  rodar('rsync', [...opcoes, `${dist}/index.html`, `${dist}/robots.txt`, `${DESTINO}/`]);
  rodar('rsync', [...opcoes, '--delete', `${dist}/${slug}/`, `${DESTINO}/${slug}/`]);
}

// Cliente com domínio próprio: a pasta da prévia passa a ter só um redirecionamento para lá.
export function redirecionar(slug, url) {
  if (!SLUG.test(slug)) throw new Error(`Slug inválido: "${slug}"`);
  const destino = new URL(url);
  const alvo = destino.href.replace(/"/g, '%22');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'isca-redir-'));
  try {
    fs.writeFileSync(
      path.join(pasta, 'index.html'),
      `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${alvo}">
<link rel="canonical" href="${alvo}">
<title>Este site mudou de endereço</title>
<p>Este site agora está em <a href="${alvo}">${destino.host}</a>.</p>
</html>
`,
    );
    liberarLeitura(pasta);
    rodar('rsync', ['-az', '--delete', `${pasta}/`, `${DESTINO}/${slug}/`]);
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

export async function confirmarNoAr(slug) {
  const url = `${URL_BASE}/${slug}/`;
  const resposta = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  const html = await resposta.text();
  if (!resposta.ok || !html.includes('Prévia de demonstração')) {
    throw new Error(`${url} respondeu ${resposta.status} sem o site esperado`);
  }
  const css = html.match(/\/_astro\/[^"]+\.css/)?.[0];
  if (css && !(await fetch(URL_BASE + css)).ok)
    throw new Error(`CSS não encontrado: ${URL_BASE}${css}`);
  const imagens = new Set(html.match(new RegExp(`/${slug}/[a-z0-9-]+\\.(webp|jpg|png|svg)`, 'g')));
  for (const imagem of imagens) {
    const { status, ok } = await fetch(URL_BASE + imagem, { method: 'HEAD' });
    if (!ok) throw new Error(`imagem respondeu ${status}: ${URL_BASE}${imagem}`);
  }
  return url;
}

function apagarEm(destino, slug) {
  const remoto = destino.match(/^([^/]+):(\/.+)$/);
  if (!remoto) return fs.rmSync(path.join(destino, slug), { recursive: true, force: true });
  rodar('ssh', [remoto[1], `rm -rf -- '${remoto[2]}/${slug}'`]);
}

export function retirarDoAr(slug) {
  if (!SLUG.test(slug)) throw new Error(`Slug inválido: "${slug}"`);
  apagarEm(DESTINO, slug);
  apagarEm(ENVIOS, slug); // a foto do cliente sai junto com a prévia
}
