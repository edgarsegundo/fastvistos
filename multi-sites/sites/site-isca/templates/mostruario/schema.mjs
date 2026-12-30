// Restrições do template mostruario. Mudou um limite ou um bloco? `node isca.mjs testar-template mostruario`.
import { z } from 'zod';

export const MAIOR_PALAVRA = 18;

const texto = (min, max, descricao) =>
  z
    .string()
    .trim()
    .min(min, `mínimo de ${min} caracteres`)
    .max(max, `máximo de ${max} caracteres`)
    .refine((t) => t.split(/\s+/).every((p) => p.length <= MAIOR_PALAVRA), {
      message: `há palavra com mais de ${MAIOR_PALAVRA} caracteres`,
    })
    .describe(descricao);

const lista = (item, min, max) => z.array(item).min(min).max(max);
const objeto = (campos) => z.object(campos).strict();
const cor = z.string().regex(/^#[0-9a-f]{6}$/i, 'use o formato #rrggbb');
const imagem = z.string().regex(/^[a-z0-9-]+\.(webp|jpg|png|svg)$/, 'nome de arquivo simples');
const foto = objeto({ arquivo: imagem, alt: z.string().min(5).max(100) });
const menu = texto(3, 16, 'rótulo curto no menu').optional();
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO';

export const dados = objeto({
  template: z.literal('mostruario'),
  cores: objeto({
    marca: cor.describe('botões; texto branco por cima'),
    marcaEscura: cor.describe('rodapé'),
    destaque: cor.describe('cor de apoio'),
    textoDestaque: cor.describe('texto sobre o destaque'),
    titulo: cor.describe('textos sobre fundo claro'),
    areia: cor.describe('fundo das faixas alternadas'),
  }),
  negocio: objeto({
    nome: texto(2, 40, 'nome fantasia'),
    categoria: texto(3, 30, 'ex.: Agrimensura'),
    tipoSchema: z
      .string()
      .regex(/^[A-Za-z]+$/)
      .optional(),
    cidade: texto(2, 32, 'cidade-sede'),
    uf: z.enum(UFS.split(' ')),
    telefone: z.string(),
    whatsapp: z.boolean().optional(),
    email: z.string().email().max(60).optional(),
    razaoSocial: texto(5, 60, 'nome no rodapé, junto do CNPJ').optional(),
    cnpj: z
      .string()
      .regex(/^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/)
      .optional(),
    logradouro: texto(5, 60, 'rua e número').optional(),
    bairro: texto(2, 40, 'bairro').optional(),
    cep: z
      .string()
      .regex(/^\d{5}-?\d{3}$/)
      .optional(),
    coordenadas: objeto({
      lat: z.number().min(-34).max(6),
      lng: z.number().min(-74).max(-34),
    }).optional(),
    mapsUrl: z.string().url().startsWith('https://').optional(),
    logo: imagem.optional(),
  }),
  seo: objeto({
    titulo: texto(20, 60, 'título da aba'),
    descricao: texto(60, 160, 'resumo no compartilhamento'),
  }),
  hero: objeto({
    chamada: texto(4, 40, 'não aparece neste modelo'),
    titulo: texto(12, 70, 'promessa principal'),
    subtitulo: texto(20, 170, 'complemento'),
    botao: texto(6, 32, 'ação principal'),
    botaoSecundario: texto(6, 24, 'leva ao contato').optional(),
    imagem,
    imagemAlt: z.string().min(5).max(100),
  }),
  painel: objeto({
    nome: texto(2, 24, 'nome curto no topo do painel'),
    legenda: texto(3, 40, 'ao lado do nome').optional(),
    grupos: lista(
      objeto({ titulo: texto(3, 24, 'grupo'), itens: lista(texto(3, 30, 'item'), 1, 5) }),
      3,
      4
    ),
    abas: lista(texto(3, 16, 'aba'), 2, 4).optional(),
    imagens: lista(foto, 3, 3).optional().describe('sem elas, aparece a foto do hero, larga'),
  }).optional(),
  marcas: objeto({
    titulo: texto(10, 60, 'frase'),
    nomes: lista(texto(2, 16, 'nome'), 3, 5),
  }).optional(),
  pesquisa: objeto({
    titulo: texto(10, 70, 'a dor do cliente'),
    texto: texto(30, 140, 'frase grande'),
    busca: texto(5, 36, 'o que se procura'),
    imagens: lista(foto, 3, 3),
  }).optional(),
  servicos: objeto({
    titulo: texto(5, 48, 'título da seção'),
    subtitulo: texto(20, 170, 'apoio').optional(),
    menu,
    itens: lista(
      objeto({
        titulo: texto(4, 36, 'serviço ou produto'),
        texto: texto(20, 200, 'descrição').optional(),
        imagem,
        imagemAlt: z.string().min(5).max(100).optional(),
      }),
      3,
      6
    ).refine((itens) => itens.length % 3 === 0, 'use 3 ou 6 itens'),
  }),
  sobre: objeto({
    titulo: texto(5, 60, 'título da seção'),
    paragrafos: lista(texto(30, 240, 'só fatos verificáveis'), 1, 2),
    atributos: lista(texto(3, 30, 'etiqueta'), 1, 6).optional(),
    menu,
    botao: texto(6, 32, 'ação').optional(),
    nota: texto(5, 40, 'ao lado do botão').optional(),
    pedido: texto(10, 80, 'frase no alto do quadro').optional(),
    legenda: texto(10, 90, 'frase sob a foto').optional(),
    imagem: imagem.optional(),
    imagemAlt: z.string().min(5).max(100).optional(),
    imagem2: foto.optional(),
  }).optional(),
  comoFunciona: objeto({
    titulo: texto(5, 60, 'título da seção'),
    menu,
    passos: lista(
      objeto({
        rotulo: texto(2, 24, 'quem ou o quê').optional(),
        titulo: texto(5, 80, 'passo ou caso'),
        texto: texto(5, 140, 'explicação'),
      }),
      3,
      3
    ),
  }).optional(),
  relato: objeto({
    texto: texto(30, 160, 'depoimento real, com fonte'),
    autor: texto(3, 32, 'quem disse'),
    detalhe: texto(3, 60, 'cargo ou origem'),
  }).optional(),
  leque: objeto({
    titulo: texto(5, 40, 'segundo público ou linha'),
    texto: texto(30, 160, 'explicação'),
    botao: texto(6, 32, 'ação'),
    imagens: lista(foto, 4, 4),
  }).optional(),
  faq: lista(
    objeto({ pergunta: texto(10, 80, 'pergunta'), resposta: texto(20, 320, 'só dados reais') }),
    3,
    8
  ).optional(),
  cta: objeto({
    titulo: texto(10, 60, 'chamada final'),
    texto: texto(15, 180, 'apoio ou endereço'),
    botao: texto(6, 32, 'ação'),
    imagem: imagem.optional().describe('mapa estático; precisa de negocio.mapsUrl'),
    imagemAlt: z.string().min(5).max(100).optional(),
  }),
  blog: objeto({
    titulo: texto(5, 40, 'nome do blog'),
    descricao: texto(20, 120, 'sobre o que é'),
  }).optional(),
});

export const artigo = objeto({
  titulo: texto(20, 70, 'título do artigo'),
  resumo: texto(40, 140, 'resumo do card'),
  imagem,
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use AAAA-MM-DD'),
});

export const ARTIGOS = { min: 3, max: 6, corpoMinimo: 300 };

export const IMAGENS = {
  hero: [750, 400],
  sobre: [320, 230],
  servico: [320, 230],
  foto: [220, 220],
  mapa: [800, 400],
  blog: [800, 500],
  logo: [48, 48],
  pesoMaximoKB: 500,
};

export function imagensExtras(d) {
  return [
    ...[d.painel?.imagens, d.pesquisa?.imagens, d.leque?.imagens]
      .flatMap((grupo) => grupo ?? [])
      .map((f) => ['foto', f.arquivo]),
    ['foto', d.sobre?.imagem2?.arquivo],
    ['mapa', d.cta.imagem],
  ];
}

// O gerador de extremos não sabe nomes de arquivo dos blocos deste modelo.
export function extremo(d, modo) {
  const f = (i) => ({ arquivo: `foto-${i}.webp`, alt: 'Foto de exemplo' });
  if (modo === 'curto') return;
  delete d.negocio.horarios; // este modelo não mostra horários nem nota
  delete d.negocio.avaliacao;
  d.painel.imagens = [f(1), f(2), f(3)];
  d.pesquisa.imagens = [f(4), f(5), f(6)];
  d.leque.imagens = [f(1), f(2), f(3), f(4)];
  d.sobre.imagem = 'sobre.webp';
  d.sobre.imagem2 = f(5);
  d.negocio.mapsUrl = 'https://maps.google.com/';
  d.negocio.cnpj = '00.000.000/0001-00';
  d.negocio.email = 'contato.comercial.da.empresa@exemplo.com.br';
  d.cta.imagem = 'hero.webp';
}

export const CONTRASTE = [
  ['#ffffff', 'marca'],
  ['#ffffff', 'marcaEscura'],
  ['textoDestaque', 'destaque'],
  ['titulo', '#ffffff'],
  ['titulo', 'areia'],
  ['#5f5f5f', 'areia'],
];
