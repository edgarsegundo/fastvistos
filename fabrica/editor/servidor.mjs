// Recebe as mudanças do cliente e só grava: nada daqui volta a aparecer no site. Sem dependências.
//   SITE_DIR: pasta com uma subpasta por cliente   ENVIOS_DIR: onde gravar (fora do site)
//   SERVIR=1: também serve as páginas (para usar no seu computador)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { problema } from './comum.mjs';

const PORTA = Number(process.env.PORTA || 3912);
const SITE_DIR = process.env.SITE_DIR && path.resolve(process.env.SITE_DIR);
const ENVIOS_DIR = process.env.ENVIOS_DIR && path.resolve(process.env.ENVIOS_DIR);
const LIMITE_CORPO = 8_000_000;
const LIMITE_FOTO = 900_000;
const POR_HORA = 30;
const GUARDAR = 5;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
if (!SITE_DIR || !ENVIOS_DIR) { console.error('Defina SITE_DIR e ENVIOS_DIR.'); process.exit(1); }

let envios = new Map();
setInterval(() => (envios = new Map()), 3_600_000).unref();

// só passa o que existe no modelo, dentro do limite de cada campo
export function validar(dados, campos) {
  const saida = { titulo: null, textos: {}, fotos: {}, paleta: null };
  if (!dados || typeof dados !== 'object') return null;
  if (dados.titulo != null) {
    if (problema(dados.titulo, campos.titulo)) return null;
    saida.titulo = dados.titulo;
  }
  for (const [id, valor] of Object.entries(dados.textos ?? {})) {
    if (!Object.hasOwn(campos.textos, id) || problema(valor, campos.textos[id])) return null;
    saida.textos[id] = valor;
  }
  for (const [id, valor] of Object.entries(dados.fotos ?? {})) {
    const base64 = typeof valor === 'string' && /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(valor)?.[1];
    // confere o início do arquivo, não só o rótulo
    if (!Object.hasOwn(campos.fotos, id) || !base64 || base64.length > LIMITE_FOTO * 1.4 || !base64.startsWith('/9j/')) return null;
    saida.fotos[id] = valor;
  }
  if (dados.paleta != null) {
    if (!Number.isInteger(dados.paleta) || !campos.paletas[dados.paleta]) return null;
    saida.paleta = dados.paleta;
  }
  return saida;
}

function servir(req, res) {
  let alvo;
  try { alvo = path.join(SITE_DIR, decodeURIComponent(req.url.split('?')[0])); } catch { return res.writeHead(400).end(); }
  if (alvo !== SITE_DIR && !alvo.startsWith(SITE_DIR + path.sep)) return res.writeHead(404).end();
  if (fs.existsSync(alvo) && fs.statSync(alvo).isDirectory()) {
    if (!req.url.endsWith('/')) return res.writeHead(301, { Location: req.url + '/' }).end();
    alvo = path.join(alvo, 'index.html');
  }
  if (!fs.existsSync(alvo)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(alvo)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(alvo).pipe(res);
}

http.createServer((req, res) => {
  const responder = (status) => res.writeHead(status).end();
  if (req.method === 'GET' && process.env.SERVIR === '1') return servir(req, res);
  const slug = /^\/_envio\/([a-z0-9][a-z0-9-]{1,40})$/.exec(req.url)?.[1];
  if (req.method !== 'POST' || !slug) return responder(404);
  // exigir JSON impede que outro site envie por um formulário comum
  if (!req.headers['content-type']?.startsWith('application/json')) return responder(415);
  const arquivoCampos = path.join(SITE_DIR, slug, 'campos.json');
  if (!fs.existsSync(arquivoCampos)) return responder(404);
  const ip = req.headers['x-real-ip'] || req.socket.remoteAddress;
  envios.set(ip, (envios.get(ip) ?? 0) + 1);
  if (envios.get(ip) > POR_HORA) return responder(429);

  const partes = [];
  let tamanho = 0;
  req.on('data', (parte) => {
    tamanho += parte.length;
    if (tamanho > LIMITE_CORPO) { responder(413); req.destroy(); }
    else partes.push(parte);
  });
  req.on('end', () => {
    if (res.writableEnded) return;
    let dados = null;
    try { dados = validar(JSON.parse(Buffer.concat(partes)), JSON.parse(fs.readFileSync(arquivoCampos, 'utf8'))); } catch {}
    if (!dados) return responder(400);
    try {
      const pasta = path.join(ENVIOS_DIR, slug);
      fs.mkdirSync(pasta, { recursive: true });
      const agora = new Date().toISOString();
      fs.writeFileSync(path.join(pasta, `${agora.replace(/[:.]/g, '-')}.json`), JSON.stringify({ recebido: agora, ...dados }));
      for (const antigo of fs.readdirSync(pasta).sort().slice(0, -GUARDAR)) fs.rmSync(path.join(pasta, antigo));
      console.log(`${agora} ${slug} salvo`);
      responder(204);
    } catch (erro) { console.error(erro.message); responder(500); }
  });
}).listen(PORTA, '127.0.0.1', () => console.log(`Editor em http://127.0.0.1:${PORTA}/`));
