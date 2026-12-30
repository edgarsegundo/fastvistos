#!/usr/bin/env python3
"""Tela de revisão. Uso: python3 revisao/servidor.py 001-avelune [porta]. Só lê o site/; grava decisoes.json."""
import json, os, sys, webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MODELO = (RAIZ / sys.argv[1]).resolve()
PORTA = int(sys.argv[2]) if len(sys.argv) > 2 else 4330
FIXOS = {'/': 'tela.html', '/comparar': 'comparar.html', '/tela.js': 'tela.js', '/operacoes.js': 'operacoes.js'}

alvo = json.loads((MODELO / 'alvo.json').read_text()) if (MODELO / 'alvo.json').exists() else {}
RAIZ_SITE = (MODELO / alvo['raiz']).resolve() if alvo.get('raiz', '.') != '.' else None

class H(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = path.split('?')[0]
        if p in FIXOS: return str(RAIZ / 'revisao' / FIXOS[p])
        if p in ('/propostas.json', '/decisoes.json', '/paletas.json', '/achados.json', '/alvo.json'): return str(MODELO / p[1:])
        if p.startswith('/prova/'): return str(MODELO / 'prova' / Path(p).name)
        origem = MODELO / 'origem.json'
        for prefixo, base in (('/conteudo/', MODELO / 'conteudo'),
                              ('/modelo/', origem.exists() and RAIZ / json.loads(origem.read_text())['modelo'] / 'final')):
            if base and p.startswith(prefixo):   # translate_path já tira os ".."
                return str(base / os.path.relpath(super().translate_path(p[len(prefixo) - 1:]), self.directory))
        if p.startswith('/base/') and alvo.get('base'):   # linha de base do modelo
            return str(MODELO / alvo['base'] / Path(p).name)
        if p.startswith('/final/'):
            return str(MODELO / 'final' / os.path.relpath(super().translate_path(p[6:]), self.directory))
        if p.startswith('/site/'):
            return super().translate_path(p[5:])   # relativo a site/, já sem ".."
        if RAIZ_SITE:   # prévia de empresa: a página e os arquivos dela, na raiz
            return str(RAIZ_SITE / os.path.relpath(super().translate_path(p), self.directory))
        return str(RAIZ / 'nao-existe')
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def do_POST(self):
        ok = (self.path == '/decisoes.json' and self.headers.get('Content-Type') == 'application/json'
              and self.headers.get('Host') in (f'127.0.0.1:{PORTA}', f'localhost:{PORTA}'))
        if not ok: return self.send_error(403)
        dados = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        (MODELO / 'decisoes.json').write_text(json.dumps(dados, ensure_ascii=False, indent=2))
        self.send_response(204); self.end_headers()
    def log_message(self, *a): pass

servidor = None
for porta in range(PORTA, PORTA + 20):   # outra revisão pode estar ligada
    try:
        servidor = ThreadingHTTPServer(('127.0.0.1', porta), partial(H, directory=str((MODELO / 'site') if (MODELO / 'site').exists() else MODELO)))
        break
    except OSError:
        pass
if not servidor: sys.exit('nenhuma porta livre')
PORTA = porta
caminho = 'comparar' if (MODELO / 'paletas.json').exists() and (MODELO / 'origem.json').exists() else ''
print(f'Revisão de {MODELO.name}: http://127.0.0.1:{PORTA}/{caminho}', flush=True)
if os.environ.get('ABRIR'):   # pedido pelo painel: abre no navegador
    webbrowser.open(f'http://127.0.0.1:{PORTA}/{caminho}')
servidor.serve_forever()
