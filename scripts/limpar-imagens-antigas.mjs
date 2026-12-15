#!/usr/bin/env node
// Apaga as versões redimensionadas no formato antigo (<base>-<largura>-<1|2>x.<jpeg|webp>) das imagens do blog.
// Só rode depois de publicar com o formato novo (<base>-<largura>.webp) e conferir o site.
// Uso: node scripts/limpar-imagens-antigas.mjs <site> [--apagar]   (sem --apagar só lista: ensaio)
import fs from 'fs';
import path from 'path';

const [site, ...flags] = process.argv.slice(2);
if (!site) {
    console.error('Uso: node scripts/limpar-imagens-antigas.mjs <site> [--apagar]');
    process.exit(1);
}
const apagar = flags.includes('--apagar');
const pastas = [`public/${site}/assets/images/blog/resized`, `/var/www/${site}/assets/images/blog/resized`];
const ANTIGO = /-\d+-[12]x\.(jpe?g|webp)$/i;

for (const dir of pastas) {
    if (!fs.existsSync(dir)) continue;
    const antigos = fs.readdirSync(dir).filter((f) => ANTIGO.test(f));
    const bytes = antigos.reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0);
    console.log(`${dir}: ${antigos.length} arquivo(s) antigo(s), ${(bytes / 1048576).toFixed(1)} MB${apagar ? ' (apagando)' : ' (ensaio)'}`);
    if (apagar) for (const f of antigos) fs.unlinkSync(path.join(dir, f));
}
