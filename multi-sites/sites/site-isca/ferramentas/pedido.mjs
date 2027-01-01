// "Pedir ao Claude" (painel → Abrir studio): roda o Claude Code sem terminal, preso às pastas de uma isca.
// Cada pedido guarda uma cópia antes (desfazer), passa pelo `verificar` e devolve o antes e depois.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { RAIZ, SITE, lerJson, pastaDados, pastaPublica } from './conteudo.mjs';
import { arquivos, criarProprio, igualAoModelo, pastaProprio, pastaTemplate } from './proprio.mjs';
import { arquivoStudio, gerar } from './studio.mjs';
import { conferirCodigo } from './codigo.mjs';

const GUARDA = fileURLToPath(new URL('./guarda.mjs', import.meta.url));
const LIMITE_TOKENS = 100_000; // conversa maior que isto: o próximo pedido abre outra
const GUARDADOS = 5; // quantos pedidos dá para desfazer
const AVISO = 'Prévia de demonstração';
export const PASTA_DESFAZER = path.join(SITE, 'desfazer');

const ler = (arquivo) => (fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf-8') : '');
const relativo = (caminho) => path.relative(RAIZ, caminho);
const arquivoConversa = (slug) => path.join(pastaDados(slug), 'conversa.json');
const lerConversa = (slug) =>
  fs.existsSync(arquivoConversa(slug)) ? lerJson(arquivoConversa(slug)) : { pedidos: [] };
const gravarConversa = (slug, conversa) =>
  fs.writeFileSync(arquivoConversa(slug), JSON.stringify(conversa, null, 2) + '\n');

// o que o painel mostra
export function conversaParaPainel(slug) {
  const c = lerConversa(slug);
  return {
    pedidos: c.pedidos
      .slice(-20)
      .map(({ quando, texto, alvo, resposta, erro, desfeito, mudou }) => ({
        quando,
        texto,
        alvo,
        resposta,
        erro,
        desfeito,
        mudou,
      })),
    tokens: c.tokens ?? 0,
    limite: LIMITE_TOKENS,
    proprio: fs.existsSync(pastaProprio(slug)),
    proposta: Boolean(c.proposta),
    noMac: abertaNoMac(slug),
    versao: versaoDe(slug),
  };
}

// muda quando o que aparece na página muda: o studio aberto recarrega sozinho
export function versaoDe(slug) {
  const soma = crypto.createHash('sha256');
  soma.update(ler(path.join(pastaDados(slug), 'dados.json'))).update(ler(arquivoStudio(slug)));
  for (const arquivo of arquivos(pastaProprio(slug)))
    soma.update(arquivo).update(fs.readFileSync(path.join(pastaProprio(slug), arquivo)));
  for (const arquivo of arquivos(pastaPublica(slug)))
    soma.update(`${arquivo} ${fs.statSync(path.join(pastaPublica(slug), arquivo)).mtimeMs}`);
  return soma.digest('hex');
}

// a conversa aberta no Terminal trava os pedidos do painel: os dois mexeriam nos mesmos arquivos
const arquivoNoMac = (slug) => path.join(pastaDados(slug), 'no-mac.json');
export function abertaNoMac(slug) {
  try {
    process.kill(lerJson(arquivoNoMac(slug)).pid, 0);
    return true;
  } catch {
    return false;
  }
}
export const recusarSeNoMac = (slug) => {
  if (abertaNoMac(slug))
    throw new Error('a conversa está aberta no Terminal do Mac: saia de lá (/exit) antes');
};

// ---- cópias para desfazer ----

const pastasDaIsca = (slug) => [pastaDados(slug), pastaPublica(slug), pastaProprio(slug)];
// a conversa e o registro de publicação e venda não voltam no desfazer
const FORA = ['conversa.json', 'meta.json', 'promocao.json', 'no-mac.json'];
const conteudoDe = (pasta) =>
  arquivos(pasta).filter((a) => !FORA.includes(a) && !a.startsWith(`comparar${path.sep}`));

function assinatura(pastas) {
  const soma = crypto.createHash('sha256');
  for (const pasta of pastas)
    for (const arquivo of conteudoDe(pasta))
      soma
        .update(`${relativo(pasta)}/${arquivo}\0`)
        .update(fs.readFileSync(path.join(pasta, arquivo)));
  return soma.digest('hex');
}

function copiar(de, para) {
  for (const arquivo of conteudoDe(de)) {
    fs.mkdirSync(path.dirname(path.join(para, arquivo)), { recursive: true });
    fs.copyFileSync(path.join(de, arquivo), path.join(para, arquivo));
  }
}

function guardar(slug, pastas) {
  const base = path.join(PASTA_DESFAZER, slug);
  const id = String(Date.now());
  pastas.forEach((pasta, i) => copiar(pasta, path.join(base, id, String(i))));
  fs.mkdirSync(path.join(base, id), { recursive: true });
  fs.writeFileSync(path.join(base, id, 'pastas.json'), JSON.stringify(pastas.map(relativo)));
  for (const velho of fs.readdirSync(base).sort().slice(0, -GUARDADOS))
    fs.rmSync(path.join(base, velho), { recursive: true, force: true });
  return id;
}

function restaurar(slug, id) {
  const origem = path.join(PASTA_DESFAZER, slug, id);
  lerJson(path.join(origem, 'pastas.json')).forEach((nome, i) => {
    const pasta = path.join(RAIZ, nome);
    for (const arquivo of conteudoDe(pasta)) fs.rmSync(path.join(pasta, arquivo));
    copiar(path.join(origem, String(i)), pasta);
    // cópia própria que não existia antes some inteira
    if (pasta === pastaProprio(slug) && !conteudoDe(pasta).length)
      fs.rmSync(pasta, { recursive: true, force: true });
  });
}

// ---- Claude ----

function executavel() {
  const local = path.join(os.homedir(), '.local/bin/claude');
  return process.env.CLAUDE_BIN || (fs.existsSync(local) ? local : 'claude');
}

// o que vale nos dois modos (pelo painel e no Terminal): as travas e o ambiente
function preso(guarda) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'isca-claude-'));
  const ajustes = path.join(pasta, 'settings.json');
  const comando = `"${process.execPath}" "${GUARDA}"`;
  fs.writeFileSync(
    ajustes,
    JSON.stringify({
      hooks: { PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: comando }] }] },
    })
  );
  // usa a mesma conta do Claude no Terminal, sem herdar a sessão de quem chamou
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) => !/^(CLAUDECODE|CLAUDE_CODE_|ANTHROPIC_API_KEY)/.test(k)
    )
  );
  env.ISCA_GUARDA = JSON.stringify(guarda);
  delete env.ISCA_PEDIDO;
  const args = [
    '--tools',
    guarda.modo === 'propor' ? 'Read,Grep,Glob' : 'Read,Edit,Write,Grep,Glob',
    '--permission-mode',
    'acceptEdits',
    '--strict-mcp-config',
    '--setting-sources',
    'project',
    '--settings',
    ajustes,
  ];
  return { env, args, limpar: () => fs.rmSync(pasta, { recursive: true, force: true }) };
}

function claude({ prompt, sessao, nova, guarda, modelo, effort }) {
  const trava = preso(guarda);
  const args = [
    '-p',
    nova ? '--session-id' : '--resume',
    sessao,
    '--model',
    modelo,
    '--effort',
    effort,
    '--output-format',
    'json',
    ...trava.args,
  ];
  try {
    const r = spawnSync(executavel(), args, {
      cwd: RAIZ,
      env: trava.env,
      input: prompt,
      encoding: 'utf-8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: 15 * 60_000,
    });
    if (r.error) throw new Error(`o Claude não rodou: ${r.error.message}`);
    let saida;
    try {
      saida = JSON.parse(r.stdout);
    } catch {
      throw new Error(`o Claude falhou: ${(r.stderr || r.stdout).trim().slice(-800)}`);
    }
    if (saida.is_error) throw new Error(`o Claude falhou: ${saida.result ?? saida.subtype}`);
    return {
      resposta: String(saida.result ?? '').trim(),
      tokens: somaDeTokens(saida.usage?.iterations?.at(-1) ?? saida.usage),
    };
  } finally {
    trava.limpar();
  }
}

const somaDeTokens = (u = {}) =>
  (u.input_tokens ?? 0) +
  (u.cache_read_input_tokens ?? 0) +
  (u.cache_creation_input_tokens ?? 0) +
  (u.output_tokens ?? 0);

// onde o Claude Code guarda a conversa feita nesta pasta
const arquivoDaSessao = (id) =>
  path.join(os.homedir(), '.claude/projects', RAIZ.replace(/[^a-zA-Z0-9]/g, '-'), `${id}.jsonl`);

function tokensDaSessao(id) {
  for (const linha of ler(arquivoDaSessao(id)).trimEnd().split('\n').reverse()) {
    try {
      const uso = JSON.parse(linha).message?.usage;
      if (uso) return somaDeTokens(uso);
    } catch {
      /* linha cortada */
    }
  }
  return 0;
}

const historico = (pedidos) =>
  pedidos
    .slice(-10)
    .map(
      (p) =>
        `- "${p.texto.slice(0, 200)}" → ${p.desfeito ? '(desfeito) ' : ''}${(p.resposta || p.erro || '').slice(0, 300)}`
    )
    .join('\n');

// retoma a conversa; sem ela (cheia, pedida nova ou apagada pelo Claude Code), abre outra com o resumo
function conversar(conversa, { prompt, abertura, guarda, modelo, effort, novaConversa }) {
  const comResumo = () => {
    const anteriores = historico(conversa.pedidos);
    return [abertura, anteriores && `Pedidos anteriores desta isca:\n${anteriores}`, prompt]
      .filter(Boolean)
      .join('\n\n');
  };
  const retoma = conversa.sessao && !novaConversa && (conversa.tokens ?? 0) < LIMITE_TOKENS;
  if (retoma) {
    try {
      return claude({ prompt, sessao: conversa.sessao, nova: false, guarda, modelo, effort });
    } catch (erro) {
      if (!/No conversation found/i.test(erro.message)) throw erro;
    }
  }
  const sessao = crypto.randomUUID();
  const r = claude({ prompt: comResumo(), sessao, nova: true, guarda, modelo, effort });
  conversa.sessao = sessao;
  return r;
}

// ---- conferências ----

const isca = (...args) => {
  const r = spawnSync(process.execPath, ['isca.mjs', ...args], {
    cwd: RAIZ,
    encoding: 'utf-8',
    timeout: 10 * 60_000,
  });
  return {
    ok: r.status === 0,
    saida: `${r.stdout}${r.stderr}`.replace(/\u001b\[[0-9;]*m/g, '').slice(-3000),
  };
};

const pastaPrints = (slug) => path.join(RAIZ, 'dist/site-isca-verificacao', slug);

async function prints(slug) {
  const um = async (largura, para) => {
    const arquivo = path.join(pastaPrints(slug), `home-${largura}.png`);
    if (!fs.existsSync(arquivo)) return '';
    const bytes = await sharp(arquivo).resize({ width: para }).jpeg({ quality: 60 }).toBuffer();
    return bytes.toString('base64');
  };
  return { computador: await um(1280, 640), celular: await um(360, 360) };
}

async function verificar(slug) {
  fs.rmSync(pastaPrints(slug), { recursive: true, force: true });
  const r = isca('verificar', slug);
  if (r.ok) {
    const home = ler(path.join(RAIZ, 'dist/site-isca', slug, 'index.html'));
    if (!home.includes(AVISO) || !/<meta name="robots" content="noindex/.test(home))
      return { ok: false, saida: `a página inicial perdeu o aviso "${AVISO}" ou o "noindex"` };
  }
  return r;
}

// ajuste manual do studio: o Claude compara as duas páginas e leva as diferenças para o código
async function prepararComparacao(slug) {
  const pasta = path.join(pastaDados(slug), 'comparar');
  const enxuto = (html) =>
    [
      ...[...html.matchAll(/<style data-studio[^>]*>[\s\S]*?<\/style>/g)].map((m) => m[0]),
      (html.match(/<body[\s\S]*<\/body>/)?.[0] ?? html)
        .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '')
        .replace(/data:[^"')\s]{200,}/g, 'data:…'),
    ]
      .join('\n')
      .replace(/></g, '>\n<');
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, 'gerada.html'), enxuto(await gerar(slug)));
  fs.writeFileSync(
    path.join(pasta, 'ajustada.html'),
    enxuto(fs.readFileSync(arquivoStudio(slug), 'utf-8'))
  );
  return relativo(pasta);
}

// ---- pedidos ----

function regras(slug, template) {
  const site = relativo(SITE);
  return `Você ajusta UMA isca (prévia de site), "${slug}", feita com o modelo "${template}". Os pedidos chegam do editor do dono.
Grave só em:
- textos e fotos: ${site}/empresas/${slug}/dados.json
- qualquer mudança visual ou de bloco: ${site}/proprios/${slug}/ (cópia do modelo só desta isca: blocos/, paginas/ e o CSS)
Os modelos (${site}/templates/) e comum/ são só para consulta. Em Grep e Glob informe sempre o path.
Regras: mudança pequena e contida no que foi pedido. Mantenha o aviso "Prévia de demonstração", o noindex, o blog e o editor. Não invente fato da empresa (endereço, horário, nota, registro); fato informado no pedido vai também em empresas/${slug}/fontes.md como "- campo: informado pelo dono". Não atualize CLAUDE.md nem documentos, e não fale de git, commit ou publicação (quem publica é o dono, pelo painel). Você não roda comandos: a verificação é automática. Se o pedido estiver ambíguo, pergunte e não altere nada.
Responda em até 5 linhas, em português simples, sem nomes de arquivo, dizendo o que mudou.`;
}

const descreverAlvo = (ref) =>
  ref
    ? `O dono está com este elemento da página inicial selecionado (procure pelo texto ou pelas classes; é o HTML gerado, não o código-fonte):
- seção: ${ref.secao}
- elemento: <${ref.tag}${ref.classes ? ` class="${ref.classes}"` : ''}>
- texto: ${ref.texto || '(sem texto)'}
- trecho: ${ref.html}`
    : 'Nenhum elemento selecionado: o pedido vale para o site.';

async function pedirMudanca(slug, conversa, pedido, registro) {
  const { template } = lerJson(path.join(pastaDados(slug), 'dados.json'));
  const pastas = pastasDaIsca(slug);
  const copia = guardar(slug, pastas);
  const comparar = path.join(pastaDados(slug), 'comparar');
  try {
    await verificar(slug);
    const antes = await prints(slug);
    criarProprio(slug);
    let prompt = `${descreverAlvo(pedido.ref)}\n\nPedido: ${pedido.texto}`;
    if (conversa.pedidos.at(-1)?.desfeito) prompt = `O dono desfez o pedido anterior.\n\n${prompt}`;
    const ajustada = fs.existsSync(arquivoStudio(slug));
    if (ajustada) {
      const onde = await prepararComparacao(slug);
      prompt += `\n\nA página inicial tem ajustes feitos à mão que vão deixar de valer. Compare ${onde}/gerada.html com ${onde}/ajustada.html (inclusive o <style data-studio>) e leve as diferenças para dados.json ou para a cópia do modelo, junto com o pedido.`;
    }
    const estado = () => assinatura(pastas);
    const inicial = estado();
    const opcoes = {
      abertura: regras(slug, template),
      guarda: { slug, template, modo: 'isca' },
      modelo: pedido.modelo,
      effort: pedido.effort,
    };
    let r = conversar(conversa, { ...opcoes, prompt, novaConversa: pedido.novaConversa });
    registro.resposta = r.resposta;
    conversa.tokens = r.tokens;
    if (estado() === inicial) {
      restaurar(slug, copia);
      fs.rmSync(path.join(PASTA_DESFAZER, slug, copia), { recursive: true, force: true });
      return null; // só respondeu ou perguntou
    }
    conferirCodigo(pastaProprio(slug), pastaTemplate(template));
    if (ajustada) fs.rmSync(arquivoStudio(slug));
    let conferencia = await verificar(slug);
    if (!conferencia.ok) {
      r = conversar(conversa, {
        ...opcoes,
        prompt: `A verificação reprovou. Corrija sem mudar o que foi pedido:\n${conferencia.saida}`,
      });
      // a primeira resposta é a que fala do pedido
      registro.resposta += `\nDepois da verificação: ${r.resposta}`;
      conversa.tokens = r.tokens;
      conferirCodigo(pastaProprio(slug), pastaTemplate(template));
      conferencia = await verificar(slug);
      if (!conferencia.ok)
        throw new Error(
          `a mudança não passou na verificação e foi desfeita:\n${conferencia.saida}`
        );
    }
    if (igualAoModelo(slug)) fs.rmSync(pastaProprio(slug), { recursive: true, force: true });
    fs.rmSync(comparar, { recursive: true, force: true });
    Object.assign(registro, {
      mudou: true,
      copia,
      depois: assinatura(pastas),
      pastas: pastas.map(relativo),
    });
    return { antes, depois: await prints(slug) };
  } catch (erro) {
    restaurar(slug, copia);
    fs.rmSync(path.join(PASTA_DESFAZER, slug, copia), { recursive: true, force: true });
    throw erro;
  } finally {
    fs.rmSync(comparar, { recursive: true, force: true });
  }
}

// Levar para o modelo: primeiro só a proposta; depois do aceite, aplica e testa o modelo inteiro.
function proporModelo(slug, conversa, pedido, registro) {
  if (!fs.existsSync(pastaProprio(slug)))
    throw new Error('esta isca não tem cópia própria: não há o que levar');
  const { template } = lerJson(path.join(pastaDados(slug), 'dados.json'));
  const sessao = crypto.randomUUID();
  const r = claude({
    sessao,
    nova: true,
    guarda: { slug, template, modo: 'propor' },
    modelo: pedido.modelo,
    effort: pedido.effort,
    prompt: `Compare a cópia própria ${relativo(pastaProprio(slug))}/ com o modelo ${relativo(pastaTemplate(template))}/ (blocos, paginas e CSS). O modelo é usado por várias empresas. Liste, em português simples e sem alterar nada, o que vale levar para o modelo (conserto de defeito, melhoria geral) e o que deve ficar só nesta isca (gosto ou dado deste cliente).${pedido.texto ? ` O dono pediu: ${pedido.texto}` : ''} Em Grep e Glob informe sempre o path. Até 10 linhas.`,
  });
  registro.resposta = r.resposta;
  conversa.proposta = { sessao, template };
}

function aplicarModelo(slug, conversa, pedido, registro) {
  if (!conversa.proposta) throw new Error('peça a proposta primeiro');
  const { sessao, template } = conversa.proposta;
  const pastas = [pastaTemplate(template)];
  const copia = guardar(slug, pastas);
  const inicial = assinatura(pastas);
  try {
    const r = claude({
      sessao,
      nova: false,
      guarda: { slug, template, modo: 'modelo' },
      modelo: pedido.modelo,
      effort: pedido.effort,
      prompt: `Aceito. Aplique em ${relativo(pastaTemplate(template))}/ somente o que você listou para levar ao modelo.${pedido.texto ? ` Observação: ${pedido.texto}` : ''} Não mude limites nem textos de exemplo, e não fale de git nem de commit. Responda em até 5 linhas, em português simples.`,
    });
    registro.resposta = r.resposta;
    if (assinatura(pastas) === inicial) return;
    // o modelo vale para todas as empresas: passa pelo mesmo filtro antes de qualquer build
    conferirCodigo(pastaTemplate(template), path.join(PASTA_DESFAZER, slug, copia, '0'));
    const teste = isca('testar-template', template);
    if (!teste.ok)
      throw new Error(`o modelo reprovou no teste e voltou ao que era:\n${teste.saida}`);
    delete conversa.proposta;
    Object.assign(registro, {
      mudou: true,
      copia,
      depois: assinatura(pastas),
      pastas: pastas.map(relativo),
    });
  } catch (erro) {
    restaurar(slug, copia);
    throw erro;
  }
}

export async function pedir(slug, pedido) {
  recusarSeNoMac(slug);
  const texto = String(pedido.texto ?? '').trim();
  const opcoes = {
    ...pedido,
    texto,
    modelo: /^(sonnet|opus|fable)$/.test(pedido.modelo) ? pedido.modelo : 'sonnet',
    effort: /^(low|medium|high|xhigh|max)$/.test(pedido.effort) ? pedido.effort : 'low',
  };
  const tipo = ['propor', 'aplicar'].includes(pedido.tipo) ? pedido.tipo : 'mudar';
  if (tipo === 'mudar' && !texto) throw new Error('escreva o pedido');
  const conversa = lerConversa(slug);
  const registro = {
    quando: new Date().toISOString(),
    texto:
      texto || (tipo === 'propor' ? 'O que dá para levar para o modelo?' : 'Levar para o modelo'),
    alvo: pedido.ref?.rotulo,
  };
  try {
    if (tipo === 'mudar') return await pedirMudanca(slug, conversa, opcoes, registro);
    if (tipo === 'propor') proporModelo(slug, conversa, opcoes, registro);
    else aplicarModelo(slug, conversa, opcoes, registro);
    return null;
  } catch (erro) {
    registro.erro = erro.message;
    throw erro;
  } finally {
    conversa.pedidos = [...conversa.pedidos, registro].slice(-30);
    gravarConversa(slug, conversa);
  }
}

export function desfazer(slug) {
  recusarSeNoMac(slug);
  const conversa = lerConversa(slug);
  const pedido = conversa.pedidos.findLast((p) => p.mudou && !p.desfeito);
  if (!pedido || !fs.existsSync(path.join(PASTA_DESFAZER, slug, pedido.copia)))
    throw new Error('não há pedido para desfazer');
  if (assinatura(pedido.pastas.map((p) => path.join(RAIZ, p))) !== pedido.depois)
    throw new Error(
      'a isca mudou depois desse pedido (textos, imagens ou studio): desfazer apagaria essa mudança'
    );
  restaurar(slug, pedido.copia);
  pedido.desfeito = true;
  gravarConversa(slug, conversa);
}

// "Continuar no Mac": a mesma conversa, agora no Terminal, com as mesmas travas. Ao sair, confere e anota.
export async function continuar(slug) {
  recusarSeNoMac(slug);
  const conversa = lerConversa(slug);
  const { template } = lerJson(path.join(pastaDados(slug), 'dados.json'));
  const pastas = pastasDaIsca(slug);
  const copia = guardar(slug, pastas);
  const comparar = path.join(pastaDados(slug), 'comparar');
  fs.writeFileSync(arquivoNoMac(slug), JSON.stringify({ pid: process.pid }));
  // fechar a janela não pode impedir a conferência do fim
  for (const sinal of ['SIGHUP', 'SIGINT', 'SIGTERM']) process.on(sinal, () => {});
  process.stdout.on('error', () => {});
  const registro = { quando: new Date().toISOString(), texto: 'Continuado no Terminal do Mac' };
  try {
    criarProprio(slug);
    const inicial = assinatura(pastas);
    const retoma = Boolean(conversa.sessao && fs.existsSync(arquivoDaSessao(conversa.sessao)));
    const sessao = retoma ? conversa.sessao : crypto.randomUUID();
    let instrucoes = `${regras(slug, template)}\nAgora o dono está conversando direto no Terminal.`;
    if (!retoma && conversa.pedidos.length)
      instrucoes += `\nPedidos anteriores desta isca:\n${historico(conversa.pedidos)}`;
    const ajustada = fs.existsSync(arquivoStudio(slug));
    if (ajustada) {
      const onde = await prepararComparacao(slug);
      instrucoes += `\nA página inicial tem ajustes feitos à mão que vão deixar de valer. Antes da primeira alteração, compare ${onde}/gerada.html com ${onde}/ajustada.html e leve as diferenças para o código.`;
      console.log('Esta isca tem ajuste à mão: o studio só mostra as mudanças quando você sair daqui.');
    }
    console.log(`Conversa da isca "${slug}". Para voltar ao painel, digite /exit.\n`);
    const trava = preso({ slug, template, modo: 'isca' });
    const r = spawnSync(
      executavel(),
      [
        retoma ? '--resume' : '--session-id',
        sessao,
        ...trava.args,
        '--append-system-prompt',
        instrucoes,
      ],
      { cwd: RAIZ, env: trava.env, stdio: 'inherit' }
    );
    trava.limpar();
    fs.rmSync(comparar, { recursive: true, force: true });
    if (r.error) throw new Error(`o Claude não abriu: ${r.error.message}`);
    if (fs.existsSync(arquivoDaSessao(sessao))) {
      conversa.sessao = sessao;
      conversa.tokens = tokensDaSessao(sessao);
    }
    const semMudanca = assinatura(pastas) === inicial;
    if (semMudanca) {
      restaurar(slug, copia);
      fs.rmSync(path.join(PASTA_DESFAZER, slug, copia), { recursive: true, force: true });
      return;
    }
    console.log('Conferindo o site…');
    try {
      conferirCodigo(pastaProprio(slug), pastaTemplate(template));
    } catch (erro) {
      restaurar(slug, copia);
      throw new Error(`as mudanças do Terminal foram desfeitas: ${erro.message}`);
    }
    if (ajustada) fs.rmSync(arquivoStudio(slug), { force: true });
    const conferencia = await verificar(slug);
    if (igualAoModelo(slug)) fs.rmSync(pastaProprio(slug), { recursive: true, force: true });
    registro.resposta = conferencia.ok
      ? 'Mudanças feitas no Terminal, conferidas.'
      : `Mudanças feitas no Terminal. O site NÃO passa na verificação: desfaça ou corrija.\n${conferencia.saida.slice(-600)}`;
    Object.assign(registro, {
      mudou: true,
      copia,
      depois: assinatura(pastas),
      pastas: pastas.map(relativo),
    });
    console.log(registro.resposta);
  } catch (erro) {
    registro.erro = erro.message;
    throw erro;
  } finally {
    fs.rmSync(comparar, { recursive: true, force: true });
    fs.rmSync(arquivoNoMac(slug), { force: true });
    if (registro.resposta || registro.erro) {
      conversa.pedidos = [...conversa.pedidos, registro].slice(-30);
    }
    gravarConversa(slug, conversa);
  }
}
