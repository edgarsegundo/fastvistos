// Cópia própria do modelo de uma isca (proprios/<slug>/): só ela muda de desenho; o schema.mjs, as paletas e o
// exemplo continuam os do modelo. Sem dependências: o astro.config importa este arquivo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const pastaProprio = (slug) => path.join(SITE, 'proprios', slug);
export const pastaTemplate = (template) => path.join(SITE, 'templates', template);

const lerTemplate = (slug) =>
  JSON.parse(fs.readFileSync(path.join(SITE, 'empresas', slug, 'dados.json'), 'utf-8')).template;

// de onde saem as páginas desta isca
export const modeloDe = (slug, template = lerTemplate(slug)) =>
  fs.existsSync(pastaProprio(slug)) ? pastaProprio(slug) : pastaTemplate(template);

// o que a cópia leva: páginas, blocos e CSS
const doModelo = (template) =>
  fs
    .readdirSync(pastaTemplate(template))
    .filter((n) => n === 'blocos' || n === 'paginas' || n.endsWith('.css'));

export function criarProprio(slug) {
  if (fs.existsSync(pastaProprio(slug))) return false;
  const template = lerTemplate(slug);
  for (const nome of doModelo(template))
    fs.cpSync(path.join(pastaTemplate(template), nome), path.join(pastaProprio(slug), nome), {
      recursive: true,
    });
  return true;
}

export const arquivos = (pasta) =>
  fs.existsSync(pasta)
    ? fs
        .readdirSync(pasta, { withFileTypes: true, recursive: true })
        .filter((e) => e.isFile() && e.name !== '.DS_Store')
        .map((e) => path.relative(pasta, path.join(e.parentPath ?? e.path, e.name)))
        .sort()
    : [];

export function igualAoModelo(slug) {
  const template = lerTemplate(slug);
  const nossos = arquivos(pastaProprio(slug));
  const originais = doModelo(template).flatMap((nome) => {
    const caminho = path.join(pastaTemplate(template), nome);
    return fs.statSync(caminho).isDirectory()
      ? arquivos(caminho).map((a) => path.join(nome, a))
      : [nome];
  });
  return (
    nossos.length === originais.length &&
    nossos.every(
      (a) =>
        originais.includes(a) &&
        fs
          .readFileSync(path.join(pastaProprio(slug), a))
          .equals(fs.readFileSync(path.join(pastaTemplate(template), a)))
    )
  );
}

// No build de UMA isca com cópia própria, as páginas do modelo dela são trocadas pelas da cópia. Assim o CSS do
// modelo original nem entra na página, e o das cópias nunca vaza para as outras iscas.
export function aliasDoProprio(slug) {
  if (!slug || !fs.existsSync(pastaProprio(slug))) return [];
  const template = lerTemplate(slug);
  return [
    {
      find: new RegExp(`^\\./${template}/(paginas/.+)$`),
      replacement: `${pastaProprio(slug)}/$1`,
    },
  ];
}
