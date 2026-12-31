// Gancho PreToolUse do "Pedir ao Claude": só lê e grava nas pastas daquela isca. Na dúvida, recusa.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const RAIZ = path.resolve(SITE, '../../..');

// caminho real, mesmo de arquivo que ainda não existe: um atalho não sai das pastas
function real(caminho) {
  if (fs.existsSync(caminho)) return fs.realpathSync(caminho);
  const pai = path.dirname(caminho);
  return pai === caminho ? caminho : path.join(real(pai), path.basename(caminho));
}

const dentro = (alvo, base) => alvo === base || alvo.startsWith(base + path.sep);

export function permitido(ferramenta, entrada, { slug, template, modo }) {
  const isca = (...p) => real(path.join(SITE, ...p));
  const le = [
    isca('empresas', slug),
    isca('proprios', slug),
    isca('templates'),
    isca('comum'),
    isca('areas'),
    isca('styles'),
    isca('pages'),
    real(path.join(RAIZ, 'public/site-isca', slug)),
  ];
  const caminho = ferramenta === 'Grep' || ferramenta === 'Glob' ? entrada.path : entrada.file_path;
  if (typeof caminho !== 'string' || !caminho) return false;
  const alvo = real(path.resolve(RAIZ, caminho));
  if (path.basename(alvo).startsWith('.env')) return false;
  if (ferramenta === 'Read') return le.some((b) => dentro(alvo, b));
  if (ferramenta === 'Grep') return le.some((b) => dentro(alvo, b));
  if (ferramenta === 'Glob') {
    const padrao = String(entrada.pattern ?? '');
    return !path.isAbsolute(padrao) && !padrao.includes('..') && le.some((b) => dentro(alvo, b));
  }
  if (ferramenta !== 'Edit' && ferramenta !== 'Write') return false;
  if (modo === 'propor') return false;
  // levar para o modelo: só o desenho do modelo, nunca as regras dele
  if (modo === 'modelo')
    return dentro(alvo, isca('templates', template)) && /\.(astro|css)$/.test(alvo);
  if (alvo === isca('empresas', slug, 'dados.json') || alvo === isca('empresas', slug, 'fontes.md'))
    return true;
  return dentro(alvo, isca('proprios', slug)) && /\.(astro|css)$/.test(alvo);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let ok = false;
  try {
    const { tool_name: ferramenta, tool_input: entrada } = JSON.parse(fs.readFileSync(0, 'utf-8'));
    ok = permitido(ferramenta, entrada, JSON.parse(process.env.ISCA_GUARDA));
  } catch {
    ok = false;
  }
  if (!ok)
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason:
            'Fora das pastas desta isca. Informe o caminho (path) dentro de multi-sites/sites/site-isca/ (empresas/<slug>, proprios/<slug>, templates, comum) e grave só no que o pedido liberou.',
        },
      })
    );
}
