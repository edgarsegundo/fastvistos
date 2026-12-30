// Repaginação: os endereços do site antigo passam a levar ao site novo (301 no nginx).
//   empresas/<slug>/redirecionamentos.json  { "origem": "https://antigo/", "rotas": { "/quem-somos.php": "/#sobre" } }
// Os destinos podem ser editados à mão; coletar de novo não os troca.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, pastaDados } from './conteudo.mjs';

export const arquivoDe = (slug) => path.join(pastaDados(slug), 'redirecionamentos.json');
const capturaDe = (slug) => path.join(RAIZ, 'fabrica/revisoes', slug, 'conteudo/conteudo.json');
export const temCaptura = (slug) => fs.existsSync(capturaDe(slug));
export const lerRedirecionamentos = (slug) =>
  fs.existsSync(arquivoDe(slug)) ? JSON.parse(fs.readFileSync(arquivoDe(slug), 'utf8')) : null;

const semWww = (host) => host.replace(/^www\./, '');
// o que vai para o nginx: caminho já codificado, sem aspas, barra invertida, "$", ";" ou espaço
const ORIGEM = /^\/[A-Za-z0-9%._~\-/+,=&?()!*'@:]*$/;
const DESTINO = /^\/(?!\/)[A-Za-z0-9%._~\-/#]*$/;
const ARQUIVO =
  /\.(pdf|jpe?g|png|gif|webp|svg|ico|css|js|xml|json|txt|zip|docx?|xlsx?|mp4|woff2?)$/i;
// já existem no site novo
const FICAM = new Set(['/', '/privacidade/', '/blog/']);
const comBarra = (caminho) => caminho.replace(/\/?$/, '/');

function destinoSugerido(caminho) {
  if (/privacidade|privacy/i.test(caminho)) return '/privacidade/';
  if (/^\/(blog|noticias|artigos)\b/i.test(caminho)) return '/blog/';
  return '/';
}

/** Caminho (com a consulta) de um endereço do site antigo, ou null se não precisa de redirecionamento. */
export function rotaDe(endereco, origem) {
  let url;
  try {
    url = new URL(endereco, origem);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || semWww(url.host) !== semWww(new URL(origem).host))
    return null;
  if (ARQUIVO.test(url.pathname)) return null;
  for (const chave of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid|gclid)/i.test(chave)) url.searchParams.delete(chave); // rastreio não muda a página
  }
  const consulta = url.search;
  if (!consulta && FICAM.has(comBarra(url.pathname))) return null; // com ou sem a barra final
  return url.pathname + consulta;
}

async function doSitemap(origem) {
  const achados = [];
  const fila = [new URL('/sitemap.xml', origem).href, new URL('/sitemap_index.xml', origem).href];
  const vistos = new Set();
  while (fila.length && vistos.size < 12 && achados.length < 500) {
    const url = fila.shift();
    if (vistos.has(url)) continue;
    vistos.add(url);
    try {
      const resposta = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!resposta.ok) continue;
      for (const [, loc] of (await resposta.text()).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
        const endereco = loc.replaceAll('&amp;', '&');
        (/sitemap[^/]*\.xml$/i.test(endereco) ? fila : achados).push(endereco);
      }
    } catch {
      /* sem sitemap: ficam os links que a captura viu */
    }
  }
  return achados;
}

/** Junta os endereços da captura do site antigo (e do sitemap dele) com o que já estava no arquivo. */
export async function coletar(slug) {
  const anterior = lerRedirecionamentos(slug);
  const captura = temCaptura(slug) ? JSON.parse(fs.readFileSync(capturaDe(slug), 'utf8')) : null;
  const origem = anterior?.origem ?? captura?.paginas?.[0]?.url ?? captura?.origem;
  if (!origem)
    throw new Error(
      `"${slug}" não tem captura de site antigo (fabrica/revisoes/${slug}/conteudo/)`
    );
  const enderecos = [
    ...(captura?.paginas ?? []).flatMap((p) => [p.url, ...(p.links ?? []).map((l) => l.href)]),
    ...(await doSitemap(origem)),
  ];
  const rotas = { ...anterior?.rotas };
  for (const endereco of enderecos) {
    const rota = rotaDe(endereco, origem);
    if (rota) rotas[rota] ??= destinoSugerido(rota);
  }
  const resultado = { origem: new URL('/', origem).href, rotas };
  fs.writeFileSync(arquivoDe(slug), JSON.stringify(resultado, null, 2) + '\n');
  return resultado;
}

export const dominioAntigoDiferente = (dados, dominio) =>
  semWww(new URL(dados.origem).host) !== semWww(dominio);

const escapar = (texto) => texto.replace(/[.*+?^()|[\]\\]/g, '\\$&');

/** Trechos do nginx: o `map` (fora dos server) e o `if` (dentro do server sem www). Tudo por regex:
 *  chaves longas não estouram o map_hash e utm no fim do endereço não atrapalha. */
export function trechosNginx(siteId, dominio, rotas) {
  const variavel = `$antigo_${siteId.replace(/-/g, '_')}`;
  const regras = [];
  const recusadas = [];
  for (const [origem, destino] of Object.entries(rotas)) {
    if (!destino) continue; // destino vazio: o dono decidiu não redirecionar
    if (!ORIGEM.test(origem) || !DESTINO.test(destino)) {
      recusadas.push(`${origem} -> ${destino} (caractere não aceito)`);
      continue;
    }
    const [caminho, consulta] = origem.split(/\?(.*)/s);
    const padrao =
      consulta !== undefined
        ? `^${escapar(caminho)}\\?${escapar(consulta)}(&|$)`
        : `^${escapar(caminho.replace(/(.)\/$/, '$1'))}${caminho === '/' ? '' : '/?'}(\\?|$)`;
    const chegada = destino.split('#')[0];
    const casa = new RegExp(padrao);
    if (casa.test(chegada) || casa.test(comBarra(chegada))) {
      // "/blog" -> "/blog/": o nginx já põe a barra sozinho; qualquer outro caso é engano de quem editou
      if (!FICAM.has(chegada) || chegada !== comBarra(origem))
        recusadas.push(`${origem} -> ${destino} (redirecionaria sem fim)`);
      continue;
    }
    regras.push({ origem, destino, chegada, padrao, casa, consulta });
  }
  // o destino não pode cair em outra regra: duas apontando uma para a outra também não terminam
  const linhas = [];
  for (const r of regras) {
    if (regras.some((o) => o.casa.test(r.chegada) || o.casa.test(comBarra(r.chegada)))) {
      recusadas.push(`${r.origem} -> ${r.destino} (o destino também é redirecionado)`);
      continue;
    }
    // endereço com consulta vem antes do mesmo caminho sem consulta: o nginx usa o primeiro que casar
    linhas.push({
      peso: r.consulta === undefined ? 1 : 0,
      texto: `    "~${r.padrao}" "${r.destino}";`,
    });
  }
  linhas.sort((a, b) => a.peso - b.peso);
  return {
    total: linhas.length,
    recusadas,
    mapa: `map $request_uri ${variavel} {\n    default "";\n${linhas.map((l) => l.texto).join('\n')}\n}\n`,
    servidor: `    if (${variavel}) {\n        return 301 https://${dominio}${variavel};\n    }\n`,
  };
}

/** Põe (ou troca) os redirecionamentos no .conf do site, entre marcas. */
export function aplicarNoConf(conf, siteId, dominio, rotas) {
  const { total, recusadas, mapa, servidor } = trechosNginx(siteId, dominio, rotas);
  const marca = (parte, fim) => `# ${fim ? 'fim ' : ''}redirecionamentos ${siteId} (${parte})`;
  for (const parte of ['mapa', 'servidor']) {
    const [a, b] = [marca(parte), marca(parte, true)].map((m) => m.replace(/[()]/g, '\\$&'));
    conf = conf.replace(new RegExp(`[ \\t]*${a}\\n[\\s\\S]*?${b}\\n`, 'g'), '');
  }
  if (!total) return { conf, total, recusadas };
  // o server que serve os arquivos é o que tem "root" no nível dele, com o domínio sem www
  const nome = dominio.replaceAll('.', '\\.');
  const alvo = new RegExp(
    `(^[ \\t]*server_name[ \\t]+${nome};[ \\t]*\\n(?:(?!^server\\b)[\\s\\S])*?^[ \\t]*root[ \\t][^\\n]*\\n)`,
    'm'
  );
  if (!alvo.test(conf))
    throw new Error(`não achei o server de ${dominio} com "root" neste arquivo`);
  conf = conf.replace(
    alvo,
    (bloco) => `${bloco}    ${marca('servidor')}\n${servidor}    ${marca('servidor', true)}\n`
  );
  return { conf: `${marca('mapa')}\n${mapa}${marca('mapa', true)}\n${conf}`, total, recusadas };
}
