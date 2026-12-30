#!/usr/bin/env python3
"""Prospecção de empresas no Google Maps (via SerpApi), guardada em SQLite.

Sem argumentos abre um menu. Direto:
    python3 estrategia/prospectar.py buscar "Campinas, SP" dentista [--paginas 2] [--forcar]
    python3 estrategia/prospectar.py consultas
    python3 estrategia/prospectar.py empresas [--sem-site] [--celular] [--nota-min 4.5]
        [--avaliacoes-min 30] [--cidade campinas] [--nicho dentista] [--conferir] [--csv arquivo.csv]
    python3 estrategia/prospectar.py ver <id>
    python3 estrategia/prospectar.py site <id> sim|nao    (sua decisão; não é sobrescrita)
    python3 estrategia/prospectar.py reclassificar       (reavalia os links; não gasta cota)
    python3 estrategia/prospectar.py fila [--sugerir 10]  (retornos, prontas para ligar, próximas)
    python3 estrategia/prospectar.py resultado <id> <situacao> [-n "anotação"] [--em DIAS]
        [--slug <slug-do-site>]

Cada página (até 20 empresas) gasta 1 busca da cota do SerpApi.
A chave vem de SERP_API (ambiente ou .env da raiz). O banco fica fora do Git.
"""
import argparse
import csv
import json
import os
import re
import sqlite3
import sys
import unicodedata
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen

import classificar_site
import sincronia

PASTA = Path(__file__).resolve().parent
BANCO = Path(os.getenv("PROSPECCAO_DB") or PASTA / "dados" / "prospeccao.db")
MAX_PAGINAS = 6  # além disso o Google Maps repete e foge do assunto
SITE_ISCA = "https://site.ea.tv.br"
# situação -> dias até o próximo contato (None = sem retorno marcado)
SITUACOES = {"nova": None, "selecionada": None, "publicada": None, "liguei": 2, "interessado": 3,
             "fechou": None, "encerrada": None, "nao_contatar": None}
EM_ANDAMENTO = ("liguei", "interessado")
ESQUEMA = """
CREATE TABLE IF NOT EXISTS consultas (
    id INTEGER PRIMARY KEY,
    chave TEXT NOT NULL UNIQUE,
    cidade TEXT NOT NULL,
    nicho TEXT NOT NULL,
    ll TEXT NOT NULL,
    esgotada INTEGER NOT NULL DEFAULT 0,
    criada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS paginas (
    consulta_id INTEGER NOT NULL REFERENCES consultas(id),
    numero INTEGER NOT NULL,
    quantidade INTEGER NOT NULL,
    novas INTEGER NOT NULL,
    buscada TEXT NOT NULL,
    PRIMARY KEY (consulta_id, numero)
);
CREATE TABLE IF NOT EXISTS empresas (
    id INTEGER PRIMARY KEY,
    place_id TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    nome_original TEXT NOT NULL,
    categoria TEXT,
    telefone TEXT,
    tipo_telefone TEXT,
    whatsapp TEXT,
    endereco TEXT,
    bairro TEXT,
    cidade TEXT,
    uf TEXT,
    cep TEXT,
    latitude REAL,
    longitude REAL,
    horarios TEXT,
    nota REAL,
    avaliacoes INTEGER,
    acessibilidade TEXT,
    website TEXT,
    rede_social TEXT,
    site TEXT NOT NULL DEFAULT 'conferir',   -- proprio | sem | conferir
    site_motivo TEXT NOT NULL DEFAULT '',
    site_manual INTEGER NOT NULL DEFAULT 0,
    bruto TEXT NOT NULL,
    situacao TEXT NOT NULL DEFAULT 'nova',
    anotacoes TEXT NOT NULL DEFAULT '',
    criada TEXT NOT NULL,
    atualizada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS consulta_empresa (
    consulta_id INTEGER NOT NULL REFERENCES consultas(id),
    empresa_id INTEGER NOT NULL REFERENCES empresas(id),
    PRIMARY KEY (consulta_id, empresa_id)
);
CREATE TABLE IF NOT EXISTS preferencias (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
);
"""


PADROES = {"cidade": "Campinas, SP", "nicho": "dentista"}


class Erro(Exception):
    pass


def agora():
    return datetime.now().isoformat(timespec="seconds")


def simples(texto):
    """Minúsculas, sem acento nem pontuação: 'Campinas, SP' == 'campinas sp'."""
    ascii_ = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return " ".join(re.findall(r"[a-z0-9]+", ascii_.lower()))


def abrir():
    BANCO.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(BANCO)
    db.row_factory = sqlite3.Row
    db.executescript(ESQUEMA)
    colunas = {c["name"] for c in db.execute("PRAGMA table_info(empresas)")}
    if "tem_site" in colunas:  # base criada antes da classificação em três estados
        with db:
            db.execute("ALTER TABLE empresas ADD COLUMN site TEXT NOT NULL DEFAULT 'conferir'")
            db.execute("ALTER TABLE empresas ADD COLUMN site_motivo TEXT NOT NULL DEFAULT ''")
            db.execute("ALTER TABLE empresas ADD COLUMN site_manual INTEGER NOT NULL DEFAULT 0")
            db.execute("ALTER TABLE empresas DROP COLUMN tem_site")
        reclassificar(db)
    for coluna in ("slug", "proximo_contato", "painel_base"):
        if coluna not in colunas:
            with db:
                db.execute(f"ALTER TABLE empresas ADD COLUMN {coluna} TEXT")
    return db


_ultimo_aviso = ""


def sincronizar_painel(db):
    """Manda para o painel o que mudou aqui e traz o que mudou lá. Avisa uma vez se não der."""
    global _ultimo_aviso
    aviso = sincronia.sincronizar(db, PASTA.parent, agora())
    if aviso and aviso != _ultimo_aviso:
        print(aviso)
    _ultimo_aviso = aviso


def classificar(db, empresa_id):
    """Classifica pelo link (sem internet). Decisão manual não é alterada."""
    e = db.execute("SELECT * FROM empresas WHERE id = ?", (empresa_id,)).fetchone()
    if e["site_manual"]:
        return
    link = e["website"] or e["rede_social"]
    situacao, motivo = classificar_site.pelo_link(e["nome"], link, contexto(db, e))
    db.execute("UPDATE empresas SET site = ?, site_motivo = ? WHERE id = ?",
               (situacao, motivo, empresa_id))


def contexto(db, empresa):
    """Nicho, cidade e bairro: palavras que não identificam a empresa."""
    termos = [t for linha in db.execute(
        "SELECT c.nicho, c.cidade FROM consultas c JOIN consulta_empresa ce ON ce.consulta_id = c.id "
        "WHERE ce.empresa_id = ?", (empresa["id"],)) for t in linha]
    return [*termos, empresa["cidade"], empresa["bairro"], empresa["categoria"]]


def conferir_paginas(db):
    """Visita os links duvidosos (fora de transação: uma falha aqui não perde a busca)."""
    duvidosas = db.execute(
        "SELECT * FROM empresas WHERE site = 'conferir' AND site_manual = 0 "
        "AND site_motivo = 'domínio não lembra o nome'").fetchall()
    if duvidosas:
        print(f"Visitando {len(duvidosas)} link(s) duvidoso(s)...")
    for e in duvidosas:
        situacao, motivo = classificar_site.pela_pagina(
            e["nome"], e["website"], e["telefone"], contexto(db, e))
        with db:
            db.execute("UPDATE empresas SET site = ?, site_motivo = ? WHERE id = ?",
                       (situacao, motivo, e["id"]))


def reclassificar(db):
    with db:
        for (empresa_id,) in db.execute("SELECT id FROM empresas").fetchall():
            classificar(db, empresa_id)
    conferir_paginas(db)
    totais = dict(db.execute("SELECT site, COUNT(*) FROM empresas GROUP BY site").fetchall())
    print(f"Site próprio: {totais.get('proprio', 0)} · sem site: {totais.get('sem', 0)} · "
          f"conferir: {totais.get('conferir', 0)}")


def decidir_site(db, empresa_id, tem):
    with db:
        mudou = db.execute(
            "UPDATE empresas SET site = ?, site_motivo = 'decisão sua', site_manual = 1 WHERE id = ?",
            ("proprio" if tem else "sem", empresa_id)).rowcount
    if not mudou:
        raise Erro(f"Empresa {empresa_id} não existe.")
    print("Gravado.")


def ultimo(db, chave):
    linha = db.execute("SELECT valor FROM preferencias WHERE chave = ?", (chave,)).fetchone()
    return linha["valor"] if linha else PADROES[chave]


def lembrar(db, **valores):
    with db:
        for chave, valor in valores.items():
            db.execute("INSERT OR REPLACE INTO preferencias VALUES (?, ?)", (chave, valor.strip()))


def chave_api():
    chave = os.getenv("SERP_API")
    env = PASTA.parent / ".env"
    if not chave and env.exists():
        achado = re.search(r"^SERP_API=(.*)$", env.read_text(encoding="utf-8"), re.M)
        chave = achado and achado.group(1).strip().strip("\"'")
    if not chave:
        raise Erro("Defina SERP_API no .env da raiz do repositório.")
    return chave


def baixar(url, parametros):
    # Os erros nunca mostram a URL: ela leva a chave da API.
    pedido = Request(f"{url}?{urlencode(parametros)}", headers={"User-Agent": "prospectar/1.0"})
    try:
        with urlopen(pedido, timeout=60) as resposta:
            return json.load(resposta)
    except HTTPError as erro:
        detalhe = erro.read().decode(errors="replace")[:300]
        raise Erro(f"{urlparse(url).netloc} respondeu {erro.code}: {detalhe}") from None
    except (URLError, TimeoutError, ValueError) as erro:
        raise Erro(f"Falha ao acessar {urlparse(url).netloc}: {getattr(erro, 'reason', erro)}") from None


def coordenadas(cidade):
    """Centro da cidade (ou bairro) via OpenStreetMap; não gasta cota."""
    dados = baixar("https://nominatim.openstreetmap.org/search",
                   {"q": cidade, "format": "json", "limit": 1, "countrycodes": "br"})
    if not dados:
        raise Erro(f"Local não encontrado: {cidade}")
    return f"@{float(dados[0]['lat']):.4f},{float(dados[0]['lon']):.4f},14z"


def buscar_pagina(termo, ll, numero, chave):
    """Devolve (empresas, há_mais)."""
    dados = baixar("https://serpapi.com/search.json", {
        "engine": "google_maps", "type": "search", "q": termo, "ll": ll,
        "hl": "pt-br", "start": (numero - 1) * 20, "api_key": chave,
    })
    erro = dados.get("error")
    if erro and "hasn't returned any results" not in erro:
        raise Erro(f"SerpApi: {erro}")
    return dados.get("local_results", []), "next" in dados.get("serpapi_pagination", {})


def celular(numero):
    return bool(numero) and len(numero) == 11 and numero[2] == "9"


def digitos_br(texto):
    numero = re.sub(r"\D", "", texto or "")
    if numero.startswith("55") and len(numero) > 11:
        numero = numero[2:]
    return numero if len(numero) in (10, 11) else None


def normalizar(r):
    """Campos úteis a partir de um resultado do SerpApi (o original vai em 'bruto')."""
    original = (r.get("title") or "").strip()
    endereco = r.get("address") or ""
    local = re.search(r"(?:- ([^-,]+))?, ([^,]+?) - ([A-Z]{2})(?:, (\d{5}-\d{3}))?(?:, Brasil)?$",
                      endereco)
    bairro, cidade, uf, cep = local.groups() if local else (None,) * 4

    site = r.get("website") or ""
    rede = classificar_site.dominio(classificar_site.partes(site)[0], classificar_site.REDES)

    telefone = digitos_br(r.get("phone"))
    whatsapp = None
    link = re.search(r"(?:wa\.me/|phone=)(?:\+|%2B)?(\d{10,13})", site)
    if link:
        whatsapp = digitos_br(link.group(1))
    if not whatsapp and celular(telefone):
        whatsapp = telefone

    # unsupported_extensions são recursos que a empresa NÃO tem: ficam de fora.
    acessibilidade = [item for e in r.get("extensions") or [] for item in e.get("accessibility", [])]
    posicao = r.get("gps_coordinates") or {}
    return {
        "place_id": r["place_id"],
        "nome": original.split("|")[0].strip(" -–") or original,
        "nome_original": original,
        "categoria": r.get("type"),
        "telefone": telefone,
        "tipo_telefone": None if not telefone else "celular" if celular(telefone) else "fixo",
        "whatsapp": whatsapp,
        "endereco": endereco,
        "bairro": bairro and bairro.strip(),
        "cidade": cidade and cidade.strip(),
        "uf": uf,
        "cep": cep,
        "latitude": posicao.get("latitude"),
        "longitude": posicao.get("longitude"),
        "horarios": json.dumps(r.get("operating_hours") or {}, ensure_ascii=False),
        "nota": r.get("rating"),
        "avaliacoes": r.get("reviews"),
        "acessibilidade": json.dumps(acessibilidade, ensure_ascii=False),
        "website": "" if rede else site,
        "rede_social": site if rede else "",
        "bruto": json.dumps(r, ensure_ascii=False),
    }


def gravar_empresa(db, consulta_id, resultado):
    """Insere ou atualiza; situação e anotações nunca são sobrescritas. True se era nova."""
    campos = normalizar(resultado)
    existente = db.execute("SELECT id FROM empresas WHERE place_id = ?",
                           (campos["place_id"],)).fetchone()
    campos["atualizada"] = agora()
    if existente:
        colunas = ", ".join(f"{c} = :{c}" for c in campos)
        db.execute(f"UPDATE empresas SET {colunas} WHERE id = :id",
                   {**campos, "id": existente["id"]})
        empresa_id = existente["id"]
    else:
        campos["criada"] = campos["atualizada"]
        empresa_id = db.execute(
            f"INSERT INTO empresas ({', '.join(campos)}) VALUES ({', '.join(':' + c for c in campos)})",
            campos).lastrowid
    db.execute("INSERT OR IGNORE INTO consulta_empresa VALUES (?, ?)", (consulta_id, empresa_id))
    classificar(db, empresa_id)
    return not existente


def chave_de(cidade, nicho):
    return f"{simples(cidade)}|{simples(nicho)}"


def situacao_consulta(db, cidade, nicho):
    """(páginas já buscadas, esgotada) lidas da base, sem gastar busca."""
    linha = db.execute("""
        SELECT COALESCE(MAX(p.numero), 0), c.esgotada FROM consultas c
        LEFT JOIN paginas p ON p.consulta_id = c.id WHERE c.chave = ? GROUP BY c.id""",
        (chave_de(cidade, nicho),)).fetchone()
    return (linha[0], bool(linha[1])) if linha else (0, False)


def resumo(db, chave_consulta, antes):
    """Última linha da busca: o que interessa, quantas empresas sem site."""
    total, novas, duvidosas = db.execute("""
        SELECT COALESCE(SUM(e.site = 'sem'), 0), COALESCE(SUM(e.site = 'sem' AND e.id > ?), 0),
               COALESCE(SUM(e.site = 'conferir'), 0)
        FROM consultas c JOIN consulta_empresa ce ON ce.consulta_id = c.id
        JOIN empresas e ON e.id = ce.empresa_id WHERE c.chave = ?""",
        (antes, chave_consulta)).fetchone()
    texto = f"SEM SITE: {novas} nova(s) agora · {total} no total desta consulta"
    if duvidosas:
        texto += f" · {duvidosas} para conferir"
    if sys.stdout.isatty():
        texto = f"\033[1;32m{texto}\033[0m"  # verde em negrito
    print(texto)


def buscar(db, cidade, nicho, paginas=1, forcar=False):
    cidade, nicho = cidade.strip(), nicho.strip()
    if not re.search(r"\w.*\s[a-z]{2}$", simples(cidade)):
        raise Erro('Informe a cidade com a UF, ex.: "Campinas, SP".')
    if not simples(nicho):
        raise Erro("Informe o nicho, ex.: dentista.")
    if paginas < 1:
        raise Erro("--paginas precisa ser 1 ou mais.")

    chave_consulta = chave_de(cidade, nicho)
    consulta = db.execute("SELECT * FROM consultas WHERE chave = ?", (chave_consulta,)).fetchone()
    feitas = 0
    if consulta:
        cidade, nicho = consulta["cidade"], consulta["nicho"]
        feitas = db.execute("SELECT COALESCE(MAX(numero), 0) FROM paginas WHERE consulta_id = ?",
                            (consulta["id"],)).fetchone()[0]
        if not forcar:
            if consulta["esgotada"]:
                print(f"Consulta esgotada ({feitas} página(s)). Nenhuma busca gasta.")
                resumo(db, chave_consulta, sys.maxsize)
                return
            if feitas:
                print(f"Já buscadas: {feitas} página(s). Continuando da {feitas + 1}.")

    chave = chave_api()
    ll = consulta["ll"] if consulta else coordenadas(cidade)
    primeira = 1 if forcar else feitas + 1

    antes = db.execute("SELECT COALESCE(MAX(id), 0) FROM empresas").fetchone()[0]
    try:
        for numero in range(primeira, min(primeira + paginas, MAX_PAGINAS + 1)):
            resultados, ha_mais = buscar_pagina(f"{nicho} em {cidade}", ll, numero, chave)
            # Uma transação por página: se a próxima falhar, esta já está salva.
            with db:
                if not consulta:
                    db.execute("INSERT INTO consultas (chave, cidade, nicho, ll, criada) VALUES (?,?,?,?,?)",
                               (chave_consulta, cidade, nicho, ll, agora()))
                    consulta = db.execute("SELECT * FROM consultas WHERE chave = ?",
                                          (chave_consulta,)).fetchone()
                if forcar and numero == 1:
                    db.execute("DELETE FROM paginas WHERE consulta_id = ?", (consulta["id"],))
                novas = sum(gravar_empresa(db, consulta["id"], r) for r in resultados if r.get("place_id"))
                db.execute("INSERT OR REPLACE INTO paginas VALUES (?,?,?,?,?)",
                           (consulta["id"], numero, len(resultados), novas, agora()))
                esgotada = not ha_mais or numero >= MAX_PAGINAS
                db.execute("UPDATE consultas SET esgotada = ? WHERE id = ?",
                           (int(esgotada), consulta["id"]))
            print(f"Página {numero}: {len(resultados)} empresas ({novas} novas)")
            conferir_paginas(db)
            if esgotada:
                print("Fim dos resultados.")
                return
        print("Há mais resultados: repita a consulta para continuar.")
    finally:  # também depois de um erro: as páginas anteriores já foram salvas
        resumo(db, chave_consulta, antes)


def listar_consultas(db):
    linhas = db.execute("""
        SELECT c.*, COUNT(p.numero) AS paginas, COALESCE(SUM(p.novas), 0) AS novas,
               MAX(p.buscada) AS ultima
        FROM consultas c LEFT JOIN paginas p ON p.consulta_id = c.id
        GROUP BY c.id ORDER BY ultima DESC""").fetchall()
    if not linhas:
        print("Nenhuma consulta ainda.")
    for c in linhas:
        estado = "esgotada" if c["esgotada"] else "há mais"
        print(f"{c['cidade']:<28} {c['nicho']:<24} {c['paginas']} pág.  "
              f"{c['novas']:>3} novas  {estado:<8} {c['ultima'][:10]}")


def filtrar(db, sem_site=False, so_celular=False, nota_min=None, avaliacoes_min=None,
            cidade=None, nicho=None, conferir=False):
    condicoes, valores = [], []
    if sem_site:
        condicoes.append("site = 'sem'")
    if conferir:
        condicoes.append("site = 'conferir'")
    if so_celular:
        condicoes.append("whatsapp IS NOT NULL")
    if nota_min is not None:
        condicoes.append("nota >= ?")
        valores.append(nota_min)
    if avaliacoes_min is not None:
        condicoes.append("avaliacoes >= ?")
        valores.append(avaliacoes_min)
    onde = f"WHERE {' AND '.join(condicoes)}" if condicoes else ""
    linhas = db.execute(
        f"SELECT * FROM empresas {onde} ORDER BY avaliacoes DESC, nota DESC", valores).fetchall()
    # cidade e nicho são comparados sem acento, o que o SQLite não faz sozinho
    if cidade:
        linhas = [e for e in linhas if simples(cidade) in simples(e["cidade"] or "")]
    if nicho:
        ids = {i for i, termo in db.execute(
            "SELECT ce.empresa_id, c.nicho FROM consulta_empresa ce "
            "JOIN consultas c ON c.id = ce.consulta_id") if simples(nicho) in simples(termo)}
        linhas = [e for e in linhas if e["id"] in ids]
    return linhas


def listar_empresas(db, arquivo=None, **filtros):
    linhas = filtrar(db, **filtros)
    if arquivo:
        if not linhas:
            print("Nada para exportar.")
            return
        colunas = [c for c in linhas[0].keys() if c != "bruto"]
        with open(arquivo, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=colunas, extrasaction="ignore")
            w.writeheader()
            w.writerows(dict(e) for e in linhas)
        print(f"{len(linhas)} empresas -> {arquivo}")
        return
    for e in linhas:
        contato = "whats" if e["whatsapp"] else "fixo " if e["telefone"] else "  -  "
        site = {"proprio": "com site", "sem": "SEM SITE"}.get(e["site"], "conferir")
        print(f"{e['id']:>5}  {e['nome'][:40]:<40} {e['nota'] or '-':>3} ({e['avaliacoes'] or 0:>4})  "
              f"{contato}  {site:<8}  {(e['bairro'] or '')[:20]}")
        if filtros.get("conferir"):
            print(f"       {e['website'][:90]}  ({e['site_motivo']})")
    print(f"{len(linhas)} empresa(s).")


def ver(db, empresa_id):
    empresa = db.execute("SELECT * FROM empresas WHERE id = ?", (empresa_id,)).fetchone()
    if not empresa:
        raise Erro(f"Empresa {empresa_id} não existe.")
    for campo in empresa.keys():
        if campo != "bruto" and empresa[campo] not in (None, "", "[]", "{}"):
            print(f"{campo:<16} {empresa[campo]}")


def registrar(db, empresa_id, situacao, nota="", em=None, slug=None):
    """Grava o que aconteceu; as anotações acumulam, uma linha datada por contato."""
    e = db.execute("SELECT * FROM empresas WHERE id = ?", (empresa_id,)).fetchone()
    if not e:
        raise Erro(f"Empresa {empresa_id} não existe.")
    if situacao not in SITUACOES:
        raise Erro(f"Situação inválida. Use: {', '.join(SITUACOES)}.")
    if e["situacao"] == "nao_contatar" and situacao != "nao_contatar":
        raise Erro("Essa empresa pediu para não ser contatada.")
    if em is not None and em < 0:
        raise Erro("--em não pode ser negativo.")
    slug = slug or e["slug"]
    if situacao == "publicada" and not slug:
        raise Erro("Informe o endereço do site com --slug.")
    dias = em if em is not None else SITUACOES[situacao]
    if situacao in ("fechou", "encerrada", "nao_contatar"):
        dias = None
    proximo = None if dias is None else (date.today() + timedelta(days=dias)).isoformat()
    linha = f"{date.today().isoformat()} {situacao}" + (f": {nota.strip()}" if nota.strip() else "")
    anotacoes = f"{e['anotacoes']}\n{linha}".strip()
    with db:
        db.execute("UPDATE empresas SET situacao = ?, anotacoes = ?, proximo_contato = ?, slug = ? "
                   "WHERE id = ?", (situacao, anotacoes, proximo, slug, empresa_id))
    print(f"Gravado: {e['nome']} → {situacao}" + (f" · retorno em {proximo}" if proximo else ""))
    if situacao in ("encerrada", "nao_contatar") and slug:
        print(f"Tire a prévia do ar: node isca.mjs remover {slug} --sim")


def telefone_legivel(numero):
    return f"({numero[:2]}) {numero[2:-4]}-{numero[-4:]}" if numero else "sem telefone"


# Heurística da fila. Quem não é consultório que a gente atenda fica de fora; o resto entra e é
# ordenado pela pontuação. Mudou aqui -> a fila inteira se reordena (nada é gravado).
FORA = re.compile(
    r"veterin|radiolog|revenda|medicina do trabalho|fechad|camp dentes|implantes day|"
    r"odonto ?company|oral ?sin|sorridents|odonto excellence|coife|^due\b")
CLINICA = re.compile(r"clinic|instituto|centro|consultorios")
PESSOA = re.compile(r"(?:dentista:? )?(?:dr|dra|drª|doutor|doutora)\b", re.I)


def pontos(e):
    """0 a 100: dá para mandar WhatsApp, é um profissional só e tem movimento."""
    total = 40 if e["whatsapp"] else 0
    total += 20 if PESSOA.match(e["nome"]) else 0
    total -= 20 if CLINICA.search(simples(e["nome"])) else 0
    total += min(e["avaliacoes"] or 0, 200) * 30 // 200
    nota = e["nota"] or 0
    total += 10 if nota >= 4.8 else 5 if nota >= 4.5 else -20 if 0 < nota < 4 else 0
    return total


def serve(e):
    return e["site"] != "proprio" and bool(e["telefone"]) and not FORA.search(simples(e["nome"]))


def candidatas(db):
    """A fila para criar site, da melhor para a pior."""
    linhas = db.execute("SELECT * FROM empresas WHERE situacao = 'selecionada'").fetchall()
    # o que veio do painel (cadastro à mão, indicação) passa à frente
    return sorted(linhas, key=lambda e: (e["place_id"] != "TESTE", not e["place_id"].startswith("painel:"), -pontos(e),
                                        -(e["avaliacoes"] or 0)))


def importar(db, texto):
    """Põe na fila as empresas de uma lista colada (formato de 'empresas'). Acumula."""
    entrou = repetidas = fora = ignoradas = 0
    for linha in texto.splitlines():
        achado = re.match(r"\s*(\d+)\s+(.+)", linha)
        if not achado:
            continue
        e = db.execute("SELECT * FROM empresas WHERE id = ?", (achado.group(1),)).fetchone()
        # o nome precisa bater, para um número solto não marcar outra empresa
        if not e or not achado.group(2).startswith(e["nome"][:15]):
            ignoradas += 1
        elif e["situacao"] != "nova":
            repetidas += 1
        elif not serve(e):
            fora += 1
        else:
            with db:
                db.execute("UPDATE empresas SET situacao = 'selecionada' WHERE id = ?", (e["id"],))
            entrou += 1
    print(f"Entraram {entrou} · já conhecidas {repetidas} · fora do perfil {fora}"
          + (f" · não reconhecidas {ignoradas}" if ignoradas else ""))
    print(f"Fila agora: {len(candidatas(db))} empresa(s).")


def mostrar(e):
    contato = "whats" if e["whatsapp"] else "fixo"
    print(f"{e['id']:>5}  {e['nome'][:40]:<40} {telefone_legivel(e['whatsapp'] or e['telefone'])} "
          f"({contato})")
    if e["slug"]:
        print(f"       {SITE_ISCA}/{e['slug']}/")


def fila(db, sugerir=10):
    hoje = date.today().isoformat()
    marcas = ",".join("?" * len(EM_ANDAMENTO))
    retornos = db.execute(
        f"SELECT * FROM empresas WHERE situacao IN ({marcas}) AND proximo_contato <= ? "
        "ORDER BY proximo_contato", (*EM_ANDAMENTO, hoje)).fetchall()
    print(f"\n== Retornos ({len(retornos)}) ==")
    for e in retornos:
        mostrar(e)
        print(f"       {e['proximo_contato']} · {e['anotacoes'].splitlines()[-1]}")
    prontas = db.execute("SELECT * FROM empresas WHERE situacao = 'publicada' "
                         "ORDER BY avaliacoes DESC").fetchall()
    print(f"\n== Publicadas, falta ligar ({len(prontas)}) ==")
    for e in prontas:
        mostrar(e)
    proximas = candidatas(db)[:max(sugerir, 0)]
    print(f"\n== Próximas para gerar o site ({len(proximas)}) ==")
    for e in proximas:
        mostrar(e)


def perguntar(texto, padrao=""):
    return input(f"{texto}{f' [{padrao}]' if padrao else ''}: ").strip() or padrao


def menu(db):
    while True:
        print("\n==== Prospecção ====\n1) Nova consulta (ou próximas páginas)\n"
              "2) Consultas já feitas\n3) Empresas\n4) Ver uma empresa\n"
              "5) Conferir sites duvidosos\n6) Fila do dia\n7) Registrar contato\nq) Sair")
        opcao = input("Opção: ").strip().lower()
        try:
            if opcao == "1":
                cidade = perguntar("Cidade, UF", ultimo(db, "cidade"))
                nicho = perguntar("Nicho", ultimo(db, "nicho"))
                feitas, esgotada = situacao_consulta(db, cidade, nicho)
                if esgotada:
                    paginas = 1  # não será usada: buscar() só avisa e mostra o resumo
                else:
                    if feitas:
                        print(f"Já buscadas: {feitas} página(s). Próxima: {feitas + 1} "
                              f"(máximo {MAX_PAGINAS}).")
                    else:
                        print("Consulta nova. Próxima: página 1.")
                    paginas = int(perguntar("Páginas novas (1 busca cada)", "1"))
                buscar(db, cidade, nicho, paginas)
                lembrar(db, cidade=cidade, nicho=nicho)  # só depois de dar certo
            elif opcao == "2":
                listar_consultas(db)
            elif opcao == "3":
                print("Enter ignora o filtro.")
                nota = perguntar("Nota mínima")
                total = perguntar("Mínimo de avaliações")
                listar_empresas(
                    db, cidade=perguntar("Cidade"), nicho=perguntar("Nicho"),
                    sem_site=perguntar("Só sem site? (s/n)", "s") == "s",
                    so_celular=perguntar("Só com WhatsApp? (s/n)", "n") == "s",
                    nota_min=float(nota.replace(",", ".")) if nota else None,
                    avaliacoes_min=int(total) if total else None)
            elif opcao == "4":
                ver(db, int(perguntar("Número da empresa")))
            elif opcao == "5":
                listar_empresas(db, conferir=True)
                numero = perguntar("Número para decidir (Enter volta)")
                if numero:
                    resposta = perguntar("Tem site próprio? (s/n)")
                    if resposta in ("s", "n"):
                        decidir_site(db, int(numero), resposta == "s")
            elif opcao == "6":
                fila(db)
            elif opcao == "7":
                numero = int(perguntar("Número da empresa"))
                situacao = perguntar(f"Situação ({', '.join(SITUACOES)})", "liguei")
                nota = perguntar("Anotação")
                dias = perguntar("Retorno em quantos dias (Enter = padrão)")
                slug = perguntar("Slug do site (Enter mantém)")
                registrar(db, numero, situacao, nota, int(dias) if dias else None, slug or None)
            elif opcao == "q":
                return
        except Erro as erro:
            print(erro)
        except ValueError:
            print("Número inválido.")


def main():
    parser = argparse.ArgumentParser(description="Prospecção de empresas (SerpApi + SQLite)")
    sub = parser.add_subparsers(dest="comando")
    p = sub.add_parser("buscar")
    p.add_argument("cidade", help='ex.: "Campinas, SP"')
    p.add_argument("nicho", help="ex.: dentista")
    p.add_argument("--paginas", type=int, default=1, help="páginas NOVAS a buscar (padrão: 1)")
    p.add_argument("--forcar", action="store_true", help="refaz desde a primeira página")
    sub.add_parser("consultas")
    p = sub.add_parser("empresas")
    p.add_argument("--sem-site", action="store_true")
    p.add_argument("--celular", action="store_true", help="só com WhatsApp provável")
    p.add_argument("--nota-min", type=float)
    p.add_argument("--avaliacoes-min", type=int)
    p.add_argument("--cidade")
    p.add_argument("--nicho")
    p.add_argument("--conferir", action="store_true", help="só os sites duvidosos")
    p.add_argument("--csv")
    sub.add_parser("ver").add_argument("id", type=int)
    p = sub.add_parser("site")
    p.add_argument("id", type=int)
    p.add_argument("tem", choices=["sim", "nao"])
    sub.add_parser("reclassificar")
    sub.add_parser("fila").add_argument("--sugerir", type=int, default=10)
    sub.add_parser("importar", help="lê uma lista colada e põe na fila")
    p = sub.add_parser("resultado")
    p.add_argument("id", type=int)
    p.add_argument("situacao", choices=list(SITUACOES))
    p.add_argument("-n", "--nota", default="")
    p.add_argument("--em", type=int, help="dias até o retorno")
    p.add_argument("--slug")
    args = parser.parse_args()

    db = abrir()
    try:
        sincronizar_painel(db)
        if args.comando == "buscar":
            buscar(db, args.cidade, args.nicho, args.paginas, args.forcar)
            lembrar(db, cidade=args.cidade, nicho=args.nicho)
        elif args.comando == "consultas":
            listar_consultas(db)
        elif args.comando == "empresas":
            listar_empresas(db, args.csv, sem_site=args.sem_site, so_celular=args.celular,
                            nota_min=args.nota_min, avaliacoes_min=args.avaliacoes_min,
                            cidade=args.cidade, nicho=args.nicho, conferir=args.conferir)
        elif args.comando == "ver":
            ver(db, args.id)
        elif args.comando == "site":
            decidir_site(db, args.id, args.tem == "sim")
        elif args.comando == "fila":
            fila(db, args.sugerir)
        elif args.comando == "importar":
            importar(db, sys.stdin.read())
        elif args.comando == "resultado":
            registrar(db, args.id, args.situacao, args.nota, args.em, args.slug)
        elif args.comando == "reclassificar":
            reclassificar(db)
        else:
            menu(db)
        sincronizar_painel(db)
    except Erro as erro:
        sys.exit(str(erro))
    except (KeyboardInterrupt, EOFError):
        print()


if __name__ == "__main__":
    main()
