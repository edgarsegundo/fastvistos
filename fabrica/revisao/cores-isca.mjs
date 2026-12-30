// Repaginação: grava as cores do modelo e as adaptadas às do site antigo, para comparar na tela de revisão.
// Uso: node revisao/cores-isca.mjs <slug>   (antes: inspecao/conteudo.mjs URL revisoes/<slug>)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adaptar } from '../editor/cores.mjs';

const FABRICA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ISCA = path.join(FABRICA, '../multi-sites/sites/site-isca');
const ler = (f) => JSON.parse(readFileSync(f, 'utf8'));
const slug = process.argv[2];
if (!/^[a-z0-9-]+$/.test(slug ?? '')) throw new Error('uso: cores-isca.mjs <slug>');

const trabalho = path.join(FABRICA, 'revisoes', slug);
const { template } = ler(path.join(ISCA, 'empresas', slug, 'dados.json'));
const modelo = ler(path.join(ISCA, 'templates', template, 'exemplo/dados.json')).cores;
const { logo, coresSite } = ler(path.join(trabalho, 'conteudo/conteudo.json'));
// os papéis do adaptar() têm os nomes da fábrica antiga
const tema = { primaria: modelo.marca, apoio: modelo.destaque, escura: modelo.marcaEscura, fundo: '#ffffff', areia: modelo.areia ?? '#f4f1ea' };
const nova = adaptar(tema, [...(logo?.cores ?? []), ...coresSite.filter((c) => c !== 'rgb(0, 0, 238)')]);
if (!nova) console.log('AVISO: o cliente não tem cor com matiz; a adaptada fica igual à do modelo.');
const adaptada = nova
  ? { ...modelo, marca: nova.primaria, destaque: nova.apoio, marcaEscura: nova.escura, ...(modelo.areia ? { areia: nova.areia } : {}) }
  : modelo;
writeFileSync(path.join(trabalho, 'paletas.json'), JSON.stringify([{ nome: 'modelo', cores: modelo }, { nome: 'adaptada', cores: adaptada }], null, 1));
console.table({ modelo, adaptada });
