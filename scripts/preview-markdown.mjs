#!/usr/bin/env node
// Pré-visualização fiel de um artigo: aplica o MESMO pipeline da página do blog
// (core/pages/blog/[...slug].astro): removeLeadingH1 → HowTo → ContentBlock → RelatedArticle → marked → addHeadingIds.
// Usa as cópias sincronizadas em multi-sites/sites/<site>/lib (o site-config.ts só existe lá; rode o sync-blog se faltar).
// Uso: <markdown no stdin> | node --import tsx scripts/preview-markdown.mjs <site>
// Saída: última linha é JSON {"html": "..."}; o resto do stdout (logs do ContentProcessor) é desviado para stderr.
import { marked } from 'marked';

const site = process.argv[2] || 'fastvistos';
if (!/^[a-z0-9_-]+$/i.test(site)) {
    console.error('site inválido');
    process.exit(1);
}
process.env.SITE_ID = process.env.SITE_ID || site;

const saida = process.stdout.write.bind(process.stdout);
console.log = (...a) => console.error(...a); // logs do ContentProcessor não podem sujar o JSON final

let markdown = '';
for await (const chunk of process.stdin) markdown += chunk;

const { ContentProcessor } = await import(`../multi-sites/sites/${site}/lib/content-processor.ts`);
const { removeLeadingH1 } = await import(`../multi-sites/sites/${site}/lib/article-entry.ts`);

const semH1 = removeLeadingH1(markdown);
const { processedContent: semHowTo } = ContentProcessor.processHowToTags(semH1);
const semBloco = await ContentProcessor.processContentBlockTags(semHowTo);
const processado = await ContentProcessor.processRelatedArticleTags(semBloco);
let html = await marked(processado, { gfm: true, breaks: true });
html = await ContentProcessor.addHeadingIds(html);

saida(JSON.stringify({ html }) + '\n');
process.exit(0); // o cliente Prisma mantém o processo vivo
