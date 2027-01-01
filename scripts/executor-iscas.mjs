#!/usr/bin/env node
// Atende os pedidos de sites-isca feitos no painel. Hoje roda no Mac; fala com o painel só por HTTP,
// então pode rodar na VPS no futuro (site-isca/executor.md).
//   node scripts/executor-iscas.mjs            fica rodando
//   node scripts/executor-iscas.mjs --uma-vez  uma passada (teste)
//   node scripts/executor-iscas.mjs --plist    imprime o arquivo do launchd
// No .env: PAINEL_URL e ISCA_EXECUTOR_KEY (a mesma do .env do Django).
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PASTA as ESTADO, arquivoDosHooks, gravar } from './estado-claude.mjs';
import { conversaParaPainel } from '../multi-sites/sites/site-isca/ferramentas/pedido.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const EMPRESAS = path.join(RAIZ, 'multi-sites/sites/site-isca/empresas');
const INTERVALO = 15_000;
const SLUG = /^[a-z0-9][a-z0-9-]{1,40}$/;
const DOMINIO = /^([a-z0-9-]+\.)+[a-z]{2,}$/;
const SITE_ID = /^[a-z][a-z0-9-]{1,40}$/;
const EMAIL = /^[^\s@-][^\s@]*@[^\s@]+\.[^\s@]+$/;
const CAMPO = /^(hero|sobre|logo|profissional|servico-[1-9]\d?)$/;

// argumentos do `isca.mjs promover`, conferidos de novo aqui (cada um vai como argumento, sem shell)
function daVenda({ dominio, email, site_id: siteId }) {
    if (!DOMINIO.test(dominio ?? '') || (email && !EMAIL.test(email)) || (siteId && !SITE_ID.test(siteId)))
        throw new Error('dados da venda inválidos');
    return ['--dominio', dominio, ...(email ? ['--email', email] : []), ...(siteId ? ['--site-id', siteId] : [])];
}

const TEMPLATES = path.join(RAIZ, 'multi-sites/sites/site-isca/templates');
const REVISOES = path.join(RAIZ, 'fabrica/revisoes');

// modelos para escolher no painel (templates com schema), com a miniatura de fabrica/revisao/miniaturas.mjs
function catalogo() {
    let fichas = {};
    try {
        fichas = JSON.parse(ler(path.join(TEMPLATES, 'catalogo.json')) || '{}');
    } catch {
        /* catalogo.json quebrado: segue só com os nomes */
    }
    return fs
        .readdirSync(TEMPLATES)
        .filter((nome) => SLUG.test(nome) && fs.existsSync(path.join(TEMPLATES, nome, 'schema.mjs')))
        .sort()
        .map((nome) => {
            const miniatura = path.join(TEMPLATES, nome, 'miniatura.jpg');
            return {
                nome,
                // o painel só mostra a chave de paralaxe nos modelos marcados
                paralaxe: fs.readdirSync(path.join(TEMPLATES, nome, 'blocos')).some((b) => ler(path.join(TEMPLATES, nome, 'blocos', b)).includes('data-paralaxe=')),
                descricao: String(fichas[nome]?.descricao ?? ''),
                promovivel: fichas[nome]?.promovivel !== false,
                miniatura: fs.existsSync(miniatura) ? fs.readFileSync(miniatura).toString('base64') : '',
            };
        });
}

// quantos achados novos esperam decisão; null quando não há revisão aberta
function revisaoPendente(slug, publicada) {
    try {
        const { gerado, achados } = JSON.parse(ler(path.join(REVISOES, slug, 'achados.json')));
        if (publicada && publicada > gerado) return null; // publicada depois da revisão: já passou
        const decisoes = JSON.parse(ler(path.join(REVISOES, slug, 'decisoes.json')) || '{}').propostas ?? {};
        return achados.filter((a) => a.grupo === 'novo' && !decisoes[a.id] && !a.decisao).length;
    } catch {
        return null;
    }
}

// só estas ações existem: o painel manda o nome, o slug e dados conferidos, nunca um comando
const ACOES = {
    publicar: (slug) => isca('publicar', slug),
    retirar: (slug) => isca('retirar', slug),
    redirecionar: (slug) => isca('redirecionar', slug),
    remover: (slug) => isca('remover', slug, '--sim'),
    ensaiar: (slug, args) => isca('promover', slug, ...daVenda(args)),
    promover: async (slug, args) => {
        const venda = daVenda(args);
        await abrirTunel();
        const resultado = await isca('promover', slug, ...venda, '--sim');
        // a senha não vai para o banco do painel: lá se gera outra em Usuários
        resultado.saida = resultado.saida.replace(/(Senha provisória[^:]*:).*/g, '$1 gere uma nova no painel, em Usuários.');
        return resultado;
    },
    lancar: (slug) => lancar(slug),
    editar: (slug, { dados, base }) => {
        // o arquivo mudou no Mac depois que o painel o leu: não sobrescreve
        if (sha(ler(path.join(EMPRESAS, slug, 'dados.json'))) !== base)
            throw new Error('os textos mudaram no Mac depois que a tela foi aberta: abra e edite de novo');
        return comArquivo('dados.json', dados, (arquivo) => isca('editar', slug, arquivo));
    },
    imagem: (slug, { campo, conteudo }) => {
        if (!CAMPO.test(campo ?? '')) throw new Error('imagem desconhecida');
        return comArquivo('imagem', Buffer.from(conteudo ?? '', 'base64'), (arquivo) => isca('imagem', slug, campo, arquivo));
    },
    criar: (slug, args, pedido) => criar(slug, args, pedido),
    revisar: (slug) => revisar(slug),
    ver: (slug) => isca('ver', slug),
    studio: (slug) =>
        comArquivo('studio.json', '', async (arquivo) => {
            const r = await isca('studio', slug, 'exportar', arquivo);
            return r.ok ? { ...r, studio: JSON.parse(ler(arquivo)) } : r;
        }),
    studio_grava: (slug, { html, base }) => {
        if (!/^[0-9a-f]{64}$/.test(base ?? '')) throw new Error('pedido inválido');
        return comArquivo('studio.html', String(html), (arquivo) => isca('studio', slug, 'salvar', arquivo, base));
    },
    studio_volta: (slug) => isca('studio', slug, 'descartar'),
    claude: (slug, args) =>
        comArquivo('pedido.json', JSON.stringify(args), (arquivo) => comConversa('pedir', slug, arquivo)),
    claude_mac: (slug) => continuarNoMac(slug),
    claude_volta: (slug) => comArquivo('vazio', '', () => comConversa('desfazer', slug)),
};

// atendendo um painel local (teste), nada sai do Mac: publicar, tirar do ar, apagar e vender são recusados
const SO_NO_MAC = ['criar', 'revisar', 'ver', 'editar', 'imagem', 'studio', 'studio_grava', 'studio_volta', 'claude', 'claude_volta', 'claude_mac'];

const sha = (texto) => crypto.createHash('sha256').update(texto).digest('hex');

async function comArquivo(nome, conteudo, usar) {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'isca-'));
    try {
        const arquivo = path.join(pasta, nome);
        fs.writeFileSync(arquivo, conteudo);
        return await usar(arquivo);
    } finally {
        fs.rmSync(pasta, { recursive: true, force: true });
    }
}

// "Pedir ao Claude": a resposta vem com a conversa (e o antes e depois), mesmo quando o pedido falha
async function comConversa(comando, slug, ...args) {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'isca-conversa-'));
    try {
        const saida = path.join(pasta, 'saida.json');
        const r = await isca(comando, slug, ...args, saida);
        return fs.existsSync(saida) ? { ...r, claude: JSON.parse(ler(saida)) } : r;
    } finally {
        fs.rmSync(pasta, { recursive: true, force: true });
    }
}

function extensao(bytes) {
    if (bytes[0] === 0x89) return 'png';
    if (bytes[0] === 0xff) return 'jpg';
    if (bytes.subarray(8, 12).toString() === 'WEBP') return 'webp';
    return 'svg';
}

// Criar: abre o Claude Code no Terminal com o pedido pronto. Você acompanha e aprova o que ele pedir.
function criar(slug, { texto, logo, foto, fotos = [], links, info, claude = {} }, numero) {
    if (fs.existsSync(path.join(EMPRESAS, slug))) throw new Error(`já existe a isca "${slug}" no Mac`);
    if (!String(texto).startsWith('/novo-site\n')) throw new Error('pedido inválido');
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'isca-criar-'));
    const pedido = path.join(pasta, 'pedido.txt');
    // os rótulos são os do site-isca/prompt-modelo.md; os arquivos ficam na pasta até o Claude usar
    for (const [conteudo, rotulo, nome] of [
        [logo, 'Logo (caminho do arquivo ou URL)', 'logo'],
        [foto, 'Foto do dentista (arquivo)', 'foto'],
    ]) {
        if (!conteudo) continue;
        const bytes = Buffer.from(conteudo, 'base64');
        const arquivo = path.join(pasta, `${nome}.${extensao(bytes)}`);
        fs.writeFileSync(arquivo, bytes);
        texto += `\n${rotulo}: ${arquivo}`;
    }
    const extras = fotos.map((conteudo, i) => {
        const bytes = Buffer.from(conteudo, 'base64');
        const arquivo = path.join(pasta, `outra-${i + 1}.${extensao(bytes)}`);
        fs.writeFileSync(arquivo, bytes);
        return arquivo;
    });
    if (extras.length) texto += `\nOutras fotos (arquivos): ${extras.join(', ')}`;
    // colados de páginas da web: vão em arquivo, para o Claude ler como dado
    for (const [conteudo, rotulo, nome] of [
        [links, 'Links sobre a empresa (arquivo, um por linha)', 'links.txt'],
        [info, 'Informações extras (arquivo)', 'informacoes.txt'],
    ]) {
        if (!conteudo) continue;
        const arquivo = path.join(pasta, nome);
        fs.writeFileSync(arquivo, conteudo);
        texto += `\n${rotulo}: ${arquivo}`;
    }
    // o texto vai por arquivo: o shell não interpreta o que veio do painel
    fs.writeFileSync(pedido, texto);
    const modelo = ['sonnet', 'opus', 'fable'].includes(claude.modelo) ? claude.modelo : 'sonnet';
    const effort = ['low', 'medium', 'high', 'xhigh', 'max'].includes(claude.effort) ? claude.effort : 'low';
    // o consolidar herda as duas variáveis e as guarda para o botão "Terminei, aplicar"
    const escolha = `ISCA_CLAUDE_MODELO=${modelo} ISCA_CLAUDE_EFFORT=${effort}`;
    // os hooks avisam o painel em que pé está (scripts/estado-claude.mjs)
    const acompanhar = `${doPainel()}-${Number(numero)}`;
    fs.rmSync(path.join(ESTADO, `${acompanhar}.json`), { force: true }); // banco local recriado repete números
    gravar(acompanhar, { fase: 'trabalhando', etapa: 'Abrindo o Claude' });
    noTerminal(pasta, `criar-${slug}`, `${escolha} ISCA_PEDIDO=${acompanhar} claude --model ${modelo} --effort ${effort} --settings ${aspas(arquivoDosHooks())} "$(cat ${aspas(pedido)})"`);
    return { ok: true, saida: `Abri o Claude Code no Terminal do Mac com o pedido:\n\n${texto}` };
}

const aspas = (t) => `'${t.replaceAll("'", `'\\''`)}'`;

function noTerminal(pasta, nome, comando) {
    const roteiro = path.join(pasta, `${nome}.command`);
    fs.writeFileSync(roteiro, `#!/bin/zsh -il\ncd ${aspas(path.resolve(RAIZ))} && ${comando}\n`, { mode: 0o700 });
    const r = spawnSync(process.env.ISCA_ABRIR || 'open', [roteiro], { encoding: 'utf-8' });
    if (r.status !== 0) throw new Error(`não consegui abrir o Terminal: ${r.stderr || r.error?.message}`);
}

// a conversa do "Pedir ao Claude" no Terminal; o painel continua mostrando o que mudar
function continuarNoMac(slug) {
    if (!fs.existsSync(path.join(EMPRESAS, slug, 'dados.json'))) throw new Error(`não achei a isca "${slug}" no Mac`);
    if (conversaParaPainel(slug).noMac) throw new Error('a conversa já está aberta no Terminal');
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'isca-claude-mac-'));
    noTerminal(pasta, `claude-${slug}`, `node isca.mjs continuar ${slug}`);
    return { ok: true, saida: 'Abri o Terminal do Mac com a conversa desta isca.' };
}

// Revisar: junta os achados e abre a tela no navegador do Mac (o slug já foi conferido pelo padrão)
function revisar(slug) {
    if (!fs.existsSync(path.join(EMPRESAS, slug, 'dados.json'))) throw new Error(`não achei a isca "${slug}" no Mac`);
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'isca-revisar-'));
    noTerminal(pasta, `revisar-${slug}`, `cd fabrica && ABRIR=1 ./fabricar.sh revisar isca:${slug}`);
    return { ok: true, saida: 'Abri o Terminal do Mac. A tela de revisão abre no navegador quando as ferramentas terminarem (alguns minutos).' };
}

if (process.argv.includes('--plist')) {
    const xml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    console.log(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>br.tv.ea.executor-iscas</string>
  <key>ProgramArguments</key><array><string>${xml(process.execPath)}</string><string>${xml(fileURLToPath(import.meta.url))}</string></array>
  <key>WorkingDirectory</key><string>${xml(path.resolve(RAIZ))}</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${xml(path.dirname(process.execPath))}:/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>${xml(os.homedir())}/Library/Logs/executor-iscas.log</string>
  <key>StandardErrorPath</key><string>${xml(os.homedir())}/Library/Logs/executor-iscas.log</string>
</dict></plist>`);
    process.exit(0);
}

try {
    process.loadEnvFile(path.join(RAIZ, '.env'));
} catch {
    /* sem .env: vale o ambiente */
}
const PAINEL = (process.env.PAINEL_URL || '').replace(/\/$/, '');
const CHAVE = process.env.ISCA_EXECUTOR_KEY || '';
if (!PAINEL || !CHAVE) {
    console.error('Faltam PAINEL_URL e ISCA_EXECUTOR_KEY no .env.');
    process.exit(1);
}

async function api(rota, corpo = {}) {
    const resposta = await fetch(`${PAINEL}/api/painel/executor/${rota}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Executor-Key': CHAVE },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(30_000),
    });
    if (!resposta.ok) throw new Error(`${rota}: HTTP ${resposta.status}`);
    return resposta.json();
}

const ler = (arquivo) => (fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf-8') : '');

function iscas() {
    return fs
        .readdirSync(EMPRESAS)
        .filter((slug) => SLUG.test(slug) && fs.existsSync(path.join(EMPRESAS, slug, 'dados.json')))
        .map((slug) => {
            const pasta = path.join(EMPRESAS, slug);
            let meta = {};
            try {
                meta = JSON.parse(ler(path.join(pasta, 'meta.json')) || '{}');
            } catch {
                /* meta.json quebrado: segue sem */
            }
            let promocao = {};
            try {
                const { dominio, businessId } = JSON.parse(ler(path.join(pasta, 'promocao.json')) || '{}');
                promocao = { dominio, businessId };
            } catch {
                /* promocao.json quebrado: segue sem */
            }
            const revisao = revisaoPendente(slug, meta.publicada);
            const studio = fs.existsSync(path.join(pasta, 'studio.html'));
            let conversa;
            try {
                conversa = conversaParaPainel(slug);
            } catch {
                /* conversa.json quebrado: segue sem */
            }
            return { slug, meta, promocao, revisao, studio, conversa, dados: ler(path.join(pasta, 'dados.json')), fontes: ler(path.join(pasta, 'fontes.md')) };
        });
}

// separa os pedidos de cada painel (o de teste e o da VPS numeram do 1)
const doPainel = () => sha(PAINEL).slice(0, 6);

// em que pé está cada Claude aberto pelo painel (só o que mexeu nos últimos 7 dias)
function andamento() {
    if (!fs.existsSync(ESTADO)) return {};
    const todos = {};
    const daqui = new RegExp(`^${doPainel()}-(\\d+)\\.json$`);
    for (const nome of fs.readdirSync(ESTADO).filter((n) => daqui.test(n))) {
        try {
            const arquivo = path.join(ESTADO, nome);
            if (Date.now() - fs.statSync(arquivo).mtimeMs > 7 * 24 * 3600_000) continue;
            const { inicio, fase, etapa, desde, mensagem, revisao, slug } = JSON.parse(ler(arquivo));
            const meta = slug && SLUG.test(slug) ? JSON.parse(ler(path.join(EMPRESAS, slug, 'meta.json')) || '{}') : {};
            todos[daqui.exec(nome)[1]] = { fase, etapa, desde, mensagem, revisao, publicado: Boolean(meta.publicada > inicio) };
        } catch {
            /* arquivo quebrado: fica de fora */
        }
    }
    return todos;
}

// as miniaturas só vão quando o painel tem outra versão do catálogo
let catalogoNoPainel = '';
async function sincronizar() {
    const modelos = catalogo();
    const versao = sha(JSON.stringify(modelos));
    const resposta = await api('sincronizar/', {
        maquina: os.hostname(),
        ...(fs.existsSync(EMPRESAS) ? { iscas: iscas() } : {}),
        andamento: andamento(),
        ...(versao !== catalogoNoPainel ? { catalogo: modelos, catalogo_versao: versao } : {}),
    });
    catalogoNoPainel = resposta.catalogo ?? versao; // painel antigo não responde: não reenvia a cada volta
}

function rodar(comando, args, env = {}) {
    return new Promise((resolve) => {
        const filho = spawn(comando, args, { cwd: RAIZ, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
        let saida = '';
        const juntar = (pedaco) => (saida = (saida + pedaco).slice(-20_000));
        filho.stdout.on('data', juntar);
        filho.stderr.on('data', juntar);
        const limite = setTimeout(() => filho.kill('SIGKILL'), 30 * 60_000);
        const terminar = (ok) => {
            clearTimeout(limite);
            // sem cores do terminal
            resolve({ ok, saida: saida.replace(/\u001b\[[0-9;]*m/g, '') });
        };
        filho.on('error', (erro) => (juntar(String(erro)), terminar(false)));
        filho.on('close', (codigo) => terminar(codigo === 0));
    });
}

const isca = (...args) => rodar(process.execPath, ['isca.mjs', ...args]);

function git(...args) {
    const r = spawnSync('git', args, { cwd: RAIZ, encoding: 'utf-8' });
    if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr.trim()}`);
    return r.stdout.trim();
}

const portaAberta = (porta) =>
    new Promise((resolve) => {
        const s = net.connect({ port: porta, host: '127.0.0.1' }, () => (s.end(), resolve(true)));
        s.on('error', () => resolve(false));
    });

// o promover grava no banco pelo túnel; sem ele, abre em segundo plano
async function abrirTunel() {
    if (!/@127\.0\.0\.1:3307\//.test(process.env.DATABASE_URL || '') || (await portaAberta(3307))) return;
    spawnSync('ssh', ['-f', '-N', '-o', 'BatchMode=yes', 'fv-db'], { stdio: 'ignore' });
}

// Site vendido: commita e envia SÓ o site dele (e os scripts dele no package.json) e publica na VPS.
async function lancar(slug) {
    const meta = JSON.parse(ler(path.join(EMPRESAS, slug, 'meta.json')) || '{}');
    const id = meta.promovida;
    if (!SITE_ID.test(id ?? '')) throw new Error('a isca ainda não foi promovida');
    if (git('rev-parse', '--abbrev-ref', 'HEAD') !== 'main') throw new Error('o repositório não está na main');
    git('fetch', 'origin', 'main');
    if (git('rev-list', '--count', 'origin/main..HEAD') !== '0' || git('rev-list', '--count', 'HEAD..origin/main') !== '0')
        throw new Error('a main local está diferente da origin/main: faça o push ou o pull antes');
    const caminhos = [`multi-sites/sites/${id}`, `public/${id}`, 'package.json'];
    if (!fs.existsSync(path.join(RAIZ, caminhos[0]))) throw new Error(`não achei ${caminhos[0]}`);
    // o package.json vai só com os scripts deste site: o de outra venda ainda não publicada fica fora do commit
    const arquivoPacote = path.join(RAIZ, 'package.json');
    const local = ler(arquivoPacote);
    const pacote = JSON.parse(git('show', 'HEAD:package.json'));
    for (const [nome, comando] of Object.entries(JSON.parse(local).scripts ?? {}))
        if (nome.endsWith(`:${id}`)) pacote.scripts[nome] = comando;
    fs.writeFileSync(arquivoPacote, JSON.stringify(pacote, null, 2) + '\n');
    try {
        git('add', '--', ...caminhos.filter((c) => fs.existsSync(path.join(RAIZ, c))));
        if (git('status', '--porcelain', '--', ...caminhos)) {
            git('commit', '-m', `feat(${id}): adiciona o site próprio`, '--', ...caminhos);
            git('push', 'origin', 'main');
        }
    } finally {
        fs.writeFileSync(arquivoPacote, local);
    }
    const resultado = await rodar('bash', ['publish-from-local.sh', id], { SEM_PUSH: '1' });
    // o script só avisa quando a home não responde: aqui isso é falha
    if (/^ATENÇÃO \d{3} /m.test(resultado.saida)) resultado.ok = false;
    return resultado;
}

async function passada() {
    await sincronizar();
    for (;;) {
        const { pedido } = await api('proximo/');
        if (!pedido) return;
        console.log(`${new Date().toISOString()} ${pedido.acao} ${pedido.slug}`);
        let resultado = { ok: false, saida: 'pedido recusado pelo executor' };
        const teste = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(PAINEL);
        if (teste && !SO_NO_MAC.includes(pedido.acao))
            resultado.saida = `teste local: "${pedido.acao}" não roda por aqui. Use o painel da VPS.`;
        else if (Object.hasOwn(ACOES, pedido.acao) && SLUG.test(pedido.slug)) {
            // sinal de vida enquanto o build roda, para o painel não mostrar "parado"
            const vivo = setInterval(() => api('sincronizar/', { maquina: os.hostname() }).catch(() => {}), 30_000);
            try {
                resultado = await ACOES[pedido.acao](pedido.slug, pedido.args ?? {}, pedido.id);
            } catch (erro) {
                resultado = { ok: false, saida: erro.message };
            }
            clearInterval(vivo);
        }
        console.log(resultado.ok ? 'ok' : resultado.saida);
        await api(`pedidos/${pedido.id}/`, resultado);
        await sincronizar();
    }
}

if (process.argv.includes('--uma-vez')) await passada();
else {
    console.log(`Atendendo ${PAINEL} a cada ${INTERVALO / 1000}s.`);
    for (;;) {
        try {
            await passada();
        } catch (erro) {
            console.error(`${new Date().toISOString()} ${erro.message}`);
        }
        await new Promise((r) => setTimeout(r, INTERVALO));
    }
}
