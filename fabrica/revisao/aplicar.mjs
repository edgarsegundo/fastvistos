// Gera NNN/final/ = site/ + só o que foi aceito. O site/ não muda.
import { chromium } from '../inspecao/vendor/node_modules/playwright/index.mjs';
import { readFileSync, writeFileSync, cpSync, rmSync, existsSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cssDaPaleta } from '../editor/cores.mjs';
const modelo = resolve(process.argv[2]);
const ler = f => JSON.parse(readFileSync(`${modelo}/${f}`, 'utf8'));
const dec = existsSync(`${modelo}/decisoes.json`) ? ler('decisoes.json') : { propostas: {} };
const todas = existsSync(`${modelo}/achados.json`) ? ler('achados.json').achados : existsSync(`${modelo}/propostas.json`) ? ler('propostas.json') : [];
const aceitos = todas.filter(p => dec.propostas[p.id]?.estado === 'aceita');
const aceitas = aceitos.filter(p => p.ops?.length);
// modelo HTML: as ops entram no final/; prévia de empresa (sem site/): tudo é conserto no código
const temSite = existsSync(`${modelo}/site`);
const noCodigo = temSite ? aceitos.filter(p => !p.ops?.length) : aceitos.filter(p => !p.feito);
const linha = p => [`- ${p.titulo}${p.larguras?.length ? ` (${p.larguras.join(', ')}px)` : ''}`, ...(p.ferramentas ?? []).map(f => `  - ${f.nome}: ${f.diz}`),
  ...(p.conserto ? [`  - conserto: ${p.conserto}`] : []), ...(p.ops?.some(o => o.tipo !== 'folha') ? [`  - prévia aprovada: ${JSON.stringify(p.ops.filter(o => o.tipo !== 'folha'))}`] : [])].join('\n');
const partes = noCodigo.map(linha);
if (!temSite && dec.cores) partes.push(`- cores escolhidas (${dec.cores}), para o "cores" do dados.json: ${JSON.stringify(dec.paleta)}`);
if (dec.comentarios?.length && !temSite) partes.push(...dec.comentarios.map(c => `- comentário em "${c.trecho}" (${c.largura}px): ${c.texto}`));
if (partes.length) writeFileSync(`${modelo}/aceitos.md`, `# Aceitos para consertar no código\n\n${partes.join('\n')}\n`);
else rmSync(`${modelo}/aceitos.md`, { force: true });
if (!temSite) {
  console.log(partes.length ? `${partes.length} item(ns) para fazer no código: ${modelo}/aceitos.md. Depois rode a revisão de novo.` : 'Nada aceito: nada a consertar.');
  process.exit(0);
}
rmSync(`${modelo}/final`, { recursive: true, force: true });
cpSync(`${modelo}/site`, `${modelo}/final`, { recursive: true, filter: f => !f.includes('.taste-skill') });
if (existsSync(`${modelo}/origem.json`)) { // site de cliente: aplica as cores escolhidas
  if (!dec.cores) console.log('AVISO: nenhuma escolha de cores; ficaram as do modelo.');
  if (dec.cores === 'adaptada') appendFileSync(`${modelo}/final/tema.css`, cssDaPaleta(ler('paletas.json')[1]));
}
const ops = aceitas.flatMap(p => p.ops);
const css = ops.filter(o => o.tipo === 'css').map(o => o.css);
if (css.length) appendFileSync(`${modelo}/final/estilo.css`, '\n/* aprovado na revisão */\n' + css.join('\n') + '\n');
const dom = ops.filter(o => o.tipo !== 'css');
if (dom.length) {
  const b = await chromium.launch(); const p = await b.newPage({ javaScriptEnabled: false });
  await p.route('**/*', r => r.abort());
  await p.setContent(readFileSync(`${modelo}/site/index.html`, 'utf8'), { waitUntil: 'domcontentloaded' });
  const html = await p.evaluate(dom => {
    for (const o of dom) for (const e of document.querySelectorAll(o.seletor))
      o.tipo === 'remover' ? e.remove() : e.setAttribute(o.nome, o.valor);
    return '<!doctype html>\n' + document.documentElement.outerHTML;
  }, dom);
  writeFileSync(`${modelo}/final/index.html`, html); await b.close();
}
console.log(`final/ gerado com ${aceitas.length} proposta(s) aceita(s).`);
if (noCodigo.length) console.log(`${noCodigo.length} aceito(s) sem operação pronta: consertar no código (aceitos.md).`);
if (dec.comentarios?.length) console.log(`Há ${dec.comentarios.length} comentário(s) em decisoes.json esperando virar proposta.`);
