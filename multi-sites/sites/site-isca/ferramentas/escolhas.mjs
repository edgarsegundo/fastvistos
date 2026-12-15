// Traz o que o cliente salvou em "Personalize seu site" e, se pedido, aplica na empresa.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { SITE, lerJson, pastaDados, pastaPublica } from './conteudo.mjs';

export const ENVIOS_LOCAL = path.join(SITE, 'envios'); // onde o "dev" grava

export function buscar(slug, { local, remoto }) {
  if (local) return path.join(ENVIOS_LOCAL, slug);
  const destino = path.join(pastaDados(slug), 'envios');
  const { status } = spawnSync('rsync', ['-az', `${remoto}/${slug}/`, `${destino}/`], {
    stdio: 'inherit',
  });
  if (status !== 0) throw new Error('não consegui buscar (o cliente salvou algo? o VPS responde?)');
  return destino;
}

function ultima(pasta) {
  const arquivo = fs.existsSync(pasta) && fs.readdirSync(pasta).sort().at(-1);
  if (!arquivo) throw new Error('nada salvo para esta empresa');
  return lerJson(path.join(pasta, arquivo));
}

export async function escolhas(slug, { local, remoto, aplicar }) {
  const salvo = ultima(buscar(slug, { local, remoto }));
  const arquivo = path.join(pastaDados(slug), 'dados.json');
  const dados = lerJson(arquivo);
  const template = path.join(SITE, 'templates', dados.template);
  const paletas = lerJson(path.join(template, 'paletas.json'));
  const paleta = paletas[salvo.paleta];
  // só aceita nome que existe na pasta: o que veio de fora nunca vira caminho
  const hero = fs.readdirSync(path.join(template, 'heros')).find((n) => n === salvo.hero);

  console.log(`Salvo em ${new Date(salvo.recebido).toLocaleString('pt-BR')}:`);
  if (paleta) console.log(`   cor: paleta ${salvo.paleta + 1} (${paleta.marca})`);
  if (hero) console.log(`   imagem principal: ${hero}`);
  if (salvo.foto) console.log('   foto do profissional: sim');
  if (!aplicar) return console.log('Nada foi alterado. Para aplicar, repita com --aplicar.');

  if (paleta) dados.cores = paleta;
  const publica = pastaPublica(slug);
  if (hero) {
    await sharp(path.join(template, 'heros', hero))
      .rotate()
      .resize(1600, 1200, { fit: 'cover', position: 'attention' })
      .webp({ quality: 76 })
      .toFile(path.join(publica, 'hero.webp'));
    dados.hero.imagem = 'hero.webp';
  }
  if (salvo.foto) {
    // reprocessar descarta metadados e qualquer coisa que não seja imagem
    await sharp(Buffer.from(salvo.foto.split(',')[1], 'base64'))
      .resize(800, 1000, { fit: 'cover' })
      .webp({ quality: 80 })
      .toFile(path.join(publica, 'foto.webp'));
    dados.profissional = { ...dados.profissional, foto: 'foto.webp' };
  }
  fs.writeFileSync(arquivo, JSON.stringify(dados, null, 2) + '\n');
  console.log('✅ Aplicado. Confira a foto antes de publicar: ' + path.relative(process.cwd(), publica));
}
