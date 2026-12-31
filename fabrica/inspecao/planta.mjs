// Planta de uma página: ordem das faixas, cor de fundo, respiro, altura e nº de itens.
// Uso: node planta.mjs URL_ORIGINAL [URL_NOSSA]   (--json: só a lista da primeira URL)
import { chromium } from './vendor/node_modules/playwright/index.mjs';
const b = await chromium.launch();
async function planta(url) {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(url, { waitUntil: 'load', timeout: 60000 });
  // lojas e sites com rastreadores nunca ficam ociosos: espera o que der
  await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  const r = await p.evaluate(() => {
    // desce pelos contêineres (div/main) altos ou com um filho só; o resto é uma faixa
    const faixas = (e) => [...e.children].flatMap((f) => {
      const alto = f.getBoundingClientRect().height;
      if (alto <= 40 || getComputedStyle(f).position === 'fixed') return [];
      const visiveis = [...f.children].filter((x) => x.getBoundingClientRect().height > 40);
      return !/^(HEADER|FOOTER)$/.test(f.tagName) && (f.tagName !== "SECTION" || alto > 2500) && visiveis.length && (visiveis.length === 1 || alto > 900) ? faixas(f) : [f];
    });
    return faixas(document.body)
    .map(e => {
      const bg = x => { const c = getComputedStyle(x).backgroundColor; return c === 'rgba(0, 0, 0, 0)' ? null : c; };
      const s = getComputedStyle(e);
      // como reconhecer a mesma faixa em outra empresa: o texto muda, o id e as classes não
      const marca = e.id || `${e.tagName.toLowerCase()}.${[...e.classList].filter(c => !/areia|fundo-/.test(c)).slice(0, 4).join('.')}`;
      return { marca, titulo: (e.querySelector('h1,h2')?.innerText || e.tagName).replace(/\s+/g, ' ').slice(0, 40),
        fundo: bg(e) || bg(document.body) || 'branco', respiro: `${parseInt(s.paddingTop)}/${parseInt(s.paddingBottom)}`,
        altura: Math.round(e.getBoundingClientRect().height), itens: e.querySelectorAll('h3, details, blockquote, li').length };
    });
  });
  await p.close();
  return r;
}
const urls = process.argv.slice(2).filter((a) => a !== '--json');
if (process.argv.includes('--json')) console.log(JSON.stringify(await planta(urls[0])));
else for (const url of urls) { console.log('\n' + url); console.table(await planta(url)); }
await b.close();
