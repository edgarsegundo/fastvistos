"""Copia para o CRM, uma vez, as empresas do `vender`, com situação, anotações e o que a busca trouxe.

O SQLite é aberto só para leitura e nada volta para ele: não liga o `vender` ao painel.
Rodar de novo não duplica (a empresa é reconhecida pelo código do Google).

    ISCA_EXECUTOR_KEY=<chave do .env do Django> python3 estrategia/importar_painel.py --url http://localhost:8001
    python3 estrategia/importar_painel.py --ensaio    # só conta o que seria enviado
"""
import argparse
import json
import os
import sqlite3
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import sincronia

BANCO = Path(os.getenv("PROSPECCAO_DB") or Path(__file__).resolve().parent / "dados" / "prospeccao.db")
# o que a sincronia não manda e o CRM guarda
EXTRAS = ("bairro", "cep", "latitude", "longitude", "nome_original", "rede_social", "site_motivo")
LOTE = 100


def _json(texto):
    try:
        return json.loads(texto or "{}")
    except ValueError:
        return {}


def empresas(banco=BANCO):
    db = sqlite3.connect(f"file:{banco}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    # TESTE é o ensaio do `vender`; painel: já nasceu no CRM
    linhas = db.execute("SELECT * FROM empresas WHERE place_id <> 'TESTE' AND place_id NOT LIKE 'painel:%'")
    for linha in linhas:
        e = {"painel_base": None, **dict(linha)}
        item = sincronia._empresa(e, "")
        item["dados"].update({c: e.get(c) for c in EXTRAS if e.get(c) not in (None, "")})
        item["dados"].update({"horarios": _json(e.get("horarios")), "bruto": _json(e.get("bruto"))})
        yield item


def enviar(url, chave, lote):
    pedido = Request(f"{url}/api/painel/executor/leads/", data=json.dumps({"empresas": lote}).encode(),
                     headers={"Content-Type": "application/json", "X-Executor-Key": chave})
    with urlopen(pedido, timeout=120) as resposta:
        return len(json.load(resposta)["estado"])


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--url", default="http://localhost:8001")
    parser.add_argument("--ensaio", action="store_true")
    args = parser.parse_args()
    lista = list(empresas())
    situacoes = {}
    for item in lista:
        situacoes[item["funil"]["situacao"]] = situacoes.get(item["funil"]["situacao"], 0) + 1
    print(f"{len(lista)} empresa(s): " + ", ".join(f"{n} {s}" for s, n in sorted(situacoes.items())))
    if args.ensaio:
        return
    chave = os.getenv("ISCA_EXECUTOR_KEY")
    if not chave:
        sys.exit("Defina ISCA_EXECUTOR_KEY (a mesma do .env do Django).")
    enviadas = 0
    try:
        for inicio in range(0, len(lista), LOTE):
            enviadas += enviar(args.url.rstrip("/"), chave, lista[inicio:inicio + LOTE])
            print(f"  {enviadas}/{len(lista)}")
    except HTTPError as erro:
        sys.exit(f"O painel recusou ({erro.code}). Rodar de novo continua de onde parou.")
    except (URLError, OSError) as erro:
        sys.exit(f"Sem acesso ao painel: {getattr(erro, 'reason', erro)}")
    print("Pronto.")


if __name__ == "__main__":
    main()
