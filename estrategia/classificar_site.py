"""Decide se o link do Google Maps é um site próprio: 'proprio', 'sem' ou 'conferir'.

Ordem: rede social/catálogo, nome no domínio, nome só no caminho e, na dúvida,
uma visita à página (link quebrado, telefone ou nome da empresa nela).
"""
import re
import socket
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlparse
from urllib.request import Request, urlopen

# "Site" que na verdade é só rede social ou conversa.
REDES = ("instagram.com", "facebook.com", "fb.com", "wa.me", "wa.link", "whatsapp.com",
         "tiktok.com", "youtube.com", "linktr.ee")
# Catálogos, páginas de links, encurtadores e plataformas de pedido ou agenda.
CATALOGOS = ("doctoralia.com.br", "boaconsulta.com", "ifood.com.br", "linklist.bio", "bit.ly",
             "beacons.ai", "bio.link", "linkin.bio", "google.com", "goo.gl", "g.page",
             "business.site", "guiamais.com.br", "apontador.com.br", "telelistas.net",
             "solutudo.com.br", "trinks.com", "booksy.com", "getninjas.com.br", "olx.com.br",
             "mercadolivre.com.br", "anota.ai", "goomer.app", "tripadvisor.com.br", "yelp.com")
# Palavras que não identificam ninguém: sozinhas não provam que o domínio é da empresa.
GENERICAS = {
    "dentista", "dental", "odonto", "odontologia", "odontologica", "odontologico", "clinica",
    "consultorio", "centro", "instituto", "estudio", "studio", "espaco", "salao", "beleza",
    "estetica", "barbearia", "oficina", "mecanica", "auto", "restaurante", "lanchonete",
    "pizzaria", "loja", "casa", "advocacia", "advogado", "advogados", "escritorio", "academia",
    "servicos", "comercio", "unidade", "rede", "grupo", "horas", "especializado", "integrada",
    "ltda", "dra", "para", "com", "dos", "das", "vila", "jardim", "parque",
}


def palavras(texto):
    ascii_ = unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode()
    return re.findall(r"[a-z0-9]+", ascii_.lower())


def dominio(host, lista):
    return any(host == d or host.endswith("." + d) for d in lista)


def partes(link):
    url = urlparse(link if "//" in link else f"//{link}")
    return (url.hostname or "").lower().removeprefix("www."), unquote(url.path)


def distintivas(nome, contexto=()):
    """Palavras do nome que identificam a empresa (fora genéricas, nicho, cidade e bairro)."""
    ignorar = GENERICAS | {p for texto in contexto for p in palavras(texto)}
    ignorar |= {p + "s" for p in ignorar}
    return [p for p in palavras(nome) if len(p) >= 4 and p not in ignorar]


def pelo_link(nome, link, contexto=()):
    """(situação, motivo) sem acessar a internet."""
    if not link:
        return "sem", "sem link"
    host, caminho = partes(link)
    if dominio(host, REDES):
        return "sem", "rede social"
    if dominio(host, CATALOGOS):
        return "sem", "catálogo ou página de links"

    junto = "".join(palavras(host))
    marcas = distintivas(nome, contexto)
    todas = palavras(nome)
    inicio = "".join(todas[:2])
    if any(m in junto for m in marcas) or (len(todas) > 1 and len(inicio) >= 8 and inicio in junto):
        return "proprio", "nome no domínio"

    no_caminho = [m for m in marcas if m in "".join(palavras(caminho))]
    if len(no_caminho) >= 2 or (len(marcas) == 1 and no_caminho and len(marcas[0]) >= 5):
        return "sem", "perfil em site de terceiros"
    return "conferir", "domínio não lembra o nome"


def pela_pagina(nome, link, telefone, contexto=()):
    """Visita um link duvidoso. O conteúdo é só comparado, nunca gravado."""
    if not link.lower().startswith(("http://", "https://")):
        link = "http://" + link
    try:
        pedido = Request(link, headers={"User-Agent": "Mozilla/5.0 (compatible; prospectar/1.0)"})
        with urlopen(pedido, timeout=15) as resposta:
            final = partes(resposta.geturl())[0]
            html = resposta.read(1_000_000).decode("utf-8", errors="replace")
    except HTTPError as erro:
        if erro.code in (404, 410):
            return "sem", "link quebrado"
        return "conferir", f"página respondeu {erro.code}"
    except URLError as erro:
        if isinstance(erro.reason, socket.gaierror):
            return "sem", "domínio não existe mais"
        return "conferir", "página não abriu"
    except (OSError, ValueError):
        return "conferir", "página não abriu"

    if dominio(final, REDES + CATALOGOS):
        return "sem", "redireciona para rede social ou catálogo"
    if telefone and len(telefone) >= 10:
        fim = telefone[-8:]
        if re.search(rf"{fim[:4]}[\s.\-]?{fim[4:]}", html):
            return "proprio", "telefone na página"
    titulo = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
    if titulo:
        junto = "".join(palavras(titulo.group(1)))
        if any(m in junto for m in distintivas(nome, contexto)):
            return "proprio", "nome no título da página"
    return "conferir", "página sem o telefone nem o nome"
