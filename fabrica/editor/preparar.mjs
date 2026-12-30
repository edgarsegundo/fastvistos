// final/ (modelo limpo) -> previa/<slug>/ (mesmo site + editor). O final/ não muda.
import { chromium } from '../inspecao/vendor/node_modules/playwright/index.mjs';
import { readFileSync, writeFileSync, cpSync, rmSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { MAIOR_PALAVRA } from './comum.mjs';

const modelo = resolve(process.argv[2]);
const slug = process.argv[3] ?? 'demo';
if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) throw new Error('nome de cliente: só minúsculas, números e hífen');
const destino = `${modelo}/previa/${slug}`;
const aqui = new URL('.', import.meta.url).pathname;
if (!existsSync(`${modelo}/final/index.html`)) throw new Error('gere o final/ antes');
rmSync(destino, { recursive: true, force: true });
cpSync(`${modelo}/final`, destino, { recursive: true, filter: (f) => !/\.v\d+\.html$|fontes\.txt$/.test(f) });

const b = await chromium.launch();
const p = await b.newPage({ javaScriptEnabled: false });
await p.route('**/*', (r) => r.abort());
await p.setContent(readFileSync(`${destino}/index.html`, 'utf8'), { waitUntil: 'domcontentloaded' });
const { html, campos } = await p.evaluate(() => {
  const textos = {}, fotos = {};
  let n = 0;
  const limpo = (s) => s.replace(/\s+/g, ' ');
  const marcar = (el, valor) => {
    const id = `t${++n}`;
    el.setAttribute('data-editar', id);
    textos[id] = { original: valor };
  };
  // o elemento inteiro é um campo quando só tem texto, <br> e <em>
  const inteiro = (el) => [...el.childNodes].every((f) => f.nodeType === 3 || f.nodeName === 'BR' || (f.nodeName === 'EM' && !f.children.length));
  const valorDe = (el) => [...el.childNodes].map((f) => f.nodeName === 'BR' ? '\n' : f.nodeName === 'EM' ? `*${limpo(f.textContent)}*` : limpo(f.textContent))
    .join('').split('\n').map((l) => l.trim()).join('\n').trim();
  const andar = (el) => {
    if (/^(SCRIPT|STYLE|SVG|NOSCRIPT)$/i.test(el.nodeName)) return;
    if (el.textContent.trim() && el !== document.body && inteiro(el)) return marcar(el, valorDe(el));
    for (const f of [...el.childNodes]) {
      if (f.nodeType === 1) andar(f);
      else if (f.nodeType === 3 && f.textContent.trim()) {
        const x = document.createElement('x-t'); // elemento sem estilo próprio
        f.replaceWith(x); x.append(f); marcar(x, limpo(f.textContent).trim());
      }
    }
  };
  andar(document.body);
  for (const img of document.querySelectorAll('img[src]')) {
    const id = img.getAttribute('src').split('/').pop().replace(/\W+/g, '-');
    img.setAttribute('data-foto', id);
    fotos[id] = img.getAttribute('src');
  }
  return { html: '<!doctype html>\n' + document.documentElement.outerHTML, campos: { titulo: { original: document.title }, textos, fotos } };
});
await b.close();

const limites = existsSync(`${modelo}/limites.json`) ? JSON.parse(readFileSync(`${modelo}/limites.json`, 'utf8')) : {};
for (const [id, c] of [['titulo', campos.titulo], ...Object.entries(campos.textos)]) {
  const t = c.original.length;
  c.max = limites[id] ?? (t <= 12 ? t + 6 : Math.ceil(t * 1.25));
  c.palavra = Math.max(MAIOR_PALAVRA, ...c.original.split(/\s+/).map((w) => w.length));
}
campos.paletas = existsSync(`${modelo}/paletas.json`) ? JSON.parse(readFileSync(`${modelo}/paletas.json`, 'utf8')) : [];

const json = JSON.stringify(campos);
writeFileSync(`${destino}/campos.json`, json);
const comum = readFileSync(`${aqui}comum.mjs`, 'utf8').replace(/^export /gm, '');
const editor = readFileSync(`${aqui}editor.js`, 'utf8');
writeFileSync(`${destino}/editor.js`, `(() => {\nconst SLUG = ${JSON.stringify(slug)};\nconst CAMPOS = ${json.replace(/</g, '\\u003c')};\n${comum}\n${editor}\n})();\n`);
cpSync(`${aqui}editor.css`, `${destino}/editor.css`);
writeFileSync(`${destino}/index.html`, html.replace('</head>', '<link rel="stylesheet" href="editor.css"><script src="editor.js" defer></script></head>'));
console.log(`previa/${slug}: ${Object.keys(campos.textos).length} textos e ${Object.keys(campos.fotos).length} fotos editáveis.`);
