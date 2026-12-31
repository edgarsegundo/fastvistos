// Cliente pagou: transforma um site-isca num SITE_ID próprio, com blog no banco.
// Cada passo é registrado em empresas/<slug>/promocao.json; rodar de novo continua de onde parou.
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import {
  RAIZ,
  SITE,
  carregarRegras,
  pastaArea,
  pastaDados,
  pastaPublica,
  validarConteudo,
} from './conteudo.mjs';
import { modeloDe } from './proprio.mjs';
import {
  arquivoDe,
  coletar,
  dominioAntigoDiferente,
  lerRedirecionamentos,
  temCaptura,
} from './redirecionamentos.mjs';

const API =
  process.env.ISCA_API || 'https://sys.fastvistos.com.br/api/create-user-for-business/';

const pastaSite = (id) => path.join(RAIZ, 'multi-sites/sites', id);
const pastaPublicaSite = (id) => path.join(RAIZ, 'public', id);
const novoId = () => crypto.randomUUID().replace(/-/g, '');
const ler = (arquivo) => fs.readFileSync(arquivo, 'utf8');
const escrever = (arquivo, texto) => {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, texto);
};

// Substituição que falha alto: se o template mudar, o promover não publica sobra da prévia.
function trocar(arquivo, padrao, novo) {
  const antes = ler(arquivo);
  const depois = antes.replace(padrao, novo);
  if (antes === depois) {
    throw new Error(`promover desatualizado: não achei ${padrao} em ${path.relative(RAIZ, arquivo)}`);
  }
  fs.writeFileSync(arquivo, depois);
}

function arquivosDe(pasta) {
  return fs
    .readdirSync(pasta, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath ?? e.path, e.name));
}

function lerArtigos(slug) {
  const pasta = path.join(pastaDados(slug), 'blog');
  if (!fs.existsSync(pasta)) return [];
  return fs
    .readdirSync(pasta)
    .filter((f) => f.endsWith('.md'))
    .map((arquivo) => {
      const [, cabecalho, corpo] = ler(path.join(pasta, arquivo)).match(
        /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/
      );
      const campos = Object.fromEntries(
        cabecalho.split('\n').map((linha) => {
          const i = linha.indexOf(':');
          return [linha.slice(0, i).trim(), linha.slice(i + 1).trim()];
        })
      );
      return {
        ...campos,
        slug: arquivo.replace(/\.md$/, ''),
        corpo: corpo.replaceAll(`](/${slug}/`, '](/').trim(),
      };
    });
}

// Chaves sem aspas: astro.config e generate-blog-content leem este arquivo por expressão regular.
function siteConfig({ id, dominio, businessId, dados, imagem, email }) {
  const { negocio, seo, cores, blog } = dados;
  const canonical = `https://${dominio}/`;
  const digitos = negocio.telefone.replace(/\D/g, '');
  const telefone = `+55${digitos.length > 11 ? digitos.slice(2) : digitos}`;
  const logo = {
    url: `${canonical}${negocio.logo ?? 'favicon.png'}`,
    alt: negocio.nome,
    width: 192,
    height: 192,
  };
  const og = {
    url: `/${dados.hero.imagem}`,
    width: imagem.width,
    height: imagem.height,
    type: 'image/webp',
    alt: dados.hero.imagemAlt,
  };
  const tituloBlog = blog?.titulo ?? `Blog | ${negocio.nome}`;
  const config = {
    site: {
      business_id: businessId,
      id,
      siteName: negocio.nome,
      title: negocio.nome,
      locale: 'pt-BR',
      useFullLanguageTag: true,
      faviconPath: '/favicon.png',
      domain: dominio,
      canonical,
      authorName: negocio.nome,
      primaryImage: og,
      logo,
      primaryColor: cores.marca,
      secondaryColor: cores.marcaEscura,
      thumbnailUrl: logo.url,
      assetsUrlBase: `${canonical}assets/images/blog/`,
      socialLinks: [],
      socialMedia: {},
      contactPoint: { telephone: telefone, contactType: 'Customer Service', email: email ?? '' },
    },
    organization: { id: `${canonical}#organization`, name: negocio.nome, url: canonical, canonical, logo },
    homePageConfig: {
      seo: {
        title: seo.titulo,
        description: seo.descricao,
        themeColor: cores.marca,
        openGraph: { type: 'website', image: og, title: seo.titulo, description: seo.descricao },
      },
    },
    blogPageConfig: {
      seo: {
        title: tituloBlog,
        description: blog?.descricao ?? seo.descricao,
        themeColor: cores.marca,
        canonical: `${canonical}blog/`,
        openGraph: { type: 'website', tags: [negocio.categoria, negocio.cidade] },
      },
      pagination: { postsPerPage: 10 },
      customStyles: { cssVars: { '--blog-bg-color': cores.marcaEscura } },
    },
    blogPostConfig: {
      seo: {
        themeColor: cores.marca,
        openGraph: {
          type: 'article',
          author: negocio.nome,
          section: negocio.categoria,
          tags: [negocio.categoria, negocio.cidade],
        },
      },
      readingTime: true,
      showAuthor: true,
      relatedPosts: true,
    },
    analytics: { gtmId: '' },
    verification: { googleSiteVerification: '' },
    features: { blog: true, blogArticles: true },
  };
  const texto = JSON.stringify(config, null, 4).replace(/^(\s*)"([A-Za-z_]\w*)":/gm, '$1$2:');
  return `// Gerado por "isca.mjs promover". Pode editar.\nexport const siteConfig = ${texto};\n`;
}

const CABECALHO_BLOG = `---
import dados from '../home/dados.json';
import { contato } from '../home/comum/util';
import { logoClaro } from '../home/comum/logo';
const { link, celular } = contato(dados as any);
const { nome, logo } = dados.negocio as { nome: string; logo?: string };
const claro = logo ? await logoClaro('', logo) : false;
---

<header class="px-4 py-4 text-white" style={\`background-color: \${dados.cores.marcaEscura}\`}>
    <nav class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <a href="/" class="flex items-center gap-3 text-xl font-bold">
            {logo ? <img src={\`/\${logo}\`} alt={nome} class:list={['h-12 max-w-48 object-contain', !claro && 'rounded bg-white p-1']} /> : nome}
        </a>
        <ul class="flex gap-6 font-medium">
            <li><a href="/">Início</a></li>
            <li><a href="/blog/">Blog</a></li>
            <li><a href={link}>{celular ? 'WhatsApp' : 'Ligar'}</a></li>
        </ul>
    </nav>
</header>
`;

const RODAPE_BLOG = `---
import dados from '../home/dados.json';
import { contato, endereco } from '../home/comum/util';
const { formatado, tel } = contato(dados as any);
const { profissional, negocio } = dados as any;
---

<footer class="mt-16 px-4 py-10 text-center text-white" style={\`background-color: \${dados.cores.marcaEscura}\`}>
    <p class="text-lg font-bold">{dados.negocio.nome}</p>
    {profissional?.cro && <p>{profissional.nome} · CRO-{negocio.uf} {profissional.cro}</p>}
    <p>{endereco(dados as any)}</p>
    <p><a href={tel} class="underline">{formatado}</a></p>
    <p class="mt-4"><a href="/privacidade/" class="underline">Privacidade</a></p>
</footer>
`;

// Substitui o bloco de blog da home: os artigos passam a vir do banco (lib/ criada pelo sync-blog).
const BLOG_HOME = `---
import { BlogService } from '../../../lib/blog-service.ts';

const artigos = await BlogService.getRecentArticles(3);
---

{
    artigos.length > 0 && (
        <section class="fundo-suave px-4 py-14" id="dicas">
            <div class="mx-auto max-w-6xl">
                <h2 class="mb-10 text-center text-3xl font-extrabold leading-tight text-balance text-titulo md:text-4xl">Dicas para o seu sorriso</h2>
                <ul class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {artigos.map((artigo) => (
                        <li class="min-w-0">
                            <a href={\`/blog/\${artigo.slug}/\`} class="group flex h-full flex-col overflow-hidden rounded-2xl border bg-white">
                                {artigo.image && <img src={\`/assets/images/blog/\${artigo.image.replace(/^.*\\//, '')}\`} alt="" width="800" height="500" loading="lazy" class="aspect-8/5 w-full object-cover" />}
                                <span class="flex flex-col gap-2 p-5">
                                    <h3 class="text-lg font-bold leading-snug text-titulo group-hover:underline">{artigo.title}</h3>
                                    <span>{artigo.description}</span>
                                </span>
                            </a>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    )
}
`;

// Visual que monta o trecho do blog na própria home (mostruário): mesma forma, artigos do banco.
const ARTIGOS_DO_BANCO = `// Os 3 artigos mais recentes, no formato que a home usa.
import { BlogService } from '../../lib/blog-service.ts';

export const recentes = async () =>
    (await BlogService.getRecentArticles(3)).map((a: any) => ({
        slug: a.slug,
        titulo: a.title,
        resumo: a.description,
        imagem: a.image ? \`assets/images/blog/\${a.image.replace(/^.*\\//, '')}\` : 'favicon.png',
    }));
`;

// Artigos iguais aos do banco de artigos do kit: num site indexado, é conteúdo duplicado.
function artigosRepetidos(slug, area) {
  const banco = path.join(area, 'blog');
  if (!fs.existsSync(banco)) return [];
  return lerArtigos(slug)
    .map((a) => `${a.slug}.md`)
    .filter((nome) => {
      const original = path.join(banco, nome);
      return fs.existsSync(original) && ler(original) === ler(path.join(pastaDados(slug), 'blog', nome));
    });
}

const PRIVACIDADE = `<div class="artigo mx-auto max-w-3xl px-4 py-12">
    <h2>Privacidade</h2>
    <p>Este site não coleta dados por formulários.</p>
    <p>O mapa e as fontes são carregados do Google, que pode registrar seu acesso conforme a política dele.</p>
    <p>Ao falar por WhatsApp ou telefone, a conversa acontece fora deste site.</p>
</div>
`;

export async function gerarArquivos({ slug, id, dominio, businessId, dados, email }) {
  // a isca customizada leva a cópia própria dela, não o modelo
  const origemTemplate = modeloDe(slug, dados.template);
  const site = pastaSite(id);
  const home = path.join(site, 'home');
  const publico = pastaPublicaSite(id);

  fs.cpSync(path.join(SITE, 'comum'), path.join(home, 'comum'), { recursive: true });
  for (const sobra of ['empresas.ts', 'FormularioDemo.astro']) {
    fs.rmSync(path.join(home, 'comum', sobra));
  }
  fs.cpSync(path.join(origemTemplate, 'blocos'), path.join(home, 'template/blocos'), {
    recursive: true,
  });
  // nem todo template tem o formulário de demonstração
  const contatoDemo = path.join(home, 'template/blocos/Contato.astro');
  const temFormulario = fs.existsSync(contatoDemo);
  if (temFormulario) fs.rmSync(contatoDemo);
  fs.mkdirSync(path.join(home, 'template/paginas'), { recursive: true });
  for (const pagina of ['Home.astro', 'Privacidade.astro', 'Base.astro']) {
    const origem = path.join(origemTemplate, 'paginas', pagina);
    if (fs.existsSync(origem)) fs.copyFileSync(origem, path.join(home, 'template/paginas', pagina));
  }
  for (const css of fs.readdirSync(origemTemplate).filter((f) => f.endsWith('.css'))) {
    fs.copyFileSync(path.join(origemTemplate, css), path.join(home, 'template', css));
  }
  escrever(
    path.join(home, 'styles/global.css'),
    ler(path.join(SITE, 'styles/global.css'))
      .replace("'../templates'", "'../template'")
      .replace(/@source '\.\.\/pages';\r?\n/, '')
  );

  // a prévia vive em /<slug>/ e é noindex; o site próprio fica na raiz e é indexável
  for (const arquivo of arquivosDe(home)) {
    const texto = ler(arquivo)
      .replaceAll("'../../../comum/", "'../../comum/")
      .replaceAll('/${slug}/', '/')
      .replaceAll("'public/site-isca', slug", `'public/${id}'`)
      .replaceAll('desta prévia', 'deste site');
    fs.writeFileSync(arquivo, texto);
  }
  const layout = path.join(home, 'comum/Layout.astro');
  trocar(layout, /^.*name="robots".*\r?\n/m, '        <link rel="canonical" href={url} />\n');
  trocar(layout, /^\/\/ Layout de todo site-isca.*$/m, '// Layout da home deste site.');
  trocar(layout, /href=\{dados\.negocio\.logo \?[^}]*\}[^}]*\}/, 'href="/favicon.png"');
  // no mostruário o rodapé está na Casca
  const bloco = path.join(home, 'template/blocos/Rodape.astro');
  const rodape = fs.existsSync(bloco) ? bloco : path.join(home, 'template/blocos/Casca.astro');
  trocar(rodape, /\s*<p[^>]*>\s*Prévia de demonstração[^<]*<\/p>/, '');
  const paginaHome = path.join(home, 'template/paginas/Home.astro');
  if (/\blerArtigos\b/.test(ler(paginaHome))) {
    trocar(paginaHome, /^import \{ lerArtigos \}.*$/m, "import { recentes } from '../artigos';");
    trocar(paginaHome, /dados\.blog \? lerArtigos\(slug\)\.slice\(0, 3\) : \[\]/, 'dados.blog ? await recentes() : []');
    escrever(path.join(home, 'template/artigos.ts'), ARTIGOS_DO_BANCO);
  }
  if (temFormulario) {
    trocar(paginaHome, /^import Contato .*\r?\n/m, '');
    trocar(paginaHome, /^\s*<Contato .*\r?\n/m, '');
  }
  // editor e convite de assinatura só existem na prévia
  for (const sobra of ['Editor.astro', 'Assinar.astro', 'editaveis.mjs', 'paletas.json']) {
    fs.rmSync(path.join(home, 'comum', sobra));
  }
  for (const linha of [
    /^import Assinar .*\r?\n/m,
    /^import Editor .*\r?\n/m,
    /^const naHome = .*\r?\n/m,
    /^\s*<Assinar .*\r?\n/m,
    /^\s*\{naHome && <Editor .*\r?\n/m,
  ]) {
    trocar(layout, linha, '');
  }
  // legendas que só fazem sentido na prévia, como "Sua foto aqui"
  const profissional = path.join(home, 'template/blocos/Profissional.astro');
  if (fs.existsSync(profissional)) {
    trocar(profissional, /\s*<span data-previa[^>]*>[^<]*<\/span>/, '');
  }
  const blogHome = path.join(home, 'template/blocos/BlogHome.astro');
  if (fs.existsSync(blogHome)) {
    const tituloBlog = dados.template.startsWith('dentista')
      ? 'Dicas para o seu sorriso'
      : (dados.blog?.titulo ?? 'Blog');
    const titulo = `>{${JSON.stringify(tituloBlog)}}<`;
    fs.writeFileSync(blogHome, BLOG_HOME.replace('>Dicas para o seu sorriso<', () => titulo));
  }
  escrever(path.join(home, 'comum/TextoPrivacidade.astro'), PRIVACIDADE);
  escrever(path.join(home, 'dados.json'), JSON.stringify(dados, null, 2) + '\n');
  for (const arquivo of arquivosDe(home).filter((f) => /\.(astro|ts)$/.test(f))) {
    if (/\/\$\{slug\}|site-isca|Prévia de demonstração|<[^>]*data-previa/.test(ler(arquivo))) {
      throw new Error(`sobrou referência à prévia em ${path.relative(RAIZ, arquivo)}`);
    }
  }

  for (const [rota, pagina] of [
    ['index', 'Home'],
    ['privacidade', 'Privacidade'],
  ]) {
    escrever(
      path.join(site, 'pages', `${rota}.astro`),
      `---\nimport Pagina from '../home/template/paginas/${pagina}.astro';\nimport dados from '../home/dados.json';\n---\n\n<Pagina dados={dados as any} slug="" />\n`
    );
  }
  // o global.css do blog padrão depende destas três variáveis (o sync-blog não sobrescreve o tema)
  escrever(
    path.join(site, 'styles/theme.css'),
    `@theme {
    --font-sans: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    --color-text-main: #374151;
    --color-bg-dark: #ffffff;
}
`
  );
  escrever(path.join(site, 'components/BlogPageHeader.astro'), CABECALHO_BLOG);
  escrever(path.join(site, 'components/BlogPageFooter.astro'), RODAPE_BLOG);

  fs.cpSync(pastaPublica(slug), publico, { recursive: true });
  for (const artigo of lerArtigos(slug)) {
    const destino = path.join(publico, 'assets/images/blog', `${id}__${artigo.imagem}`);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(path.join(publico, artigo.imagem), destino);
  }
  const favicon = path.join(publico, 'favicon.png');
  if (dados.negocio.logo) {
    await sharp(path.join(publico, dados.negocio.logo))
      .resize(192, 192, { fit: 'contain', background: '#ffffff' })
      .png()
      .toFile(favicon);
  } else {
    const letra = dados.negocio.nome[0].toUpperCase().replace(/[<>&]/, '');
    await sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192"><rect width="192" height="192" fill="${dados.cores.marca}"/><text x="96" y="132" font-family="Arial" font-weight="bold" font-size="110" text-anchor="middle" fill="#fff">${letra}</text></svg>`
      )
    )
      .png()
      .toFile(favicon);
  }
  // o artigo do blog padrão espera este arquivo
  fs.mkdirSync(path.join(publico, 'assets/images/blog'), { recursive: true });
  fs.copyFileSync(favicon, path.join(publico, 'assets/images/blog/logo-bg-white-blog.png'));
  escrever(
    path.join(publico, 'robots.txt'),
    `User-agent: *\nAllow: /\n\nSitemap: https://${dominio}/sitemap-index.xml\n`
  );

  const imagem = await sharp(path.join(publico, dados.hero.imagem)).metadata();
  escrever(
    path.join(site, 'site-config.ts'),
    siteConfig({ id, dominio, businessId, dados, imagem, email })
  );

  const arquivoPacote = path.join(RAIZ, 'package.json');
  const pacote = JSON.parse(ler(arquivoPacote));
  Object.assign(pacote.scripts, {
    [`dev:${id}`]: `node sync-blog.js ${id} && SITE_ID=${id} astro dev`,
    [`dev:watch:${id}`]: `node dev-with-sync.js ${id}`,
    [`build:${id}`]: `node sync-blog.js ${id} && SITE_ID=${id} astro build && node postbuild-updatable.js ${id}`,
    [`preview:${id}`]: `SITE_ID=${id} astro preview`,
    [`download-images:${id}`]: `node download-blog-images.js ${id}`,
  });
  fs.writeFileSync(arquivoPacote, JSON.stringify(pacote, null, 2) + '\n');
}

// Roda antes de escrever qualquer arquivo: banco fora do ar ou id/domínio repetido não deixa rastro.
async function conferirBanco({ id, dominio, businessId }) {
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const repetido = await prisma.business.findFirst({
      where: { is_removed: false, OR: [{ name: id }, { canonical_domain: dominio }] },
    });
    if (repetido && repetido.id !== businessId) {
      throw new Error(`já existe no banco um negócio com este id ou domínio (${repetido.id})`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function gravarNoBanco({ slug, id, dominio, businessId, dados, email }) {
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  try {
    if (await prisma.business.findUnique({ where: { id: businessId } })) return;
    const agora = new Date();
    const base = () => ({ created: agora, modified: agora, is_removed: false });
    const digitos = dados.negocio.telefone.replace(/\D/g, '');
    const local = digitos.length > 11 ? digitos.slice(2) : digitos;
    const configId = novoId();
    const topicoId = novoId();
    const titulo = dados.blog?.titulo ?? `Blog | ${dados.negocio.nome}`;

    // tudo ou nada: uma falha no meio não deixa negócio pela metade
    await prisma.$transaction([
      prisma.business.create({
        data: {
          ...base(),
          id: businessId,
          name: id,
          display_name: dados.negocio.nome,
          canonical_domain: dominio,
          email: email ?? null,
          phone1_country_code: '55',
          phone1_area_code: local.slice(0, 2),
          phone1_number: local.slice(2),
        },
      }),
      prisma.blog_config.create({
        data: {
          ...base(),
          id: configId,
          business_id: businessId,
          title: titulo,
          slug: `${id}-blog`,
          description: dados.blog?.descricao ?? dados.seo.descricao,
          author_name: dados.negocio.nome,
          config: {},
        },
      }),
      prisma.blog_topic.create({
        data: {
          ...base(),
          id: topicoId,
          business_id: businessId,
          blog_config_id: configId,
          title: 'Dicas',
          slug: `${id}-dicas`,
          order: 1,
          show_on_homepage: true,
        },
      }),
      ...lerArtigos(slug).map((artigo) =>
        prisma.blog_article.create({
          data: {
            ...base(),
            id: novoId(),
            business_id: businessId,
            blog_topic_id: topicoId,
            title: artigo.titulo,
            slug: artigo.slug,
            description: artigo.resumo,
            seo_description: artigo.resumo,
            content_md: artigo.corpo,
            type: 'public',
            published: new Date(`${artigo.data}T12:00:00Z`),
            image: `images/${id}__${artigo.imagem}`,
            faq_json: [],
            most_read: false,
            show_in_hero: false,
          },
        })
      ),
    ]);
  } finally {
    await prisma.$disconnect();
  }
}

async function criarUsuario({ id, businessId, email }) {
  const resposta = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': process.env.API_KEY || '' },
    body: JSON.stringify({
      business_id: businessId,
      email: email || `${id}@example.com`,
      username: id,
    }),
  });
  const corpo = await resposta.json().catch(() => null);
  if (!resposta.ok || !corpo?.success) {
    throw new Error(corpo?.error ?? `a API respondeu ${resposta.status}`);
  }
  return corpo.password || id; // a API antiga não devolve a senha: era igual ao usuário
}

const rodar = (script, ...args) =>
  execFileSync('node', [path.join(RAIZ, script), ...args], { cwd: RAIZ, stdio: 'pipe' });

export async function promover(slug, { dominio, siteId, email, sim }) {
  const registro = path.join(pastaDados(slug), 'promocao.json');
  const anterior = fs.existsSync(registro) ? JSON.parse(ler(registro)) : null;
  const id = anterior?.siteId ?? siteId ?? slug;
  const feito = anterior?.feito ?? {};
  // o que veio no comando nunca é ignorado em silêncio: ou vale, ou é recusado
  dominio = dominio?.toLowerCase();
  if (dominio && anterior && dominio !== anterior.dominio && (feito.arquivos || feito.banco)) {
    throw new Error(
      `o site já foi gerado com o domínio "${anterior.dominio}"; para trocar, corrija à mão ` +
        `(site-config.ts, public/${id}/robots.txt e canonical_domain no banco)`
    );
  }
  if (email && anterior && email !== anterior.email && feito.usuario) {
    throw new Error('o usuário já foi criado; troque o e-mail no painel do sistema');
  }
  const emailTrocado = Boolean(email && anterior && email !== anterior.email);
  dominio ??= anterior?.dominio;
  email ??= anterior?.email;

  if (anterior && siteId && siteId !== anterior.siteId) {
    throw new Error(`promoção já começada com o id "${anterior.siteId}"`);
  }
  if (!/^[a-z][a-z0-9-]{1,40}$/.test(id) || ['site-isca', 'core'].includes(id)) {
    throw new Error(`SITE_ID inválido: "${id}" (use --site-id; precisa começar com letra)`);
  }
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(dominio ?? '')) {
    throw new Error('informe o domínio do cliente: --dominio exemplo.com.br');
  }
  if (!anterior && (fs.existsSync(pastaSite(id)) || fs.existsSync(pastaPublicaSite(id)))) {
    throw new Error(`o site "${id}" já existe; escolha outro com --site-id`);
  }
  const problemas = await validarConteudo(slug);
  if (problemas.length) throw new Error(`conteúdo reprovado:\n   - ${problemas.join('\n   - ')}`);

  const dados = JSON.parse(ler(path.join(pastaDados(slug), 'dados.json')));
  const regras = await carregarRegras(dados.template);
  const { PARA_PROMOVER = [] } = regras;
  const faltam = PARA_PROMOVER.filter((c) => !c.split('.').reduce((v, k) => v?.[k], dados));
  if (faltam.length) {
    throw new Error(
      `o site próprio exige: ${faltam.join(', ')} (preencha em dados.json e anote em fontes.md)`
    );
  }
  const artigos = lerArtigos(slug).length;
  if (!artigos) throw new Error('a empresa não tem artigos; o blog padrão ficaria vazio');

  const repetidos = feito.banco ? [] : artigosRepetidos(slug, pastaArea(regras));
  if (repetidos.length) {
    console.log(
      `⚠️  ${repetidos.length} artigo(s) iguais aos de outras prévias: ${repetidos.join(', ')}.\n` +
        `    Reescreva em empresas/${slug}/blog/ antes do --sim para não indexar conteúdo duplicado.`
    );
  }

  // repaginação: os endereços do site antigo não podem virar 404
  let antigo = lerRedirecionamentos(slug);
  if (!antigo && temCaptura(slug)) {
    try {
      antigo = await coletar(slug);
    } catch (erro) {
      console.log(`⚠️  Não listei os endereços do site antigo (${erro.message}).`);
    }
  }
  if (antigo) {
    console.log(
      `ℹ️  Site antigo ${antigo.origem}: ${Object.keys(antigo.rotas).length} endereço(s) a redirecionar.\n` +
        `    Confira os destinos em ${path.relative(RAIZ, arquivoDe(slug))}.`
    );
    if (dominioAntigoDiferente(antigo, dominio)) {
      console.log(
        `⚠️  O site antigo está em outro domínio. Os links antigos só chegam aqui se o cliente apontar\n` +
          `    ${new URL(antigo.origem).host} para o servidor e ele redirecionar para ${dominio}.`
      );
    }
  }

  if (!feito.arquivos) {
    console.log(`ℹ️  Confira antes se o cliente salvou escolhas: node isca.mjs escolhas ${slug}`);
  }

  if (!sim) {
    console.log(`Vai promover "${slug}":
   SITE_ID: ${id}
   Domínio: https://${dominio}/
   E-mail do usuário: ${email ?? `${id}@example.com (nenhum informado)`}
   Banco: 1 negócio, 1 blog, 1 tópico e ${artigos} artigo(s)${process.env.DATABASE_URL ? '' : '  ⚠️ DATABASE_URL ausente'}
   Usuário: criado pela API do sistema${process.env.API_KEY ? '' : '  ⚠️ API_KEY ausente'}
Nada foi feito. Para executar, repita com --sim (com o túnel do banco aberto: ssh -N fv-db).`);
    return;
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL ausente no .env');

  const estado = {
    siteId: id,
    dominio,
    email,
    businessId: anterior?.businessId ?? novoId(),
    feito,
  };
  if (!feito.banco) await conferirBanco({ id, dominio, businessId: estado.businessId });
  const marcar = (passo) => {
    if (passo) feito[passo] = new Date().toISOString();
    fs.writeFileSync(registro, JSON.stringify(estado, null, 2) + '\n');
  };
  marcar();
  if (emailTrocado && (feito.arquivos || feito.banco)) {
    console.log(
      `⚠️  O novo e-mail vale para o usuário. O anterior continua no site-config.ts e no negócio.`
    );
  }
  const contexto = { slug, id, dominio, email, businessId: estado.businessId, dados };

  if (!feito.arquivos) {
    // sobra de uma tentativa interrompida (a pasta é desta promoção, conferido acima)
    fs.rmSync(pastaSite(id), { recursive: true, force: true });
    fs.rmSync(pastaPublicaSite(id), { recursive: true, force: true });
    await gerarArquivos(contexto);
    marcar('arquivos');
    console.log(`✅ Site criado em multi-sites/sites/${id}/`);
  }
  if (!feito.banco) {
    await gravarNoBanco(contexto);
    marcar('banco');
    console.log(`✅ Banco: negócio ${estado.businessId}, blog e ${artigos} artigo(s).`);
  }
  if (!feito.conteudo) {
    rodar('sync-blog.js', id);
    rodar('generate-responsive-images.js', id);
    marcar('conteudo');
    console.log('✅ Blog padrão sincronizado.');
  }
  if (!feito.usuario) {
    try {
      const senha = await criarUsuario(contexto);
      marcar('usuario');
      console.log(`✅ Usuário criado: ${id}`);
      console.log(`🔑 Senha provisória (anote, não será mostrada de novo): ${senha}`);
    } catch (erro) {
      console.log(
        `⚠️  Usuário não criado (${erro.message}). Rode o promover de novo para tentar` +
          ' (se o problema for o e-mail, acrescente --email outro@exemplo.com).'
      );
    }
  }

  console.log(`
Falta, à mão:
   1. Conferir: npm run build:${id} && npm run preview:${id}
   2. Commitar multi-sites/sites/${id}/, public/${id}/ e package.json na main
   3. Domínio: DNS e reverse-proxy-config/create-astro-site-conf.sh para /var/www/${id}
   4. Publicar: ./publish-from-local.sh ${id}
   5. SEO, formulário de contato e imagens dos artigos no painel
   6. Trocar a prévia por um redirecionamento: node isca.mjs redirecionar ${slug}${
     antigo
       ? `\n   7. Site antigo, depois do passo 3: node isca.mjs nginx ${slug} ~/Repos/reverse-proxy-config/sites/${dominio}.conf`
       : ''
   }`);
  return id;
}
