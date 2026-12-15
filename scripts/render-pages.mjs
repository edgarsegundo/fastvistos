#!/usr/bin/env node
// Pede ao renderizador (dist/<site>/server) as páginas indicadas e grava o HTML no site publicado, de forma atômica.
// Uso:
//   node scripts/render-pages.mjs <site> --todas                     # índice do blog, llms.txt e todos os artigos
//   node scripts/render-pages.mjs <site> /blog/slug-a/ /blog/        # só estas
// Opções/variáveis: --destino <pasta> (ou RENDER_DESTINO; padrão /var/www/<site>), RENDER_URL (padrão: porta do site em core/render-config.mjs).
import fs from 'fs';
import path from 'path';
import { caminhosDoBlog } from '../core/blog-urls.mjs';
import { urlDoRenderizador } from '../core/render-config.mjs';
import { gerarSitemapBlog } from '../core/sitemap-blog.mjs';

const args = process.argv.slice(2);
const site = args.shift();
if (!site) {
    console.error('Uso: node scripts/render-pages.mjs <site> (--todas | /caminho/ ...) [--destino <pasta>]');
    process.exit(1);
}
let destino = process.env.RENDER_DESTINO || `/var/www/${site}`;
const caminhos = [];
let todas = false;
for (let i = 0; i < args.length; i++) {
    if (args[i] === '--todas') todas = true;
    else if (args[i] === '--destino') destino = args[++i];
    else caminhos.push(args[i]);
}
if (todas) caminhos.push(...(await caminhosDoBlog(site)));
if (!caminhos.length) {
    console.error('Nenhum caminho para renderizar.');
    process.exit(1);
}

destino = path.resolve(destino); // aceita caminho relativo (o publish-from-vps-v2.sh usa dist/<site>/client)
const base = urlDoRenderizador(site);

/** `/blog/x/` → <destino>/blog/x/index.html; `/llms.txt` → <destino>/llms.txt. Recusa caminho que saia do destino. */
function arquivoDe(caminho) {
    if (!caminho.startsWith('/') || caminho.includes('..')) throw new Error(`caminho inválido: ${caminho}`);
    const rel = caminho.endsWith('/') ? `${caminho}index.html` : caminho;
    const alvo = path.join(destino, rel);
    if (!alvo.startsWith(path.resolve(destino) + path.sep)) throw new Error(`fora do destino: ${caminho}`);
    return alvo;
}

async function renderizar(caminho) {
    const res = await fetch(base + caminho, { redirect: 'manual' });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    const corpo = await res.text();
    const ehHtml = caminho.endsWith('/');
    if (corpo.length < 200 || (ehHtml && !corpo.includes('</html>'))) throw new Error('resposta vazia ou incompleta');
    const alvo = arquivoDe(caminho);
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    const tmp = `${alvo}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, corpo);
    fs.renameSync(tmp, alvo); // atômico: o nginx nunca serve uma página pela metade
}

// O renderizador pode ter acabado de reiniciar: espera até 60 s ele responder
for (let i = 0; ; i++) {
    try {
        await fetch(base + '/', { redirect: 'manual' });
        break;
    } catch {
        if (i >= 60) {
            console.error(`Renderizador não responde em ${base}. Suba com: pm2 start ecosystem.render.config.cjs --only render-${site}`);
            process.exit(1);
        }
        await new Promise((r) => setTimeout(r, 1000));
    }
}

const inicio = Date.now();
const falhas = [];
let feitas = 0;
const fila = [...new Set(caminhos)];
await Promise.all(
    Array.from({ length: 4 }, async () => {
        while (fila.length) {
            const c = fila.shift();
            try {
                await renderizar(c);
                feitas++;
            } catch (e) {
                falhas.push(`${c}: ${e.message}`);
            }
        }
    })
);
if (todas) console.log(`sitemap-blog.xml: ${await gerarSitemapBlog(site, destino)} URL(s)`);
console.log(`${feitas} página(s) gravada(s) em ${destino} (${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
if (falhas.length) {
    console.error(`${falhas.length} falha(s):\n  ${falhas.slice(0, 20).join('\n  ')}`);
    process.exit(1);
}
