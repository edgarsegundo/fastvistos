// O que o cliente pode mudar na prévia, pelo caminho no dados.json. Fatos (negocio, profissional,
// atributos, depoimento e marcas) ficam de fora: mudam só por nós, com fonte.
// Usado pelo editor (Editor.astro) e por quem aplica o que foi salvo (ferramentas/escolhas.mjs).
const BLOCOS = [
  'hero',
  'problema',
  'servicos',
  'comoFunciona',
  'sobre',
  'faq',
  'cta',
  'blog',
  'painel',
  'pesquisa',
  'leque',
  'fotos',
];
const NAO_E_TEXTO = new Set(['icone', 'imagem', 'arquivo', 'imagemAlt', 'alt', 'atributos']);

export function editaveis(dados) {
  const textos = {};
  const imagens = {};
  const andar = (valor, caminho, chave) => {
    if (typeof valor === 'string') {
      if (chave === 'imagem' || chave === 'arquivo') imagens[caminho] = valor;
      else if (!NAO_E_TEXTO.has(chave)) textos[caminho] = valor;
    } else if (Array.isArray(valor)) {
      // item de lista herda a chave: assim "atributos" continua de fora
      valor.forEach((v, i) => andar(v, `${caminho}.${i}`, chave));
    } else if (valor && typeof valor === 'object') {
      for (const [k, v] of Object.entries(valor)) andar(v, `${caminho}.${k}`, k);
    }
  };
  for (const bloco of BLOCOS) if (dados[bloco]) andar(dados[bloco], bloco, bloco);
  return { textos, imagens };
}

export function definir(dados, caminho, valor) {
  const partes = caminho.split('.');
  const ultima = partes.pop();
  partes.reduce((o, p) => o[p], dados)[ultima] = valor;
}
