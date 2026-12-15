// Gera `sitemap-blog.xml` (artigos publicados) direto do banco. Em RENDER_MODE o blog não é
// rota estática, então o @astrojs/sitemap não o enxerga: o sitemap-index aponta para este arquivo (`customSitemaps`).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { lerSiteConfig } from './blog-urls.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * URL pública do site (sem barra final). A fonte é o sitemap-index.xml do último build (mesma URL que o Astro usou);
 * sem ele, o `canonical` literal do site-config.ts. Recusa valor com `${...}` (config montada por template).
 */
export function urlDoSite(siteId, destino) {
    let base = null;
    try {
        const idx = fs.readFileSync(path.join(destino, 'sitemap-index.xml'), 'utf8');
        const loc = idx.match(/<loc>([^<]+)<\/loc>/);
        if (loc) base = new URL(loc[1]).origin;
    } catch {
        /* sem índice: cai no site-config */
    }
    if (!base) {
        const txt = fs.readFileSync(path.join(raiz, 'multi-sites', 'sites', siteId, 'site-config.ts'), 'utf8');
        const m = txt.match(/canonical:\s*['"`]([^'"`]+)['"`]/);
        base = m ? m[1].replace(/\/+$/, '') : null;
    }
    if (!base || !/^https?:\/\/[^$\s]+$/.test(base)) throw new Error(`URL pública de ${siteId} não encontrada (veja sitemap-index.xml ou site-config.ts)`);
    return base;
}

/** Grava <destino>/sitemap-blog.xml de forma atômica. Devolve quantas URLs entraram. */
export async function gerarSitemapBlog(siteId, destino) {
    const { businessId, blogArticles } = lerSiteConfig(siteId);
    if (!blogArticles || !businessId) return 0;
    const base = urlDoSite(siteId, destino);
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    let rows;
    try {
        rows = await prisma.blog_article.findMany({
            where: { business_id: businessId, is_removed: false, published: { lte: new Date() } },
            select: { slug: true, modified: true },
            orderBy: { published: 'desc' },
        });
    } finally {
        await prisma.$disconnect();
    }
    const dia = (d) => (d ? new Date(d).toISOString().split('T')[0] : null);
    // o /blog/ já sai no sitemap-0 do build (página prerenderizada); aqui só os artigos
    const urls = [];
    for (const r of rows) if (r.slug) urls.push({ loc: `${base}/blog/${r.slug}/`, lastmod: dia(r.modified) });
    const xml =
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        urls
            .map(
                (u) =>
                    `<url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<changefreq>monthly</changefreq><priority>0.7</priority></url>`
            )
            .join('\n') +
        `\n</urlset>\n`;
    const alvo = path.join(destino, 'sitemap-blog.xml');
    fs.mkdirSync(destino, { recursive: true });
    const tmp = `${alvo}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, xml);
    fs.renameSync(tmp, alvo);
    return urls.length;
}
