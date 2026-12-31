// "Ver antes de publicar": gera o site numa pasta temporária, serve só neste Mac por 30 minutos e abre no navegador.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RAIZ, validarConteudo } from './conteudo.mjs';

const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const PRAZO = 30 * 60_000;

// devolve o endereço local; `acertar(pasta)` aplica o mesmo ajuste da publicação (studio, paralaxe)
export async function ver(slug, acertar) {
  const problemas = await validarConteudo(slug);
  if (problemas.length) throw new Error(`"${slug}" não está pronta:\n   - ${problemas.join('\n   - ')}`);
  const saida = path.join(os.tmpdir(), `isca-ver-${slug}`);
  fs.rmSync(saida, { recursive: true, force: true });
  const r = spawnSync('npx', ['astro', 'build', '--outDir', saida], {
    cwd: RAIZ,
    env: { ...process.env, SITE_ID: 'site-isca', EMPRESA: slug },
    encoding: 'utf-8',
  });
  if (r.status !== 0) throw new Error(`o build falhou:\n${(r.stderr || r.stdout).slice(-2000)}`);
  acertar(saida);

  const filho = spawn(process.execPath, [fileURLToPath(import.meta.url), saida], { detached: true, stdio: ['ignore', 'pipe', 'ignore'] });
  const porta = await new Promise((resolve, reject) => {
    filho.stdout.once('data', (d) => resolve(Number(String(d).trim())));
    filho.once('error', reject);
    filho.once('exit', () => reject(new Error('o servidor local não subiu')));
  });
  filho.stdout.destroy();
  filho.unref();
  return `http://127.0.0.1:${porta}/${slug}/`;
}

// rodando direto: o servidor da prévia
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raiz = path.resolve(process.argv[2]);
  const servidor = http.createServer((req, res) => {
    let arquivo = path.join(raiz, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (arquivo.startsWith(raiz + path.sep) && fs.existsSync(arquivo) && fs.statSync(arquivo).isDirectory())
      arquivo = path.join(arquivo, 'index.html');
    if (!arquivo.startsWith(raiz + path.sep) || !fs.existsSync(arquivo)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arquivo)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(arquivo).pipe(res);
  });
  servidor.listen(0, '127.0.0.1', () => console.log(servidor.address().port));
  setTimeout(() => process.exit(0), PRAZO);
}
