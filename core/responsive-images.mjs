// Gera as versões redimensionadas das imagens do blog: só WebP, 3 larguras, sem ampliar.
// Nomes: <base>-<largura>.webp (ex.: capa-640.webp). Os componentes montam o mesmo nome em `core` de multi-sites/core/lib/utils.ts.
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

export const LARGURAS_BLOG = [320, 640, 1280];
const EXT = /\.(jpe?g|png|webp)$/i;

export function nomeRedimensionado(base, largura) {
    return `${base}-${largura}.webp`;
}

/** Imagens originais da pasta (arquivos soltos; subpastas e `resized/` ficam de fora). */
export function listarOriginais(inputDir) {
    if (!fs.existsSync(inputDir)) return [];
    return fs
        .readdirSync(inputDir, { withFileTypes: true })
        .filter((e) => e.isFile() && EXT.test(e.name))
        .map((e) => e.name);
}

/** Gera as 3 larguras de UMA imagem. Pula as que já estão mais novas que o original. Devolve quantas escreveu. */
export async function processarImagemBlog(inputDir, outputDir, arquivo, larguras = LARGURAS_BLOG) {
    const entrada = path.join(inputDir, arquivo);
    const base = arquivo.replace(EXT, '');
    fs.mkdirSync(outputDir, { recursive: true });
    const origem = fs.statSync(entrada).mtimeMs;
    let escritas = 0;
    for (const largura of larguras) {
        const saida = path.join(outputDir, nomeRedimensionado(base, largura));
        if (fs.existsSync(saida) && fs.statSync(saida).mtimeMs >= origem) continue;
        // rotate() respeita a orientação EXIF; withoutEnlargement nunca amplia uma imagem menor
        await sharp(entrada)
            .rotate()
            .resize({ width: largura, withoutEnlargement: true })
            .webp({ quality: 72 })
            .toFile(saida);
        escritas++;
    }
    return escritas;
}

export async function processarPastaBlog(inputDir, outputDir, { arquivo = null } = {}) {
    const arquivos = arquivo ? [arquivo] : listarOriginais(inputDir);
    let escritas = 0;
    for (const a of arquivos) {
        if (!fs.existsSync(path.join(inputDir, a))) {
            console.warn(`⚠️ Imagem não encontrada: ${a}`);
            continue;
        }
        escritas += await processarImagemBlog(inputDir, outputDir, a);
    }
    return { imagens: arquivos.length, escritas };
}
