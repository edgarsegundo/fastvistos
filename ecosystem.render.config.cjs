// PM2: um renderizador por site (Astro em modo servidor, só em 127.0.0.1). Pré-requisito: `RENDER_MODE=1 npm run build:<site>`.
//   pm2 start ecosystem.render.config.cjs            # todos
//   pm2 start ecosystem.render.config.cjs --only render-fastvistos
//   pm2 restart render-fastvistos                    # depois de cada build completo
const PORTAS = { fastvistos: 4100, centraldevistos: 4101, emprego: 4102, ea: 4103 }; // igual a core/render-config.mjs

module.exports = {
    apps: Object.entries(PORTAS).map(([site, port]) => ({
        name: `render-${site}`,
        script: `dist/${site}/server/entry.mjs`,
        node_args: '--env-file=.env',
        env: { HOST: '127.0.0.1', PORT: String(port) },
        max_memory_restart: '400M',
        autorestart: true,
    })),
};
