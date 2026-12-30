#!/usr/bin/env node
// Configuração do site guardada no painel (tabela painel_site, coluna config).
//   exportar <site>                  lê o site-config.ts e imprime JSON (o painel importa por aqui)
//   aplicar <site> [--arquivo x.json] gera o site-config.ts com o que está no painel; sem nada lá, não toca no arquivo
//   conferir                         prova que exportar → gerar → exportar não muda nada em nenhum site
// O arquivo gerado continua sendo TypeScript no mesmo formato porque vários scripts o leem por regex.
import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { build } from 'esbuild';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const arquivoDe = (site) => path.join(raiz, 'multi-sites', 'sites', site, 'site-config.ts');

export async function lerArquivo(arquivo) {
    const r = await build({ entryPoints: [arquivo], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
    const temp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-')), 'config.mjs');
    fs.writeFileSync(temp, r.outputFiles[0].text);
    try {
        const { siteConfig } = await import(pathToFileURL(temp).href);
        const json = JSON.parse(JSON.stringify(siteConfig));
        assert.deepStrictEqual(json, siteConfig, `${arquivo} tem valores que o JSON não representa (função, data ou undefined)`);
        return json;
    } finally {
        fs.rmSync(path.dirname(temp), { recursive: true, force: true });
    }
}

function literal(v, nivel) {
    const dentro = '    '.repeat(nivel + 1);
    const fora = '    '.repeat(nivel);
    if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => dentro + literal(x, nivel + 1)).join(',\n')},\n${fora}]` : '[]';
    if (v && typeof v === 'object') {
        const chaves = Object.keys(v);
        if (!chaves.length) return '{}';
        const nome = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
        return `{\n${chaves.map((k) => `${dentro}${nome(k)}: ${literal(v[k], nivel + 1)}`).join(',\n')},\n${fora}}`;
    }
    return JSON.stringify(v);
}

export const gerarTs = (config) =>
    `// Gerado pelo painel (scripts/site-config.mjs). Edite no painel: o próximo publish sobrescreve este arquivo.\nexport const siteConfig = ${literal(config, 0)};\n`;

async function doPainel(site) {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    try {
        const linhas = await prisma.$queryRaw`SELECT config FROM painel_site WHERE site_id = ${site}`;
        return linhas[0]?.config || '';
    } catch (erro) {
        // painel ainda não migrado neste banco: segue com o arquivo. Qualquer outro erro PARA o publish,
        // senão o site voltaria em silêncio para a configuração antiga do Git.
        if (/1146|1054|doesn't exist|Unknown column/i.test(String(erro.message))) return '';
        throw erro;
    } finally {
        await prisma.$disconnect();
    }
}

async function aplicar(site, origem) {
    const texto = origem ? fs.readFileSync(origem, 'utf8') : await doPainel(site);
    if (!texto.trim()) return console.log(`site-config: ${site} não tem configuração no painel; usando o arquivo do repositório.`);
    const config = JSON.parse(texto);
    const atual = await lerArquivo(arquivoDe(site));
    const sem = (id) => String(id || '').replace(/-/g, '');
    assert.strictEqual(config.site?.id, atual.site.id, 'a configuração do painel é de outro site');
    assert.strictEqual(sem(config.site.business_id), sem(atual.site.business_id), 'business_id diferente do arquivo');
    fs.writeFileSync(arquivoDe(site), gerarTs(config));
    console.log(`site-config: ${site} gerado com a configuração do painel.`);
}

async function conferir() {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-conf-'));
    const sites = fs.readdirSync(path.join(raiz, 'multi-sites', 'sites')).filter((s) => fs.existsSync(arquivoDe(s)));
    let falhas = 0;
    for (const site of sites) {
        try {
            const antes = await lerArquivo(arquivoDe(site));
            const novo = path.join(pasta, `${site}.ts`);
            fs.writeFileSync(novo, gerarTs(antes));
            assert.deepStrictEqual(await lerArquivo(novo), antes);
            console.log(`ok    ${site}`);
        } catch (erro) {
            falhas++;
            console.log(`FALHA ${site}: ${erro.message.split('\n')[0]}`);
        }
    }
    fs.rmSync(pasta, { recursive: true, force: true });
    process.exit(falhas ? 1 : 0);
}

const [acao, site, ...resto] = process.argv.slice(2);
if (acao === 'conferir') await conferir();
else {
    if (!['exportar', 'aplicar'].includes(acao) || !/^[a-z0-9_-]+$/i.test(site || '')) {
        console.error('Uso: node scripts/site-config.mjs exportar|aplicar <site> [--arquivo x.json] | conferir');
        process.exit(1);
    }
    if (acao === 'exportar') console.log(JSON.stringify(await lerArquivo(arquivoDe(site))));
    else await aplicar(site, resto[0] === '--arquivo' ? resto[1] : null);
}
