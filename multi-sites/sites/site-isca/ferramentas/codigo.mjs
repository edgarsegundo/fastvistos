// Confere o código escrito pelo "Pedir ao Claude": um modelo roda no Mac durante o build e o que ele importa ou
// referencia vai parar na página publicada. É um filtro, não uma caixa de areia.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, SITE } from './conteudo.mjs';
import { arquivos } from './proprio.mjs';

// só nas linhas novas: acesso a sistema, a outros arquivos e jeitos de disfarçar isso
const PROIBIDO =
  /\bprocess\b|\brequire\s*\(|\bimport\s*\(|\bimport\s*\.\s*meta\b|\beval\s*\(|\bFunction\s*\(|\bfetch\s*\(|\bglobalThis\b|\bconstructor\b|\bAstro\s*\.\s*glob\b|\\u[0-9a-fA-F{]|\.env\b|@(plugin|config|source|reference)\b|<script[^>]*\bsrc\s*=\s*["'{]?\s*(https?:)?\/\//;

const IMPORTES = /(?:\bfrom|\bimport|@import)\s*(?:url\(\s*)?["']([^"'\n]+)["']/g;
const CAMINHOS = [
  /url\(\s*["']?([^"')\n]*)/g,
  /\bsrc\s*=\s*["']?([^"'\s>{}]+)/g,
  /["'`]([^"'`\n]*\.\.\/[^"'`\n]*)["'`]/g,
];

const dentro = (alvo, bases) =>
  bases.some((base) => alvo === base || alvo.startsWith(base + path.sep));

function caminhoPermitido(ref, pasta, bases) {
  if (/^(https?:|data:|mailto:|tel:|#)/.test(ref)) return true;
  if (/\\|\?(raw|url|inline)|^\/@/.test(ref)) return false;
  // endereço do site ("/slug/foto.webp"): não pode apontar para um arquivo de verdade do Mac ou do repositório
  if (ref.startsWith('/'))
    return (
      !ref.includes('..') &&
      (ref === '/' || (!fs.existsSync(ref) && !fs.existsSync(path.join(RAIZ, ref))))
    );
  return dentro(path.resolve(pasta, ref), bases);
}

// lança erro se os .astro e .css de `pasta` saírem dela (ou de comum/) ou ganharem código que não devem
export function conferirCodigo(pasta, original) {
  const bases = [pasta, path.join(SITE, 'comum')];
  const ler = (arquivo) => (fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf-8') : '');
  for (const arquivo of arquivos(pasta).filter((a) => /\.(astro|css)$/.test(a))) {
    const texto = ler(path.join(pasta, arquivo));
    const antigas = new Set(ler(path.join(original, arquivo)).split('\n'));
    const novas = texto
      .split('\n')
      .filter((l) => !antigas.has(l))
      .join('\n');
    const semComentarios = texto.replace(/\/\*[\s\S]*?\*\//g, ' ');
    const onde = path.join(pasta, path.dirname(arquivo));
    const achados = (padrao) => [...semComentarios.matchAll(padrao)].map((m) => m[1]);
    const ruim =
      achados(IMPORTES).find(
        (ref) => !/^\.\.?\//.test(ref) || ref.includes('?') || !caminhoPermitido(ref, onde, bases)
      ) ?? CAMINHOS.flatMap(achados).find((ref) => !caminhoPermitido(ref, onde, bases));
    if (ruim !== undefined || PROIBIDO.test(novas))
      throw new Error(
        `código não permitido em ${arquivo}${ruim !== undefined ? ` (referência a "${ruim}")` : ''}`
      );
  }
}
