// Recebe as escolhas do "Personalize seu site". Só grava: nada daqui volta a aparecer no site.
// Um arquivo, sem dependências, para rodar no VPS com "node receber.mjs" (ver site-isca/servidor.md).
//   POST /_envio/<slug>  { paleta, hero, foto }
//   SITE_DIR: pasta com uma subpasta por empresa publicada   ENVIOS_DIR: onde gravar (fora do site)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORTA = Number(process.env.PORTA || 3911);
const SITE_DIR = process.env.SITE_DIR;
const ENVIOS_DIR = process.env.ENVIOS_DIR;
const DEV = process.env.ENVIOS_DEV === '1'; // página e receptor em portas diferentes
const LIMITE_CORPO = 1_500_000;
const POR_HORA = 20;
const GUARDAR = 5; // versões por empresa: o disco não cresce sem limite

if (!SITE_DIR || !ENVIOS_DIR) {
  console.error('Defina SITE_DIR e ENVIOS_DIR.');
  process.exit(1);
}

let envios = new Map(); // ip -> quantidade na hora atual
setInterval(() => (envios = new Map()), 3_600_000).unref();

function validar({ paleta = null, hero = null, foto = null }) {
  if (paleta !== null && !(Number.isInteger(paleta) && paleta >= 0 && paleta < 20)) return null;
  if (hero !== null && !/^[\w .()-]{1,80}\.(webp|jpe?g|png)$/i.test(hero)) return null;
  if (foto !== null) {
    const base64 = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(foto)?.[1];
    // confere o início do arquivo, não só o rótulo
    if (!base64 || !Buffer.from(base64.slice(0, 8), 'base64').toString('hex').startsWith('ffd8ff'))
      return null;
  }
  if (paleta === null && hero === null && foto === null) return null;
  return { paleta, hero, foto };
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
        responder(204);
      } catch (erro) {
        console.error(erro.message);
        responder(500);
      }
    });
  })
  .listen(PORTA, () => console.log(`Recebendo escolhas na porta ${PORTA}`));
