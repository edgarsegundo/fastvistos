// Porta de cada renderizador (processo Node do `dist/<site>/server`), sempre em 127.0.0.1. Só sites com `features.blogArticles`.
export const PORTAS = { fastvistos: 4100, centraldevistos: 4101, emprego: 4102, ea: 4103 };

export function urlDoRenderizador(site) {
    if (process.env.RENDER_URL) return process.env.RENDER_URL.replace(/\/+$/, '');
    const porta = PORTAS[site];
    if (!porta) throw new Error(`Site "${site}" não tem renderizador (veja core/render-config.mjs)`);
    return `http://127.0.0.1:${porta}`;
}
