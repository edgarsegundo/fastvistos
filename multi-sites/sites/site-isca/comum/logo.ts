// Decide, no build, o fundo do logo. Logo transparente e claro vai direto sobre a cor da marca;
// os demais ganham uma base branca para não sumir no cabeçalho.
import path from 'node:path';
import sharp from 'sharp';

export async function logoClaro(slug: string, nome: string) {
    const arquivo = path.join(process.cwd(), 'public/site-isca', slug, nome);
    const { data } = await sharp(arquivo).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let transparentes = 0;
    let visiveis = 0;
    let claros = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) {
            transparentes++;
            continue;
        }
        visiveis++;
        if (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2] > 200) claros++;
    }
    return transparentes > 0 && claros > visiveis * 0.35;
}
