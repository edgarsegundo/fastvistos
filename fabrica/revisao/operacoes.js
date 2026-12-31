// As mesmas operações servem para a prévia (tela) e para gerar o final (aplicar.mjs).
// tipos: css {css} | remover {seletor} | atributo {seletor,nome,valor} | folha {arquivo,css} (troca uma folha inteira)
window.ligar = function (doc, p) {
  const desfazer = [];
  for (const op of p.ops) {
    if (op.tipo === 'css') {
      const s = doc.createElement('style'); s.textContent = op.css; doc.head.appendChild(s);
      desfazer.push(() => s.remove());
    } else if (op.tipo === 'folha') {
      for (const l of doc.querySelectorAll('link[rel="stylesheet"]')) {
        if (!l.getAttribute('href')?.endsWith(`/${op.arquivo}`)) continue;
        // media em vez de disabled: religar uma folha desligada recarrega, e a página pisca sem estilo
        const s = doc.createElement('style'); s.textContent = op.css; l.after(s); const media = l.media; l.media = 'not all';
        desfazer.push(() => { s.remove(); l.media = media; });
      }
    } else {
      for (const e of doc.querySelectorAll(op.seletor)) {
        if (op.tipo === 'remover') {
          const antes = e.style.display; e.style.display = 'none';
          desfazer.push(() => { e.style.display = antes; if (!e.getAttribute('style')) e.removeAttribute('style'); });
        } else if (op.tipo === 'atributo') {
          const antes = e.getAttribute(op.nome); e.setAttribute(op.nome, op.valor);
          desfazer.push(() => e.setAttribute(op.nome, antes));
        }
      }
    }
  }
  return () => desfazer.reverse().forEach(f => f());
};
