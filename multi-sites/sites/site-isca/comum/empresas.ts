// Leitura das empresas direto do disco: um JSON quebrado em uma não derruba o build das outras
// quando EMPRESA=<slug> está definido.
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import type { Dados } from './tipos';

const RAIZ = path.join(process.cwd(), 'multi-sites/sites/site-isca/empresas');

export interface Artigo {
  slug: string;
  titulo: string;
  resumo: string;
  imagem: string;
  data: string;
  html: string;
}

export function listarSlugs(): string[] {
  const unica = process.env.EMPRESA;
  if (!fs.existsSync(RAIZ)) return [];
  return fs
    .readdirSync(RAIZ)
    .filter((slug) => fs.existsSync(path.join(RAIZ, slug, 'dados.json')))
    .filter((slug) => !unica || slug === unica);
}

export function lerDados(slug: string): Dados {
  return JSON.parse(fs.readFileSync(path.join(RAIZ, slug, 'dados.json'), 'utf-8'));
}

// Frontmatter simples: linhas "chave: valor" entre ---
export function lerArtigos(slug: string): Artigo[] {
  const dir = path.join(RAIZ, slug, 'blog');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((arquivo) => arquivo.endsWith('.md'))
    .map((arquivo) => {
      const texto = fs.readFileSync(path.join(dir, arquivo), 'utf-8');
      const partes = texto.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
      if (!partes) throw new Error(`Frontmatter ausente: ${slug}/blog/${arquivo}`);
      const meta = Object.fromEntries(
        partes[1].split('\n').map((linha) => {
          const i = linha.indexOf(':');
          return [linha.slice(0, i).trim(), linha.slice(i + 1).trim()];
        })
      );
      return {
        slug: arquivo.replace(/\.md$/, ''),
        titulo: meta.titulo,
        resumo: meta.resumo,
        imagem: meta.imagem,
        data: meta.data,
        html: marked.parse(partes[2]) as string,
      };
    })
    .sort((a, b) => b.data.localeCompare(a.data));
}
