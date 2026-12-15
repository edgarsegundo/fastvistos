#!/usr/bin/env node
// Publica (ou despublica) UM artigo sem rebuild: baixa/redimensiona só a imagem dele, renderiza só as páginas afetadas
// (o artigo, /blog/, llms.txt, relacionados nos dois sentidos) e atualiza o sitemap-blog.xml.
// Uso: node scripts/publicar-artigo.mjs <site> <slug> [--destino <pasta>] [--sem-imagens]
// Saída: última linha é um JSON com o que foi feito. Requer o renderizador no ar (pm2 render-<site>).
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { lerSiteConfig } from '../core/blog-urls.mjs';
import { gerarSitemapBlog } from '../core/sitemap-blog.mjs';
import { urlDoRenderizador } from '../core/render-config.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const [site, slug] = args;
if (!site || !slug || !/^[\p{L}\p{N}][\p{L}\p{N}-]*$/u.test(slug) || !/^[a-z0-9_-]+$/i.test(site)) {
    console.error('Uso: node scripts/publicar-artigo.mjs <site> <slug> [--destino <pasta>] [--sem-imagens]');
    process.exit(1);
}
const iDest = args.indexOf('--destino');
const destino = path.resolve(iDest >= 0 ? args[iDest + 1] : process.env.RENDER_DESTINO || `/var/www/${site}`);
const semImagens = args.includes('--sem-imagens');

const { businessId, blogArticles } = lerSiteConfig(site);
if (!blogArticles || !businessId) {
    console.error(`Site ${site} não tem features.blogArticles.`);
    process.exit(1);
}
urlDoRenderizador(site); // falha cedo se o site não tem renderizador

const { PrismaClient } = await import('@prisma/client');
const prisma = new PrismaClient();
const idsRelacionados = async (id) => {
    const rel = await prisma.blog_article_related_articles.findMany({
        where: { OR: [{ from_blogarticle_id: id }, { to_blogarticle_id: id }] },
    });
    return [...new Set(rel.flatMap((r) => [r.from_blogarticle_id, r.to_blogarticle_id]).filter((x) => x !== id))];
};
let artigo, vizinhos;
try {
    artigo = await prisma.blog_article.findFirst({
        where: { business_id: businessId, slug },
        select: { id: true, image: true, image_vertical: true, is_removed: true, published: true },
    });
    if (!artigo) throw new Error(`Artigo "${slug}" não existe no site ${site}.`);
    const ids = await idsRelacionados(artigo.id);
    vizinhos = ids.length
        ? await prisma.blog_article.findMany({
              where: { id: { in: ids }, business_id: businessId, is_removed: false, published: { lte: new Date() } },
              select: { slug: true },
          })
        : [];
} catch (e) {
    console.error(e.message);
    process.exitCode = 1;
} finally {
    await prisma.$disconnect();
}
if (process.exitCode) process.exit(1);

const publicado = !artigo.is_removed && artigo.published && artigo.published <= new Date();
const resultado = { site, slug, acao: publicado ? 'publicado' : 'removido', destino };
const rodar = (cmd, a) => execFileSync(cmd, a, { cwd: raiz, stdio: ['ignore', 'inherit', 'inherit'] });

if (publicado && !semImagens) {
    rodar('node', ['download-blog-images.js', site, '--slug', slug]);
    const locais = path.join(raiz, 'public', site, 'assets', 'images', 'blog');
    for (const img of [artigo.image, artigo.image_vertical].filter(Boolean)) {
        const rel = img.replace(/^images\//, '');
        if (rel.includes('..')) continue;
        // o gerador só redimensiona imagens soltas na raiz do blog; as de subpasta usam o original (fallback dos componentes)
        if (path.dirname(rel) === '.') rodar('node', ['generate-responsive-images.js', site, '--arquivo', rel]);
        // copia original + redimensionadas para o site publicado (só este artigo; nunca apaga nada)
        const arquivos = [rel];
        if (path.dirname(rel) === '.') {
            const base = rel.replace(/\.[a-z0-9]+$/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const re = new RegExp(`^${base}-(320|640|1280)\\.webp$`);
            const resized = path.join(locais, 'resized');
            if (fs.existsSync(resized)) for (const f of fs.readdirSync(resized)) if (re.test(f)) arquivos.push(path.join('resized', f));
        }
        for (const f of arquivos) {
            const de = path.join(locais, f);
            if (!fs.existsSync(de)) continue;
            const para = path.join(destino, 'assets', 'images', 'blog', f);
            fs.mkdirSync(path.dirname(para), { recursive: true });
            fs.copyFileSync(de, `${para}.tmp-${process.pid}`);
            fs.renameSync(`${para}.tmp-${process.pid}`, para);
        }
    }
}

if (!publicado) {
    const pasta = path.join(destino, 'blog', slug);
    if (path.dirname(pasta) === path.join(destino, 'blog') && fs.existsSync(pasta)) fs.rmSync(pasta, { recursive: true });
}

const caminhos = ['/blog/', '/llms.txt', ...vizinhos.map((v) => `/blog/${v.slug}/`)];
if (publicado) caminhos.unshift(`/blog/${slug}/`);
resultado.paginas = caminhos;
rodar('node', ['scripts/render-pages.mjs', site, ...caminhos, '--destino', destino]);
resultado.urlsNoSitemap = await gerarSitemapBlog(site, destino);
console.log(JSON.stringify(resultado));
