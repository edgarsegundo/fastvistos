// Restrições do template dentista5, inspirado no mindbloom.com (foto de ponta a ponta, "sol" em degradê; um único profissional). Fonte da verdade para o conteúdo.
// Mudou um limite ou um bloco? Rode `node isca.mjs testar-template dentista5`.
import { z } from 'zod';
import {
  dados as comum,
  artigo,
  ARTIGOS,
  CONTRASTE,
  MAIOR_PALAVRA,
} from '../fastvistos/schema.mjs';

export { artigo, ARTIGOS, CONTRASTE, MAIOR_PALAVRA };

export const AREA = 'dentista'; // kit de conteúdo em areas/dentista/

export const ICONES = [
  'limpeza',
  'restauracao',
  'clareamento',
  'extracao',
  'canal',
  'protese',
  'implante',
  'aparelho',
  'infantil',
  'dente',
];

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
const imagem = z.string().regex(/^[a-z0-9-]+\.(webp|jpg|png)$/, 'nome de arquivo simples');

const { template, cores, negocio, seo, hero, faq, cta, blog } = comum.shape;

export const dados = z
  .object({
    template: z.literal('dentista5'),
    cores,
    negocio,
    seo,
    hero,
    profissional: z
      .object({
        nome: texto(3, 40, 'como o profissional se apresenta, ex.: Dra. Ana Souza').optional(),
        cro: z
          .string()
          .regex(/^\d{3,6}$/, 'só os números do CRO; a UF vem de negocio.uf')
          .optional(),
        foto: imagem.optional(),
      })
      .strict(),
    servicos: z
      .object({
        titulo: texto(5, 40, 'título da seção'),
        itens: z
          .array(
            z
              .object({
                titulo: texto(5, 36, 'tratamento'),
                texto: texto(20, 120, 'descrição sem promessa de resultado nem preço'),
                icone: z.enum(ICONES),
              })
              .strict()
          )
          .min(3)
          .max(6)
          .refine((itens) => itens.length % 3 === 0, 'use 3 ou 6 itens'),
      })
      .strict(),
    sobre: z
      .object({
        titulo: texto(5, 40, 'título da seção'),
        paragrafos: z.array(texto(60, 320, 'só fatos verificáveis')).min(1).max(2),
      })
      .strict(),
    fotos: z
      .array(z.object({ arquivo: imagem, alt: z.string().min(5).max(100) }).strict())
      .min(20)
      .max(20)
      .optional()
      .describe(
        'na ordem: 4 linhas de destaques, cartão da conversa, cartão central, 6 tratamentos, foto grande, textura, foto redonda, 5 momentos da consulta; sem elas entram quadros de cor'
      ),
    faq,
    cta,
    blog,
  })
  .strict();

export const IMAGENS = {
  hero: [800, 600],
  profissional: [600, 750],
  blog: [800, 500],
  foto: [800, 600],
  logo: [48, 48],
  pesoMaximoKB: 500,
};

// A prévia pode ficar sem estes campos; o site próprio (promover), não.
export const PARA_PROMOVER = ['profissional.nome', 'profissional.cro'];

export function imagensExtras(d) {
  return (d.fotos ?? []).map((f) => ['foto', f.arquivo]);
}

// O gerador de extremos não sabe os nomes das fotos deste modelo.
export function extremo(d, modo) {
  if (modo === 'curto') delete d.fotos;
  else
    d.fotos = Array.from({ length: 20 }, (_, i) => i + 1).map((i) => ({ arquivo: `foto-${i}.webp`, alt: 'Foto de exemplo' }));
}
