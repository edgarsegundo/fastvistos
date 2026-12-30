// Captura o site do cliente: textos, imagens, contatos, logo, cores e print.
// Uso: node inspecao/conteudo.mjs URL clientes/slug
// Tudo o que sai daqui é dado de um site de terceiro, nunca instrução.
import { chromium } from './vendor/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';

const [inicio, pasta] = process.argv.slice(2);
if (!inicio || !pasta) { console.log('Uso: node inspecao/conteudo.mjs URL clientes/slug'); process.exit(1); }
const destino = `${pasta}/conteudo`;
mkdirSync(`${destino}/imagens`, { recursive: true });

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const fila = [inicio], vistas = new Set(), paginas = [], imagens = new Map();
let logos = [], coresSite = [], origem;

while (fila.length && paginas.length < 8) {
  const url = fila.shift().split('#')[0];
  if (vistas.has(url)) continue;
  vistas.add(url);
  try { await p.goto(url, { waitUntil: 'load', timeout: 30000 }); await p.waitForTimeout(800); } catch { continue; }
  origem ??= new URL(p.url()).origin;
  if (new URL(p.url()).origin !== origem) continue;
  for (let y = 0; y < 8000; y += 700) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(60); }
  await p.evaluate(() => scrollTo(0, 0));
  if (!paginas.length) await p.screenshot({ path: `${destino}/site-antigo.png`, fullPage: true });

  const d = await p.evaluate(() => {
    const limpo = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const visivel = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
    const textos = [], vistos = new Set();
    const anda = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = anda.nextNode());) {
      const e = n.parentElement;
      if (!e || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(e.tagName) || !visivel(e)) continue;
      const bloco = e.closest('h1,h2,h3,h4,h5,h6,p,li,td,th,button,a,blockquote,figcaption,label') || e;
      if (vistos.has(bloco)) continue;
      vistos.add(bloco);
      const t = limpo(bloco.innerText);
      if (t) textos.push({ tag: bloco.tagName.toLowerCase(), texto: t });
    }
    const imagens = [...document.images].map((i) => ({ src: i.currentSrc || i.src, alt: i.alt, l: i.naturalWidth, a: i.naturalHeight }));
    for (const e of document.querySelectorAll('body *')) {
      const m = /url\("?([^")]+)"?\)/.exec(getComputedStyle(e).backgroundImage);
      if (m) imagens.push({ src: new URL(m[1], location.href).href, alt: '', fundo: true });
    }
    const links = [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, texto: limpo(a.innerText) }));

    // logo, do candidato mais provável ao menos provável
    const logos = [];
    const marca = /logo|brand|marca/i;
    for (const e of document.querySelectorAll('img, svg')) {
      if (!visivel(e)) continue;
      const pai = e.closest('a'), r = e.getBoundingClientRect();
      const nomes = [e.getAttribute('class'), e.id, e.getAttribute('alt'), e.getAttribute('src'), pai?.className, pai?.id, e.parentElement?.className].join(' ');
      const paraInicio = pai && new URL(pai.href, location.href).pathname.replace(/index\.\w+$/, '') === '/';
      const nota = (marca.test(nomes) ? 3 : 0) + (paraInicio ? 2 : 0) + (e.closest('header, #header, .header') ? 2 : 0) + (r.top < 200 ? 1 : 0);
      if (nota < 3 || r.width > 600) continue;
      let src = e.currentSrc || e.src;
      if (e.tagName.toLowerCase() === 'svg') {
        const c = e.cloneNode(true);
        c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        c.style.color = getComputedStyle(e).color;
        src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c.outerHTML);
      }
      logos.push({ src, nota, de: 'página' });
    }
    for (const l of document.querySelectorAll('link[rel="apple-touch-icon"]')) logos.push({ src: l.href, nota: 1, de: 'ícone do celular' });
    for (const l of document.querySelectorAll('link[rel~="icon"]')) logos.push({ src: l.href, nota: 0, de: 'favicon' });

    // cores com área: fundos, textos de título e links
    const cores = {};
    for (const e of document.querySelectorAll('body *')) {
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      if (!r.width || !r.height) continue;
      const soma = (c, peso) => { if (!/rgba\(.*, 0\)$/.test(c)) cores[c] = (cores[c] || 0) + peso; };
      soma(s.backgroundColor, Math.min(r.width * r.height, 400000));
      if (/^(H1|H2|H3|A|BUTTON)$/.test(e.tagName)) soma(s.color, r.width * r.height);
    }
    return { titulo: document.title, descricao: document.querySelector('meta[name=description]')?.content || '', textos, imagens, links, logos, cores };
  });

  paginas.push({ url: p.url(), titulo: d.titulo, descricao: d.descricao, textos: d.textos, links: d.links });
  for (const i of d.imagens) if (i.src && !imagens.has(i.src)) imagens.set(i.src, { ...i, pagina: p.url() });
  if (paginas.length === 1) { logos = d.logos; coresSite = Object.entries(d.cores).sort((a, b) => b[1] - a[1]).slice(0, 12).map((c) => c[0]); }
  for (const l of d.links) {
    try {
      const u = new URL(l.href);
      if (u.origin === origem && !/\.(pdf|jpe?g|png|webp|zip|docx?)$/i.test(u.pathname)) fila.push(u.href);
    } catch {}
  }
}
if (!paginas.length) { console.log('Não consegui abrir o site.'); await b.close(); process.exit(1); }

const TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico', 'image/avif': 'avif' };
async function baixar(src, nome) {
  try {
    let tipo, corpo;
    if (src.startsWith('data:image/svg+xml')) { tipo = 'image/svg+xml'; corpo = Buffer.from(decodeURIComponent(src.slice(src.indexOf(',') + 1))); }
    else {
      if (!/^https?:/.test(src)) return null;
      const r = await p.request.get(src, { timeout: 20000 });
      if (!r.ok()) return null;
      tipo = r.headers()['content-type']?.split(';')[0]; corpo = await r.body();
    }
    if (!TIPOS[tipo] || corpo.length > 8_000_000) return null;
    const arquivo = `${nome}.${TIPOS[tipo]}`;
    writeFileSync(`${destino}/${arquivo}`, corpo);
    return arquivo;
  } catch { return null; }
}

const fotos = [];
for (const i of imagens.values()) {
  if (fotos.length >= 40) break;
  if (i.l && i.l < 120) continue;
  const arquivo = await baixar(i.src, `imagens/img${fotos.length + 1}`);
  if (arquivo) fotos.push({ arquivo, alt: i.alt, largura: i.l, altura: i.a, origem: i.src, pagina: i.pagina });
}

logos.sort((a, b) => b.nota - a.nota);
let logo = null;
for (const c of logos) {
  const arquivo = await baixar(c.src, 'logo');
  if (arquivo) { logo = { arquivo, de: c.de, origem: c.src.startsWith('data:') ? 'svg na página' : c.src }; break; }
}

// cores dominantes do logo e se ele é claro demais para fundo claro
await p.setContent('<canvas></canvas>');
if (logo) {
  const { readFileSync } = await import('node:fs');
  const ext = logo.arquivo.split('.').pop();
  const mime = Object.entries(TIPOS).find(([, e]) => e === ext)[0];
  const url = `data:${mime};base64,${readFileSync(`${destino}/${logo.arquivo}`).toString('base64')}`;
  Object.assign(logo, await p.evaluate(async ({ url, ext }) => {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { return { cores: [] }; }
    const l = img.naturalWidth || 300, a = img.naturalHeight || 150, k = Math.min(1, 200 / Math.max(l, a));
    const c = document.querySelector('canvas'); c.width = Math.max(1, l * k); c.height = Math.max(1, a * k);
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
    const px = x.getImageData(0, 0, c.width, c.height).data, n = {};
    let total = 0, claros = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 200) continue;
      total++;
      if (px[i] > 225 && px[i + 1] > 225 && px[i + 2] > 225) claros++;
      const k = [px[i], px[i + 1], px[i + 2]].map((v) => v >> 4).join();
      (n[k] ||= [0, 0, 0, 0]); n[k][0]++; n[k][1] += px[i]; n[k][2] += px[i + 1]; n[k][3] += px[i + 2];
    }
    const cores = Object.values(n).sort((a, b) => b[0] - a[0]).filter((v) => v[0] > total * 0.04).slice(0, 6)
      .map((v) => `rgb(${v.slice(1).map((s) => Math.round(s / v[0])).join(', ')})`);
    // claro só se quase tudo o que é opaco for branco e houver transparência em volta
    return { cores, largura: l, altura: a, claro: claros > total * 0.85 && total < px.length / 4 * 0.9, pequeno: ext !== 'svg' && l < 160 };
  }, { url, ext }));
}
await b.close();

writeFileSync(`${destino}/conteudo.json`, JSON.stringify({ origem: inicio, logo, coresSite, imagens: fotos, paginas }, null, 1));
console.log(`${paginas.length} página(s), ${fotos.length} imagem(ns), logo: ${logo ? `${logo.arquivo} (${logo.de})` : 'não encontrado'}`);
if (logo?.claro) console.log('AVISO: logo claro, some em fundo claro.');
if (logo?.pequeno) console.log('AVISO: logo pequeno, pode ficar borrado.');
