// Restrições do template fastvistos: a fonte da verdade para escrever o conteúdo de uma empresa.
// Cada limite vale porque o layout foi testado nele (`node isca.mjs testar-template fastvistos`).
// Mudou um limite ou um bloco? Rode o teste de novo.
import { z } from 'zod';

export const MAIOR_PALAVRA = 18; // palavra mais longa que isso estoura colunas no celular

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
const cor = z.string().regex(/^#[0-9a-f]{6}$/i, 'use o formato #rrggbb');
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'use HH:MM');
const turnos = lista(z.tuple([hora, hora]), 0, 2).optional();
const imagem = z.string().regex(/^[a-z0-9-]+\.(webp|jpg|png|svg)$/, 'nome de arquivo simples');
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO';

export const dados = z
  .object({
    template: z.literal('fastvistos'),
    cores: z
      .object({
        marca: cor.describe('fundo do topo e links; texto branco por cima'),
        marcaEscura: cor.describe('segundo tom do degradê'),
        destaque: cor.describe('botões e bordas'),
        textoDestaque: cor.describe('texto sobre o destaque'),
        titulo: cor.describe('títulos sobre fundo branco'),
      })
      .strict(),
    negocio: z
      .object({
        nome: texto(2, 40, 'nome fantasia'),
        categoria: texto(3, 30, 'ex.: Pizzaria'),
        tipoSchema: z
          .string()
          .regex(/^[A-Za-z]+$/)
          .optional(),
        cidade: texto(2, 32, 'cidade-sede'),
        uf: z.enum(UFS.split(' ')),
        telefone: z.string(),
        logradouro: texto(5, 60, 'rua e número').optional(),
        bairro: texto(2, 40, 'bairro').optional(),
        cep: z
          .string()
          .regex(/^\d{5}-?\d{3}$/)
          .optional(),
        coordenadas: z
          .object({ lat: z.number().min(-34).max(6), lng: z.number().min(-74).max(-34) })
          .strict()
          .optional(),
        mapsUrl: z.string().url().startsWith('https://').optional(),
        logo: imagem.optional(),
        horarios: z
          .object({
            dom: turnos,
            seg: turnos,
            ter: turnos,
            qua: turnos,
            qui: turnos,
            sex: turnos,
            sab: turnos,
          })
          .strict()
          .optional(),
        avaliacao: z
          .object({ nota: z.number().min(1).max(5), total: z.number().int().min(1) })
          .strict()
          .optional(),
      })
      .strict(),
    seo: z
      .object({
        titulo: texto(20, 60, 'título da aba e do compartilhamento'),
        descricao: texto(60, 160, 'resumo no compartilhamento'),
      })
      .strict(),
    hero: z
      .object({
        chamada: texto(10, 40, 'frase curta acima do título'),
        titulo: texto(12, 48, 'promessa principal'),
        subtitulo: texto(20, 80, 'complemento do título'),
        botao: texto(8, 32, 'ação principal'),
        imagem,
        imagemAlt: z.string().min(5).max(100),
      })
      .strict(),
    problema: z
      .object({
        titulo: texto(10, 50, 'a dor do cliente'),
        itens: lista(
          z.object({ titulo: texto(8, 40, 'dor'), texto: texto(40, 140, 'explicação') }).strict(),
          3,
          3
        ),
      })
      .strict()
      .optional(),
    servicos: z
      .object({
        titulo: texto(5, 40, 'título da seção'),
        itens: lista(
          z
            .object({
              rotulo: texto(3, 24, 'etiqueta'),
              titulo: texto(5, 36, 'serviço ou produto'),
              texto: texto(20, 110, 'descrição'),
              topicos: lista(texto(3, 32, 'item'), 3, 3),
              imagem,
            })
            .strict(),
          3,
          6
        ).refine((itens) => itens.length % 3 === 0, 'use 3 ou 6 itens'),
      })
      .strict(),
    comoFunciona: z
      .object({
        titulo: texto(5, 40, 'título da seção'),
        passos: lista(
          z.object({ titulo: texto(5, 32, 'passo'), texto: texto(20, 100, 'explicação') }).strict(),
          3,
          3
        ),
      })
      .strict()
      .optional(),
    sobre: z
      .object({
        titulo: texto(5, 40, 'título da seção'),
        subtitulo: texto(15, 70, 'frase de abertura'),
        paragrafos: lista(texto(60, 320, 'só fatos verificáveis'), 1, 3),
        atributos: lista(texto(3, 30, 'ex.: Aceita Pix (só se confirmado)'), 1, 6).optional(),
        imagem,
      })
      .strict()
      .optional(),
    faq: lista(
      z
        .object({ pergunta: texto(10, 80, 'pergunta'), resposta: texto(20, 320, 'só dados reais') })
        .strict(),
      3,
      8
    ).optional(),
    cta: z
      .object({
        titulo: texto(10, 48, 'chamada final'),
        texto: texto(15, 100, 'apoio'),
        botao: texto(8, 32, 'ação'),
      })
      .strict(),
    blog: z
      .object({
        titulo: texto(5, 40, 'nome do blog'),
        descricao: texto(20, 120, 'sobre o que é'),
      })
      .strict()
      .optional(),
  })
  .strict();

export const artigo = z
  .object({
    titulo: texto(20, 70, 'título do artigo'),
    resumo: texto(40, 140, 'resumo do card'),
    imagem,
    data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use AAAA-MM-DD'),
  })
  .strict();

export const ARTIGOS = { min: 3, max: 6, corpoMinimo: 300 };

// Imagens: largura e altura mínimas em pixels.
export const IMAGENS = {
  hero: [800, 600],
  sobre: [800, 600],
  servico: [288, 288],
  blog: [800, 500],
  logo: [48, 48],
  pesoMaximoKB: 500,
};

// Pares [texto, fundo] com contraste mínimo de 4,5:1 (WCAG AA).
export const CONTRASTE = [
  ['#ffffff', 'marca'],
  ['#ffffff', 'marcaEscura'],
  ['textoDestaque', 'destaque'],
  ['titulo', '#ffffff'],
];
