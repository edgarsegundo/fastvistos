/**
 * Monta, a partir de uma linha do banco (blog_article + blog_topic), o mesmo objeto que a página do artigo
 * recebia da coleção de conteúdo (`entry`): { slug, body, data }. Substitui o intermediário `content/blog/*.md`
 * gerado pelo antigo generate-blog-content.js (removido): os campos e as transformações são os mesmos dele.
 */
import { remark } from 'remark';
import remarkParse from 'remark-parse';
import { visit } from 'unist-util-visit';
import remarkSmartypants from 'remark-smartypants';
import GithubSlugger from 'github-slugger';

type Artigo = {
    slug: string | null;
    title: string;
    description?: string | null;
    content_md?: string | null;
    content_html?: string | null;
    published: Date | string | null;
    modified: Date | string;
    image?: string | null;
    type: string;
    blog_topic?: { title?: string | null; slug?: string | null } | null;
};

export type Heading = { depth: number; slug: string; text: string };

/** Texto sem quebras de linha nem espaços nas pontas (igual ao `sanitizeYamlString` do gerador de .md). */
function limpar(valor: unknown): string {
    if (!valor) return '';
    return String(valor).replace(/\r?\n/g, ' ').trim();
}

/** Remove o H1 do início do Markdown (o título já aparece no cabeçalho da página). */
export function removeLeadingH1(markdown: string): string {
    if (!markdown) return '';
    const lines = markdown.split('\n');
    if (lines[0].trim().startsWith('# ')) {
        lines.shift();
        while (lines[0] && lines[0].trim() === '') lines.shift();
    }
    return lines.join('\n');
}

function textoDe(node: any): string {
    if (node.type === 'text' || node.type === 'inlineCode') return node.value;
    return (node.children || []).map(textoDe).join('');
}

/** Palavras do texto e títulos (h2, h3…) do Markdown, no formato que o Astro entrega em `entry.render()`. */
export function analisarMarkdown(markdown: string): { wordCount: number; headings: Heading[] } {
    const tree = remark().use(remarkParse).parse(markdown);
    let wordCount = 0;
    visit(tree, 'text', (node: any) => {
        wordCount += node.value.split(/\s+/).filter(Boolean).length;
    });
    // Os títulos do índice têm de sair como o Astro os entrega: com a tipografia (aspas curvas, travessões) já aplicada
    const tipografico = remark().use(remarkParse).use(remarkSmartypants);
    const arvore = tipografico.runSync(tipografico.parse(markdown));
    const slugger = new GithubSlugger();
    const headings: Heading[] = [];
    visit(arvore, 'heading', (node: any) => {
        const text = textoDe(node).trim();
        let slug = slugger.slug(text);
        if (slug.endsWith('-')) slug = slug.slice(0, -1); // o Astro tira um hífen final (ex.: título que termina em emoji)
        headings.push({ depth: node.depth, slug, text });
    });
    return { wordCount, headings };
}

export function entryFromArticle(article: Artigo) {
    const content = article.content_md ? removeLeadingH1(article.content_md) : article.content_html || '';
    const { wordCount, headings } = analisarMarkdown(content);
    const image = article.image && typeof article.image === 'string' ? article.image.replace(/^.*\//, '') : '';
    return {
        slug: article.slug as string,
        body: content,
        headings,
        data: {
            title: limpar(article.title),
            description: limpar(article.description),
            pubDate: new Date(article.published as Date).toISOString(),
            updatedDate: new Date(article.modified).toISOString(),
            topic: limpar(article.blog_topic?.title),
            topicSlug: article.blog_topic?.slug || '',
            image: `/assets/images/blog/${image}`,
            type: article.type,
            published: true,
            wordCount: String(wordCount),
        },
    };
}
