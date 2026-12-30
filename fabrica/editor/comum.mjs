// Usado pelo editor (no navegador), pelo servidor e pelo "cliente". Texto nunca vira HTML:
// Enter = quebra de linha, *trecho* = destaque.
export const MAIOR_PALAVRA = 20;
export function escrever(el, valor) {
  const doc = el.ownerDocument;
  el.textContent = '';
  valor.split('\n').forEach((linha, i) => {
    if (i) el.append(doc.createElement('br'));
    linha.split(/\*([^*]+)\*/).forEach((parte, j) => {
      if (!parte) return;
      if (j % 2) { const em = doc.createElement('em'); em.textContent = parte; el.append(em); }
      else el.append(parte);
    });
  });
}
// devolve o motivo da recusa, ou '' se o texto serve
export function problema(valor, campo) {
  if (typeof valor !== 'string' || !valor.trim()) return 'o texto não pode ficar vazio';
  if (valor.length > campo.max) return `máximo de ${campo.max} caracteres`;
  if (/[\x00-\x09\x0b-\x1f]/.test(valor)) return 'há um caractere inválido';
  if (valor.replace(/\*/g, '').split(/\s+/).some((p) => p.length > campo.palavra)) return `há uma palavra com mais de ${campo.palavra} letras`;
  return '';
}
