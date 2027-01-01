// Valida os arquivos de uma empresa contra as restrições do template dela. Devolve a lista de problemas.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { conferirCodigo } from './codigo.mjs';
import { pastaProprio, pastaTemplate } from './proprio.mjs';

export const SITE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const RAIZ = path.resolve(SITE, '../../..');
export const pastaDados = (slug) => path.join(SITE, 'empresas', slug);
export const pastaPublica = (slug) => path.join(RAIZ, 'public/site-isca', slug);

// Kit de área (conteúdo e regras de um ramo). Cada visual declara o seu em schema.mjs; sem AREA, é o genérico.
export const pastaArea = (regras) => path.join(SITE, 'areas', regras.AREA ?? 'generico');

export const lerJson = (arquivo) => JSON.parse(fs.readFileSync(arquivo, 'utf-8'));

export function lerMeta(slug) {
  const arquivo = path.join(pastaDados(slug), 'meta.json');
  return fs.existsSync(arquivo) ? lerJson(arquivo) : {};
}

export async function carregarRegras(template) {
  const arquivo = path.join(SITE, 'templates', String(template), 'schema.mjs');
  if (!fs.existsSync(arquivo)) throw new Error(`Template desconhecido: ${template}`);
  return import(pathToFileURL(arquivo));
}

export function normalizarTelefone(valor) {
  const digitos = String(valor).replace(/\D/g, '');
  const n = digitos.length > 11 && digitos.startsWith('55') ? digitos.slice(2) : digitos;
  return n.length === 10 || n.length === 11 ? n : null;
}

function contraste(a, b) {
  const luz = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [claro, escuro] = [luz(a), luz(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

function pendentes(valor, onde = '') {
  if (valor && typeof valor === 'object') {
    return Object.entries(valor).flatMap(([k, v]) => pendentes(v, onde ? `${onde}.${k}` : k));
  }
  return String(valor).includes('PREENCHER') ? [`${onde}: falta preencher`] : [];
}

const formatar = (erro, prefixo = '') =>
  erro.issues.map((i) => `${prefixo}${i.path.join('.') || '(raiz)'}: ${i.message}`);

export async function validarConteudo(slug) {
  let dados;
  try {
    dados = lerJson(path.join(pastaDados(slug), 'dados.json'));
  } catch (erro) {
    return [`dados.json ilegível: ${erro.message}`];
  }
  const faltando = pendentes(dados);
  if (faltando.length) return faltando;

  // cópia própria: o código é conferido antes de qualquer build, venha de onde vier
  if (fs.existsSync(pastaProprio(slug))) {
    try {
      conferirCodigo(pastaProprio(slug), pastaTemplate(String(dados.template)));
    } catch (erro) {
      return [erro.message];
    }
  }

  const regras = await carregarRegras(dados.template);
  // "paralaxe" vale para qualquer modelo: fica fora do schema de cada um
  const { paralaxe, ...doModelo } = dados;
  if (paralaxe !== undefined && typeof paralaxe !== 'boolean') return ['paralaxe: use true ou false'];
  const resultado = regras.dados.safeParse(doModelo);
  if (!resultado.success) return formatar(resultado.error);

  const problemas = [];
  if (!normalizarTelefone(dados.negocio.telefone)) {
    problemas.push('negocio.telefone: use DDD + número');
  }
  for (const [frente, fundo] of regras.CONTRASTE) {
    const [a, b] = [frente, fundo].map((c) => (c.startsWith('#') ? c : dados.cores[c]));
    const valor = contraste(a, b);
    if (valor < 4.5) {
      problemas.push(
        `cores: contraste ${valor.toFixed(1)}:1 entre ${frente} e ${fundo} (mínimo 4,5)`
      );
    }
  }

  const imagens = [
    ['hero', dados.hero.imagem],
    ['sobre', dados.sobre?.imagem],
    ['logo', dados.negocio.logo],
    ['profissional', dados.profissional?.foto],
    ...dados.servicos.itens.map((i) => ['servico', i.imagem]),
    ...(regras.imagensExtras?.(dados) ?? []),
  ];

  if (dados.blog) {
    const dir = path.join(pastaDados(slug), 'blog');
    const arquivos = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.md')) : [];
    const { min, max, corpoMinimo } = regras.ARTIGOS;
    if (arquivos.length < min || arquivos.length > max) {
      problemas.push(
        `blog: ${arquivos.length} artigo(s); use de ${min} a ${max} ou remova o campo "blog"`
      );
    }
    for (const nome of arquivos) {
      const partes = fs
        .readFileSync(path.join(dir, nome), 'utf-8')
        .match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
      if (!partes || !/^[a-z0-9-]+\.md$/.test(nome)) {
        problemas.push(`blog/${nome}: nome ou cabeçalho inválido`);
        continue;
      }
      const meta = Object.fromEntries(
        partes[1].split('\n').map((l) => {
          const i = l.indexOf(':');
          return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
        })
      );
      const r = regras.artigo.safeParse(meta);
      if (!r.success) problemas.push(...formatar(r.error, `blog/${nome} `));
      if (Object.values(meta).some((v) => /^["'].*["']$/.test(v))) {
        problemas.push(`blog/${nome}: não use aspas em volta dos valores do cabeçalho`);
      }
      if (partes[2].trim().length < corpoMinimo) {
        problemas.push(`blog/${nome}: texto com menos de ${corpoMinimo} caracteres`);
      }
      imagens.push(['blog', meta.imagem]);
    }
  }

  for (const [tipo, nome] of imagens) {
    if (!nome) continue;
    const arquivo = path.join(pastaPublica(slug), nome);
    if (!fs.existsSync(arquivo)) {
      problemas.push(`imagem não encontrada: ${nome}`);
      continue;
    }
    const kb = fs.statSync(arquivo).size / 1024;
    if (kb > regras.IMAGENS.pesoMaximoKB) {
      problemas.push(`${nome}: ${Math.round(kb)} KB (máximo ${regras.IMAGENS.pesoMaximoKB})`);
    }
    const { width, height } = await sharp(arquivo).metadata();
    const [w, h] = regras.IMAGENS[tipo];
    if (width < w || height < h) {
      problemas.push(`${nome}: ${width}x${height}, mínimo ${w}x${h} para ${tipo}`);
    }
  }

  if (!lerMeta(slug).demo) {
    problemas.push(...sobrasDoExemplo(slug, dados, pastaArea(regras)), ...fatosSemFonte(slug, dados));
  }
  return [...new Set(problemas)];
}

// Fato sensível só entra no site com a fonte anotada em fontes.md ("- campo: de onde veio").
export const FATOS = [
  'negocio.logradouro',
  'negocio.coordenadas',
  'negocio.horarios',
  'negocio.avaliacao',
  'negocio.whatsapp',
  'negocio.cnpj',
  'marcas.nomes',
  'relato.texto',
  'sobre.atributos',
  'profissional.nome',
  'profissional.cro',
];

function fatosSemFonte(slug, dados) {
  const arquivo = path.join(pastaDados(slug), 'fontes.md');
  const fontes = fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf-8') : '';
  return FATOS.filter((campo) => campo.split('.').reduce((v, k) => v?.[k], dados) !== undefined)
    .filter(
      (campo) => !new RegExp(`^- ${campo.replace('.', '\\.')}:[ \\t]*\\S.{3,}`, 'm').test(fontes)
    )
    .map(
      (campo) =>
        `${campo}: sem fonte. Anote em fontes.md "- ${campo}: <de onde veio>" ou remova o campo`
    );
}

// Parágrafos e títulos de artigos, para detectar cópia.
function trechos(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => n.endsWith('.md'))
    .flatMap((nome) =>
      fs
        .readFileSync(path.join(dir, nome), 'utf-8')
        .split('\n')
        .map((l) => l.replace(/^(titulo|resumo):\s*/, '').trim())
        .filter((l) => l.length > 40)
        .map((texto) => ({ nome, texto }))
    );
}

// Textos prontos do kit de área (base.json e tratamentos.json) são feitos para serem reaproveitados.
function textosProntos(area) {
  const prontos = new Set();
  const juntar = (v) => {
    if (v && typeof v === 'object') Object.values(v).forEach(juntar);
    else prontos.add(v);
  };
  for (const nome of ['base.json', 'tratamentos.json']) {
    const arquivo = path.join(area, nome);
    if (fs.existsSync(arquivo)) juntar(lerJson(arquivo));
  }
  return prontos;
}

// Numa empresa real, nada identificável do exemplo fictício pode sobrar.
function sobrasDoExemplo(slug, dados, area) {
  const exemplo = path.join(SITE, 'templates', dados.template, 'exemplo');
  const modelo = lerJson(path.join(exemplo, 'dados.json'));
  const prontos = textosProntos(area);
  const longos = new Set();
  (function juntar(v) {
    if (v && typeof v === 'object') Object.values(v).forEach(juntar);
    else if (typeof v === 'string' && v.length > 40 && !prontos.has(v)) longos.add(v);
  })(modelo);

  const problemas = [];
  (function procurar(v, onde) {
    if (v && typeof v === 'object') {
      Object.entries(v).forEach(([k, x]) => procurar(x, onde ? `${onde}.${k}` : k));
    } else if (longos.has(v)) problemas.push(`${onde}: texto copiado do exemplo`);
  })(dados, '');

  for (const campo of ['nome', 'telefone', 'logradouro']) {
    if (dados.negocio[campo] === modelo.negocio[campo] && dados.negocio[campo]) {
      problemas.push(`negocio.${campo}: é o do exemplo`);
    }
  }

  // slogans são curtos, mas copiá-los deixa o site com a cara de outro ramo
  for (const campo of ['hero.chamada', 'hero.titulo', 'cta.titulo']) {
    const [bloco, chave] = campo.split('.');
    if (dados[bloco][chave] === modelo[bloco][chave] && !prontos.has(dados[bloco][chave]))
      problemas.push(`${campo}: texto copiado do exemplo`);
  }

  // kit com blog/: os artigos e fotos do blog do exemplo são feitos para reaproveitar
  const bancoDeArtigos = fs.existsSync(path.join(area, 'blog'));
  const deExemplo = new Set(
    bancoDeArtigos ? [] : trechos(path.join(exemplo, 'blog')).map((t) => t.texto)
  );
  for (const { nome, texto } of trechos(path.join(pastaDados(slug), 'blog'))) {
    if (deExemplo.has(texto)) problemas.push(`blog/${nome}: texto copiado do exemplo`);
  }
  const avaliacao = dados.negocio.avaliacao;
  if (avaliacao && JSON.stringify(avaliacao) === JSON.stringify(modelo.negocio.avaliacao)) {
    problemas.push('negocio.avaliacao: é a do exemplo');
  }

  const ler = (arquivo) => fs.readFileSync(arquivo);
  const originais = fs
    .readdirSync(path.join(exemplo, 'imagens'))
    .filter((n) => !(bancoDeArtigos && n.startsWith('blog-')))
    .map((n) => ler(path.join(exemplo, 'imagens', n)));
  const publica = pastaPublica(slug);
  for (const nome of fs.existsSync(publica) ? fs.readdirSync(publica) : []) {
    const bytes = ler(path.join(publica, nome));
    if (originais.some((o) => o.equals(bytes))) problemas.push(`${nome}: é a foto do exemplo`);
  }
  return problemas;
}
