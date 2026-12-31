// Studio: ajuste visual da página inicial (painel → Iscas → Abrir studio). O que for salvo vira
// empresas/<slug>/studio.html e passa a valer no lugar da home gerada, até ser descartado.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ, pastaDados, pastaPublica, validarConteudo } from './conteudo.mjs';

const TIPOS = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' };
const LIMITE = 8_000_000; // o nginx do painel aceita 10 MB
const AVISO = 'Prévia de demonstração';

export const arquivoStudio = (slug) => path.join(pastaDados(slug), 'studio.html');
const ler = (arquivo) => (fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf-8') : '');

// muda quando os textos ou o ajuste salvo mudam: não deixa salvar por cima do que não foi visto
const base = (slug) =>
  crypto
    .createHash('sha256')
    .update(ler(path.join(pastaDados(slug), 'dados.json')) + '\0' + ler(arquivoStudio(slug)))
    .digest('hex');

function imagensDaEmpresa(slug) {
  const pasta = pastaPublica(slug);
  return fs.readdirSync(pasta).flatMap((nome) => {
    const tipo = TIPOS[path.extname(nome).slice(1).toLowerCase()];
    if (!tipo) return [];
    const dados = `data:${tipo};base64,${fs.readFileSync(path.join(pasta, nome)).toString('base64')}`;
    return [{ url: `/${slug}/${nome}`, dados }];
  });
}

// página gerada com o CSS e os scripts dentro dela: não depende dos nomes com hash de _astro/
async function gerar(slug) {
  const problemas = await validarConteudo(slug);
  if (problemas.length) throw new Error(`"${slug}" não está pronta:\n   - ${problemas.join('\n   - ')}`);
  // pasta própria: dist/site-isca pode estar sendo usada por outra conferência
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'isca-studio-'));
  try {
    const r = spawnSync('npx', ['astro', 'build', '--outDir', saida], {
      cwd: RAIZ,
      env: { ...process.env, SITE_ID: 'site-isca', EMPRESA: slug },
      encoding: 'utf-8',
    });
    if (r.status !== 0) throw new Error(`o build falhou:\n${(r.stderr || r.stdout).slice(-2000)}`);
    const local = (url) => fs.readFileSync(path.join(saida, url), 'utf-8');
    return local(`${slug}/index.html`)
      .replace(/<link rel="stylesheet" href="(\/_astro\/[^"]+)">/g, (_, url) => `<style>${local(url)}</style>`)
      .replace(/<script type="module" src="(\/_astro\/[^"]+)"><\/script>/g, (tag, url) => {
        const codigo = local(url);
        // script que importa outro arquivo continua por link
        return /\bimport\s*[({"'*]/.test(codigo)
          ? tag
          : `<script type="module">${codigo.replace(/<\/script/gi, '<\\/script')}</script>`;
      });
  } finally {
    fs.rmSync(saida, { recursive: true, force: true });
  }
}

// para o editor: as imagens vão dentro do HTML, porque a prévia pode nem estar no ar
export async function exportar(slug) {
  let html = ler(arquivoStudio(slug)) || (await gerar(slug));
  const imagens = new Map(imagensDaEmpresa(slug).map((i) => [i.url, i.dados]));
  html = html.replace(
    new RegExp(`(?<=["'(])/${slug}/[\\w.-]+\\.(?:webp|png|jpe?g|svg)`, 'gi'),
    (url) => imagens.get(url) ?? url
  );
  if (html.length > LIMITE) throw new Error('as imagens desta isca passam do limite do studio (8 MB)');
  return { html, base: base(slug), ajustado: fs.existsSync(arquivoStudio(slug)) };
}

// nem todo modelo mostra o aviso no rodapé (o mostruario não): só é exigido de quem o tem
function modeloTemAviso(slug) {
  const { template } = JSON.parse(ler(path.join(pastaDados(slug), 'dados.json')));
  const pasta = path.join(RAIZ, 'multi-sites/sites/site-isca/templates', template);
  return fs
    .readdirSync(pasta, { recursive: true })
    .some((nome) => nome.endsWith('.astro') && ler(path.join(pasta, nome)).includes(AVISO));
}

export function salvar(slug, html, baseVista) {
  if (baseVista !== base(slug))
    throw new Error('o site mudou no Mac depois que o studio foi aberto: recarregue a página e refaça o ajuste');
  for (const { url, dados } of imagensDaEmpresa(slug)) html = html.replaceAll(dados, url);
  // o que sobrou é imagem nova enviada pelo studio: vira arquivo da empresa
  html = html.replace(/data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/=]+)/g, (_, tipo, conteudo) => {
    const bytes = Buffer.from(conteudo, 'base64');
    const soma = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 10);
    const nome = `studio-${soma}.${tipo === 'jpeg' ? 'jpg' : tipo}`;
    fs.writeFileSync(path.join(pastaPublica(slug), nome), bytes);
    return `/${slug}/${nome}`;
  });
  if (!/<meta name="robots" content="noindex/.test(html))
    throw new Error('a página perdeu o "noindex": não foi salva');
  if (modeloTemAviso(slug) && !html.includes(AVISO))
    throw new Error(`a página perdeu o aviso "${AVISO}": não foi salva`);
  fs.writeFileSync(arquivoStudio(slug), html);
  return base(slug);
}

export function descartar(slug) {
  fs.rmSync(arquivoStudio(slug), { force: true });
  for (const nome of fs.readdirSync(pastaPublica(slug)))
    if (/^studio-[0-9a-f]{10}\./.test(nome)) fs.rmSync(path.join(pastaPublica(slug), nome));
}
