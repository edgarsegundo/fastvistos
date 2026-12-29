// Tudo exige a chave (MYSITESAPP_API_KEY), menos a lista abaixo. Sem chave no .env, nada protegido passa.
const PUBLICAS = [
  ['GET', '/ping'],
  ['GET', '/next-articles'], // carrossel dos sites publicados
  ['POST', '/postfix/receive-email'], // chamado pelo container de e-mail; só confirma o recebimento
];

function chaveValida(req) {
  const chave = process.env.MYSITESAPP_API_KEY;
  const recebida = req.header('x-api-key') || req.query.token || req.query.api_key;
  return Boolean(chave) && recebida === chave;
}

export function apiKeyAuth(req, res, next) {
  if (!chaveValida(req)) {
    return res.status(403).json({ error: 'Acesso negado: chave de API inválida.' });
  }
  next();
}

export function exigirChave(req, res, next) {
  const metodo = req.method === 'HEAD' ? 'GET' : req.method;
  const publica =
    metodo === 'OPTIONS' ||
    (metodo === 'GET' && req.path.startsWith('/admin/static/')) ||
    PUBLICAS.some(([m, p]) => m === metodo && p === req.path);
  if (publica) return next();
  apiKeyAuth(req, res, next);
}
