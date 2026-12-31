#!/usr/bin/env python3
"""Tela de revisão. Uso: python3 revisao/servidor.py 001-avelune [porta]. Só lê o site/; grava decisoes.json."""
import json, os, re, shlex, subprocess, sys, tempfile, webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MODELO = (RAIZ / sys.argv[1]).resolve()
PORTA = int(sys.argv[2]) if len(sys.argv) > 2 else 4330
FIXOS = {'/': 'tela.html', '/comparar': 'comparar.html', '/tela.js': 'tela.js', '/operacoes.js': 'operacoes.js'}

alvo = json.loads((MODELO / 'alvo.json').read_text()) if (MODELO / 'alvo.json').exists() else {}
RAIZ_SITE = (MODELO / alvo['raiz']).resolve() if alvo.get('raiz', '.') != '.' else None

# "Terminei, aplicar": só na revisão de uma empresa (revisoes/<slug>)
SLUG = MODELO.name if MODELO.parent == RAIZ / 'revisoes' and re.fullmatch(r'[a-z0-9][a-z0-9-]{1,60}', MODELO.name) else None
REPO = RAIZ.parent

def sessao():
    """Número da sessão do Claude que abriu a revisão, se a conversa ainda existe neste Mac."""
    try:
        sid = json.loads((MODELO / 'sessao.json').read_text())['id']
    except (OSError, ValueError, KeyError):
        return None
    if not re.fullmatch(r'[0-9a-f-]{36}', str(sid)): return None
    conversas = Path.home() / '.claude/projects' / re.sub(r'[^A-Za-z0-9]', '-', str(REPO))
    return sid if (conversas / f'{sid}.jsonl').exists() else None

def passos():
    """O que foi feito e o que não foi (só na revisão de uma empresa)."""
    if not SLUG: return []
    try:
        r = subprocess.run(['node', 'revisao/passos.mjs', SLUG, '--json'], cwd=RAIZ, capture_output=True, text=True, timeout=30)
        return json.loads(r.stdout)
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return [{'nome': 'Conferência dos passos', 'feito': False, 'falta': 'não consegui rodar'}]

def escolha():
    """Modelo e effort pedidos no "Criar site"; sem registro, o padrão: sonnet e low."""
    try: s = json.loads((MODELO / 'sessao.json').read_text())
    except (OSError, ValueError): s = {}
    modelo = s.get('modelo') if s.get('modelo') in ('sonnet', 'opus', 'fable') else 'sonnet'
    effort = s.get('effort') if s.get('effort') in ('low', 'medium', 'high', 'xhigh', 'max') else 'low'
    return modelo, effort

def pedido_do_painel():
    """Número do pedido do "Criar site" que abriu esta sessão, se veio do painel."""
    try: n = os.environ.get('ISCA_PEDIDO') or json.loads((MODELO / 'sessao.json').read_text()).get('pedido')
    except (OSError, ValueError): n = None
    return n if n and re.fullmatch(r'[0-9a-f]{6}-\d{1,12}', str(n)) else None

def terminar():
    sid = sessao()
    pedido = (f'Finalizei a revisão de {SLUG} na tela. Siga .claude/skills/novo-site/etapas/5-decidir.md: aplique só o '
              'que foi aceito, confira de novo e pare antes de publicar.')
    modelo, effort = escolha()
    numero, hooks = pedido_do_painel(), REPO / 'fabrica/estado/hooks.json'
    comando = (['env', f'ISCA_CLAUDE_MODELO={modelo}', f'ISCA_CLAUDE_EFFORT={effort}'] + ([f'ISCA_PEDIDO={numero}'] if numero else [])
               + ['claude', '--model', modelo, '--effort', effort] + (['--settings', str(hooks)] if numero and hooks.exists() else [])
               + (['--resume', sid] if sid else []) + [pedido])
    roteiro = Path(tempfile.mkdtemp(prefix='isca-terminei-')) / f'aplicar-{SLUG}.command'
    roteiro.write_text(f'#!/bin/zsh -il\ncd {shlex.quote(str(REPO))} && {shlex.join(comando)}\n')
    roteiro.chmod(0o700)
    subprocess.run([os.environ.get('ISCA_ABRIR', 'open'), str(roteiro)], check=True)
    return bool(sid)

class H(SimpleHTTPRequestHandler):
    def responder(self, dados):
        corpo = json.dumps(dados).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(corpo))); self.end_headers(); self.wfile.write(corpo)
    def do_GET(self):
        if self.path == '/terminar': return self.responder({'pode': bool(SLUG), 'sessao': bool(sessao())})
        if self.path == '/passos.json': return self.responder(passos())
        super().do_GET()
    def translate_path(self, path):
        p = path.split('?')[0]
        if p in FIXOS: return str(RAIZ / 'revisao' / FIXOS[p])
        if p in ('/propostas.json', '/decisoes.json', '/paletas.json', '/achados.json', '/triagem.json', '/alvo.json', '/ficha.md'): return str(MODELO / p[1:])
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
        ok = (self.path in ('/decisoes.json', '/terminar') and self.headers.get('Content-Type') == 'application/json'
              and self.headers.get('Host') in (f'127.0.0.1:{PORTA}', f'localhost:{PORTA}'))
        if not ok: return self.send_error(403)
        dados = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        if self.path == '/terminar':
            if not SLUG: return self.send_error(403)
            try: return self.responder({'sessao': terminar()})
            except (OSError, subprocess.CalledProcessError): return self.send_error(500)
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
if SLUG and pedido_do_painel():   # o painel mostra o link desta tela
    subprocess.run(['node', str(REPO / 'scripts/estado-claude.mjs'), 'revisao', f'http://127.0.0.1:{PORTA}/{caminho}', SLUG],
                   env={**os.environ, 'ISCA_PEDIDO': str(pedido_do_painel())}, check=False)
if os.environ.get('ABRIR'):   # pedido pelo painel: abre no navegador
    webbrowser.open(f'http://127.0.0.1:{PORTA}/{caminho}')
servidor.serve_forever()
