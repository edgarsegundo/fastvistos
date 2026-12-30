#!/usr/bin/env python3
"""Menu do dia a dia da prospecção: tudo por número, sem decorar comando.

    python3 estrategia/help.py
"""
import json
import re
import subprocess
import sys
from datetime import date
from pathlib import Path
from urllib.error import URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

import prospectar as p

EMPRESAS_ISCA = p.PASTA.parent / "multi-sites" / "sites" / "site-isca" / "empresas"

ABERTURA = """Se atender a recepção:
  "Aqui é o Edgar. Preparei uma prévia de site para o consultório e queria
   mostrar para o dentista. É com você mesmo, ou tem um horário melhor?"

Se atender o dentista:
  "Aqui é o Edgar. Montei uma prévia de site para o seu consultório. Posso
   mandar o link no WhatsApp para você ver? Se gostar, eu coloco no ar e
   cuido de tudo: você não precisa mexer em nada."

"Onde conseguiu meu número?"
  "No cadastro público do consultório no Google. Se preferir que eu não ligue
   mais, eu anoto e tiro a prévia do ar."

Preço, só se perguntarem: a partir de R$ 29,90 por mês, sem fidelidade."""

MENSAGENS = [
    ("Mandar o link (depois da ligação)",
     "Olá! Aqui é o Edgar, como falamos. Esta é a prévia do site do consultório: {link}\n"
     "Ela ainda não é o site oficial e não aparece no Google. Veja no celular e me diga o que achou."),
    ("Dia 2: conseguiu ver?",
     "Olá! Conseguiu ver a prévia do site? {link}\nSe tiver algo para ajustar, me diga."),
    ("Dia 5: ficou alguma dúvida?",
     "Olá! Ficou alguma dúvida sobre o site? Posso explicar em 2 minutos, por aqui ou por telefone."),
    ("Dia 10: última mensagem",
     "Olá! Vou tirar a prévia do site do ar nos próximos dias. Se quiser manter, é só me responder.\n"
     "Obrigado pela atenção!"),
]

PRIMEIRA = [  # (o que aconteceu, situação, dias até o retorno, manda mensagem?)
    ("Falei e posso mandar o link", "liguei", 2, True),
    ("Não atendeu", "liguei", 1, False),
    ("Disse que não quer", "encerrada", None, False),
    ("Pediu para não ligar mais", "nao_contatar", None, False),
]

RETORNO = [
    ("Ainda não viu / sem resposta", "liguei", None, True),
    ("Viu e quer pensar", "interessado", "perguntar", True),
    ("FECHOU!", "fechou", None, False),
    ("Disse que não quer (ou desisto)", "encerrada", None, False),
    ("Pediu para não ligar mais", "nao_contatar", None, False),
]

DEPOIS_DO_SITE = """Objeções:
  "Já tenho Instagram."  -> "Ótimo, continue. O Instagram fala com quem já te
     segue; o Google alcança quem está procurando dentista agora."
  "Vivo de indicação."   -> "Quem recebe a indicação costuma pesquisar o seu
     nome. O site é o que essa pessoa encontra."
  "Está caro."           -> "Tem o Básico, por R$ 29,90. Quanto vale um paciente
     novo para você? Poucos no ano já pagam."
  "Vou aparecer em 1º?"  -> "Não prometo posição. Prometo o trabalho feito."
  "Vou pensar."          -> "Claro. Posso te ligar [dia]? A prévia fica no ar."

A conta: "Quanto um paciente novo deixa no consultório?" O plano de R$ 59,90
dá R$ 720 no ano: com poucos pacientes ele se paga."""


def escolher(titulo, opcoes):
    """Mostra uma lista numerada. Devolve o índice, ou None se Enter (voltar)."""
    print(f"\n{titulo}")
    for numero, texto in enumerate(opcoes, 1):
        print(f"  {numero}) {texto}")
    while True:
        resposta = input("Número (Enter volta): ").strip()
        if not resposta:
            return None
        if resposta.isdigit() and 1 <= int(resposta) <= len(opcoes):
            return int(resposta) - 1
        print("Digite um dos números da lista.")


def no_ar(slug):
    pedido = Request(f"{p.SITE_ISCA}/{slug}/", method="HEAD", headers={"User-Agent": "prospectar/1.0"})
    try:
        with urlopen(pedido, timeout=10):
            return True
    except (URLError, TimeoutError):
        return False


def sincronizar(db):
    """Marca sozinho como 'publicada' o site que já está no ar (o id vem do fontes.md)."""
    for fontes in EMPRESAS_ISCA.glob("*/fontes.md"):
        achado = re.search(r"base de prospec\S+ \(id (\d+)\)", fontes.read_text(encoding="utf-8"))
        if not achado:
            continue
        e = db.execute("SELECT * FROM empresas WHERE id = ?", (achado.group(1),)).fetchone()
        if e and e["situacao"] in ("nova", "selecionada") and no_ar(fontes.parent.name):
            p.registrar(db, e["id"], "publicada", slug=fontes.parent.name)


def para_ligar(db):
    """Retornos vencidos primeiro, depois as prévias que ainda não receberam ligação."""
    return db.execute(
        "SELECT * FROM empresas WHERE (situacao IN ('liguei', 'interessado') AND proximo_contato <= ?) "
        "OR situacao = 'publicada' ORDER BY situacao = 'publicada', proximo_contato, avaliacoes DESC",
        (date.today().isoformat(),)).fetchall()


def linha(e):
    marca = "NOVA   " if e["situacao"] == "publicada" else "RETORNO"
    return f"{marca}  {e['nome'][:40]:<40} {p.telefone_legivel(e['whatsapp'] or e['telefone'])}"


def anotar(db, e):
    i = escolher("O que aconteceu?", [r[0] for r in RESULTADOS])
    if i is None:
        return
    _, situacao, dias = RESULTADOS[i]
    if dias == "perguntar":
        resposta = input("Retornar em quantos dias? [3]: ").strip()
        dias = int(resposta) if resposta.isdigit() else 3
    nota = input("Quer anotar algo? (Enter pula): ")
    p.registrar(db, e["id"], situacao, nota, dias)


def enviar_whatsapp(e, texto):
    numero = e["whatsapp"]
    if not numero:
        numero = p.digitos_br(input("Telefone fixo. Qual WhatsApp te passaram? (DDD + número): "))
        if not numero:
            print("Sem número válido: não enviei nada.")
            return False
    # Só abre a conversa com o texto pronto; quem aperta "enviar" é você.
    subprocess.run(["open", f"https://wa.me/55{numero}?text={quote(texto)}"], check=False)
    input("WhatsApp aberto com a mensagem pronta. Envie e aperte Enter aqui.")
    return True


def passo(numero, titulo):
    print(f"\n{'-' * 60}\nPASSO {numero} de 4: {titulo}\n{'-' * 60}")


def atender(db, empresa_id):
    """Uma ligação do começo ao fim. Ctrl+C a qualquer momento sai sem gravar."""
    e = db.execute("SELECT * FROM empresas WHERE id = ?", (empresa_id,)).fetchone()
    link = f"{p.SITE_ISCA}/{e['slug']}/"
    primeira = e["situacao"] == "publicada"
    enviadas = e["anotacoes"].count("WhatsApp:")

    passo(1, "prepare-se")
    print(f"{e['nome']}  ({'PRIMEIRA ligação' if primeira else 'RETORNO'})")
    print(f"Site: {link}")
    if not primeira:
        print(f"Histórico:\n{e['anotacoes']}")
    input("Aperte Enter para abrir o site. Confira nome e telefone.")
    subprocess.run(["open", link], check=False)
    if input("Enter = está certo, ligar · r = recriar o site: ").strip().lower() == "r":
        pedir_recriacao(e)
        return

    passo(2, "ligue")
    print(f"Disque: {p.telefone_legivel(e['telefone'] or e['whatsapp'])}\n")
    print(ABERTURA if primeira else
          f'"Aqui é o Edgar. Conseguiu ver a prévia do site que mandei?"\n\n{DEPOIS_DO_SITE}')
    opcoes = PRIMEIRA if primeira else RETORNO
    i = escolher("O que aconteceu?", [o[0] for o in opcoes])
    if i is None:
        print("Nada foi gravado.")
        return
    rotulo, situacao, dias, manda = opcoes[i]
    nota = rotulo

    passo(3, "WhatsApp")
    # a mensagem acompanha quantas já foram: link, "viu?", dúvida, última
    titulo, texto = MENSAGENS[min(enviadas, len(MENSAGENS) - 1)]
    if manda:
        print(f"Mensagem: {titulo}\n\n{texto.format(link=link)}\n")
        if input("Enter abre o WhatsApp (p = pular): ").strip().lower() != "p":
            if enviar_whatsapp(e, texto.format(link=link)):
                nota += f" | WhatsApp: {titulo}"
    elif situacao == "fechou":
        assinar = f"{p.SITE_ISCA}/assinar/?site={e['slug']}"
        print(f"PARABÉNS! Mande o link de assinatura: {assinar}")
        if input("Enter abre o WhatsApp (p = pular): ").strip().lower() != "p":
            enviar_whatsapp(e, f"Que ótimo! Para colocar o site no ar, é por aqui: {assinar}")
        print("Depois do Pix, confirme no admin e peça ao Claude para promover o site.")
    else:
        print("Desta vez não precisa mandar nada.")

    passo(4, "anote")
    if dias == "perguntar":
        resposta = input("Ligar de novo em quantos dias? [3]: ").strip()
        dias = int(resposta) if resposta.isdigit() else 3
    elif situacao == "liguei" and dias is None:
        dias = (2, 3, 5, 4)[min(enviadas, 3)]
    extra = input("Quer anotar algo? (Enter pula): ").strip()
    p.registrar(db, e["id"], situacao, f"{nota} | {extra}" if extra else nota, dias)


def ligar(db):
    sincronizar(db)
    while True:
        lista = para_ligar(db)
        if not lista:
            print("\nNinguém para ligar agora. Use a opção 3 para preparar sites.")
            return
        i = escolher("Para ligar hoje:", [linha(e) for e in lista])
        if i is None:
            return
        atender(db, lista[i]["id"])


def comecar(db):
    """Leva sempre ao próximo passo: retornos, depois sites prontos, depois a fila."""
    while True:
        sincronizar(db)
        lista = para_ligar(db)
        if lista:
            print(f"\n>>> Próximo passo: LIGAR ({len(lista)} esperando)")
            atender(db, lista[0]["id"])
        else:
            fila = selecionadas(db)
            if not fila:
                print("\n>>> Próximo passo: colar uma lista (opção 4).")
                return
            print("\n>>> Próximo passo: PREPARAR um site (ninguém para ligar agora)")
            pesquisar(db, fila[0])
        if input("\nEnter = próximo passo · m = voltar ao menu: ").strip().lower() == "m":
            return


def selecionadas(db):
    return [e for e in p.candidatas(db) if e["situacao"] == "selecionada"]


def roteiro(db):
    sincronizar(db)
    lista = para_ligar(db)
    retornos = sum(e["situacao"] != "publicada" for e in lista)
    print(f"""
================ SUA ROTINA DE HOJE ================

AGORA: {retornos} retorno(s) · {len(lista) - retornos} site(s) sem ligação · {len(selecionadas(db))} na fila para criar

1. LIGAR (opção 1 ou 2)
   Primeiro os RETORNOS, depois os NOVOS.
   O menu guia: preparar > ligar > WhatsApp > anotar.
   Sempre anote, mesmo que ninguém atenda.

2. PREPARAR AMANHÃ (opção 3)
   Pesquise cada empresa (Google, logo, Instagram).
   Já tem site? Descarte. Não tem? Crie o site.
   Faça 5. Abra cada um no celular e confira
   nome, telefone, endereço e horários.

3. SE ACABARAM AS EMPRESAS
   Opção 4 do menu: copie a lista e cole na fila.

Meta do dia: zerar os retornos e fazer 5 ligações novas.""")


def criar_site(db):
    sincronizar(db)
    lista = selecionadas(db)
    if not lista:
        print("\nA fila está vazia. Use a opção 4 para colar uma lista.")
        return
    i = escolher(f"As {min(len(lista), 10)} melhores de {len(lista)} na fila:",
                 [f"{e['nome'][:40]:<40} {e['nota']} ({e['avaliacoes']} avaliações)  "
                  f"{(e['bairro'] or '')[:20]}" for e in lista[:10]])
    if i is not None:
        pesquisar(db, lista[i])


def abrir_pagina(url):
    subprocess.run(["open", url], check=False)


def ficha(e):
    print(f"\n{'=' * 60}\n#{e['id']}  {e['nome_original']}")
    campos = [("Categoria", e["categoria"]), ("Telefone", p.telefone_legivel(e["telefone"])),
              ("Endereço", e["endereco"]), ("Avaliação", e["nota"] and f"{e['nota']} ({e['avaliacoes']})"),
              ("Rede social", e["rede_social"]), ("Link", e["website"])]
    for rotulo, valor in campos:
        if valor:
            print(f"{rotulo + ':':<13}{valor}")
    horarios = json.loads(e["horarios"] or "{}")
    if horarios:
        print("Horários:    " + "\n             ".join(f"{d}: {h}" for d, h in horarios.items()))


def pesquisar(db, e):
    """Você investiga antes de gastar tempo criando o site."""
    ficha(e)
    busca = quote(f"{e['nome']} dentista {e['cidade'] or ''}")
    while True:
        i = escolher("O que fazer?", [
            "Pesquisar no Google", "Procurar logo (Google Imagens)", "Procurar no Instagram",
            "Abrir no Google Maps", "CRIAR O SITE", "Descartar (já tem site, é clínica...)"])
        if i is None:
            return
        if i == 0:
            abrir_pagina(f"https://www.google.com/search?q={busca}")
        elif i == 1:
            abrir_pagina(f"https://www.google.com/search?tbm=isch&q={busca}%20logo")
        elif i == 2:
            abrir_pagina(f"https://www.google.com/search?q=site%3Ainstagram.com%20{busca}")
        elif i == 3:
            abrir_pagina("https://www.google.com/maps/search/?api=1&query="
                         f"{quote(e['nome'])}&query_place_id={e['place_id']}")
        elif i == 4:
            pedir_site(e)
            return
        else:
            motivo = input("Por que descartar? (Enter cancela): ").strip()
            if motivo:
                p.registrar(db, e["id"], "encerrada", f"descartada: {motivo}")
                return


def escolher_logo(titulo="Achou o logo?", rotulo="o logo"):
    """Devolve o caminho da imagem, ou "" para criar sem ela."""
    imagens = [f for f in (Path.home() / "Downloads").glob("*")
               if f.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp", ".svg")]
    ultima = max(imagens, key=lambda f: f.stat().st_mtime, default=None)
    opcoes = ["Não tenho", "Escolher o arquivo numa janela"]
    if ultima:
        opcoes.append(f"Usar a última imagem baixada: {ultima.name}")
    i = escolher(f"{titulo} (Enter = não tenho)", opcoes)
    if i == 2:
        return str(ultima)
    if i == 1:  # janela do próprio macOS; cancelar volta vazio
        janela = subprocess.run(
            ["osascript", "-e", f'POSIX path of (choose file with prompt "Escolha {rotulo}")'],
            capture_output=True, text=True)
        return janela.stdout.strip()
    return ""


def pedir_site(e):
    texto = f"@estrategia/CONTEXTO-LOTES.md\nCrie o site do cliente {e['id']} e publique."
    logo = escolher_logo()
    if logo:
        texto += f"\nLogo (arquivo): {logo}"
    foto = escolher_logo("Tem a foto (avatar) do dentista?", "a foto do dentista")
    if foto:
        texto += f"\nFoto do dentista (arquivo): {foto}"
        if not logo:
            texto += "\nSem logo: use a foto do dentista como logo."
    notas = input("Alguma observação para o site? (Enter = nenhuma): ").strip()
    if notas:
        texto += f"\nObservações: {notas}"
    if e["place_id"] == "TESTE":
        texto += "\nÉ um teste meu, com o meu próprio número: não é uma empresa real."
    subprocess.run(["pbcopy"], input=texto.encode(), check=False)
    print(f"\nCopiado. Cole (Cmd+V) numa conversa nova do Claude Code:\n\n{texto}\n\n"
          "Espere o Claude dizer que publicou. Depois volte aqui: o próximo passo é ligar.")


def pedir_recriacao(e):
    """Mesmo endereço, site refeito. Quem refaz é o Claude, com o pedido copiado aqui."""
    texto = (f"@estrategia/CONTEXTO-LOTES.md\nRecrie o site do cliente {e['id']} "
             f"(slug {e['slug']}) e publique.")
    modelo = escolher("Qual modelo?", ["dentista3 (o mais novo)", "dentista2", "Manter o modelo atual"])
    if modelo == 2:
        texto += "\nModelo: manter o atual."
    else:
        texto += f"\nModelo: {'dentista2' if modelo == 1 else 'dentista3'}."
    logo = escolher_logo("Trocar o logo? (Enter = manter)", "o logo")
    if logo:
        texto += f"\nLogo novo (arquivo): {logo}"
    foto = escolher_logo("Trocar a foto do dentista? (Enter = manter)", "a foto do dentista")
    if foto:
        texto += f"\nFoto nova do dentista (arquivo): {foto}"
    mudar = input("O que está errado ou precisa mudar? (Enter = nada): ").strip()
    if mudar:
        texto += f"\nMudar: {mudar}"
    subprocess.run(["pbcopy"], input=texto.encode(), check=False)
    print(f"\nCopiado. Cole (Cmd+V) numa conversa nova do Claude Code:\n\n{texto}\n\n"
          "O site atual continua no ar até o Claude publicar o novo.")


def recriar_site(db):
    sincronizar(db)
    lista = db.execute("SELECT * FROM empresas WHERE slug IS NOT NULL AND slug != '' "
                       "AND situacao NOT IN ('encerrada', 'nao_contatar') "
                       "ORDER BY atualizada DESC").fetchall()
    if not lista:
        print("\nNenhum site criado ainda. Use a opção 3.")
        return
    i = escolher("Recriar qual site?", [f"{e['nome'][:40]:<40} /{e['slug']}/" for e in lista])
    if i is not None:
        pedir_recriacao(lista[i])


def colar(db):
    input("Copie a lista inteira (Cmd+C), volte aqui e aperte Enter.")
    p.importar(db, subprocess.run(["pbpaste"], capture_output=True, text=True).stdout)


def criar_teste(db):
    """Empresa fictícia com o seu número, para ensaiar do começo ao fim."""
    numero = siteConfig_whatsapp()
    agora = p.agora()
    with db:
        db.execute("DELETE FROM empresas WHERE place_id = 'TESTE'")
        db.execute(
            "INSERT INTO empresas (place_id, nome, nome_original, categoria, telefone, tipo_telefone, "
            "whatsapp, cidade, uf, avaliacoes, horarios, site, situacao, bruto, criada, atualizada) "
            "VALUES ('TESTE', 'Dra. Teste Silva', 'Dra. Teste Silva', 'Dentista', ?, 'celular', ?, "
            "'Campinas', 'SP', 0, '{}', 'sem', 'selecionada', '{}', ?, ?)",
            (numero, numero, agora, agora))
    print("Pronto: 'Dra. Teste Silva' está no topo da fila, com o seu número.\n"
          "Rode: vender  →  opção 1.")


def siteConfig_whatsapp():
    config = (EMPRESAS_ISCA.parent / "site-config.ts").read_text(encoding="utf-8")
    achado = re.search(r"vendasWhatsapp: '55(\d+)'", config)
    if not achado:
        raise p.Erro("Preencha vendasWhatsapp no site-config.ts.")
    return achado.group(1)


def limpar_teste(db):
    e = db.execute("SELECT * FROM empresas WHERE place_id = 'TESTE'").fetchone()
    if not e:
        print("Não há teste para limpar.")
        return
    if e["slug"]:
        print(f"Para tirar o site de teste do ar: node isca.mjs remover {e['slug']} --sim")
    with db:
        db.execute("DELETE FROM empresas WHERE id = ?", (e["id"],))
    print("Empresa de teste apagada.")


def main():
    db = p.abrir()
    comandos = {"teste": criar_teste, "limpar": limpar_teste}
    if sys.argv[1:] and sys.argv[1] in comandos:
        comandos[sys.argv[1]](db)
        p.sincronizar_painel(db)
        return
    opcoes = [("▶ COMEÇAR (me leve ao próximo passo)", comecar),
              ("Ligar: escolher da lista", ligar),
              ("Preparar site: escolher da fila", criar_site),
              ("Colar lista nova na fila", colar),
              ("Ver minha rotina do dia", roteiro),
              ("Recriar um site já criado", recriar_site)]
    try:
        while True:
            p.sincronizar_painel(db)
            i = escolher("==== O que você quer fazer? ====", [o[0] for o in opcoes])
            if i is None:
                return
            # o painel pode ter mudado enquanto o menu estava parado
            p.sincronizar_painel(db)
            try:
                opcoes[i][1](db)
            except p.Erro as erro:
                print(erro)
    except (KeyboardInterrupt, EOFError):
        print()


if __name__ == "__main__":
    main()
