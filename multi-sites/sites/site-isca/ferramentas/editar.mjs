// Mudanças pedidas pelo painel: textos (dados.json) e imagens. Se a validação reprovar, tudo volta como estava.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { carregarRegras, pastaDados, pastaPublica, validarConteudo } from './conteudo.mjs';
import { TAMANHOS, prepararLogo } from './imagens.mjs';

const arquivoDados = (slug) => path.join(pastaDados(slug), 'dados.json');
const ler = (slug) => JSON.parse(fs.readFileSync(arquivoDados(slug), 'utf8'));
const gravar = (slug, dados) =>
  fs.writeFileSync(arquivoDados(slug), JSON.stringify(dados, null, 2) + '\n');

// guarda os arquivos, faz a mudança e desfaz se ela quebrar ou a validação reprovar
export async function comVolta(arquivos, slug, mudar) {
  const antes = arquivos.map((a) => (fs.existsSync(a) ? fs.readFileSync(a) : null));
  const voltar = () =>
    arquivos.forEach((a, i) =>
      antes[i] ? fs.writeFileSync(a, antes[i]) : fs.rmSync(a, { force: true })
    );
  try {
    await mudar();
    const problemas = await validarConteudo(slug);
    if (problemas.length) throw new Error(`nada mudou:\n   - ${problemas.join('\n   - ')}`);
  } catch (erro) {
    voltar();
    throw erro;
  }
}

export async function editarDados(slug, arquivoNovo) {
  const novo = JSON.parse(fs.readFileSync(arquivoNovo, 'utf8'));
  if (novo?.template !== ler(slug).template) throw new Error('o template não muda por aqui');
  await comVolta([arquivoDados(slug)], slug, () => gravar(slug, novo));
}

// campo: hero | sobre | logo | profissional | servico-N
export async function trocarImagem(slug, campo, origem) {
  const dados = ler(slug);
  const [, tipo, n] = campo.match(/^(hero|sobre|logo|profissional|servico)(?:-([1-9]\d?))?$/) ?? [];
  const dono = {
    hero: dados.hero,
    sobre: dados.sobre,
    logo: dados.negocio,
    profissional: (dados.profissional ??= {}),
    servico: dados.servicos?.itens?.[n - 1],
  }[tipo];
  if (!dono) throw new Error(`esta isca não tem a imagem "${campo}"`);
  const chave = { logo: 'logo', profissional: 'foto' }[tipo] ?? 'imagem';
  const nome = tipo === 'logo' ? 'logo.png' : dono[chave]?.replace(/\.\w+$/, '.webp') || `${campo}.webp`;
  const arquivo = path.join(pastaPublica(slug), path.basename(nome));

  const regras = await carregarRegras(dados.template);
  const [largura, altura] = regras.IMAGENS[tipo];
  const enviada = await sharp(origem).metadata();
  // o logo é reduzido para caber; as fotos são cortadas e não podem ser esticadas
  if (tipo !== 'logo' && (enviada.width < largura || enviada.height < altura)) {
    throw new Error(
      `imagem pequena: ${enviada.width}x${enviada.height}, mínimo ${largura}x${altura}`
    );
  }

  await comVolta([arquivoDados(slug), arquivo], slug, async () => {
    if (tipo === 'logo') {
      await prepararLogo(slug, origem);
    } else {
      const atual = fs.existsSync(arquivo) ? await sharp(arquivo).metadata() : null;
      const tamanho =
        TAMANHOS[tipo] ?? (atual ? [atual.width, atual.height] : [largura, altura]);
      const bytes = await sharp(origem)
        .rotate()
        .resize(...tamanho, { fit: 'cover', position: 'attention', withoutEnlargement: true })
        .webp({ quality: 76 })
        .toBuffer();
      fs.writeFileSync(arquivo, bytes);
    }
    dono[chave] = path.basename(nome);
    gravar(slug, dados);
  });
}
