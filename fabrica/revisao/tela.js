const $ = s => document.querySelector(s), quadro = $('#site');
const MOTIVOS = ['foge da referência', 'prefiro como estava', 'não era defeito', 'ficou pior no celular'];
const GRUPOS = [['novo', 'Novos'], ['recusado', 'Já recusados antes'], ['ruido', 'Ruído conhecido']];
let passos = [], relatorio = { ferramentas: [], resolvidos: [] }, propostas = [], dec = { propostas: {}, comentarios: [] }, ligadas = new Map(), largura = 1280, comentando = false;
const doc = () => quadro.contentDocument;
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const salvar = () => fetch('/decisoes.json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dec) })
  .then(r => { if (!r.ok) throw 0; }).catch(() => alert('Não consegui salvar. O servidor de revisão está ligado?'));

function ver(p, depois) {
  if (depois === ligadas.has(p.id) || !p.ops.length || p.aplicada) return;
  if (depois) ligadas.set(p.id, window.ligar(doc(), p)); else { ligadas.get(p.id)(); ligadas.delete(p.id); }
}
function mostrar(p) {
  let a; try { a = doc().querySelector(p.seletor); } catch {} if (!a) return;
  a.scrollIntoView({ block: 'center' });
  a.style.outline = '3px solid #3b6df0'; setTimeout(() => a.style.outline = '', 1200);
}
// sugestão: erro confirmado e novo vem marcado; o resto, e todo conflito, fica por sua conta
const sugerido = p => p.grupo === 'novo' && p.confianca === 'confirmado' && !p.conflito && p.triagem?.veredito !== 'falso';
const estadoDe = p => dec.propostas[p.id]?.estado;

function cartao(p) {
  const estado = estadoDe(p), on = ligadas.has(p.id);
  const rival = p.conflito && propostas.filter(q => q.conflito === p.conflito);
  const previa = (texto, depois) => el('button', { textContent: texto, disabled: !p.ops.length || p.aplicada, className: on === depois && p.ops.length && !p.aplicada ? 'on' : '',
    onclick: () => { ver(p, depois); mostrar(p); desenhar(); } });
  return el('div', { className: `p ${estado || ''} ${p.conflito ? 'conflito' : ''}` },
    el('b', { textContent: (rival ? `Conflito ${'ABCD'[rival.indexOf(p)]}: ` : '') + p.titulo }),
    el('small', { textContent: `${p.gravidade} · ${p.confianca}${p.larguras.length ? ' · ' + p.larguras.join(', ') + 'px' : ''}` }),
    ...(p.nota ? [el('small', { className: 'nota', textContent: p.nota })] : []),
    ...(p.triagem ? [el('small', { className: 'nota', textContent: `Claude conferiu: ${{ real: 'é real', falso: 'falso alarme', 'nao-sei': 'não sei' }[p.triagem.veredito] ?? p.triagem.veredito}. ${p.triagem.motivo ?? ''}` })] : []),
    ...p.ferramentas.map(f => el('small', { textContent: `${f.nome}: ${f.diz}` })),
    ...(p.conserto ? [el('small', { textContent: 'Conserto: ' + p.conserto })] : []),
    ...(p.ops.length || p.aplicada ? [] : [el('small', { textContent: 'Sem prévia: o conserto é no código.' })]),
    ...(p.prova ? [el('img', { src: p.prova, loading: 'lazy', alt: 'trecho marcado' })] : []),
    el('div', {},
      el('button', { textContent: 'Mostrar', disabled: !p.seletor, onclick: () => mostrar(p) }),
      previa('Antes', false), previa('Depois', true),
      el('button', { textContent: 'Aceitar', className: estado === 'aceita' ? 'on' : '', onclick: () => decidir(p, 'aceita') }),
      ...(estado === 'descartada'
        ? [el('select', { onchange: e => { dec.propostas[p.id].motivo = e.target.value; salvar(); } },
            ...['motivo?', ...MOTIVOS].map(m => el('option', { textContent: m, selected: dec.propostas[p.id].motivo === m })))]
        : [el('button', { textContent: 'Recusar', onclick: () => decidir(p, 'descartada') })])));
}

const abertos = { novo: true, recusado: false, ruido: false };
function desenhar() {
  const n = s => propostas.filter(p => estadoDe(p) === s).length;
  const pendentes = propostas.filter(p => p.grupo === 'novo' && !estadoDe(p));
  const sugeridos = pendentes.filter(sugerido);
  const resumo = $('#resumo'); resumo.textContent = '';
  resumo.append(el('b', { textContent: `${propostas.length} itens: ${n('aceita')} aceitos, ${n('descartada')} recusados, ${pendentes.length} novos sem decisão` }));
  resumo.append(el('div', { textContent: 'Página revisada: ' + relatorio.pagina }));
  for (const s of passos) resumo.append(el('div', { className: s.feito ? '' : 'falhou', textContent: s.feito ? `✓ ${s.nome}` : `✗ NÃO FEITO: ${s.nome} (${s.falta})` }));
  for (const f of relatorio.ferramentas) {
    resumo.append(el('div', { className: f.ok ? '' : 'falhou', textContent: f.ok ? `${f.nome}: ${f.total}` : `${f.nome}: NÃO RODOU (${f.erro})` }));
  }
  const c0 = relatorio.comparacao;
  if (c0) {
    for (const [rotulo, itens] of [['saíram', c0.sairam], ['encurtaram', c0.encurtaram], ['entraram', c0.entraram]]) {
      if (itens.length) resumo.append(el('div', { textContent: `Comparado ao modelo ${c0.modelo}, ${rotulo}: ${itens.join('; ')}` }));
    }
  }
  if (relatorio.resolvidos.length) resumo.append(el('div', { textContent: 'Aceitos que sumiram: ' + relatorio.resolvidos.join('; ') }));
  if (sugeridos.length) resumo.append(el('button', { textContent: `Aceitar os ${sugeridos.length} erros confirmados`, onclick: () => sugeridos.forEach(p => decidir(p, 'aceita')) }));
  const lista = $('#lista'); lista.textContent = '';
  for (const [grupo, nome] of GRUPOS) {
    const itens = propostas.filter(p => p.grupo === grupo);
    const caixa = el('details', { open: abertos[grupo] }, el('summary', { textContent: `${nome} (${itens.length})` }), ...itens.map(cartao));
    caixa.addEventListener('toggle', () => (abertos[grupo] = caixa.open));
    lista.append(caixa);
  }
  const c = $('#comentarios'); c.textContent = '';
  dec.comentarios.forEach((m, i) => c.append(el('div', { className: 'p' }, el('b', { textContent: m.texto }),
    el('small', { textContent: `${m.largura}px: ${m.trecho}` }),
    el('button', { textContent: 'apagar', onclick: () => { dec.comentarios.splice(i, 1); salvar(); desenhar(); } }))));
}
function decidir(p, estado) {
  dec.propostas[p.id] = { estado, chave: p.chave, marca: p.marca, titulo: p.titulo };
  // num conflito só um lado pode valer
  if (estado === 'aceita' && p.conflito) {
    for (const q of propostas) if (q !== p && q.conflito === p.conflito && estadoDe(q) === 'aceita') { delete dec.propostas[q.id]; ver(q, false); }
  }
  ver(p, estado === 'aceita'); salvar(); desenhar();
}

function caminho(e) {
  const partes = [];
  while (e && e.tagName !== 'BODY') {
    let i = 1, s = e; while ((s = s.previousElementSibling)) if (s.tagName === e.tagName) i++;
    partes.unshift(`${e.tagName.toLowerCase()}:nth-of-type(${i})`); e = e.parentElement;
  }
  return 'body > ' + partes.join(' > ');
}
function aoClicar(ev) {
  ev.preventDefault();               // os links do modelo não navegam durante a revisão
  if (!comentando) { if (ev.target.closest('summary')) ev.target.closest('details').open ^= 1; return; }
  const alvo = ev.target, seletor = caminho(alvo), trecho = (alvo.innerText || alvo.tagName).trim().slice(0, 60);
  const txt = el('textarea', { placeholder: 'ex.: mais espaço aqui' });
  $('#form').replaceChildren(el('h2', {}, 'Comentar: ' + trecho), txt,
    el('button', { textContent: 'Salvar', onclick: () => {
      if (txt.value.trim()) { dec.comentarios.push({ seletor, trecho, largura, texto: txt.value.trim() }); salvar(); }
      $('#form').textContent = ''; desenhar();
    } }));
  txt.focus(); comentando = false; $('#comentar').classList.remove('on');
}
function ajustar() {
  const a = $('#area'), k = Math.min(1, a.clientWidth / largura);
  Object.assign(quadro.style, { width: largura + 'px', height: a.clientHeight / k + 'px', transform: `scale(${k})`,
    left: Math.max(0, (a.clientWidth - largura * k) / 2) + 'px' });
}
document.querySelectorAll('[data-w]').forEach(b => b.onclick = () => {
  largura = +b.dataset.w; document.querySelectorAll('[data-w]').forEach(x => x.classList.toggle('on', x === b)); ajustar();
});
$('#antes').onclick = () => { propostas.forEach(p => ver(p, false)); desenhar(); };
$('#depois').onclick = () => { propostas.forEach(p => ver(p, true)); desenhar(); };
$('#comentar').onclick = e => { comentando = !comentando; e.target.classList.toggle('on', comentando); };
addEventListener('resize', ajustar);

async function iniciar() {
  const r = await fetch('/decisoes.json'); if (r.ok) dec = await r.json();
  dec.comentarios ??= [];
  const a = await fetch('/achados.json');
  if (a.ok) {
    relatorio = await a.json(); propostas = relatorio.achados;
    // o veredito do Claude sobre cada achado: os reais vêm primeiro, nada some
    const t = await fetch('/triagem.json'); const triagem = t.ok ? await t.json() : {};
    const PESO = { real: 0, 'nao-sei': 1, falso: 3 };
    for (const p of propostas) p.triagem = triagem[p.id];
    propostas.sort((x, y) => (PESO[x.triagem?.veredito] ?? 2) - (PESO[y.triagem?.veredito] ?? 2));
    passos = await fetch('/passos.json').then(r => (r.ok ? r.json() : [])).catch(() => []);
    for (const p of propostas) if (p.decisao && !dec.propostas[p.id]) dec.propostas[p.id] = { ...p.decisao, chave: p.chave, marca: p.marca, titulo: p.titulo };
  }
  ligadas = new Map();
  doc().addEventListener('click', aoClicar, true);
  propostas.filter(p => estadoDe(p) === 'aceita').forEach(p => ver(p, true));
  ajustar(); desenhar(); extras();
  if (!a.ok) $('#resumo').textContent = 'Sem achados.json: rode ./fabricar.sh revisar.';
}
let iniciado = false;
const comecar = () => { if (!iniciado && doc().readyState === 'complete' && doc().querySelector('main, h1')) { iniciado = true; iniciar(); } };
quadro.addEventListener('load', comecar);
// repaginação: print do site antigo e as cores do modelo x adaptadas às do cliente
const VARIAVEIS = { marca: 'marca', marcaEscura: 'marca-escura', destaque: 'destaque', textoDestaque: 'texto-destaque', titulo: 'titulo' };
function pintar(cores) {
  const raiz = doc().documentElement;
  for (const [chave, nome] of Object.entries(VARIAVEIS)) raiz.style.setProperty(`--color-${nome}`, cores[chave]);
}
async function extras() {
  const barra = $('#extras'), antigo = $('#antigo');
  const print = '/conteudo/site-antigo.png';
  if ((await fetch(print, { method: 'HEAD' })).ok) {
    const botao = el('button', { textContent: 'Site antigo', onclick: () => {
      antigo.querySelector('img').src = print;
      antigo.hidden = !antigo.hidden; botao.classList.toggle('on', !antigo.hidden);
    } });
    barra.append(botao);
  }
  if ((await fetch('/base/1280.jpg', { method: 'HEAD' })).ok) {
    const botao = el('button', { textContent: 'Modelo', onclick: () => {
      const mostrando = !antigo.hidden && botao.classList.contains('on');
      barra.querySelectorAll('button').forEach(b => { if (/Site antigo|Modelo/.test(b.textContent)) b.classList.remove('on'); });
      antigo.querySelector('img').src = largura < 800 ? '/base/375.jpg' : '/base/1280.jpg';
      antigo.hidden = mostrando; botao.classList.toggle('on', !mostrando);
    } });
    barra.append(botao);
  }
  const r = await fetch('/paletas.json');
  if (!r.ok) return;
  const paletas = (await r.json()).filter(p => p.cores);
  const botoes = paletas.map(p => el('button', { textContent: `Cores: ${p.nome}`, onclick: () => {
    pintar(p.cores); dec.cores = p.nome; dec.paleta = p.cores; salvar(); marcar();
  } }));
  const marcar = () => botoes.forEach((b, i) => b.classList.toggle('on', dec.cores === paletas[i].nome));
  barra.append(...botoes);
  const escolhida = paletas.find(p => p.nome === dec.cores);
  if (escolhida) pintar(escolhida.cores);
  marcar();
}
// o que o Claude achou sobre a empresa e de onde veio
fetch('/ficha.md').then(r => (r.ok ? r.text() : '')).then(texto => {
  if (texto) $('#resumo').after(el('details', {}, el('summary', { textContent: 'Ficha: o que foi usado e de onde veio' }),
    el('pre', { textContent: texto, style: 'white-space:pre-wrap;font:12px/1.5 inherit' })));
});
// volta para a sessão do Claude que abriu a revisão (ou abre uma nova) para aplicar o aceito
fetch('/terminar').then(r => r.json()).then(({ pode, sessao }) => {
  const botao = $('#terminei');
  botao.hidden = !pode;
  botao.onclick = async () => {
    const aceitos = Object.values(dec.propostas).filter(p => p.estado === 'aceita').length;
    const onde = sessao ? 'O Claude reabre a conversa que fez este site, numa janela nova do Terminal.'
      : 'Não achei a conversa que fez este site: o Claude abre uma nova, sem lembrar dela.';
    if (!confirm(`Aplicar ${aceitos} aceito(s) e ${dec.comentarios.length} comentário(s)?\n\n${onde}\nSe a janela antiga ainda estiver aberta, feche-a DEPOIS desta abrir.`)) return;
    botao.disabled = true;
    await salvar();
    const r = await fetch('/terminar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    botao.disabled = r.ok;
    botao.textContent = r.ok ? 'Enviado ao Claude' : 'Falhou, tente de novo';
  };
});
fetch('/alvo.json').then(r => r.json()).then(alvo => (quadro.src = alvo.pagina));
