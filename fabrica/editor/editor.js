const CHAVE = `modelo:${SLUG}`;
const VARS = ['primaria', 'apoio', 'escura', 'fundo', 'areia'];
const vazio = () => ({ titulo: null, textos: {}, fotos: {}, paleta: null });
let escolhas = vazio();
try { escolhas = { ...escolhas, ...JSON.parse(localStorage.getItem(CHAVE) ?? '{}') }; } catch {}

const criar = (tag, props = {}, ...filhos) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
};
const originais = new Map([...document.querySelectorAll('[data-foto]')].map((i) => [i, i.getAttribute('src')]));
const tituloOriginal = document.title;
const botao = criar('button', { type: 'button', id: 'ed-abrir', textContent: '✎ Editar meu site' });
const painel = criar('div', { id: 'ed-painel', hidden: true });
painel.setAttribute('role', 'dialog');
painel.setAttribute('aria-label', 'Editar meu site');
const arquivo = criar('input', { type: 'file', accept: 'image/*', hidden: true });
document.body.append(botao, painel, arquivo);
let editando = false;
let fotoAtual = null;

const campoDe = (id) => (id === 'titulo' ? CAMPOS.titulo : CAMPOS.textos[id]);
const valorDe = (id) => (id === 'titulo' ? escolhas.titulo : escolhas.textos[id]) ?? campoDe(id).original;

function mostrar(id) {
  if (id === 'titulo') document.title = valorDe(id);
  else for (const e of document.querySelectorAll(`[data-editar="${id}"]`)) escrever(e, valorDe(id));
}
function mostrarTudo() {
  mostrar('titulo');
  Object.keys(CAMPOS.textos).forEach(mostrar);
  for (const [img, src] of originais) img.src = escolhas.fotos[img.dataset.foto] ?? src;
  const paleta = CAMPOS.paletas[escolhas.paleta];
  for (const v of VARS) {
    if (paleta) document.documentElement.style.setProperty(`--cor-${v}`, paleta[v]);
    else document.documentElement.style.removeProperty(`--cor-${v}`);
  }
}
function guardar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(escolhas)); return true; }
  catch { avisar('Este aparelho não conseguiu guardar tudo. Envie antes de fechar a página.'); return false; }
}

function avisar(texto) {
  const a = painel.querySelector('.ed-aviso');
  if (a) a.textContent = texto;
}
function cabecalho(titulo, voltar) {
  const fechar = criar('button', { type: 'button', textContent: voltar ? '‹ Voltar' : '× Fechar' });
  fechar.onclick = voltar ? inicio : () => ligar(false);
  return criar('div', { className: 'ed-topo' }, criar('b', { textContent: titulo }), fechar);
}

function inicio() {
  marcado(null);
  const cores = criar('div', { className: 'ed-cores' });
  CAMPOS.paletas.forEach((p, i) => {
    const b = criar('button', { type: 'button', title: p.nome });
    b.setAttribute('aria-label', `Cor ${p.nome}`);
    b.setAttribute('aria-pressed', String((escolhas.paleta ?? 0) === i));
    b.style.background = p.primaria;
    b.onclick = () => { escolhas.paleta = i || null; mostrarTudo(); guardar(); inicio(); };
    cores.append(b);
  });
  const aba = criar('button', { type: 'button', textContent: 'Nome na aba do navegador' });
  aba.onclick = () => editarTexto('titulo');
  const enviar = criar('button', { type: 'button', className: 'ed-principal', textContent: 'Enviar minhas mudanças' });
  enviar.onclick = () => enviarTudo(enviar);
  const original = criar('button', { type: 'button', textContent: 'Voltar tudo ao original' });
  original.onclick = () => {
    if (original.dataset.certeza) { escolhas = vazio(); mostrarTudo(); guardar(); return inicio(); }
    original.dataset.certeza = '1';
    original.textContent = 'Clique de novo para apagar suas mudanças';
  };
  painel.replaceChildren(
    cabecalho('Editar meu site'),
    criar('p', { textContent: 'Clique em um texto ou em uma foto da página para trocar.' }),
    ...(CAMPOS.paletas.length ? [criar('b', { textContent: 'Cor' }), cores] : []),
    aba, enviar, original,
    criar('p', { className: 'ed-aviso', role: 'status' }),
    criar('small', { textContent: 'Ao enviar, os textos e as fotos vão para prepararmos o seu site.' }),
  );
}

function marcado(el) {
  document.querySelectorAll('.ed-atual').forEach((e) => e.classList.remove('ed-atual'));
  el?.classList.add('ed-atual');
}

function editarTexto(id) {
  const campo = campoDe(id);
  const area = criar('textarea', { value: valorDe(id), maxLength: campo.max, rows: 4 });
  area.setAttribute('aria-label', 'Texto');
  const contador = criar('small');
  const erro = criar('p', { className: 'ed-aviso', role: 'status' });
  const atualizar = () => {
    contador.textContent = `${area.value.length} de ${campo.max} caracteres`;
    erro.textContent = problema(area.value, campo);
    if (erro.textContent) return;
    if (id === 'titulo') escolhas.titulo = area.value === campo.original ? null : area.value;
    else if (area.value === campo.original) delete escolhas.textos[id];
    else escolhas.textos[id] = area.value;
    mostrar(id);
    guardar();
  };
  area.oninput = atualizar;
  const desfazer = criar('button', { type: 'button', textContent: 'Voltar ao texto original' });
  desfazer.onclick = () => { area.value = campo.original; atualizar(); };
  painel.replaceChildren(
    cabecalho('Texto', true), area, contador,
    ...(campo.original.includes('*') ? [criar('small', { textContent: 'O trecho entre *asteriscos* fica destacado.' })] : []),
    erro, desfazer,
  );
  atualizar();
  area.focus({ preventScroll: true });
}

function editarFoto(img) {
  fotoAtual = img.dataset.foto;
  const trocar = criar('button', { type: 'button', className: 'ed-principal', textContent: 'Escolher outra foto' });
  trocar.onclick = () => arquivo.click();
  const desfazer = criar('button', { type: 'button', textContent: 'Voltar à foto original' });
  desfazer.onclick = () => { delete escolhas.fotos[img.dataset.foto]; mostrarTudo(); guardar(); };
  painel.replaceChildren(
    cabecalho('Foto', true), trocar, desfazer,
    criar('p', { className: 'ed-aviso', role: 'status' }),
    criar('small', { textContent: 'Use só fotos suas ou que você tem permissão de usar.' }),
  );
}

// corta na proporção da foto original e reduz no próprio aparelho
async function preparar(file, id) {
  const base = new Image();
  base.src = [...originais].find(([img]) => img.dataset.foto === id)[1];
  await base.decode();
  const imagem = await createImageBitmap(file);
  const tela = criar('canvas');
  tela.width = Math.min(1100, imagem.width);
  tela.height = Math.round(tela.width * base.naturalHeight / base.naturalWidth);
  const escala = Math.max(tela.width / imagem.width, tela.height / imagem.height);
  const [w, h] = [imagem.width * escala, imagem.height * escala];
  // sobra de altura: corta mais embaixo, para não cortar a cabeça
  tela.getContext('2d').drawImage(imagem, (tela.width - w) / 2, (tela.height - h) / 4, w, h);
  return tela.toDataURL('image/jpeg', 0.82);
}
arquivo.onchange = async () => {
  const file = arquivo.files?.[0];
  arquivo.value = '';
  if (!file) return;
  try {
    escolhas.fotos[fotoAtual] = await preparar(file, fotoAtual);
    mostrarTudo();
    avisar('Foto trocada.');
    guardar();
  } catch {
    avisar('Não consegui abrir essa imagem. Tente uma foto JPG ou PNG.');
  }
};

async function enviarTudo(b) {
  b.disabled = true;
  avisar('Enviando...');
  try {
    const r = await fetch(`/_envio/${SLUG}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(escolhas), signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw new Error();
    avisar('Pronto, suas mudanças foram enviadas.');
  } catch {
    avisar('Não foi possível enviar agora. Suas mudanças continuam neste aparelho.');
  }
  b.disabled = false;
}

function ligar(sim) {
  editando = sim;
  document.documentElement.classList.toggle('ed-editando', sim);
  painel.hidden = !sim;
  botao.hidden = sim;
  if (sim) inicio(); else marcado(null);
}
botao.onclick = () => ligar(true);
// no modo de edição, clicar na página não navega nem abre nada: só seleciona
addEventListener('click', (e) => {
  if (!editando || painel.contains(e.target) || e.target === arquivo || !e.target.isConnected) return;
  e.preventDefault();
  e.stopPropagation();
  const texto = e.target.closest('[data-editar]');
  const foto = e.target.closest('[data-foto]');
  const resumo = e.target.closest('summary');
  if (resumo) resumo.parentElement.open = true;
  if (!texto && !foto) return;
  marcado(texto ?? foto);
  if (texto) editarTexto(texto.dataset.editar); else editarFoto(foto);
}, true);

mostrarTudo();
