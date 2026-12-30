// Enche todos os campos até o limite, em cada paleta, e passa nas nossas regras.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { problema } from './comum.mjs';

const modelo = resolve(process.argv[2]);
const raiz = new URL('..', import.meta.url).pathname;
const slug = 'zz-limites';
const rodar = (...a) => execFileSync('node', a, { cwd: raiz, encoding: 'utf8' });
rodar('editor/preparar.mjs', modelo, slug);
const campos = JSON.parse(readFileSync(`${modelo}/previa/${slug}/campos.json`, 'utf8'));
const encher = (c) => {
  const palavras = c.original.replace(/\*/g, '').split(/\s+/);
  let t = c.original;
  for (let i = 0; i < 200; i++) {
    const w = palavras[i % palavras.length];
    if (t.length + w.length + 1 <= c.max) t += ' ' + w;
  }
  t += 'o'.repeat(Math.max(0, Math.min(c.max - t.length, 3)));
  return problema(t, c) ? c.original : t;
};
const textos = Object.fromEntries(Object.entries(campos.textos).map(([id, c]) => [id, encher(c)]));
mkdirSync(`${modelo}/envios`, { recursive: true });
const servidor = spawn('python3', ['-m', 'http.server', '4341', '--bind', '127.0.0.1', '--directory', `${modelo}/cliente/${slug}`], { stdio: 'ignore' });
let falhou = false;
try {
  for (let i = 0; i < Math.max(1, campos.paletas.length); i++) {
    const envio = `${modelo}/envios/_teste.json`;
    writeFileSync(envio, JSON.stringify({ titulo: null, textos, fotos: {}, paleta: campos.paletas.length ? i : null }));
    rodar('editor/aplicar.mjs', modelo, slug, envio);
    await new Promise((r) => setTimeout(r, 800));
    const saida = rodar('inspecao/regras.mjs', 'http://127.0.0.1:4341/index.html');
    console.log(`--- textos no limite, cor ${campos.paletas[i]?.nome ?? 'original'} ---\n${saida.trim()}`);
    if (/^(R[0-9]|axe )/m.test(saida) || !saida.includes('## 375px')) falhou = true;
  }
} finally { servidor.kill(); }
console.log(falhou ? 'PAROU: os limites deixam quebrar. Ajustar limites.json ou o CSS.' : 'Limites aprovados.');
process.exit(falhou ? 1 : 0);
