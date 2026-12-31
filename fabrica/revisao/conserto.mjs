// O conserto automático do Impeccable (detect --fix), só as regras que ele sabe reescrever.
// Ele só conserta o que enxerga numa página: o CSS do modelo, sozinho, não diz nada. Por isso a página montada vai
// para uma pasta temporária junto do CSS, e o resultado volta para o arquivo do modelo.
// Uso: node revisao/conserto.mjs <slug> [--write]   (depois de um consolidar, que deixa a página em revisoes/<slug>/)
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FABRICA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = path.join(FABRICA, 'inspecao/vendor');
const ISCA = path.join(FABRICA, '../multi-sites/sites/site-isca');

function detect(alvo, escrever) {
  const saida = execFileSync('npx', ['--no-install', 'impeccable', 'detect', '--fix', '--json', ...(escrever ? ['--write'] : []), alvo],
    { cwd: VENDOR, encoding: 'utf8', env: { ...process.env, DO_NOT_TRACK: '1' }, timeout: 120_000 });
  return JSON.parse(saida.slice(saida.search(/^\{/m))).files.filter((f) => f.changed);
}

// página sem as folhas originais + as folhas dadas, lado a lado, com link relativo
function numaPagina(html, folhas, escrever) {
  const pasta = mkdtempSync(path.join(tmpdir(), 'conserto-'));
  try {
    const links = folhas.map((f) => `<link rel="stylesheet" href="${path.basename(f)}">`).join('');
    writeFileSync(path.join(pasta, 'index.html'), readFileSync(html, 'utf8').replace(/<link[^>]*rel="stylesheet"[^>]*>/g, '').replace('</head>', `${links}</head>`));
    for (const f of folhas) copyFileSync(f, path.join(pasta, path.basename(f)));
    return detect(pasta, escrever)
      .map((r) => ({ ...r, origem: folhas.find((f) => path.basename(f) === path.basename(r.path)), depois: escrever ? readFileSync(r.path, 'utf8') : null }))
      .filter((r) => r.origem);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
}

/** raiz: a cópia do dist que o consolidar fez. Devolve o que muda nos arquivos do modelo e a prévia (folhas montadas). */
export function conserto({ raiz, slug, modelo, escrever = false }) {
  const html = path.join(raiz, slug, 'index.html');
  const pasta = path.join(ISCA, 'templates', modelo);
  const folhas = readdirSync(pasta).filter((f) => f.endsWith('.css')).map((f) => path.join(pasta, f));
  const doCss = folhas.length ? numaPagina(html, folhas, escrever) : [];
  if (escrever) for (const f of doCss) writeFileSync(f.origem, f.depois);
  const arquivos = [...doCss, ...detect(pasta, escrever).filter((f) => !f.path.endsWith('.css')).map((f) => ({ ...f, origem: f.path }))];
  let previa = [];
  if (!escrever && arquivos.length && existsSync(path.join(raiz, '_astro'))) {
    const montadas = readdirSync(path.join(raiz, '_astro')).filter((f) => f.endsWith('.css')).map((f) => path.join(raiz, '_astro', f));
    previa = numaPagina(html, montadas, true).map((f) => ({ tipo: 'folha', arquivo: path.basename(f.origem), css: f.depois }));
  }
  return { arquivos, previa };
}

if (process.argv[1]?.endsWith('conserto.mjs')) {
  const [slug, opcao] = process.argv.slice(2);
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug ?? '')) throw new Error('uso: conserto.mjs <slug> [--write]');
  const { template } = JSON.parse(readFileSync(path.join(ISCA, 'empresas', slug, 'dados.json'), 'utf8'));
  const { arquivos } = conserto({ raiz: path.join(FABRICA, 'revisoes', slug, 'raiz'), slug, modelo: template, escrever: opcao === '--write' });
  if (!arquivos.length) console.log('Nada que o conserto automático saiba arrumar.');
  for (const f of arquivos) console.log(f.diff);
  if (arquivos.length) console.log(opcao === '--write' ? 'Aplicado no modelo.' : 'Só mostrando. Para aplicar: --write');
}
