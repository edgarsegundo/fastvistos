// Repassa o ?token= da página às chamadas da API (só para os nossos endereços).
(() => {
  const token = new URLSearchParams(location.search).get('token');
  if (!token) return;
  const original = window.fetch.bind(window);
  const nossa = (u) =>
    (u.origin === location.origin || /(^|\.)fastvistos\.com\.br$/.test(u.hostname)) &&
    /\/(msitesapp\/api|image-editor|api\/blogimage\/upload)\//.test(u.pathname);
  window.fetch = (entrada, opcoes) => {
    if (typeof entrada === 'string' || entrada instanceof URL) {
      const u = new URL(entrada, location.href);
      if (nossa(u)) {
        u.searchParams.set('token', token);
        return original(u.href, opcoes);
      }
    }
    return original(entrada, opcoes);
  };
})();
