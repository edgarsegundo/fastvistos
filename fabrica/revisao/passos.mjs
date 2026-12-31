// O que já foi feito numa revisão, conferido pelos arquivos (não pela palavra de quem fez).
// Uso: node revisao/passos.mjs <slug> [--json]   (sai com erro se faltar algum)
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [slug, formato] = process.argv.slice(2);
if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug ?? '')) {
  console.error('Uso: node revisao/passos.mjs <slug> [--json]');
  process.exit(2);
}
const pasta = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'revisoes', slug);
const texto = (f) => (existsSync(path.join(pasta, f)) ? readFileSync(path.join(pasta, f), 'utf8') : '');
const ler = (f, padrao) => { try { return JSON.parse(texto(f)); } catch { return padrao; } };

const relatorio = ler('achados.json', null);
const falhas = (relatorio?.ferramentas ?? []).filter((f) => !f.ok).map((f) => f.nome);
const passo = (nome, feito, falta = '') => ({ nome, feito, falta: feito ? '' : falta });
const passos = [
  passo('Ferramentas automáticas', !!relatorio && !falhas.length, relatorio ? `não rodaram: ${falhas.join(', ')}` : 'rode o consolidar'),
  passo('Teste do "Personalize seu site"', !!relatorio?.ferramentas.some((f) => f.nome === 'personalizar' && f.ok), 'não rodou'),
  // critique e polish só em modelo novo, que se revisa na demonstração dele
  ...(slug.startsWith('zz-') ? [
    passo('impeccable critique', texto('critique.md').trim().length > 200, 'falta critique.md com o resultado'),
    passo('impeccable polish', texto('polish.md').trim().length > 200, 'falta polish.md com o resultado'),
  ] : []),
  // empresa de demonstração (zz-) não tem fatos para registrar
  ...(slug.startsWith('zz-') ? [] : [passo('Ficha da empresa', !!texto('ficha.md').trim(), 'falta ficha.md')]),
];

if (formato === '--json') console.log(JSON.stringify(passos));
else {
  for (const p of passos) console.log(`${p.feito ? '✓' : '✗ NÃO FEITO'} ${p.nome}${p.falta ? `: ${p.falta}` : ''}`);
  process.exitCode = passos.every((p) => p.feito) ? 0 : 1;
}
