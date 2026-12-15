#!/usr/bin/env node
// Compara o HTML das páginas de blog de dois builds (ex.: antes e depois de mudar a origem dos artigos).
// Normaliza o que muda a cada build (hashes de /_astro/, espaços entre tags) e mostra a 1ª diferença de cada página.
// Uso: node scripts/comparar-build.mjs <pastaA> <pastaB> [--so-ld]   (ex.: dist/fastvistos-antes dist/fastvistos)
import fs from 'fs';
import path from 'path';

const [a, b, ...flags] = process.argv.slice(2);
if (!a || !b) {
    console.error('Uso: node scripts/comparar-build.mjs <pastaA> <pastaB> [--so-ld]');
    process.exit(1);
}
const soLd = flags.includes('--so-ld');

function paginasDoBlog(raiz) {
    const base = path.join(raiz, 'blog');
    const out = [];
    const ir = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, e.name);
            if (e.isDirectory()) ir(p);
            else if (e.name === 'index.html') out.push(path.relative(raiz, p));
        }
    };
    if (fs.existsSync(base)) ir(base);
    return out.sort();
}

function normalizar(html) {
    return html
        .replace(/\/_astro\/[^"' )]+?\.[A-Za-z0-9_-]{8}\.(css|js)/g, '/_astro/HASH.$1')
        .replace(/astro-[a-z0-9]{8}/g, 'astro-X')
        .replace(/>\s+</g, '><')
        .replace(/\s+/g, ' ')
        .trim();
}

function jsonLd(html) {
    return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => {
        try { return JSON.stringify(JSON.parse(m[1])); } catch { return m[1].trim(); }
    });
}

const A = new Set(paginasDoBlog(a));
const B = new Set(paginasDoBlog(b));
let iguais = 0, diferentes = 0;
for (const p of [...A].filter((x) => !B.has(x))) { console.log(`✗ só em A: ${p}`); diferentes++; }
for (const p of [...B].filter((x) => !A.has(x))) { console.log(`✗ só em B: ${p}`); diferentes++; }
for (const p of [...A].filter((x) => B.has(x))) {
    const ha = fs.readFileSync(path.join(a, p), 'utf8');
    const hb = fs.readFileSync(path.join(b, p), 'utf8');
    const [xa, xb] = soLd ? [jsonLd(ha).join('\n'), jsonLd(hb).join('\n')] : [normalizar(ha), normalizar(hb)];
    if (xa === xb) { iguais++; continue; }
    diferentes++;
    let i = 0;
    while (i < xa.length && xa[i] === xb[i]) i++;
    console.log(`✗ ${p}\n   A: …${xa.slice(Math.max(0, i - 40), i + 80)}\n   B: …${xb.slice(Math.max(0, i - 40), i + 80)}`);
}
console.log(`\n${iguais} iguais, ${diferentes} diferentes (${A.size} em A, ${B.size} em B)`);
process.exit(diferentes ? 1 : 0);
