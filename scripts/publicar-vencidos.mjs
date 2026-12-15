#!/usr/bin/env node
// Publica os artigos cuja data `published` já chegou mas que ainda não têm página no site publicado
// (agendados). Uso: node scripts/publicar-vencidos.mjs <site> [--destino <pasta>]. Última linha: JSON com os slugs.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { slugsPublicados } from '../core/blog-urls.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const site = args[0];
if (!site || !/^[a-z0-9_-]+$/i.test(site)) {
    console.error('Uso: node scripts/publicar-vencidos.mjs <site> [--destino <pasta>]');
    process.exit(1);
}
const i = args.indexOf('--destino');
const destino = path.resolve(i >= 0 ? args[i + 1] : process.env.RENDER_DESTINO || `/var/www/${site}`);

const pendentes = (await slugsPublicados(site)).filter((s) => !fs.existsSync(path.join(destino, 'blog', s, 'index.html')));
const feitos = [];
const falhas = [];
for (const slug of pendentes) {
    try {
        execFileSync('node', ['scripts/publicar-artigo.mjs', site, slug, '--destino', destino], { cwd: raiz, stdio: ['ignore', 'inherit', 'inherit'] });
        feitos.push(slug);
    } catch {
        falhas.push(slug);
    }
}
console.log(JSON.stringify({ site, publicados: feitos, falhas }));
process.exit(falhas.length ? 1 : 0);
