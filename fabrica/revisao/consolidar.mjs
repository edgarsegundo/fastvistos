// Passo 7: roda as ferramentas e junta tudo numa lista só (achados.json), em três grupos:
// novos, já recusados antes (com o motivo) e ruído conhecido. Nada é descartado aqui.
// Uso: node revisao/consolidar.mjs NNN-modelo | isca:<slug>
import { nodeNovo } from '../inspecao/node-novo.mjs';
import { conserto } from './conserto.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../inspecao/vendor/node_modules/playwright/index.mjs';

const FABRICA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.join(FABRICA, '..');
const INSPECAO = path.join(FABRICA, 'inspecao');
const VENDOR = path.join(INSPECAO, 'vendor');
const ler = (arquivo, padrao) => (existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : padrao);
const hash = (texto) => createHash('sha1').update(texto).digest('hex').slice(0, 10);

const alvo = process.argv[2];
if (!alvo) throw new Error('uso: consolidar.mjs NNN-modelo | isca:<slug>');
const slug = alvo.startsWith('isca:') ? alvo.slice(5) : null;
if (slug && !/^[a-z0-9-]+$/.test(slug)) throw new Error('slug inválido');
const trabalho = slug ? path.join(FABRICA, 'revisoes', slug) : path.join(FABRICA, alvo);
mkdirSync(trabalho, { recursive: true });

// linha de base do modelo (templates/<nome>/linha-de-base/): o que ele já tem, o que já foi recusado nele,
// a planta e os prints. Vale para a prévia de empresa, não para a própria empresa que gera a base.
const TEMPLATES = path.join(REPO, 'multi-sites/sites/site-isca/templates');
const modelo = slug ? ler(path.join(REPO, 'multi-sites/sites/site-isca/empresas', slug, 'dados.json'), {}).template : null;
const pastaBase = modelo && !slug.startsWith('zz-base-') ? path.join(TEMPLATES, modelo, 'linha-de-base') : null;
const base = pastaBase ? ler(path.join(pastaBase, 'base.json'), null) : null;

// o que será revisado: a pasta servida e a página
let raiz, pagina;
if (slug) {
  execFileSync('node', ['isca.mjs', 'build', slug], { cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'] });
  raiz = path.join(trabalho, 'raiz'); // cópia: o próximo build apaga o dist
  rmSync(raiz, { recursive: true, force: true });
  cpSync(path.join(REPO, 'dist/site-isca'), raiz, { recursive: true });
  pagina = `/${slug}/`;
} else {
  raiz = trabalho;
  if (!existsSync(path.join(trabalho, 'site/index.html'))) throw new Error(`sem site em ${trabalho}/site`);
  // depois do "final" é o resultado que se reconfere, até alguém mexer em site/ de novo
  const data = (pasta) => Math.max(0, ...readdirSync(path.join(trabalho, pasta), { recursive: true }).filter((f) => !f.includes('.taste-skill')).map((f) => statSync(path.join(trabalho, pasta, f)).mtimeMs));
  const conferirFinal = existsSync(path.join(trabalho, 'final/index.html')) && data('final') > data('site');
  pagina = conferirFinal ? '/final/index.html' : '/site/index.html';
}
writeFileSync(path.join(trabalho, 'alvo.json'), JSON.stringify({ raiz: path.relative(trabalho, raiz) || '.', pagina, base: base ? path.relative(trabalho, pastaBase) : undefined }));
// a sessão do Claude que abriu a revisão: o botão "Terminei" da tela volta para ela. Só grava quando há
// sessão (aberta pelo painel, sem Claude, não apaga a anterior).
if (slug && process.env.CLAUDE_CODE_SESSION_ID) writeFileSync(path.join(trabalho, 'sessao.json'), JSON.stringify({
  id: process.env.CLAUDE_CODE_SESSION_ID, modelo: process.env.ISCA_CLAUDE_MODELO, effort: process.env.ISCA_CLAUDE_EFFORT, pedido: process.env.ISCA_PEDIDO }));

const TIPOS = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml' };
const servidor = createServer((req, res) => {
  let arquivo = path.join(raiz, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (arquivo.endsWith('/')) arquivo += 'index.html';
  if (!arquivo.startsWith(raiz) || !existsSync(arquivo)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TIPOS[path.extname(arquivo).slice(1)] ?? 'application/octet-stream' });
  res.end(readFileSync(arquivo));
});
await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${servidor.address().port}${pagina}`;

// ---------- ferramentas ----------
const brutos = []; // { ferramenta, regra, categoria, diz, seletor, larguras, gravidade, extra }
const ferramentas = [];
// o servidor acima é deste processo: as ferramentas precisam rodar sem travá-lo
const { spawn } = await import('node:child_process');
function rodar(comando, args, cwd, env) {
  return new Promise((ok) => {
    const p = spawn(comando, args, { cwd, env: { ...process.env, DO_NOT_TRACK: '1', ...env }, timeout: 240_000 });
    let saida = '';
    let erro = '';
    p.stdout.on('data', (d) => (saida += d));
    p.stderr.on('data', (d) => (erro += d));
    p.on('error', (e) => ok({ saida, erro: e.message }));
    p.on('close', () => ok({ saida, erro }));
  });
}
async function ferramenta(nome, executar) {
  const antes = brutos.length;
  try {
    await executar();
    ferramentas.push({ nome, ok: true, total: brutos.length - antes });
  } catch (erro) {
    ferramentas.push({ nome, ok: false, erro: String(erro.message).split('\n')[0].slice(0, 200) });
  }
  const r = ferramentas.at(-1);
  if (nome !== 'impeccable fix') console.log(`  ${r.ok ? '✓' : '✗'} ${nome}: ${r.total ?? r.erro}`);
}
const json = ({ saida, erro }) => {
  const inicio = saida.search(/^[[{]/m);
  if (inicio < 0) throw new Error((erro || saida || 'sem resposta').trim().split('\n').find((l) => /error/i.test(l)) ?? 'sem resposta');
  return JSON.parse(saida.slice(inicio));
};

const CATEGORIAS = [
  [/contrast/i, 'contraste'],
  [/overflow|clipp|scroll|vaza|rolagem|passa da tela|^R2/i, 'transbordo'],
  [/overlap|cover|sobrep/i, 'sobreposicao'],
  [/spacing|gap|^R1|^R5/i, 'espacamento'],
  [/align/i, 'alinhamento'],
  [/target/i, 'alvo pequeno'],
  [/image|imagem|^R3/i, 'imagem'],
  [/viewport|document/i, 'viewport'],
];
const categoria = (regra) => CATEGORIAS.find(([r]) => r.test(regra))?.[1] ?? regra;

const MIN_PX = 2; // uilint: diferença menor que isto não se vê (o defeito de 3 px do teste continua aparecendo)
function ruidoUilint(diz) {
  const fora = /([\d.]+)px off/.exec(diz)?.[1];
  const par = /gap ([\d.]+)px, siblings use ([\d.]+)px/.exec(diz) ?? /top inset ([\d.]+)px, bottom inset ([\d.]+)px/.exec(diz)
    ?? /left inset ([\d.]+)px, right inset ([\d.]+)px/.exec(diz);
  const diferenca = fora ? Number(fora) : par ? Math.abs(par[1] - par[2]) : null;
  return diferenca !== null && diferenca < MIN_PX ? `diferença menor que ${MIN_PX} px, que não se vê` : null;
}

const node = process.execPath;
console.log(`Conferindo ${alvo} (${pagina}):`);
await ferramenta('regras e axe', async () => {
  for (const a of json(await rodar(node, ['regras.mjs', url, '--json'], INSPECAO))) {
    const regra = a.texto.startsWith('axe ') ? a.texto.split(' ')[1] : a.texto.split(' ')[0];
    brutos.push({ ferramenta: a.texto.startsWith('axe ') ? 'axe' : 'regras', regra, categoria: categoria(regra), diz: a.ajuda ? `${a.ajuda} (${a.texto})` : a.texto, seletor: a.seletor, larguras: [a.largura], gravidade: 'erro' });
  }
});
// rodam juntos, mas cada um tem a sua seção na tela
const juntos = ferramentas.pop();
ferramentas.push(...['regras', 'axe'].map((nome) => ({ ...juntos, nome, total: juntos.ok ? brutos.filter((b) => b.ferramenta === nome).length : undefined })));
await ferramenta('uilint', async () => {
  const r = json(await rodar('npx', ['--no-install', 'uilint', '--json', url], VENDOR));
  for (const v of r.reports.flatMap((x) => x.violations)) {
    brutos.push({ ferramenta: 'uilint', regra: v.check ?? v.rule, categoria: categoria(`${v.rule} ${v.check}`), diz: v.message, seletor: v.elements?.[0]?.selector, larguras: v.viewports ?? [], gravidade: v.severity === 'error' ? 'erro' : 'aviso', ruido: ruidoUilint(v.message) });
  }
});
await ferramenta('vlint', async () => {
  const r = json(await rodar(nodeNovo(), ['vlint/dist/cli.js', 'look', url, '--at', 'phone,desktop', '--json', '--allow', 'fonts.googleapis.com', '--allow', 'fonts.gstatic.com'], VENDOR));
  for (const olhar of r.looks) {
    for (const f of olhar.findings ?? []) {
      brutos.push({ ferramenta: 'vlint', regra: f.kind, categoria: categoria(f.kind), diz: f.message, seletor: f.selector || null, larguras: [olhar.viewport.width], gravidade: 'aviso' });
    }
  }
});
await ferramenta('layout-inspector', async () => {
  const r = json(await rodar('uv', ['run', '--project', 'vendor/layout-inspector', '--no-sync', 'layout-inspector', 'check', url, '--viewport', '375x812,1280x900', '--json'], INSPECAO));
  for (const i of r.issues) {
    brutos.push({ ferramenta: 'layout-inspector', regra: i.type, categoria: categoria(i.type), diz: i.description, seletor: i.element, larguras: [Number(i.viewport.split('x')[0])], gravidade: i.severity === 'error' ? 'erro' : 'aviso', extra: i.details?.deliberate_stacking ? 'deliberate_stacking' : '' });
  }
});
await ferramenta('impeccable detect', async () => {
  for (const [largura, tela] of [[1280, '1280x800'], [390, '390x844']]) {
    const r = json(await rodar('npx', ['--no-install', 'impeccable', 'detect', '--json', '--viewport', tela, url], VENDOR));
    for (const i of Array.isArray(r) ? r : (r.findings ?? [])) {
      const regra = i.antipattern ?? i.rule ?? i.id ?? 'impeccable';
      brutos.push({ ferramenta: 'impeccable', regra, categoria: categoria(regra), diz: [i.name, i.description ?? i.message, i.snippet].filter(Boolean).join(': '), seletor: i.selector ?? null, larguras: [largura], gravidade: 'gosto' });
    }
  }
});
// O conserto automático do Impeccable: aqui só mostra. Os itens saem dos arquivos do modelo, que é onde se conserta.
const consertos = [];
if (modelo) {
  await ferramenta('impeccable fix', async () => {
    const { arquivos, previa } = conserto({ raiz, slug, modelo });
    for (const f of arquivos) {
      const arquivo = path.relative(REPO, f.origem);
      const trocas = f.diff.split('\n').filter((l) => /^[-+](?![-+])/.test(l)).join('\n').slice(0, 1500);
      consertos.push({
        id: hash(`conserto|${arquivo}|${trocas}`), categoria: 'conserto automático', onde: arquivo, seletor: null, chave: `conserto|${arquivo}`,
        titulo: `Conserto automático em ${path.basename(arquivo)} (${[...new Set(f.edits.map((e) => e.rule))].join(', ')})`,
        larguras: [], gravidade: 'gosto', confianca: 'gosto', ops: previa, antesDepois: trocas,
        ferramentas: [{ nome: 'impeccable fix', diz: `muda o modelo ${modelo}: vale para todas as empresas que o usam` }],
        conserto: `cd fabrica && node revisao/conserto.mjs ${slug} --write`,
      });
    }
  });
  const r = ferramentas.at(-1);
  if (r.ok) r.total = consertos.length;
  console.log(`  ${r.ok ? '✓' : '✗'} impeccable fix: ${r.total ?? r.erro}`);
}
if (slug) {
  await ferramenta('isca verificar', async () => {
    // em processo separado: o verificar tem o próprio servidor e navegador
    const codigo = `const c = await import('./multi-sites/sites/site-isca/ferramentas/conteudo.mjs');
const n = await import('./multi-sites/sites/site-isca/ferramentas/navegador.mjs');
console.log(JSON.stringify([...(await c.validarConteudo(${JSON.stringify(slug)})).map((t) => 'conteúdo: ' + t), ...(await n.verificarNoNavegador(${JSON.stringify(slug)}))]));`;
    for (const texto of json(await rodar(node, ['--input-type=module', '-e', codigo], REPO))) {
      const larguras = /\[([\d, ]+)px\]$/.exec(texto)?.[1].split(',').map(Number) ?? [];
      const diz = texto.replace(/ \[[\d, ]+px\]$/, '');
      brutos.push({ ferramenta: 'verificar', regra: diz, categoria: categoria(diz), diz, seletor: null, larguras, gravidade: 'erro' });
    }
  });
}
if (slug) {
  // o "Personalize seu site" funciona? abre, troca a cor e entra na edição, sem salvar nada
  await ferramenta('personalizar', async () => {
    const navegador = await chromium.launch();
    try {
      const p = await navegador.newPage();
      await p.goto(url, { waitUntil: 'load' });
      const falha = (diz) => brutos.push({ ferramenta: 'personalizar', regra: diz, categoria: 'personalizar', diz, seletor: null, larguras: [], gravidade: 'erro' });
      if (!(await p.locator('[data-abrir]').count())) return falha('a página não tem o botão "Personalize seu site"');
      if (!(await p.locator('[data-campo]').count())) falha('nenhum texto pode ser editado');
      if (!(await p.locator('[data-campo-img]').count())) falha('nenhuma foto pode ser trocada');
      await p.locator('[data-abrir]').click();
      const cor = () => p.evaluate(() => getComputedStyle(document.querySelector('[data-personalizar]')).getPropertyValue('--color-marca') + getComputedStyle(document.querySelector('main') ?? document.body).getPropertyValue('--color-marca'));
      const antes = await cor();
      const paletas = p.locator('[data-paleta]');
      let mudou = false;
      for (let i = 0; i < (await paletas.count()) && !mudou; i++) {
        await paletas.nth(i).click();
        mudou = (await cor()) !== antes;
      }
      if (!mudou) falha('trocar a cor não muda a página');
      await p.locator('[data-editar]').click();
      if (!(await p.locator('[contenteditable="plaintext-only"]').count())) falha('"Editar textos e fotos" não deixa editar nada');
    } finally {
      await navegador.close();
    }
  });
}

// ---------- mesmo lugar e problema viram um item ----------
rmSync(path.join(trabalho, 'prova'), { recursive: true, force: true });
mkdirSync(path.join(trabalho, 'prova'));
const navegador = await chromium.launch();
const paginas = new Map();
async function abrir(largura) {
  if (!paginas.has(largura)) {
    const p = await navegador.newPage({ viewport: { width: largura, height: 900 }, reducedMotion: 'reduce' });
    await p.goto(url, { waitUntil: 'load' });
    paginas.set(largura, p);
  }
  return paginas.get(largura);
}
// Algumas ferramentas só citam o texto entre aspas. Se um único elemento tem exatamente esse texto, é ele;
// havendo dúvida, o item fica sem lugar (não se adivinha).
async function porTexto(diz, largura) {
  const trecho = /"([^"]{3,})"/.exec(diz)?.[1];
  if (!trecho) return null;
  const p = await abrir(largura);
  return p.evaluate((trecho) => {
    const limpo = (t) => (t ?? '').replace(/\s+/g, ' ').trim();
    const alvo = limpo(trecho);
    const achados = [...document.body.querySelectorAll('*')].filter(
      (e) => !e.closest('script, style') && limpo(e.textContent) === alvo && ![...e.children].some((f) => limpo(f.textContent) === alvo),
    );
    if (achados.length !== 1) return null;
    const caminho = (x) => (x && x !== document.body ? `${caminho(x.parentElement)} > ${x.tagName.toLowerCase()}:nth-of-type(${[...x.parentElement.children].filter((f) => f.tagName === x.tagName).indexOf(x) + 1})` : 'body');
    return caminho(achados[0]);
  }, trecho);
}
const itens = new Map();
const ruido = ler(path.join(INSPECAO, 'ruido.json'), []);
for (const b of brutos) {
  let lugar = null;
  b.seletor ??= await porTexto(b.diz, b.larguras[0] ?? 1280);
  if (b.seletor) {
    const p = await abrir(b.larguras[0] ?? 1280);
    lugar = await p
      .evaluate((seletor) => {
        let e;
        try { e = document.querySelector(seletor); } catch { return null; }
        if (!e) return null;
        const caminho = (x) => (x && x !== document.body && x !== document.documentElement ? `${caminho(x.parentElement)} > ${x.tagName.toLowerCase()}:nth-of-type(${[...x.parentElement.children].filter((f) => f.tagName === x.tagName).indexOf(x) + 1})` : 'body');
        const classes = [...e.classList].slice(0, 3).map((c) => '.' + c).join('');
        return { caminho: caminho(e), curto: e.tagName.toLowerCase() + classes, texto: (e.innerText || e.alt || '').trim().replace(/\s+/g, ' ').slice(0, 60) };
      }, b.seletor)
      .catch(() => null);
  }
  const onde = lugar?.caminho ?? b.seletor ?? b.diz;
  // posição mais texto: quem passa a ocupar o lugar de outro não herda a decisão dele
  const id = hash(`${b.categoria}|${onde}|${lugar?.texto ?? ''}`);
  const item = itens.get(id) ?? {
    id, categoria: b.categoria, seletor: lugar?.caminho ?? null,
    onde: lugar ? `${lugar.curto}${lugar.texto ? ` "${lugar.texto}"` : ''}` : (b.seletor ?? 'página'),
    // a chave não depende da posição, para reconhecer o mesmo problema em outra revisão; com pouca classe
    // entra o texto, para uma recusa não valer para qualquer <div> (na dúvida, o item volta como novo)
    chave: `${b.categoria}|${b.regra}|${lugar ? lugar.curto + (lugar.curto.split('.').length < 3 ? `|${lugar.texto}` : '') : b.diz}`,
    // sem o texto, para achar o mesmo defeito no modelo (cujos textos são outros); só rotula, não esconde
    parecida: lugar?.curto.includes('.') ? `${b.categoria}|${b.regra}|${lugar.curto}` : null,
    larguras: [], ferramentas: [], gravidade: b.gravidade, ops: [], texto: lugar?.texto ?? '',
  };
  item.larguras = [...new Set([...item.larguras, ...b.larguras])].sort((a, c) => a - c);
  if (!item.ferramentas.some((f) => f.nome === b.ferramenta && f.diz === b.diz)) item.ferramentas.push({ nome: b.ferramenta, diz: b.diz });
  if (b.gravidade === 'erro') item.gravidade = 'erro';
  // só é ruído o item em que TODO achado é ruído conhecido
  const conhecido = b.ruido ? { porque: b.ruido } : ruido.find((r) => r.ferramenta === b.ferramenta && r.categoria === b.categoria && `${b.extra ?? ''} ${b.seletor ?? ''} ${b.diz}`.includes(r.contem));
  if (conhecido) item.porqueRuido = conhecido.porque;
  else item.temSinal = true;
  itens.set(id, item);
}
const QUEBRADO = /^(transbordo|imagem|viewport)$/;
const achados = [...itens.values()].map((i) => {
  const nomes = [...new Set(i.ferramentas.map((f) => f.nome))];
  const objetivo = i.ferramentas.some((f) => ['regras', 'verificar'].includes(f.nome) && !/^R4/.test(f.diz));
  const confirmado = i.gravidade !== 'gosto' && (nomes.length > 1 || objetivo || (i.gravidade === 'erro' && QUEBRADO.test(i.categoria)));
  const naoConferido = i.ferramentas.every((f) => f.nome === 'uilint' && /contrast not checked/.test(f.diz));
  return { ...i, naoConferido, titulo: `${i.categoria}: ${i.onde}`, confianca: i.gravidade === 'gosto' ? 'gosto' : confirmado ? 'confirmado' : 'a confirmar', conserto: '' };
});
achados.push(...consertos);
// sugestões (polish, critique, Taste, inspetor) escritas pela skill em propostas.json
for (const p of ler(path.join(trabalho, 'propostas.json'), [])) {
  achados.push({
    id: p.id, categoria: p.grupo, onde: p.alvo ?? 'página', seletor: p.alvo ?? null, chave: `proposta|${p.id}`,
    titulo: p.titulo, larguras: p.larguras ?? [], gravidade: p.gravidade ?? 'gosto', confianca: p.confianca ?? 'gosto',
    ferramentas: [{ nome: p.origem, diz: p.motivo }], conserto: p.conserto ?? '', ops: p.ops ?? [], conflito: p.conflito,
    feito: p.feito === true, // a skill marca depois de fazer no código (prévia de empresa)
  });
}

// ---------- grupos ----------
// marca: o mesmo problema no mesmo texto, ainda que tenha mudado de lugar (vale dentro desta revisão);
// chave: o mesmo tipo de elemento (vale para recusas de outras revisões)
for (const a of achados) {
  a.marca = `${a.chave}|${a.texto ?? ''}`;
  delete a.texto;
}
const recusas = new Map(); // chave -> { motivo, onde }
for (const pasta of [FABRICA, path.join(FABRICA, 'revisoes'), path.join(FABRICA, 'clientes')]) {
  if (!existsSync(pasta)) continue;
  for (const nome of readdirSync(pasta)) {
    if (path.join(pasta, nome) === trabalho) continue; // a própria revisão é reconhecida por id e marca
    const d = ler(path.join(pasta, nome, 'decisoes.json'), null);
    for (const x of Object.values(d?.propostas ?? {})) {
      if (x.estado === 'descartada' && x.chave) recusas.set(x.chave, { motivo: x.motivo ?? 'sem motivo anotado', onde: nome });
    }
  }
}
for (const r of base?.recusados ?? []) recusas.set(r.chave, { motivo: r.motivo, onde: `modelo ${modelo}` });
const doModelo = new Set((base?.conhecidos ?? []).flatMap((c) => [c.chave, c.parecida]).filter(Boolean));
const decisoes = ler(path.join(trabalho, 'decisoes.json'), { propostas: {}, comentarios: [] });
const porMarca = new Map(Object.values(decisoes.propostas).filter((d) => d.marca).map((d) => [d.marca, d]));
for (const a of achados) {
  const antes = decisoes.propostas[a.id] ?? porMarca.get(a.marca);
  const recusa = antes?.estado === 'descartada' ? { motivo: antes.motivo ?? 'sem motivo anotado', onde: 'nesta revisão' } : recusas.get(a.chave);
  if (recusa) Object.assign(a, { grupo: 'recusado', nota: `Recusado em ${recusa.onde}: ${recusa.motivo}` });
  else if (a.porqueRuido && !a.temSinal) Object.assign(a, { grupo: 'ruido', nota: `Ruído conhecido: ${a.porqueRuido}` });
  else {
    a.grupo = 'novo';
    if (doModelo.has(a.chave) || (a.parecida && doModelo.has(a.parecida))) {
      a.doModelo = true;
      a.nota = `Também aparece no modelo ${modelo}: se for defeito, o conserto é nele.`;
    }
  }
  if (antes?.estado === 'aceita') {
    // já está na página (final/ de um modelo, ou feita no código): a tela não reaplica a prévia por cima
    a.aplicada = a.chave.startsWith('proposta|') && (pagina.startsWith('/final/') || a.feito);
    a.nota = !a.aplicada ? 'Você já aceitou e ainda aparece.' : a.feito ? 'Aceita e marcada como feita no código: confira na página.' : 'Aceita e já aplicada em final/.';
  }
  if (antes) a.decisao = { estado: antes.estado, motivo: antes.motivo };
  delete a.porqueRuido;
  delete a.temSinal;
}
const ordem = { erro: 0, aviso: 1, gosto: 2 };
// o que é só desta empresa vem primeiro
achados.sort((a, b) => !!a.doModelo - !!b.doModelo || ordem[a.gravidade] - ordem[b.gravidade] || (a.confianca === 'confirmado' ? -1 : 1));

// prova: recorte da tela com o lugar marcado
for (const a of achados.filter((x) => x.seletor && x.grupo !== 'ruido')) {
  try {
    const largura = a.larguras[0] ?? 1280;
    const p = await abrir(largura);
    const caixa = await p.evaluate((s) => {
      const e = document.querySelector(s);
      e.scrollIntoView({ block: 'center', behavior: 'instant' }); // o site rola suave: sem isto o recorte sai antes de chegar
      e.style.outline = '3px solid #e11d48';
      const r = e.getBoundingClientRect();
      return r.width && r.height ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
    }, a.seletor);
    if (caixa) {
      // recorte em volta do elemento, com largura mínima para dar para entender onde é
      const w = Math.min(largura, Math.max(360, caixa.w + 80));
      const x = Math.max(0, Math.min(caixa.x - (w - caixa.w) / 2, largura - w));
      const y = Math.max(0, Math.min(caixa.y - 40, 880));
      await p.screenshot({ path: path.join(trabalho, 'prova', `${a.id}.jpg`), type: 'jpeg', quality: 70, clip: { x, y, width: w, height: Math.max(20, Math.min(caixa.h + 80, 900 - y)) } });
      a.prova = `/prova/${a.id}.jpg`;
    }
    await p.evaluate((s) => (document.querySelector(s).style.outline = ''), a.seletor);
  } catch {} // sem prova quando o elemento não está visível; o item continua na lista
}
// planta e prints desta página: viram a linha de base, ou se comparam com a do modelo
let planta = [];
if (slug) {
  await ferramenta('planta', async () => {
    planta = json(await rodar(node, ['planta.mjs', url, '--json'], INSPECAO));
    const sharp = createRequire(path.join(REPO, 'package.json'))('sharp');
    mkdirSync(path.join(trabalho, 'prints'), { recursive: true });
    for (const [largura, saida] of [[1280, 640], [375, 375]]) {
      const p = await abrir(largura);
      // imagens "lazy" só carregam quando passam pela tela
      for (let y = 0; y < 12000; y += 700) await p.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y);
      await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await p.waitForTimeout(1500); // o mapa nunca deixa a rede parada: espera fixa
      await sharp(await p.screenshot({ fullPage: true })).resize(saida).jpeg({ quality: 60 }).toFile(path.join(trabalho, 'prints', `${largura}.jpg`));
    }
  });
  writeFileSync(path.join(trabalho, 'planta.json'), JSON.stringify(planta, null, 1));
}
let comparacao = null;
if (base && planta.length) {
  const sobra = [...planta];
  const sairam = [];
  const encurtaram = [];
  for (const faixa of base.planta) {
    const i = sobra.findIndex((f) => f.marca === faixa.marca);
    if (i < 0) sairam.push(faixa.titulo);
    else {
      const [minha] = sobra.splice(i, 1);
      if (minha.altura < faixa.altura * 0.6) encurtaram.push(`${minha.titulo} (${faixa.altura} → ${minha.altura}px)`);
    }
  }
  comparacao = { modelo, gerada: base.gerada, sairam, encurtaram, entraram: sobra.map((f) => f.titulo) };
}
await navegador.close();
servidor.close();

const vistos = new Set(achados.map((a) => a.id));
const marcas = new Set(achados.map((a) => a.marca));
const resolvidos = Object.entries(decisoes.propostas).filter(([id, d]) => d.estado === 'aceita' && !vistos.has(id) && !marcas.has(d.marca)).map(([id, d]) => d.titulo ?? id);
writeFileSync(path.join(trabalho, 'achados.json'), JSON.stringify({ alvo, pagina, gerado: new Date().toISOString(), ferramentas, resolvidos, comparacao, achados }, null, 1));
const total = (g) => achados.filter((a) => a.grupo === g).length;
console.log(`${total('novo')} novos, ${total('recusado')} já recusados antes, ${total('ruido')} de ruído conhecido.`);
if (slug && modelo && !slug.startsWith('zz-base-')) {
  if (!base) console.log(`⚠️  O modelo ${modelo} não tem linha de base: node revisao/linha-de-base.mjs ${modelo}`);
  else {
    console.log(`${achados.filter((a) => a.doModelo).length} dos novos também aparecem no modelo ${modelo}.`);
    for (const [rotulo, lista] of [['Saíram', comparacao?.sairam], ['Encurtaram', comparacao?.encurtaram], ['Entraram', comparacao?.entraram]]) {
      if (lista?.length) console.log(`  ${rotulo}: ${lista.join('; ')}`);
    }
    if (comparacao?.sairam.length || comparacao?.encurtaram.length) console.log('  Seção saiu ou encurtou: rode o agente inspetor-layout e olhe as emendas.');
  }
}
