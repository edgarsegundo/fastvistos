// Fotos do Pexels e logo da empresa, já no tamanho que o template exige.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import dotenv from 'dotenv';
import { RAIZ, pastaPublica } from './conteudo.mjs';

export const TAMANHOS = { hero: [1200, 900], sobre: [1200, 900], servico: [400, 400], blog: [800, 500], foto: [1000, 750] };

function destino(slug, nome) {
  const arquivo = path.join(pastaPublica(slug), nome);
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  return arquivo;
}

// nome: hero, sobre, servico-1..6, blog-1..6, foto-1..20. "indice" escolhe outro resultado da mesma busca.
export async function baixarFoto(slug, nome, busca, indice = 0) {
  const tamanho = TAMANHOS[nome?.replace(/-([1-9]|1\d|20)$/, '')];
  if (!tamanho || !busca)
    throw new Error('Uso: foto <slug> hero|sobre|servico-N|blog-N|foto-N "busca em inglês" [índice]');
  dotenv.config({ path: path.join(RAIZ, '.env'), quiet: true });
  if (!process.env.PEXELS_API_KEY) throw new Error('PEXELS_API_KEY não está no .env');
  const resposta = await fetch(
    `https://api.pexels.com/v1/search?query=${encodeURIComponent(busca)}&per_page=15&orientation=landscape`,
    { headers: { Authorization: process.env.PEXELS_API_KEY } }
  );
  if (!resposta.ok) throw new Error(`Pexels respondeu ${resposta.status}`);
  const foto = (await resposta.json()).photos[Number(indice)];
  if (!foto) throw new Error(`Sem resultado ${indice} para "${busca}"`);
  const bytes = Buffer.from(await (await fetch(foto.src.large2x)).arrayBuffer());
  const arquivo = destino(slug, `${nome}.webp`);
  await sharp(bytes)
    .resize(...tamanho, { fit: 'cover', position: 'attention' })
    .webp({ quality: 76 })
    .toFile(arquivo);
  return { arquivo, fonte: foto.url };
}

export async function prepararLogo(slug, origem) {
  if (!origem) throw new Error('Uso: logo <slug> <arquivo ou URL https>');
  let bytes;
  if (origem.startsWith('https://')) {
    const resposta = await fetch(origem);
    if (!resposta.ok) throw new Error(`Download do logo respondeu ${resposta.status}`);
    bytes = Buffer.from(await resposta.arrayBuffer());
  } else {
    bytes = fs.readFileSync(origem);
  }
  const arquivo = destino(slug, 'logo.png');
  await sharp(bytes).rotate().resize(480, 160, { fit: 'inside' }).png().toFile(arquivo);
  return arquivo;
}
