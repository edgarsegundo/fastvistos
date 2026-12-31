// Caminho de um Node 22.18 ou mais novo (o vlint precisa). Sem nenhum no nvm, devolve o que está rodando.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function nodeNovo() {
  const pasta = path.join(homedir(), '.nvm/versions/node');
  const serve = (v) => { const [a, b] = v.slice(1).split('.').map(Number); return a > 22 || (a === 22 && b >= 18); };
  const v = existsSync(pasta) && readdirSync(pasta).filter(serve).sort().at(-1);
  return v ? path.join(pasta, v, 'bin/node') : process.execPath;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(nodeNovo());
