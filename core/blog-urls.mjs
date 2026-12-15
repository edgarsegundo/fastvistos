// Lê do banco as URLs públicas do blog de um site (artigos + índice). Usado pelo sitemap e pelo render-pages
// quando as páginas de blog são renderizadas sob demanda (RENDER_MODE), e por isso não aparecem como rotas estáticas.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Campos do site-config.ts que interessam aqui (lidos por regex: o arquivo é TypeScript). */
export function lerSiteConfig(siteId) {
    const txt = fs.readFileSync(path.join(raiz, 'multi-sites', 'sites', siteId, 'site-config.ts'), 'utf8');
    const businessId = (txt.match(/business_id:\s*['"`]([^'"`]+)['"`]/) || [])[1];
    const blogArticles = /blogArticles:\s*true/.test(txt);
    return { businessId: businessId ? businessId.replace(/-/g, '') : null, blogArticles };
}

/** Slugs dos artigos publicados do site ([] se o site não gera páginas de artigo). */
export async function slugsPublicados(siteId) {
    const { businessId, blogArticles } = lerSiteConfig(siteId);
    if (!blogArticles || !businessId) return [];
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    try {
        const rows = await prisma.blog_article.findMany({
            where: { business_id: businessId, is_removed: false, published: { lte: new Date() } },
            select: { slug: true },
            orderBy: { published: 'desc' },
        });
        return rows.map((r) => r.slug).filter(Boolean);
    } finally {
        await prisma.$disconnect();
    }
}

/** Caminhos do blog (relativos ao site): índice, llms.txt e um por artigo. */
export async function caminhosDoBlog(siteId) {
    const slugs = await slugsPublicados(siteId);
    return ['/blog/', '/llms.txt', ...slugs.map((s) => `/blog/${s}/`)];
}
