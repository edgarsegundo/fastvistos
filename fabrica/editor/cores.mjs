// Paleta adaptada: desenho e claridade do modelo, matiz das cores do cliente.
// Uso: node editor/cores.mjs clientes/slug   -> grava paletas.json (Modelo e Adaptada) e a cópia adaptada/
//      node editor/cores.mjs --fixas pasta   -> aponta cores de CSS fora do tema.css
import { readFileSync, writeFileSync, appendFileSync, cpSync, rmSync } from 'node:fs';

const hexDe = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function lerCor(t) {
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t.trim());
  if (m) { const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  m = /^rgba?\((\d+), (\d+), (\d+)/.exec(t);
  return m && m.slice(1, 4).map(Number);
}
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const gam = (v) => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
function oklch([R, G, B]) {
  const r = lin(R), g = lin(G), b = lin(B);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, Bb), H: Math.atan2(Bb, A) };
}
function rgbDe({ L, C, H }) {
  const a = C * Math.cos(H), b = C * Math.sin(H);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(gam);
}
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// cores de CSS fora do tema.css (desenhos em SVG podem ter as próprias cores)
export function fixas(pasta) {
  const css = readFileSync(`${pasta}/estilo.css`, 'utf8');
  return [...new Set(css.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) ?? [])]
    .filter((c) => !/^#(fff|ffffff|000|000000|111)$/i.test(c) && !/rgba?\(\s*(0\s*,\s*0\s*,\s*0|255\s*,\s*255\s*,\s*255)/.test(c));
}

export function adaptar(tema, doCliente) {
  const paleta = { ...tema };
  // cores com matiz, sem repetir as quase iguais
  const marca = [];
  for (const c of doCliente.map(lerCor).filter(Boolean)) {
    const o = oklch(c);
    if (o.C < 0.05 || o.L > 0.93) continue;
    if (!marca.some((x) => Math.abs(Math.atan2(Math.sin(x.H - o.H), Math.cos(x.H - o.H))) < 0.35)) marca.push(o);
  }
  if (!marca.length) return null;
  const papeis = { primaria: oklch(lerCor(tema.primaria)), apoio: oklch(lerCor(tema.apoio)) };
  // Cada cor do cliente entra só num papel de claridade parecida: girar o matiz de um
  // papel claro para uma cor escura dá tons que não são da marca (vinho viraria rosa).
  const par = {}, sobra = [...marca];
  const pares = Object.keys(papeis).flatMap((p) => marca.map((c) => [p, c, Math.abs(c.L - papeis[p].L)])).sort((x, y) => x[2] - y[2]);
  for (const [p, c, d] of pares) if (d <= 0.25 && !par[p] && sobra.includes(c)) { par[p] = c; sobra.splice(sobra.indexOf(c), 1); }
  // uma cor escura que sobrou vai para botões e nomes (--cor-escura)
  const funda = sobra.find((c) => c.L < 0.45);
  if (!Object.keys(par).length && !funda) { const c = marca[0]; par[Math.abs(c.L - papeis.primaria.L) <= Math.abs(c.L - papeis.apoio.L) ? 'primaria' : 'apoio'] = c; }
  const claro = [255, 255, 255], escuro = [17, 17, 17];
  for (const [papel, cor] of Object.entries(par)) {
    const m = papeis[papel], original = lerCor(tema[papel]);
    let L = m.L + Math.max(-0.1, Math.min(0.1, cor.L - m.L));
    const C = Math.min(cor.C, Math.max(m.C, 0.08));
    // o texto que se lia sobre a cor do modelo tem de continuar se lendo
    const texto = contraste(original, claro) >= contraste(original, escuro) ? claro : escuro;
    const minimo = Math.min(4.5, contraste(original, texto));
    let rgb = rgbDe({ L, C, H: cor.H });
    for (let i = 0; i < 60 && contraste(rgb, texto) < minimo; i++) { L += texto === claro ? -0.01 : 0.01; rgb = rgbDe({ L, C, H: cor.H }); }
    paleta[papel] = hexDe(rgb);
  }
  // nos fundos, só um leve toque do matiz principal
  const H = marca[0].H;
  for (const papel of ['fundo', 'areia']) {
    const o = oklch(lerCor(tema[papel]));
    if (o.L > 0.9 && o.C > 0.008) paleta[papel] = hexDe(rgbDe({ L: o.L, C: Math.min(o.C, 0.018), H }));
  }
  const esc = oklch(lerCor(tema.escura));
  if (funda) paleta.escura = hexDe(rgbDe({ L: Math.min(funda.L, 0.3), C: Math.min(funda.C, 0.09), H: funda.H }));
  else if (esc.C > 0.02) paleta.escura = hexDe(rgbDe({ L: esc.L, C: esc.C, H }));
  return paleta;
}

const PAPEIS = ['primaria', 'apoio', 'escura', 'fundo', 'areia'];
export const cssDaPaleta = (p) => `\n:root{${PAPEIS.map((v) => `--cor-${v}:${p[v]}`).join(';')}}\n`;

if (process.argv[1]?.endsWith('cores.mjs')) {
  if (process.argv[2] === '--fixas') {
    const f = fixas(process.argv[3]);
    console.log(f.length ? `Cores fixas no estilo.css: ${f.join(' ')}` : 'Nenhuma cor fixa.');
    process.exit(f.length ? 1 : 0);
  }
  const pasta = process.argv[2];
  const css = readFileSync(`${pasta}/site/tema.css`, 'utf8');
  const tema = Object.fromEntries(PAPEIS.map((v) => [v, (new RegExp(`--cor-${v}:\\s*([^;}]+)`).exec(css)?.[1] ?? (v === 'areia' ? '#f4f1ea' : '#ffffff')).trim()]));
  const { logo, coresSite } = JSON.parse(readFileSync(`${pasta}/conteudo/conteudo.json`, 'utf8'));
  const doLogo = logo?.cores ?? [];
  const adaptada = adaptar(tema, [...doLogo, ...coresSite.filter((c) => c !== 'rgb(0, 0, 238)')]); // azul de link sem estilo não é marca
  if (!adaptada) console.log('AVISO: o cliente não tem cor com matiz; a adaptada fica igual à do modelo.');
  const lista = [{ nome: 'Modelo', ...tema }, { nome: 'Adaptada', ...(adaptada ?? tema) }];
  writeFileSync(`${pasta}/paletas.json`, JSON.stringify(lista, null, 1));
  rmSync(`${pasta}/adaptada`, { recursive: true, force: true });
  cpSync(`${pasta}/site`, `${pasta}/adaptada`, { recursive: true });
  appendFileSync(`${pasta}/adaptada/tema.css`, cssDaPaleta(lista[1]));
  console.table(lista);
  const f = fixas(`${pasta}/site`);
  if (f.length) console.log(`AVISO: cores fixas que não se adaptam: ${f.join(' ')}`);
}
