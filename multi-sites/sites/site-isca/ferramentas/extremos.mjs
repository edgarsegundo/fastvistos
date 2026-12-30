// Gera empresas fictícias no limite mínimo e máximo do template, para provar que o layout aguenta.
import fs from 'node:fs';
import path from 'node:path';
import { SITE, lerJson, pastaDados, pastaPublica, carregarRegras } from './conteudo.mjs';

const PALAVRAS =
  'atendimento personalizado manutenção refrigeração qualidade para sua casa e empresa'.split(' ');

// Texto com exatamente n caracteres, começando por uma palavra no tamanho máximo permitido.
function frase(n, longa, limite) {
  let t = longa ? 'Eletrodomésticosgrande'.slice(0, Math.min(limite, n)) : 'Casa';
  for (let i = 0; t.length < n; i++) t += ` ${PALAVRAS[i % PALAVRAS.length]}`;
  return t.slice(0, n).replace(/\s$/, 'a');
}

// Lê os limites direto do schema zod.
function gerar(esquema, modo, limite) {
  const def = esquema._def;
  switch (def.typeName) {
    case 'ZodOptional':
      return modo === 'curto' ? undefined : gerar(def.innerType, modo, limite);
    case 'ZodEffects':
      return gerar(def.schema, modo, limite);
    case 'ZodObject':
      return Object.fromEntries(
        Object.entries(esquema.shape)
          .map(([k, v]) => [k, gerar(v, modo, limite)])
          .filter(([, v]) => v !== undefined)
      );
    case 'ZodArray': {
      const n = modo === 'curto' ? def.minLength.value : def.maxLength.value;
      return Array.from({ length: n }, () => gerar(def.type, modo, limite));
    }
    case 'ZodEnum':
      return def.values[0];
    case 'ZodString': {
      const min = def.checks.find((c) => c.kind === 'min')?.value;
      const max = def.checks.find((c) => c.kind === 'max')?.value;
      return min === undefined || max === undefined
        ? undefined
        : frase(modo === 'curto' ? min : max, modo === 'longo', limite);
    }
    default:
      return undefined;
  }
}

export async function criarExtremo(template, modo) {
  const regras = await carregarRegras(template);
  const exemplo = path.join(SITE, 'templates', template, 'exemplo');
  const modelo = lerJson(path.join(exemplo, 'dados.json'));
  const slug = `zz-teste-${modo}`;
  const dados = gerar(regras.dados, modo, regras.MAIOR_PALAVRA);

  // campos com formato próprio
  dados.template = template;
  dados.cores = modelo.cores;
  Object.assign(dados.negocio, {
    uf: 'SP',
    telefone: modo === 'curto' ? '1932221111' : '19900000000',
  });
  dados.hero.imagem = 'hero.webp';
  // só preenche as imagens que o template pede
  if (fs.existsSync(path.join(exemplo, 'imagens/servico-1.webp'))) {
    dados.servicos.itens.forEach((item, i) => (item.imagem = `servico-${(i % 3) + 1}.webp`));
  }
  if (dados.sobre && fs.existsSync(path.join(exemplo, 'imagens/sobre.webp'))) {
    dados.sobre.imagem = 'sobre.webp';
  }
  if (dados.profissional && modo === 'longo') dados.profissional.cro = '999999';
  if (modo === 'longo') {
    Object.assign(dados.negocio, {
      tipoSchema: 'LocalBusiness',
      cep: '13000-000',
      mapsUrl: 'https://maps.google.com/',
      horarios: Object.fromEntries(
        'dom seg ter qua qui sex sab'.split(' ').map((d) => [
          d,
          [
            ['08:00', '12:00'],
            ['13:30', '23:59'],
          ],
        ])
      ),
      avaliacao: { nota: 5, total: 1234567 },
    });
    delete dados.negocio.logo;
    delete dados.negocio.coordenadas;
  }

  regras.extremo?.(dados, modo); // campos que só o template conhece

  fs.mkdirSync(path.join(pastaDados(slug), 'blog'), { recursive: true });
  fs.cpSync(path.join(exemplo, 'imagens'), pastaPublica(slug), { recursive: true });
  fs.writeFileSync(path.join(pastaDados(slug), 'dados.json'), JSON.stringify(dados, null, 2));
  fs.writeFileSync(path.join(pastaDados(slug), 'meta.json'), JSON.stringify({ demo: true }));
  if (dados.blog) {
    const { min, max } = regras.ARTIGOS;
    for (let i = 1; i <= (modo === 'curto' ? min : max); i++) {
      const campo = (k) => gerar(regras.artigo.shape[k], modo, regras.MAIOR_PALAVRA);
      fs.writeFileSync(
        path.join(pastaDados(slug), 'blog', `artigo-${i}.md`),
        `---\ntitulo: ${campo('titulo')}\nresumo: ${campo('resumo')}\nimagem: blog-1.webp\ndata: 2026-01-0${i}\n---\n## ${frase(60, true, regras.MAIOR_PALAVRA)}\n\n${frase(400, true, regras.MAIOR_PALAVRA)}\n\n- ${frase(90, true, regras.MAIOR_PALAVRA)}\n`
      );
    }
  }
  return slug;
}
