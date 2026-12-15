/**
 * Estimate reading time in minutes from word count.
 * @param wordCount Number of words in the article
 * @param wordsPerMinute Average reading speed (default 220)
 * @returns Number of minutes (minimum 1)
 */
export function estimateReadingTime(wordCount: number, wordsPerMinute: number = 220): number {
    if (!wordCount || wordCount < 0) return 0;
    return Math.max(1, Math.round(wordCount / wordsPerMinute));
}

/** Larguras geradas para cada imagem do blog (generate-responsive-images.js → core/responsive-images.mjs). */
export const BLOG_IMG_WIDTHS = [320, 640, 1280];

/** Nome da imagem sem pasta nem extensão (a base dos arquivos redimensionados). */
export function blogImageBase(image?: string | null): string {
    if (!image || typeof image !== 'string') return '';
    return image.replace(/^.*\//, '').replace(/\.[^.]+$/, '');
}

/** URL de uma versão redimensionada (WebP), ex.: /assets/images/blog/resized/capa-640.webp. */
export function blogImageUrl(image: string | null | undefined, width = 640): string {
    const base = blogImageBase(image);
    return base ? `/assets/images/blog/resized/${base}-${width}.webp` : '';
}

/** srcset WebP com as 3 larguras. Vazio se não há imagem. */
export function blogImageSrcset(image?: string | null): string {
    const base = blogImageBase(image);
    if (!base) return '';
    return BLOG_IMG_WIDTHS.map((w) => `/assets/images/blog/resized/${base}-${w}.webp ${w}w`).join(', ');
}

// export function normalizeAssetsUrlBase(assetsUrlBase: string): string {
//     let base = assetsUrlBase.replace(/\/$/, '');
//     return base.startsWith('http') ? base : `https://${base}`;
// }

export function getValidatedImageUrl({
    image,
    imageUrl,
    assetsUrlBase,
}: {
    image?: string | null;
    imageUrl?: string | null;
    assetsUrlBase: string;
}): string {
    const base = ensureTrailingSlash(assetsUrlBase);
    if (image && typeof image === 'string') {
        // Remove any folder path from image and concatenate with base
        return `${base}${image.replace(/^.*\//, '')}`;
    }
    return imageUrl ?? '';
}

export function getImageType(imageUrl: string): string {
    if (!imageUrl) return '';
    const ext = imageUrl.split('.').pop()?.toLowerCase();
    switch (ext) {
        case 'png':
            return 'image/png';
        case 'jpg':
        case 'jpeg':
            return 'image/jpeg';
        case 'webp':
            return 'image/webp';
        case 'gif':
            return 'image/gif';
        case 'svg':
            return 'image/svg+xml';
        case 'bmp':
            return 'image/bmp';
        case 'ico':
            return 'image/x-icon';
        case 'tiff':
        case 'tif':
            return 'image/tiff';
        default:
            return 'image/jpeg'; // Fallback
    }
}

export function ensureTrailingSlash(url: string): string {
    if (!url || typeof url !== 'string') return '';

    // Remove all trailing slashes
    let base = url.replace(/\/+$/, '');

    // Ensure it starts with http/https
    base = base.startsWith('http') ? base : `https://${base}`;
    
    // Add exactly one trailing slash
    return `${base}/`;
}

export function slugify(str: string): string {
    return str
        .normalize('NFD') // Remove accents
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-') // Replace non-alphanumeric with hyphen
        .replace(/^-+|-+$/g, ''); // Trim hyphens
}

export function parseKeywords(keywords: string | undefined | null): string[] {
    if (!keywords) return [];
    // If contains comma, split and trim
    if (keywords.includes(',')) {
        return keywords
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean);
    }
    // Otherwise, return as single keyword if not empty
    const trimmed = keywords.trim();
    return trimmed ? [trimmed] : [];
}

export function toThumbnailUrl(url: string): string {
    if (!url) return url;
    // Find last dot for extension
    const lastDot = url.lastIndexOf('.');
    if (lastDot === -1) return url + '_thumb';
    return url.slice(0, lastDot) + '_thumb' + url.slice(lastDot);
}
