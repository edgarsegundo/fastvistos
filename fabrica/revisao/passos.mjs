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
const triagem = ler('triagem.json', {});
const VEREDITOS = ['real', 'falso', 'nao-sei'];
const semTriagem = (relatorio?.achados ?? []).filter(
  (a) => a.grupo === 'novo' && !a.chave.startsWith('proposta|') && !VEREDITOS.includes(triagem[a.id]?.veredito),
);
const passo = (nome, feito, falta = '') => ({ nome, feito, falta: feito ? '' : falta });
const passos = [
  passo('Ferramentas automáticas', !!relatorio && !falhas.length, relatorio ? `não rodaram: ${falhas.join(', ')}` : 'rode o consolidar'),
  passo('Teste do "Personalize seu site"', !!relatorio?.ferramentas.some((f) => f.nome === 'personalizar' && f.ok), 'não rodou'),
  passo('impeccable critique', texto('critique.md').trim().length > 200, 'falta critique.md com o resultado'),
  passo('impeccable audit', texto('audit.md').trim().length > 200, 'falta audit.md com o resultado'),
  passo('Cada achado conferido', !!relatorio && !semTriagem.length, `${semTriagem.length} sem veredito em triagem.json`),
  // empresa de demonstração (zz-) não tem fatos para registrar
  ...(slug.startsWith('zz-') ? [] : [passo('Ficha da empresa', !!texto('ficha.md').trim(), 'falta ficha.md')]),
];

if (formato === '--json') console.log(JSON.stringify(passos));
else {
  for (const p of passos) console.log(`${p.feito ? '✓' : '✗ NÃO FEITO'} ${p.nome}${p.falta ? `: ${p.falta}` : ''}`);
  for (const a of semTriagem) console.log(`   sem veredito: ${a.id}  ${a.titulo}`);
  process.exitCode = passos.every((p) => p.feito) ? 0 : 1;
}
