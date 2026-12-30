// Telefone, e-mail, preço, número e endereço da web do site novo têm de existir no site antigo.
// Uso: node inspecao/fatos.mjs clientes/slug [pasta=site]
//      node inspecao/fatos.mjs isca:<slug>   (site antigo em revisoes/<slug>/conteudo; confere a página inicial construída)
import { chromium } from './vendor/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const slug = process.argv[2].startsWith('isca:') ? process.argv[2].slice(5) : null;
const cliente = resolve(slug ? `revisoes/${slug}` : process.argv[2]);
const pagina = slug ? resolve(`../dist/site-isca/${slug}/index.html`) : `${cliente}/${process.argv[3] ?? 'site'}/index.html`;
const { paginas } = JSON.parse(readFileSync(`${cliente}/conteudo/conteudo.json`, 'utf8'));
const antigo = paginas.flatMap((p) => [p.titulo, p.descricao, ...p.textos.map((t) => t.texto), ...p.links.map((l) => l.href)]).join(' \n ').toLowerCase();

const b = await chromium.launch();
const p = await b.newPage({ javaScriptEnabled: false });
await p.goto(`file://${pagina}`);
// editor e convite de assinatura são nossos, não fatos sobre a empresa
await p.evaluate(() => document.querySelectorAll('[data-personalizar], aside[aria-label="Assinatura"]').forEach((e) => e.remove()));
const novo = await p.evaluate(() => {
  const alts = [...document.images].map((i) => i.alt);
  const links = [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).filter((h) => /^(https?:|tel:|mailto:)/.test(h));
  return { texto: [document.title, document.querySelector('meta[name=description]')?.content ?? '', document.body.innerText, ...alts].join(' \n '), links };
});
await b.close();

const digitos = (s) => s.replace(/\D/g, '');
const numeros = (s) => (s.match(/\d(?:[\d.,()\s-]*\d)?/g) ?? []).map(digitos);
const antigos = new Set(numeros(antigo));
const emails = (s) => s.toLowerCase().match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g) ?? [];
const achados = [];
const texto = novo.texto.replace(/©\s*\d{4}/g, '');
for (const e of emails(texto)) if (!antigo.includes(e)) achados.push(`e-mail: ${e}`);
for (const n of texto.match(/\d(?:[\d.,() -]*\d)?/g) ?? []) {
  const d = digitos(n);
  if (d.length >= 2 && !antigos.has(d) && !(d.length >= 8 && digitos(antigo).includes(d))) achados.push(`número: ${n}`);
}
for (const l of novo.links) {
  if (/google\.com\/maps|maps\.google/.test(l)) continue; // o mapa é por coordenadas ou endereço
  const zap = /wa\.me\/55(\d+)/.exec(l)?.[1];
  if (zap && digitos(antigo).includes(zap)) continue;
  const alvo = l.toLowerCase().replace(/^(tel|mailto):/, '').replace(/\/$/, '');
  if (!antigo.includes(alvo) && !(l.startsWith('tel:') && digitos(antigo).includes(digitos(l).replace(/^55/, '')))) achados.push(`link: ${l}`);
}
console.log([...new Set(achados)].join('\n') || 'Nenhum fato fora do site antigo.');
process.exit(achados.length ? 1 : 0);
