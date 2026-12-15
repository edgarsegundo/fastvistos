// Template ea: mesmos campos e limites do fastvistos; muda o visual.
// Se este layout precisar de limites próprios, sobrescreva aqui e rode `node isca.mjs testar-template ea`.
import { z } from 'zod';
import * as base from '../fastvistos/schema.mjs';

export * from '../fastvistos/schema.mjs';
export const dados = base.dados.extend({ template: z.literal('ea') });
