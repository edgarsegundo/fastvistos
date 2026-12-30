// previa/<slug> + último envio do cliente -> cliente/<slug>/ (site pronto, sem editor).
import { chromium } from '../inspecao/vendor/node_modules/playwright/index.mjs';
import { readFileSync, writeFileSync, cpSync, rmSync, readdirSync, existsSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { escrever, problema } from './comum.mjs';

const modelo = resolve(process.argv[2]);
const slug = process.argv[3] ?? 'demo';
if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) throw new Error('nome de cliente inválido');
const previa = `${modelo}/previa/${slug}`;
const pasta = `${modelo}/envios/${slug}`;
const arquivo = process.argv[4] ?? (existsSync(pasta) && readdirSync(pasta).sort().at(-1) && `${pasta}/${readdirSync(pasta).sort().at(-1)}`);
if (!arquivo) { console.log('Nada enviado por este cliente ainda.'); process.exit(1); }
const envio = JSON.parse(readFileSync(arquivo, 'utf8'));
const campos = JSON.parse(readFileSync(`${previa}/campos.json`, 'utf8'));
for (const [id, v] of Object.entries(envio.textos)) if (!campos.textos[id] || problema(v, campos.textos[id])) throw new Error(`texto ${id} recusado`);

const destino = `${modelo}/cliente/${slug}`;
rmSync(destino, { recursive: true, force: true });
cpSync(previa, destino, { recursive: true, filter: (f) => !/(editor\.(js|css)|campos\.json)$/.test(f) });

const fotos = {};
for (const [id, dado] of Object.entries(envio.fotos)) {
  if (!campos.fotos[id]) throw new Error(`foto ${id} recusada`);
  const bytes = Buffer.from(dado.split(',')[1], 'base64');
  if (bytes.subarray(0, 3).toString('hex') !== 'ffd8ff') throw new Error(`foto ${id} não é JPEG`);
  fotos[id] = `imagens/cliente-${id.replace(/[^a-z0-9-]/gi, '')}.jpg`;
  writeFileSync(`${destino}/${fotos[id]}`, bytes);
  rmSync(`${destino}/${campos.fotos[id]}`, { force: true });
}

const b = await chromium.launch();
const p = await b.newPage({ javaScriptEnabled: false });
await p.route('**/*', (r) => r.abort());
await p.setContent(readFileSync(`${previa}/index.html`, 'utf8'), { waitUntil: 'domcontentloaded' });
const html = await p.evaluate(({ envio, fotos, escrever }) => {
  const escreve = new Function(`return (${escrever})`)();
  document.querySelector('link[href="editor.css"]').remove();
  document.querySelector('script[src="editor.js"]').remove();
  if (envio.titulo) document.title = envio.titulo;
  for (const el of document.querySelectorAll('[data-editar]')) {
    const v = envio.textos[el.dataset.editar];
    if (v !== undefined) escreve(el, v);
    el.removeAttribute('data-editar');
  }
  for (const img of document.querySelectorAll('[data-foto]')) {
    if (fotos[img.dataset.foto]) img.setAttribute('src', fotos[img.dataset.foto]);
    img.removeAttribute('data-foto');
  }
  for (const x of document.querySelectorAll('x-t')) x.replaceWith(...x.childNodes);
  return '<!doctype html>\n' + document.documentElement.outerHTML;
}, { envio, fotos, escrever: escrever.toString() });
await b.close();
writeFileSync(`${destino}/index.html`, html);
const paleta = campos.paletas[envio.paleta];
if (paleta) appendFileSync(`${destino}/tema.css`, `\n:root{${['primaria', 'apoio', 'escura', 'fundo', 'areia'].map((v) => `--cor-${v}:${paleta[v]}`).join(';')}}\n`);
console.log(`cliente/${slug}: ${Object.keys(envio.textos).length} texto(s), ${Object.keys(envio.fotos).length} foto(s)${paleta ? `, cor ${paleta.nome}` : ''}.`);
