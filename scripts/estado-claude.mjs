#!/usr/bin/env node
// Em que pé está o Claude de um pedido do "Criar site". O executor envia estes arquivos ao painel.
//   hook                  chamado pelos hooks do Claude Code (o evento vem pela entrada)
//   etapa "Conferindo"    chamado pela skill /novo-site
//   revisao <url> [slug]  a tela de revisão está no ar
// ISCA_PEDIDO é "<painel>-<número>": o painel local e o da VPS repetem números e não podem se misturar.
// Sem ISCA_PEDIDO (sessão que não veio do painel) não faz nada. Nunca atrapalha o Claude: falhou, segue.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ESTE = fileURLToPath(import.meta.url);
export const PASTA = process.env.ISCA_ESTADO || path.join(path.dirname(ESTE), '..', 'fabrica', 'estado');

export const PEDIDO = /^[0-9a-f]{6}-\d{1,12}$/;

export function gravar(pedido, mudancas) {
    const arquivo = path.join(PASTA, `${pedido}.json`);
    let antes = {};
    try {
        antes = JSON.parse(fs.readFileSync(arquivo, 'utf-8'));
    } catch {
        /* primeiro aviso deste pedido */
    }
    const agora = new Date().toISOString();
    const depois = { inicio: agora, ...antes, ...mudancas };
    // "desde" conta há quanto tempo está nesta fase e etapa
    if (depois.fase !== antes.fase || depois.etapa !== antes.etapa) depois.desde = agora;
    fs.mkdirSync(PASTA, { recursive: true });
    fs.writeFileSync(`${arquivo}.tmp`, JSON.stringify(depois));
    fs.renameSync(`${arquivo}.tmp`, arquivo);
    return { antes, depois };
}

// o arquivo de --settings que liga os hooks só nas sessões abertas pelo painel
export function arquivoDosHooks() {
    const comando = [process.execPath, ESTE, 'hook'].map((p) => JSON.stringify(p)).join(' ');
    const hook = [{ hooks: [{ type: 'command', command: comando, timeout: 10 }] }];
    const eventos = ['UserPromptSubmit', 'PostToolUse', 'Notification', 'Stop', 'SessionEnd'];
    const arquivo = path.join(PASTA, 'hooks.json');
    fs.mkdirSync(PASTA, { recursive: true });
    fs.writeFileSync(arquivo, JSON.stringify({ hooks: Object.fromEntries(eventos.map((e) => [e, hook])) }, null, 2));
    return arquivo;
}

function avisarNoMac(texto) {
    if (process.platform !== 'darwin' || process.env.ISCA_SEM_AVISO) return;
    spawnSync('osascript', ['-e', `display notification ${JSON.stringify(texto)} with title "Criar site" sound name "Glass"`]);
}

function main([comando, ...args]) {
    const pedido = process.env.ISCA_PEDIDO;
    if (!PEDIDO.test(pedido ?? '')) return;
    if (comando === 'etapa') return void gravar(pedido, { fase: 'trabalhando', etapa: String(args[0] ?? '').slice(0, 80) });
    if (comando === 'revisao') return void gravar(pedido, { revisao: args[0], ...(args[1] ? { slug: args[1] } : {}) });
    if (comando !== 'hook') return;
    const evento = JSON.parse(fs.readFileSync(0, 'utf-8'));
    const nome = evento.hook_event_name;
    if (nome === 'UserPromptSubmit' || nome === 'PostToolUse') return void gravar(pedido, { fase: 'trabalhando' });
    if (nome === 'SessionEnd') return void gravar(pedido, { fase: 'fechada' });
    if (nome !== 'Stop' && nome !== 'Notification') return;
    const { antes } = gravar(pedido, { fase: 'esperando' });
    // o aviso que vem depois do Stop é genérico: não cobre a última fala do Claude
    const mensagem = nome === 'Stop' ? evento.last_assistant_message : antes.fase !== 'esperando' && evento.message;
    if (mensagem) gravar(pedido, { mensagem: String(mensagem).slice(0, 4000) });
    if (antes.fase !== 'esperando') avisarNoMac('O Claude está esperando você.');
}

if (process.argv[1] === ESTE) {
    try {
        main(process.argv.slice(2));
    } catch {
        /* acompanhamento é conveniência: nunca derruba a sessão */
    }
}
