// Nossas regras. Cada problema novo que o Edgar apontar vira uma regra aqui.
import { chromium } from './vendor/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const url = process.argv[2];
const emJson = process.argv.includes('--json'); // usado pelo consolidador
const saida = [];
const axe = readFileSync(new URL('./vendor/node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const browser = await chromium.launch();
for (const [w, h] of [[1280, 900], [375, 812]]) {
  // sem movimento: medir no meio de uma entrada animada inventa erro de contraste, e cada vez dá um número
  const page = await browser.newPage({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
  await page.goto(url, { waitUntil: 'networkidle' });
  const achados = await page.evaluate(() => {
    const out = [], vw = document.documentElement.clientWidth;
    const nome = e => e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).trim().replace(/\s+/g, '.') : '') + (e.id ? '#' + e.id : '');
    const fundo = e => { const c = getComputedStyle(e).backgroundColor; return c === 'rgba(0, 0, 0, 0)' ? null : c; };
    // caminho de cada elemento citado, para o consolidador achar o mesmo lugar em outra ferramenta
    const caminho = e => e && e !== document.body ? (caminho(e.parentElement) + ' > ' + e.tagName.toLowerCase() + `:nth-of-type(${[...e.parentElement.children].filter(f => f.tagName === e.tagName).indexOf(e) + 1})`) : 'body';
    const sel = [];
    const anota = e => { sel.push(caminho(e)); return nome(e); };
    // R1 bloco com fundo próprio encostado no vizinho
    const blocos = [...document.querySelectorAll('body>*, main>*')].filter(e => e.tagName !== 'MAIN' && e.getBoundingClientRect().height);
    blocos.slice(1).forEach((b, i) => {
      const a = blocos[i], respiro = (e, lado) => fundo(e) ? 0 : parseFloat(getComputedStyle(e)['padding' + lado]);
      const vao = b.getBoundingClientRect().top - a.getBoundingClientRect().bottom + respiro(a, 'Bottom') + respiro(b, 'Top');
      const caixa = e => fundo(e) && parseFloat(getComputedStyle(e).borderTopLeftRadius) > 0 && e.getBoundingClientRect().width < vw - 2;
      if ((caixa(a) || caixa(b)) && vao < 16) out.push(`R1 bloco colado (${Math.round(vao)}px): ${anota(a)} | ${nome(b)}`);
    });
    // R4 faixas vizinhas com a mesma cor (zebra)
    const cor = e => fundo(e) || fundo(document.body) || 'rgb(255, 255, 255)';
    const faixas = [...document.querySelectorAll('main>section, body>footer')];
    faixas.slice(1).forEach((b, i) => { if (cor(faixas[i]) === cor(b)) out.push(`R4 faixas com a mesma cor: ${anota(faixas[i])} | ${nome(b)}`); });
    // R5 painel com fundo próprio encostado na borda da faixa: mistura com a faixa vizinha
    faixas.forEach((s, i) => {
      for (const e of s.querySelectorAll('*')) {
        const r = e.getBoundingClientRect();
        if (!fundo(e) || fundo(e) === cor(s) || r.width < vw * 0.5 || r.width >= vw - 2 || r.height < 120) continue;
        const caixa = s.getBoundingClientRect();
        if (faixas[i + 1] && caixa.bottom - r.bottom < 32) out.push(`R5 painel encostado na faixa de baixo (${Math.round(caixa.bottom - r.bottom)}px): ${anota(e)} | ${nome(faixas[i + 1])}`);
        if (faixas[i - 1] && r.top - caixa.top < 32) out.push(`R5 painel encostado na faixa de cima (${Math.round(r.top - caixa.top)}px): ${anota(e)} | ${nome(faixas[i - 1])}`);
      }
    });
    // R2 vazamento lateral
    if (document.documentElement.scrollWidth > vw + 1) out.push(`R2 rolagem lateral: ${document.documentElement.scrollWidth - vw}px`);
    // R3 imagem quebrada
    for (const i of document.images) if (i.complete && !i.naturalWidth) out.push(`R3 imagem quebrada: ${i.getAttribute('src')}`);
    // R6 link que não leva a lugar nenhum: sem destino, âncora inexistente, ou uma lista virando links iguais
    const listas = new Map();
    for (const a of document.querySelectorAll('a')) {
      const h = a.getAttribute('href'), texto = a.textContent.trim().slice(0, 30);
      const alvo = h && h.includes('#') && new URL(a.href).pathname === location.pathname ? decodeURIComponent(new URL(a.href).hash.slice(1)) : null;
      if (!h || h === '#' || h.startsWith('javascript:') || (alvo && !document.getElementById(alvo))) out.push(`R6 link sem destino (${h ?? 'sem href'}) "${texto}": ${anota(a)}`);
      else if (alvo) {
        const faixa = a.closest('section, header, footer, nav') ?? document.body;
        if (!listas.has(faixa)) listas.set(faixa, new Map());
        const porAlvo = listas.get(faixa);
        porAlvo.set(alvo, [...(porAlvo.get(alvo) ?? []), a]);
      }
    }
    for (const porAlvo of listas.values()) for (const [alvo, links] of porAlvo) {
      const textos = new Set(links.map(a => a.textContent.trim()));
      if (textos.size >= 3) out.push(`R6 ${textos.size} textos diferentes levam ao mesmo #${alvo} (se não levam a nada próprio, não são link): ${anota(links[0])}`);
    }
    let n = 0;
    return out.map(texto => ({ texto, seletor: /^R[1456] /.test(texto) ? sel[n++] : null }));
  });
  await page.addScriptTag({ content: axe });
  // em JSON, um item por elemento (nenhuma ocorrência fica escondida); em texto, uma linha por regra
  const v = await page.evaluate(async porElemento => (await window.axe.run()).violations.flatMap(v => (porElemento ? v.nodes : v.nodes.slice(0, 1)).map(n => ({ texto: `axe ${v.id} (${v.nodes.length}x): ${n.target}`, seletor: String(n.target[0]), ajuda: v.help }))), emJson);
  if (emJson) saida.push(...[...achados, ...v].map(a => ({ ...a, largura: w })));
  else { console.log(`## ${w}px`); console.log([...achados, ...v].map(a => a.texto).join('\n') || 'nada'); }
  await page.close();
}
await browser.close();
if (emJson) console.log(JSON.stringify(saida));
