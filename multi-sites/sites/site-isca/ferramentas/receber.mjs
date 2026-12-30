// Recebe o que foi mudado no "Personalize seu site". Só grava: nada daqui volta a aparecer no site.
// Um arquivo, sem dependências, para rodar no VPS com "node receber.mjs" (ver site-isca/servidor.md).
//   POST /_envio/<slug>  { paleta, hero, foto, textos: {caminho: texto}, imagens: {caminho: data-url} }
//   SITE_DIR: pasta com uma subpasta por empresa publicada   ENVIOS_DIR: onde gravar (fora do site)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORTA = Number(process.env.PORTA || 3911);
const SITE_DIR = process.env.SITE_DIR;
const ENVIOS_DIR = process.env.ENVIOS_DIR;
const DEV = process.env.ENVIOS_DEV === '1'; // página e receptor em portas diferentes
const LIMITE_CORPO = 2_000_000; // o nginx aceita 2m
const POR_HORA = 20;
const GUARDAR = 5; // versões por empresa: o disco não cresce sem limite

if (!SITE_DIR || !ENVIOS_DIR) {
  console.error('Defina SITE_DIR e ENVIOS_DIR.');
  process.exit(1);
}

let envios = new Map(); // ip -> quantidade na hora atual
setInterval(() => (envios = new Map()), 3_600_000).unref();

// confere o início do arquivo, não só o rótulo
function jpeg(valor) {
  const base64 = typeof valor === 'string' && /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(valor)?.[1];
  return Boolean(base64) && Buffer.from(base64.slice(0, 8), 'base64').toString('hex').startsWith('ffd8ff');
}

// caminho no dados.json, ex.: servicos.itens.0.titulo (quem aplica ainda confere se é editável)
const CAMINHO = /^[a-zA-Z]+(\.[a-zA-Z0-9]{1,20}){1,4}$/;

function mapa(valor, maximo, vale) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return null;
  const itens = Object.entries(valor);
  if (itens.length > maximo || !itens.every(([k, v]) => CAMINHO.test(k) && vale(v))) return null;
  return Object.fromEntries(itens);
}

function validar({ paleta = null, hero = null, foto = null, textos = {}, imagens = {} }) {
  if (paleta !== null && !(Number.isInteger(paleta) && paleta >= 0 && paleta < 20)) return null;
  if (hero !== null && !/^[\w .()-]{1,80}\.(webp|jpe?g|png)$/i.test(hero)) return null;
  if (foto !== null && !jpeg(foto)) return null;
  const t = mapa(textos, 150, (v) => typeof v === 'string' && v.length > 0 && v.length <= 600);
  const i = mapa(imagens, 4, jpeg);
  if (!t || !i) return null;
  const vazio = paleta === null && hero === null && foto === null;
  if (vazio && !Object.keys(t).length && !Object.keys(i).length) return null;
  return { paleta, hero, foto, textos: t, imagens: i };
}

http
  .createServer((req, res) => {
    const responder = (status) => res.writeHead(status).end();
    if (DEV) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      if (req.method === 'OPTIONS') return responder(204);
    }
    const slug = /^\/_envio\/([a-z0-9][a-z0-9-]{1,40})$/.exec(req.url)?.[1];
    if (req.method !== 'POST' || !slug) return responder(404);
    // exigir JSON impede que outro site envie por um formulário comum
    if (!req.headers['content-type']?.startsWith('application/json')) return responder(415);
    if (!fs.existsSync(path.join(SITE_DIR, slug))) return responder(404);

    const ip = req.headers['x-real-ip'] || req.socket.remoteAddress;
    envios.set(ip, (envios.get(ip) ?? 0) + 1);
    if (envios.get(ip) > POR_HORA) return responder(429);

    const partes = [];
    let tamanho = 0;
    req.on('data', (parte) => {
      tamanho += parte.length;
      if (tamanho > LIMITE_CORPO) {
        responder(413);
        req.destroy();
      } else partes.push(parte);
    });
    req.on('end', () => {
      let escolhas;
      try {
        escolhas = validar(JSON.parse(Buffer.concat(partes)));
      } catch {
        escolhas = null;
      }
      if (!escolhas) return responder(400);
      try {
        const pasta = path.join(ENVIOS_DIR, slug);
        fs.mkdirSync(pasta, { recursive: true });
        const agora = new Date().toISOString();
        fs.writeFileSync(
          path.join(pasta, `${agora.replace(/[:.]/g, '-')}.json`),
          JSON.stringify({ recebido: agora, ...escolhas })
        );
        for (const antigo of fs.readdirSync(pasta).sort().slice(0, -GUARDAR)) {
          fs.rmSync(path.join(pasta, antigo));
        }
        console.log(`${agora} ${slug} salvo`);
        // 201 diz ao editor que este receptor grava textos e fotos; o antigo respondia 204 e os descartava
        responder(201);
      } catch (erro) {
        console.error(erro.message);
        responder(500);
      }
    });
  })
  .listen(PORTA, () => console.log(`Recebendo escolhas na porta ${PORTA}`));
