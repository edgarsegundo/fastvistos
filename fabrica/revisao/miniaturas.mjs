// Miniatura de cada modelo (templates/<nome>/miniatura.jpg), para o catálogo do painel.
// Uso: node fabrica/revisao/miniaturas.mjs [nome...]   (sem nome: todos)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TEMPLATES = path.join(RAIZ, 'multi-sites/sites/site-isca/templates');
const BRAVE = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';
const isca = (...args) => execFileSync(process.execPath, ['isca.mjs', ...args], { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] });
const nomes = process.argv.slice(2);
const todos = fs.readdirSync(TEMPLATES).filter((n) => fs.existsSync(path.join(TEMPLATES, n, 'exemplo')));

const navegador = await chromium.launch(fs.existsSync(BRAVE) ? { executablePath: BRAVE } : { channel: 'chrome' });
for (const nome of nomes.length ? nomes : todos) {
  if (!todos.includes(nome)) throw new Error(`modelo desconhecido: ${nome}`);
  const slug = `zz-mini-${nome}`;
  isca('criar', slug, '--template', nome, '--demo');
  try {
    isca('build', slug);
    const dist = path.join(RAIZ, 'dist/site-isca');
    const pagina = await navegador.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    await pagina.route('http://mini/**', (rota) => {
      let arquivo = path.join(dist, new URL(rota.request().url()).pathname);
      if (arquivo.endsWith('/')) arquivo += 'index.html';
      return fs.existsSync(arquivo) ? rota.fulfill({ path: arquivo }) : rota.abort();
    });
    await pagina.goto(`http://mini/${slug}/`, { waitUntil: 'load' });
    await pagina.addStyleTag({ content: '[data-personalizar]{display:none!important}' });
    await pagina.evaluate(() => document.fonts.ready);
    await sharp(await pagina.screenshot()).resize(480).jpeg({ quality: 70 }).toFile(path.join(TEMPLATES, nome, 'miniatura.jpg'));
    await pagina.close();
    console.log(`✅ ${nome}`);
  } finally {
    isca('remover', slug, '--sim');
  }
}
await navegador.close();
