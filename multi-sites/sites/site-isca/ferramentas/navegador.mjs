// Abre as páginas geradas em várias larguras, procura defeitos de layout e guarda screenshots.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
import { RAIZ, lerJson, normalizarTelefone, pastaDados } from './conteudo.mjs';

// usa o Brave se estiver instalado; senão, o Chrome
const BRAVE = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';

const DIST = path.join(RAIZ, 'dist/site-isca');
export const SAIDA = path.join(RAIZ, 'dist/site-isca-verificacao');
const LARGURAS = [360, 768, 1280, 1440]; // 1280 é onde o menu completo aparece
const TIPOS = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  webp: 'image/webp',
  jpg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
};

function servidor() {
  const server = http.createServer((req, res) => {
    let arquivo = path.join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!arquivo.startsWith(DIST)) return res.writeHead(403).end();
    if (fs.existsSync(arquivo) && fs.statSync(arquivo).isDirectory())
      arquivo = path.join(arquivo, 'index.html');
    if (!fs.existsSync(arquivo)) return res.writeHead(404).end();
    res.writeHead(200, {
      'content-type': TIPOS[path.extname(arquivo).slice(1)] ?? 'application/octet-stream',
    });
    fs.createReadStream(arquivo).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

// Roda dentro da página.
function inspecionar() {
  const problemas = [];
  const nome = (e) => `<${e.tagName.toLowerCase()}> "${(e.textContent || '').trim().slice(0, 40)}"`;
  const visivel = (e) =>
    e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';

  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('svg') || !visivel(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.right > innerWidth + 1 || r.left < -1) problemas.push(`passa da tela: ${nome(e)}`);
    // texto maior que a própria caixa
    for (const no of e.childNodes) {
      if (no.nodeType !== 3 || !no.textContent.trim()) continue;
      const faixa = document.createRange();
      faixa.selectNodeContents(no);
      for (const t of faixa.getClientRects()) {
        if (t.right > r.right + 1.5 || t.left < r.left - 1.5)
          problemas.push(`texto vaza: ${nome(e)}`);
      }
    }
  }
  for (const img of document.images) {
    if (!img.naturalWidth) problemas.push(`imagem quebrada: ${img.getAttribute('src')}`);
  }
  const h1 = document.querySelector('h1');
  if (h1) {
    const linhas = Math.round(
      h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight)
    );
    if (linhas > 5) problemas.push(`título principal em ${linhas} linhas`);
  }
  const menu = document.querySelector('[data-menu-lista]');
  if (menu && visivel(menu) && innerWidth >= 1280) {
    const topos = new Set(
      [...menu.children].map((li) => Math.round(li.getBoundingClientRect().top))
    );
    const logo = menu.parentElement.firstElementChild.getBoundingClientRect();
    if (topos.size > 1 || menu.getBoundingClientRect().top >= logo.bottom)
      problemas.push('menu quebrou em duas linhas');
  }
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      JSON.parse(s.textContent);
    } catch {
      problemas.push('JSON-LD inválido');
    }
  }
  if (!document.querySelector('meta[name="robots"][content*="noindex"]'))
    problemas.push('sem noindex');
  return problemas;
}

// Link interno precisa ficar na pasta da empresa e apontar para algo que existe.
function linksQuebrados(slug, origem, atual, hrefs, ids) {
  const problemas = [];
  for (const href of hrefs) {
    const url = new URL(href, `${origem}/${atual}`);
    if (url.origin !== origem && url.hostname !== 'site.ea.tv.br') continue;
    const caminho = decodeURIComponent(url.pathname);
    // única saída permitida: a página de planos (Django), já com a empresa certa
    // aceita só site=<slug> e, opcionais, empresa (nome) e cor (#hex); qualquer outro parâmetro reprova
    if (caminho === '/assinar/') {
      const q = url.searchParams;
      const extras = [...q.keys()].filter((k) => !['site', 'empresa', 'cor'].includes(k));
      if (q.get('site') === slug && !extras.length) continue;
    }
    let arquivo = path.join(DIST, caminho);
    if (fs.existsSync(arquivo) && fs.statSync(arquivo).isDirectory())
      arquivo = path.join(arquivo, 'index.html');
    if (!caminho.startsWith(`/${slug}/`)) problemas.push(`link sai da pasta da empresa: ${href}`);
    else if (!fs.existsSync(arquivo)) problemas.push(`link quebrado: ${href}`);
    else if (url.hash && caminho === `/${atual}` && !ids.includes(url.hash.slice(1))) {
      problemas.push(`âncora inexistente: ${href}`);
    }
  }
  return problemas;
}

function paginas(slug) {
  const base = path.join(DIST, slug);
  return fs
    .readdirSync(base, { recursive: true })
    .filter((f) => f.endsWith('index.html'))
    .map((f) => `${slug}/${f.replace(/index\.html$/, '')}`);
}

export async function verificarNoNavegador(slug, { screenshots = true } = {}) {
  const telefone = normalizarTelefone(
    lerJson(path.join(pastaDados(slug), 'dados.json')).negocio.telefone
  );
  const server = await servidor();
  const origem = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch(
    fs.existsSync(BRAVE) ? { executablePath: BRAVE } : { channel: 'chrome' }
  );
  const problemas = new Map(); // "página: defeito" -> larguras
  const saida = path.join(SAIDA, slug);
  fs.rmSync(saida, { recursive: true, force: true });
  fs.mkdirSync(saida, { recursive: true });

  try {
    for (const largura of LARGURAS) {
      const pagina = await browser.newPage({ viewport: { width: largura, height: 900 } });
      // o mapa é de terceiros: não é o que está sendo testado
      await pagina.route(/google\.com\/maps/, (rota) => rota.fulfill({ body: '' }));
      let erros = [];
      pagina.on(
        'console',
        (m) => m.type() === 'error' && erros.push(`erro no console: ${m.text()}`)
      );
      pagina.on(
        'response',
        (r) =>
          r.url().startsWith(origem) &&
          r.status() >= 400 &&
          erros.push(`${r.status()} em ${r.url().slice(origem.length)}`)
      );

      for (const rota of paginas(slug)) {
        erros = [];
        await pagina.goto(`${origem}/${rota}`, { waitUntil: 'load' });
        await pagina.evaluate(async () => {
          document.querySelectorAll('details').forEach((d) => (d.open = true));
          for (const i of document.images) i.loading = 'eager';
          await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
          await document.fonts.ready;
        });
        const achados = [...erros, ...(await pagina.evaluate(inspecionar))];

        const links = await pagina.$$eval('a[href^="tel:"], a[href*="wa.me"]', (as) =>
          as.map((a) => a.getAttribute('href'))
        );
        if (links.some((l) => !l.includes(`55${telefone}`)))
          achados.push('link de telefone errado');
        if (!rota.endsWith('privacidade/') && !links.length) achados.push('nenhum link de contato');

        const hrefs = await pagina.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
        const ids = await pagina.$$eval('[id]', (es) => es.map((e) => e.id));
        achados.push(...linksQuebrados(slug, origem, rota, hrefs, ids));

        // menu do celular precisa abrir sem estourar a tela
        const botao = pagina.locator('[data-menu]');
        if (await botao.isVisible()) {
          await botao.click();
          achados.push(...(await pagina.evaluate(inspecionar)));
          await botao.click();
        }

        for (const achado of achados) {
          const chave = `/${rota}: ${achado}`;
          problemas.set(chave, (problemas.get(chave) ?? new Set()).add(largura));
        }
        if (screenshots) {
          const arquivo = `${rota.slice(slug.length + 1).replace(/\//g, '-') || 'home-'}${largura}.png`;
          await pagina.evaluate(() =>
            document.querySelectorAll('details').forEach((d) => (d.open = false))
          );
          await pagina.screenshot({ path: path.join(saida, arquivo), fullPage: true });
        }
      }
      await pagina.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  return [...problemas].map(([chave, larguras]) => `${chave} [${[...larguras].join(', ')}px]`);
}
