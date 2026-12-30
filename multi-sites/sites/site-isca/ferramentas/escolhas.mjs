// Traz o que o cliente salvou em "Personalize seu site", mostra antes e depois e, se pedido, aplica.
// Cada mudança é conferida sozinha: a que não passar na validação do visual fica de fora e é listada.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import {
  SITE,
  carregarRegras,
  lerJson,
  pastaArea,
  pastaDados,
  pastaPublica,
  validarConteudo,
} from './conteudo.mjs';
import { comVolta } from './editar.mjs';
import { definir, editaveis } from '../comum/editaveis.mjs';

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
  const proprias = path.join(SITE, 'templates', dados.template, 'paletas.json');
  const paletas = lerJson(fs.existsSync(proprias) ? proprias : path.join(SITE, 'comum/paletas.json'));
  const paleta = paletas[salvo.paleta];
  const heros = path.join(pastaArea(await carregarRegras(dados.template)), 'heros');
  // só aceita nome que existe na pasta e caminho que o editor oferece: o que veio de fora nunca vira caminho
  const hero = fs.existsSync(heros) && fs.readdirSync(heros).find((n) => n === salvo.hero);
  const campos = editaveis(dados);
  const textos = Object.entries(salvo.textos ?? {}).filter(([c]) => Object.hasOwn(campos.textos, c));
  const imagens = Object.entries(salvo.imagens ?? {}).filter(([c]) => Object.hasOwn(campos.imagens, c));

  console.log(`Salvo em ${new Date(salvo.recebido).toLocaleString('pt-BR')}:`);
  if (paleta) console.log(`   cor: paleta ${salvo.paleta + 1} (${paleta.marca})`);
  if (hero) console.log(`   imagem principal: ${hero}`);
  if (salvo.foto) console.log('   foto do profissional: sim');
  for (const [caminho, texto] of textos) {
    console.log(`   ${caminho}:\n      antes:  ${campos.textos[caminho]}\n      depois: ${texto}`);
  }
  for (const [caminho] of imagens) console.log(`   ${caminho}: foto nova no lugar de ${campos.imagens[caminho]}`);
  if (!aplicar) return console.log('Nada foi alterado. Para aplicar, repita com --aplicar.');

  const publica = pastaPublica(slug);
  const nomeDe = (caminho) => `cliente-${caminho.replaceAll('.', '-').toLowerCase()}.webp`;
  // reprocessar descarta metadados e qualquer coisa que não seja imagem
  const bytes = (url) => Buffer.from(url.split(',')[1], 'base64');

  // cada mudança vale por si: a que reprovar fica de fora e é listada, as outras entram
  const mudancas = [];
  if (paleta) mudancas.push({ nome: 'cor', mudar: (d) => (d.cores = { ...d.cores, ...paleta }) });
  if (hero) {
    mudancas.push({
      nome: 'imagem principal',
      arquivos: ['hero.webp'],
      mudar: async (d) => {
        await sharp(path.join(heros, hero))
          .rotate()
          .resize(1600, 1200, { fit: 'cover', position: 'attention' })
          .webp({ quality: 76 })
          .toFile(path.join(publica, 'hero.webp'));
        d.hero.imagem = 'hero.webp';
      },
    });
  }
  if (salvo.foto) {
    mudancas.push({
      nome: 'foto do profissional',
      arquivos: ['foto.webp'],
      mudar: async (d) => {
        await sharp(bytes(salvo.foto))
          .resize(800, 1000, { fit: 'cover' })
          .webp({ quality: 80 })
          .toFile(path.join(publica, 'foto.webp'));
        d.profissional = { ...d.profissional, foto: 'foto.webp' };
      },
    });
  }
  for (const [caminho, texto] of textos) {
    mudancas.push({ nome: caminho, mudar: (d) => definir(d, caminho, texto) });
  }
  for (const [caminho, url] of imagens) {
    mudancas.push({
      nome: caminho,
      arquivos: [nomeDe(caminho)],
      mudar: async (d) => {
        await sharp(bytes(url)).webp({ quality: 80 }).toFile(path.join(publica, nomeDe(caminho)));
        definir(d, caminho, nomeDe(caminho));
      },
    });
  }

  const antes = await validarConteudo(slug);
  if (antes.length) {
    throw new Error(`a isca já está reprovada; corrija antes de aplicar:\n   - ${antes.join('\n   - ')}`);
  }
  const recusadas = [];
  for (const { nome, arquivos = [], mudar } of mudancas) {
    try {
      await comVolta([arquivo, ...arquivos.map((a) => path.join(publica, a))], slug, async () => {
        const atual = lerJson(arquivo);
        await mudar(atual);
        fs.writeFileSync(arquivo, JSON.stringify(atual, null, 2) + '\n');
      });
    } catch (erro) {
      recusadas.push(`${nome}: ${erro.message.replace('nada mudou:', '').trim().replace(/^- /, '')}`);
    }
  }
  console.log(`✅ Aplicadas ${mudancas.length - recusadas.length} de ${mudancas.length} mudanças.`);
  if (recusadas.length) console.log(`⚠️  Ficaram de fora:\n   - ${recusadas.join('\n   - ')}`);
  console.log('   Confira as fotos antes de publicar: ' + path.relative(process.cwd(), publica));
}
