"""Liga o `vender` ao CRM do painel (tela Leads). O painel é a fonte da verdade.

Precisa de PAINEL_URL e ISCA_EXECUTOR_KEY no .env; sem eles o vender trabalha só no SQLite, como antes.
Com o painel fora do ar nada se perde: o que mudou aqui vai na próxima vez."""
import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

FUNIL = ("situacao", "anotacoes", "proximo_contato", "slug")


def configuracao(raiz):
    valores = {}
    env = raiz / ".env"
    if env.exists():
        for linha in env.read_text(encoding="utf-8").splitlines():
            chave, _, valor = linha.partition("=")
            valores[chave.strip()] = valor.strip().strip("\"'")
    return [os.getenv(c) if c in os.environ else valores.get(c, "") for c in ("PAINEL_URL", "ISCA_EXECUTOR_KEY")]


def _funil(linha):
    return {c: linha[c] or "" for c in FUNIL}


def _empresa(e, url):
    """Uma linha do SQLite no formato do CRM."""
    site = e["website"] or ""
    base = json.loads(e["painel_base"] or "{}")
    return {
        "id": e["place_id"],
        "funil": _funil(e),
        # base de outro painel (local x produção) não vale
        "base": base.get("funil") if base.get("url") == url else None,
        "dados": {
            "nome": e["nome"], "telefone": e["telefone"], "whatsapp": e["whatsapp"],
            "cidade": ", ".join(filter(None, (e["cidade"], e["uf"]))), "nicho": e["categoria"],
            "endereco": e["endereco"] or e["bairro"], "nota": e["nota"], "avaliacoes": e["avaliacoes"],
            "site_status": e["site"], "website": site,
            # domínio só de site próprio: rede social e agregador são de muita gente
            "dominio": urlparse(site).netloc.lower().removeprefix("www.") if e["site"] == "proprio" else "",
        },
    }


def _aplicar(db, url, resposta, agora):
    def marca(e):
        return json.dumps({"url": url, "funil": _funil(e)}, ensure_ascii=False)

    with db:
        for e in resposta["estado"]:
            if e.get("remover"):
                db.execute("DELETE FROM consulta_empresa WHERE empresa_id IN "
                           "(SELECT id FROM empresas WHERE place_id = ?)", (e["id"],))
                db.execute("DELETE FROM empresas WHERE place_id = ?", (e["id"],))
                continue
            db.execute(
                "UPDATE empresas SET situacao = ?, anotacoes = ?, proximo_contato = ?, slug = ?, "
                "telefone = COALESCE(NULLIF(?, ''), telefone), whatsapp = COALESCE(NULLIF(?, ''), whatsapp), "
                "painel_base = ? WHERE place_id = ?",
                (e["situacao"], e["anotacoes"], e["proximo_contato"] or None, e["slug"] or None,
                 e["telefone"], e["whatsapp"], marca(e), e["id"]))
        for e in resposta["novos"]:
            db.execute(
                "INSERT OR IGNORE INTO empresas (place_id, nome, nome_original, categoria, telefone, whatsapp, "
                "cidade, nota, avaliacoes, horarios, site, situacao, anotacoes, proximo_contato, slug, bruto, "
                "criada, atualizada, painel_base) VALUES (?,?,?,?,?,?,?,?,?,'{}',?,?,?,?,?,'{}',?,?,?)",
                (e["id"], e["nome"], e["nome"], e["nicho"], e["telefone"], e["whatsapp"], e["cidade"], e["nota"],
                 e["avaliacoes"], e["site"], e["situacao"], e["anotacoes"], e["proximo_contato"] or None,
                 e["slug"] or None, agora, agora, marca(e)))


def sincronizar(db, raiz, agora):
    """Devolve um aviso para mostrar, ou '' quando deu certo (ou a ligação não está configurada)."""
    url, chave = configuracao(raiz)
    if not url or not chave:
        return ""
    url = url.rstrip("/")
    # a empresa de ensaio (`vender teste`) fica só aqui
    empresas = [_empresa(e, url) for e in db.execute("SELECT * FROM empresas WHERE place_id <> 'TESTE'")]
    pedido = Request(f"{url}/api/painel/executor/leads/", data=json.dumps({"empresas": empresas}).encode(),
                     headers={"Content-Type": "application/json", "X-Executor-Key": chave})
    try:
        with urlopen(pedido, timeout=60) as resposta:
            _aplicar(db, url, json.load(resposta), agora)
    except HTTPError as erro:
        return f"⚠️  O painel recusou a sincronização ({erro.code}). O que você registrar fica guardado aqui."
    except (URLError, OSError, ValueError, KeyError):
        return "⚠️  Painel fora do ar: o que você registrar fica guardado aqui e sobe depois."
    return ""
