// Linha de base de um modelo: os achados que ele já tem, os recusados nele, a planta e os prints.
// Fica em templates/<nome>/linha-de-base/ (no Git, só com a empresa de demonstração).
// Uso: node revisao/linha-de-base.mjs [modelo...]   (sem nome: todos). Refaça quando o modelo mudar.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FABRICA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(FABRICA, '..');
const TEMPLATES = path.join(REPO, 'multi-sites/sites/site-isca/templates');
const ler = (arquivo, padrao) => (existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : padrao);
const rodar = (cwd, ...args) => execFileSync(process.execPath, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });

const todos = readdirSync(TEMPLATES).filter((n) => existsSync(path.join(TEMPLATES, n, 'exemplo')));
const nomes = process.argv.slice(2).length ? process.argv.slice(2) : todos;
for (const nome of nomes) {
  if (!todos.includes(nome)) throw new Error(`modelo desconhecido: ${nome}`);
  const slug = `zz-base-${nome}`;
  const trabalho = path.join(FABRICA, 'revisoes', slug);
  const destino = path.join(TEMPLATES, nome, 'linha-de-base');
  console.log(`== ${nome}`);
  rodar(REPO, 'isca.mjs', 'criar', slug, '--template', nome, '--demo');
  try {
    rodar(FABRICA, 'revisao/consolidar.mjs', `isca:${slug}`);
    const { achados, ferramentas, gerado } = ler(path.join(trabalho, 'achados.json'));
    const falhou = ferramentas.filter((f) => !f.ok).map((f) => f.nome);
    if (falhou.length) throw new Error(`não gravei: ${falhou.join(', ')} não rodou`);
    // recusas: as da base anterior, as da revisão do modelo (revisoes/zz-<nome>) e as de outras que valem aqui
    const recusados = new Map((ler(path.join(destino, 'base.json'), {}).recusados ?? []).map((r) => [r.chave, r]));
    const doModelo = ler(path.join(FABRICA, 'revisoes', `zz-${nome}`, 'decisoes.json'), {}).propostas ?? {};
    for (const x of [...Object.values(doModelo), ...achados.filter((a) => a.grupo === 'recusado').map((a) => ({ ...a, estado: 'descartada', motivo: a.decisao?.motivo ?? a.nota }))]) {
      if (x.estado === 'descartada' && x.chave) recusados.set(x.chave, { chave: x.chave, titulo: x.titulo, motivo: x.motivo ?? 'sem motivo anotado' });
    }
    const conhecidos = achados.filter((a) => a.grupo === 'novo').map(({ chave, parecida, titulo, gravidade }) => ({ chave, parecida, titulo, gravidade }));
    mkdirSync(destino, { recursive: true });
    cpSync(path.join(trabalho, 'prints'), destino, { recursive: true });
    const planta = ler(path.join(trabalho, 'planta.json'));
    writeFileSync(path.join(destino, 'base.json'), JSON.stringify({ gerada: gerado, conhecidos, recusados: [...recusados.values()], planta }, null, 2) + '\n');
    console.log(`✅ ${conhecidos.length} achado(s) conhecido(s), ${recusados.size} recusado(s), ${planta.length} faixa(s).`);
  } finally {
    rodar(REPO, 'isca.mjs', 'remover', slug, '--sim');
    rmSync(trabalho, { recursive: true, force: true });
  }
}
