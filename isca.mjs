#!/usr/bin/env node
// Sites-isca (site.ea.tv.br/<empresa>/). Plano completo em site-isca/plano.md.
// Um site é visual (templates/<nome>) + kit de área (areas/<area>, declarado no schema.mjs) + dados da empresa.
//   node isca.mjs criar <slug> [--template dentista2|dentista|fastvistos|ea] [--demo]   (padrão: dentista2)
//   node isca.mjs dev
//   node isca.mjs build <slug>
//   node isca.mjs verificar <slug>        conteúdo + build + navegador + screenshots
//   node isca.mjs promover <slug> --dominio <d> [--sim]  cliente pagou: site próprio + banco
//   node isca.mjs testar-template [nome]  prova o layout nos limites mínimo e máximo
//   node isca.mjs publicar <slug> [--ensaio]  verifica e envia para o VPS
//   node isca.mjs redirecionar <slug>     prévia vendida passa a levar ao domínio do cliente
//   node isca.mjs retirar <slug>          tira do ar, mantendo os arquivos
//   node isca.mjs enderecos <slug>        repaginação: lista os endereços do site antigo e para onde vão
//   node isca.mjs nginx <slug> <site.conf>  grava os redirecionamentos 301 no .conf do domínio
//   node isca.mjs foto <slug> <nome> "busca" [índice] | logo <slug> <arquivo|url>
//   node isca.mjs escolhas <slug> [--aplicar] [--local]  o que o cliente salvou na prévia
//   node isca.mjs ver <slug>                  abre no navegador como vai ficar, sem publicar
//   node isca.mjs studio <slug> exportar|salvar|descartar  ajuste visual feito pelo painel
//   node isca.mjs listar | remover <slug> --sim
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { spawn, spawnSync } from 'node:child_process';
import {
  RAIZ,
  SITE,
  carregarRegras,
  lerJson,
  lerMeta,
  pastaArea,
  pastaDados,
  pastaPublica,
  validarConteudo,
} from './multi-sites/sites/site-isca/ferramentas/conteudo.mjs';
import {
  SAIDA,
  verificarNoNavegador,
} from './multi-sites/sites/site-isca/ferramentas/navegador.mjs';
import {
  ENVIOS,
  URL_BASE,
  confirmarNoAr,
  enviar,
  redirecionar,
  retirarDoAr,
} from './multi-sites/sites/site-isca/ferramentas/publicar.mjs';
import { baixarFoto, prepararLogo } from './multi-sites/sites/site-isca/ferramentas/imagens.mjs';
import { criarExtremo } from './multi-sites/sites/site-isca/ferramentas/extremos.mjs';
import { ENVIOS_LOCAL, escolhas } from './multi-sites/sites/site-isca/ferramentas/escolhas.mjs';
import { promover } from './multi-sites/sites/site-isca/ferramentas/promover.mjs';
import {
  aplicarNoConf,
  arquivoDe,
  coletar,
  lerRedirecionamentos,
} from './multi-sites/sites/site-isca/ferramentas/redirecionamentos.mjs';
import { editarDados, trocarImagem } from './multi-sites/sites/site-isca/ferramentas/editar.mjs';
import {
  arquivoStudio,
  descartar,
  exportar,
  salvar,
} from './multi-sites/sites/site-isca/ferramentas/studio.mjs';
import { ver } from './multi-sites/sites/site-isca/ferramentas/ver.mjs';
import { pastaProprio } from './multi-sites/sites/site-isca/ferramentas/proprio.mjs';
import {
  PASTA_DESFAZER,
  continuar,
  conversaParaPainel,
  desfazer,
  pedir,
  recusarSeNoMac,
  versaoDe,
} from './multi-sites/sites/site-isca/ferramentas/pedido.mjs';

const [comando, slug, ...resto] = process.argv.slice(2);

function sair(mensagem) {
  console.error(`❌ ${mensagem}`);
  process.exit(1);
}

function apagar(empresa) {
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(empresa)) sair(`Slug inválido: ${empresa}`);
  for (const pasta of [
    pastaDados(empresa),
    pastaPublica(empresa),
    path.join(ENVIOS_LOCAL, empresa),
    pastaProprio(empresa),
    path.join(PASTA_DESFAZER, empresa),
  ]) {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

function gravarMeta(empresa, campos) {
  const arquivo = path.join(pastaDados(empresa), 'meta.json');
  fs.writeFileSync(arquivo, JSON.stringify({ ...lerMeta(empresa), ...campos }, null, 2) + '\n');
}

function validarSlug() {
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug ?? '')) {
    sair('Informe um slug com letras minúsculas, números e hífens (2 a 41 caracteres).');
  }
  // site.ea.tv.br/assinar/ é a página de planos, servida pelo Django
  if (slug === 'assinar') sair('"assinar" é um endereço reservado.');
}

// Esqueleto de empresa real: mantém a estrutura do exemplo, sem nenhum conteúdo dele.
// Campos factuais opcionais saem (bloco desligado até alguém confirmar o dado).
function esqueleto(exemplo) {
  const dados = JSON.parse(fs.readFileSync(path.join(exemplo, 'dados.json'), 'utf-8'));
  for (const campo of [
    'tipoSchema',
    'logradouro',
    'bairro',
    'cep',
    'coordenadas',
    'mapsUrl',
    'logo',
    'horarios',
    'avaliacao',
  ]) {
    delete dados.negocio[campo];
  }
  delete dados.sobre?.atributos;

  const vazio = (valor, chave) => {
    if (Array.isArray(valor)) return valor.map((item) => vazio(item, chave));
    if (valor && typeof valor === 'object') {
      return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, vazio(v, k)]));
    }
    return chave === 'template' || chave === 'imagem' ? valor : 'PREENCHER';
  };
  return vazio(dados);
}

// Kit genérico (areas/generico): estrutura do exemplo do visual, tudo PREENCHER, mais os textos neutros do
// kit nos campos que o visual tiver. Blocos que só valem com prova real não vêm.
function generico(exemplo) {
  const dados = esqueleto(exemplo);
  for (const bloco of ['marcas', 'relato', 'leque', 'pesquisa']) delete dados[bloco];
  const kit = lerJson(path.join(SITE, 'areas/generico/base.json'));
  for (const [bloco, campos] of Object.entries(kit)) {
    if (dados[bloco])
      dados[bloco] = Array.isArray(campos) ? campos : { ...dados[bloco], ...campos };
  }
  return dados;
}

// Kit de área (areas/<area>): nasce quase pronto (artigos inclusos), só os dados do cliente ficam PREENCHER.
// Cores (do visual) e hero (do kit) saem do slug, para dois sites do mesmo ramo não ficarem iguais.
async function usarKit(template, area, slug, publico) {
  const dados = { template, ...lerJson(path.join(area, 'base.json')) };
  const sorteio = crypto.createHash('sha256').update(slug).digest();
  const paletas = lerJson(path.join(SITE, 'templates', template, 'paletas.json'));
  dados.cores = paletas[sorteio[0] % paletas.length];
  const heros = fs
    .readdirSync(path.join(area, 'heros'))
    .filter((f) => /\.(webp|jpe?g|png)$/i.test(f))
    .sort();
  if (!heros.length) sair(`Sem imagens em ${path.relative(RAIZ, area)}/heros/`);
  const hero = heros[sorteio[1] % heros.length];
  await sharp(path.join(area, 'heros', hero))
    .rotate()
    .resize(1600, 1200, { fit: 'cover', position: 'attention' })
    .webp({ quality: 76 })
    .toFile(path.join(publico, 'hero.webp'));
  fs.cpSync(path.join(area, 'blog'), path.join(pastaDados(slug), 'blog'), { recursive: true });
  fs.cpSync(path.join(area, 'imagens'), publico, { recursive: true });
  return dados;
}

// O Astro guarda em cache a lista de páginas no dev. Ao mudar algo em empresas/, "tocar" o
// módulo que lê as empresas faz a lista ser refeita sem reiniciar o servidor.
function dev() {
  const empresas = path.join(SITE, 'empresas');
  fs.mkdirSync(empresas, { recursive: true });
  let espera;
  fs.watch(empresas, { recursive: true }, () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      const agora = new Date();
      fs.utimesSync(path.join(SITE, 'comum/empresas.ts'), agora, agora);
    }, 300);
  });
  const env = { ...process.env, SITE_ID: 'site-isca', ISCA_RECEPTOR_PORTA: '3911', PORTA: '3911' };
  // receptor do "Personalize seu site", gravando só nesta máquina
  const receptor = spawn('node', [path.join(SITE, 'ferramentas/receber.mjs')], {
    env: {
      ...env,
      SITE_DIR: path.join(RAIZ, 'public/site-isca'),
      ENVIOS_DIR: ENVIOS_LOCAL,
      ENVIOS_DEV: '1',
    },
    stdio: 'inherit',
  });
  process.on('exit', () => receptor.kill());
  for (const sinal of ['SIGINT', 'SIGTERM']) process.on(sinal, () => process.exit(0));
  spawn('npx', ['astro', 'dev'], { cwd: RAIZ, env, stdio: 'inherit' }).on('exit', (codigo) =>
    process.exit(codigo ?? 0)
  );
}

function astro(empresa) {
  const env = { ...process.env, SITE_ID: 'site-isca', EMPRESA: empresa };
  const { status } = spawnSync('npx', ['astro', 'build'], {
    cwd: RAIZ,
    env,
    stdio: 'pipe',
    encoding: 'utf-8',
  });
  if (status !== 0) return false;
  // O sitemap listaria todas as empresas: um cliente não pode descobrir os outros.
  const dist = path.join(RAIZ, 'dist/site-isca');
  for (const arquivo of fs.readdirSync(dist).filter((n) => n.startsWith('sitemap'))) {
    fs.rmSync(path.join(dist, arquivo));
  }
  return true;
}

function existente() {
  validarSlug();
  if (!fs.existsSync(path.join(pastaDados(slug), 'dados.json')))
    sair(`Empresa não encontrada: ${slug}`);
}

// Conteúdo dentro das restrições -> build. Devolve false (já explicando) se algo falhar.
async function construir(empresa) {
  const problemas = await validarConteudo(empresa);
  if (problemas.length) {
    console.error(`❌ "${empresa}" não está pronta:\n   - ${problemas.join('\n   - ')}`);
    return false;
  }
  if (!astro(empresa)) {
    console.error(
      `❌ O build de "${empresa}" falhou. Detalhes: SITE_ID=site-isca EMPRESA=${empresa} npx astro build`
    );
    return false;
  }
  aplicarStudio(empresa, path.join(RAIZ, 'dist/site-isca'));
  return true;
}

// a home ajustada no studio vale no lugar da gerada; ela é uma página salva, então o
// "paralaxe desligado" tem de ser marcado nela
function aplicarStudio(empresa, saida) {
  if (!fs.existsSync(arquivoStudio(empresa))) return;
  let html = fs.readFileSync(arquivoStudio(empresa), 'utf-8');
  if (lerJson(path.join(pastaDados(empresa), 'dados.json')).paralaxe === false)
    html = html.replace(/<html\b/i, '<html data-sem-paralaxe');
  fs.writeFileSync(path.join(saida, empresa, 'index.html'), html);
  console.log(`ℹ️  "${empresa}": a página inicial é a ajustada no studio (studio.html).`);
}

async function verificar(empresa, opcoes) {
  if (!(await construir(empresa))) return false;
  const problemas = await verificarNoNavegador(empresa, opcoes);
  if (problemas.length) {
    console.error(`❌ "${empresa}" reprovada no navegador:\n   - ${problemas.join('\n   - ')}`);
    return false;
  }
  console.log(`✅ "${empresa}" aprovada.`);
  return true;
}

if (comando === 'criar') {
  validarSlug();
  const i = resto.indexOf('--template');
  const template = i >= 0 ? resto[i + 1] : 'dentista2';
  const pastaTemplate = path.join(SITE, 'templates', String(template));
  const exemplo = path.join(pastaTemplate, 'exemplo');
  if (!fs.existsSync(exemplo)) sair(`Template sem exemplo: ${template}`);

  const dados = path.join(SITE, 'empresas', slug);
  const publico = path.join(RAIZ, 'public/site-isca', slug);
  if (fs.existsSync(dados) || fs.existsSync(publico)) sair(`A empresa "${slug}" já existe.`);

  if (resto.includes('--demo')) {
    fs.cpSync(path.join(exemplo, 'dados.json'), path.join(dados, 'dados.json'));
    fs.cpSync(path.join(exemplo, 'blog'), path.join(dados, 'blog'), { recursive: true });
    fs.cpSync(path.join(exemplo, 'imagens'), publico, { recursive: true });
    console.log(`✅ Demonstração criada com conteúdo FICTÍCIO (não usar para empresa real).`);
  } else {
    fs.mkdirSync(path.join(dados, 'blog'), { recursive: true });
    fs.mkdirSync(publico, { recursive: true });
    const regras = await carregarRegras(template);
    const conteudo = regras.AREA
      ? await usarKit(template, pastaArea(regras), slug, publico)
      : generico(exemplo);
    fs.writeFileSync(path.join(dados, 'dados.json'), JSON.stringify(conteudo, null, 2) + '\n');
    console.log(
      `✅ Criada com o kit "${regras.AREA ?? 'generico'}". Preencha usando como referência:`
    );
    console.log(`   ${path.relative(RAIZ, exemplo)}/`);
  }
  const meta = { criada: new Date().toISOString(), demo: resto.includes('--demo') };
  fs.writeFileSync(path.join(dados, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`   ${path.relative(RAIZ, dados)}\n   ${path.relative(RAIZ, publico)}`);
} else if (comando === 'dev') {
  dev();
} else if (comando === 'build') {
  existente();
  if (!(await construir(slug))) process.exit(1);
  console.log(`✅ Gerado em dist/site-isca/${slug}/`);
} else if (comando === 'verificar') {
  existente();
  if (!(await verificar(slug))) process.exit(1);
  console.log(`   Screenshots: ${path.relative(RAIZ, path.join(SAIDA, slug))}/`);
} else if (comando === 'publicar') {
  existente();
  const ensaio = resto.includes('--ensaio');
  if (lerMeta(slug).demo)
    sair(`"${slug}" é uma demonstração com conteúdo fictício: não pode ser publicada.`);
  if (!lerJson(path.join(pastaDados(slug), 'dados.json')).blog)
    sair(
      `"${slug}" está sem blog. Todo site leva o blog com 3 artigos: escreva-os em empresas/${slug}/blog/ e acrescente "blog" ao dados.json.`
    );
  if (lerMeta(slug).redirecionada)
    sair(
      `A prévia de "${slug}" leva ao domínio do cliente. Para voltar a mostrá-la, tire do ar antes.`
    );
  if (!(await verificar(slug))) process.exit(1);
  try {
    // marca antes de enviar: um envio interrompido deixa arquivos que o "remover" precisa apagar
    if (!ensaio) gravarMeta(slug, { publicada: new Date().toISOString() });
    enviar(slug, { ensaio });
    console.log(
      ensaio ? '✅ Ensaio concluído: nada foi enviado.' : `✅ No ar: ${await confirmarNoAr(slug)}`
    );
  } catch (erro) {
    sair(`Publicação de ${URL_BASE}/${slug}/ falhou: ${erro.message}`);
  }
} else if (comando === 'redirecionar') {
  existente();
  const arquivo = path.join(pastaDados(slug), 'promocao.json');
  const dominio = fs.existsSync(arquivo) && JSON.parse(fs.readFileSync(arquivo, 'utf-8')).dominio;
  if (!dominio) sair(`"${slug}" ainda não foi promovida: não há domínio para onde levar.`);
  const url = process.env.ISCA_DOMINIO_URL || `https://${dominio}/`;
  try {
    // só troca a prévia por um redirecionamento se o site do cliente já responde
    const resposta = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!resposta.ok) throw new Error(`respondeu ${resposta.status}`);
  } catch (erro) {
    sair(`${url} ainda não está no ar (${erro.message}). Publique no domínio primeiro.`);
  }
  try {
    const agora = new Date().toISOString();
    // marca antes: um envio interrompido deixa arquivos que o "remover" precisa apagar
    gravarMeta(slug, { publicada: lerMeta(slug).publicada || agora, redirecionada: agora });
    redirecionar(slug, url);
  } catch (erro) {
    sair(`Não consegui redirecionar: ${erro.message}`);
  }
  console.log(`✅ a prévia de "${slug}" agora leva para ${url}`);
} else if (comando === 'retirar') {
  existente();
  try {
    retirarDoAr(slug);
  } catch (erro) {
    sair(`Não consegui tirar do ar: ${erro.message}`);
  }
  gravarMeta(slug, { publicada: undefined, redirecionada: undefined });
  console.log(`✅ "${slug}" retirada do ar. Os arquivos continuam nesta máquina.`);
} else if (comando === 'foto' || comando === 'logo') {
  existente();
  try {
    if (comando === 'foto') {
      const { arquivo, fonte } = await baixarFoto(slug, ...resto);
      console.log(`✅ ${path.relative(RAIZ, arquivo)}  (${fonte})`);
    } else {
      console.log(`✅ ${path.relative(RAIZ, await prepararLogo(slug, resto[0]))}`);
    }
  } catch (erro) {
    sair(erro.message);
  }
} else if (comando === 'editar' || comando === 'imagem') {
  existente();
  try {
    recusarSeNoMac(slug);
    if (comando === 'editar') await editarDados(slug, resto[0]);
    else await trocarImagem(slug, resto[0], resto[1]);
    console.log('✅ Gravado no Mac. Para valer na prévia, publique de novo.');
  } catch (erro) {
    sair(erro.message);
  }
} else if (comando === 'ver') {
  existente();
  try {
    const url = await ver(slug, (saida) => aplicarStudio(slug, saida));
    if (!process.env.ISCA_SEM_ABRIR) spawnSync('open', [url]);
    console.log(`✅ Aberto no navegador do Mac (vale por 30 minutos): ${url}`);
  } catch (erro) {
    sair(erro.message);
  }
} else if (comando === 'studio') {
  // usado pelo executor: exportar <saida.json> | salvar <pagina.html> <base> | descartar
  existente();
  const [acao, arquivo, base] = resto;
  try {
    if (acao === 'salvar' || acao === 'descartar') recusarSeNoMac(slug);
    if (acao === 'exportar') {
      const versao = versaoDe(slug); // lida antes do build: mudança no meio recarrega de novo
      fs.writeFileSync(arquivo, JSON.stringify({ ...(await exportar(slug)), versao }));
    }
    else if (acao === 'salvar')
      console.log(`base: ${salvar(slug, fs.readFileSync(arquivo, 'utf-8'), base)}`);
    else if (acao === 'descartar') descartar(slug);
    else sair('Use: studio <slug> exportar <saida.json> | salvar <pagina.html> <base> | descartar');
  } catch (erro) {
    sair(erro.message);
  }
} else if (comando === 'pedir' || comando === 'desfazer') {
  // usado pelo executor: pedir <slug> <pedido.json> <saida.json> | desfazer <slug> <saida.json>
  existente();
  const saida = comando === 'pedir' ? resto[1] : resto[0];
  let comparacao = null;
  try {
    if (comando === 'pedir') comparacao = await pedir(slug, lerJson(resto[0]));
    else desfazer(slug);
    const ultimo = conversaParaPainel(slug).pedidos.at(-1);
    console.log(comando === 'pedir' ? (ultimo?.resposta ?? '✅ Feito.') : '✅ Pedido desfeito.');
  } catch (erro) {
    console.error(`❌ ${erro.message}`);
    process.exitCode = 1;
  }
  if (saida)
    fs.writeFileSync(saida, JSON.stringify({ conversa: conversaParaPainel(slug), comparacao }));
} else if (comando === 'continuar') {
  // a conversa do "Pedir ao Claude" no Terminal (o executor abre; também dá para rodar à mão)
  existente();
  try {
    await continuar(slug);
  } catch (erro) {
    sair(erro.message);
  }
} else if (comando === 'escolhas') {
  existente();
  try {
    await escolhas(slug, {
      remoto: ENVIOS,
      local: resto.includes('--local'),
      aplicar: resto.includes('--aplicar'),
    });
  } catch (erro) {
    sair(erro.message);
  }
} else if (comando === 'promover') {
  existente();
  if (lerMeta(slug).demo)
    sair(`"${slug}" é uma demonstração com conteúdo fictício: não pode ser promovida.`);
  const opcao = (nome) => {
    const i = resto.indexOf(`--${nome}`);
    return i >= 0 ? resto[i + 1] : undefined;
  };
  if (fs.existsSync(arquivoStudio(slug)))
    console.log('⚠️  Os ajustes do studio (studio.html) NÃO vão para o site promovido.');
  try {
    const siteId = await promover(slug, {
      dominio: opcao('dominio'),
      siteId: opcao('site-id'),
      email: opcao('email'),
      sim: resto.includes('--sim'),
    });
    if (siteId) gravarMeta(slug, { promovida: siteId });
  } catch (erro) {
    sair(erro.message);
  }
} else if (comando === 'enderecos') {
  existente();
  try {
    const { origem, rotas } = await coletar(slug);
    for (const [de, para] of Object.entries(rotas))
      console.log(`   ${de}  →  ${para || '(não redirecionar)'}`);
    console.log(
      `${Object.keys(rotas).length} endereço(s) de ${origem}. Ajuste os destinos em ${path.relative(RAIZ, arquivoDe(slug))} (vazio não redireciona).`
    );
  } catch (erro) {
    sair(erro.message);
  }
} else if (comando === 'nginx') {
  existente();
  const [conf] = resto;
  if (!conf || !fs.existsSync(conf))
    sair('Informe o .conf do domínio: node isca.mjs nginx <slug> <arquivo.conf>');
  const registro = path.join(pastaDados(slug), 'promocao.json');
  const promocao = fs.existsSync(registro) ? lerJson(registro) : null;
  if (!promocao?.dominio) sair(`"${slug}" ainda não foi promovida.`);
  try {
    const dados = lerRedirecionamentos(slug);
    if (!dados) sair(`Sem lista de endereços: rode node isca.mjs enderecos ${slug}.`);
    const r = aplicarNoConf(
      fs.readFileSync(conf, 'utf8'),
      promocao.siteId,
      promocao.dominio,
      dados.rotas
    );
    fs.writeFileSync(conf, r.conf);
    if (r.recusadas.length)
      console.log(`⚠️  Ficaram de fora, trate à mão:\n   ${r.recusadas.join('\n   ')}`);
    console.log(
      `✅ ${r.total} redirecionamento(s) em ${conf}.\n   Commit no reverse-proxy-config; na VPS: git pull && docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload`
    );
  } catch (erro) {
    sair(erro.message);
  }
} else if (comando === 'testar-template') {
  const template = slug ?? 'fastvistos';
  let ok = true;
  for (const modo of ['curto', 'longo']) {
    const empresa = await criarExtremo(template, modo);
    const passou = await verificar(empresa);
    ok &&= passou;
    // em caso de falha os arquivos ficam, para investigar
    if (passou) apagar(empresa);
  }
  process.exit(ok ? 0 : 1);
} else if (comando === 'listar') {
  const empresas = path.join(SITE, 'empresas');
  for (const nome of fs.existsSync(empresas) ? fs.readdirSync(empresas) : []) {
    if (!fs.existsSync(path.join(empresas, nome, 'dados.json'))) continue;
    const meta = lerMeta(nome);
    const dias = meta.criada ? Math.floor((Date.now() - Date.parse(meta.criada)) / 864e5) : '?';
    console.log(
      `${nome.padEnd(32)} ${String(dias).padStart(3)} dia(s)${meta.demo ? '  [demo]' : ''}${meta.publicada ? '  [no ar]' : ''}${meta.promovida ? `  [promovida: ${meta.promovida}]` : ''}`
    );
  }
} else if (comando === 'remover') {
  existente();
  if (!resto.includes('--sim'))
    sair(`Apaga os arquivos de "${slug}" sem volta. Confirme com --sim.`);
  if (lerMeta(slug).publicada) {
    try {
      retirarDoAr(slug);
    } catch (erro) {
      sair(`Não consegui tirar do ar (${erro.message}). Nada foi apagado.`);
    }
    console.log(`✅ "${slug}" retirada do ar.`);
  }
  apagar(slug);
  console.log(`✅ "${slug}" removida desta máquina.`);
} else {
  sair(
    'Uso: node isca.mjs criar|build|verificar <slug> | publicar <slug> | redirecionar <slug> | retirar <slug> | editar <slug> <dados.json> | imagem <slug> <campo> <arquivo> | foto | logo | dev | listar | remover <slug> --sim | promover <slug> --dominio <d> [--site-id <id>] [--email <e>] [--sim] | enderecos <slug> | nginx <slug> <site.conf> | testar-template [nome]'
  );
}
