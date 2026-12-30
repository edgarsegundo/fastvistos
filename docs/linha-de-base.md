# Linha de base: o que é e como usar

## Em uma frase

É uma **"foto" de cada modelo**, para a revisão saber separar o que é problema **do modelo** do que é
problema **daquela empresa**.

## O problema que ela resolve

Quando você revisa o site de uma empresa, as ferramentas apontam dezenas de "problemas". Muitos não têm
nada a ver com a empresa: eles já vêm no modelo, e aparecem em **todo** site feito com ele.

Sem a linha de base, você lê os mesmos itens a cada empresa nova.

Com ela, a revisão sabe o que o modelo já tem e põe isso no fim da lista.

**Exemplo real (Dra. Vitória, modelo `dentista3`):** 15 itens novos.

| Quantos | O que são | O que você faz |
|---|---|---|
| 4 | só do site dela | **olhe estes primeiro** |
| 11 | o modelo também tem | pode deixar para quando for melhorar o modelo |

Nada é escondido. Os 11 continuam na tela, só que depois e com um aviso.

## O que fica guardado

Uma pasta por modelo, em `multi-sites/sites/site-isca/templates/<modelo>/linha-de-base/`:

- a lista dos problemas que o modelo já tem;
- o que você recusou nele ("não é defeito", "prefiro como está");
- quais seções ele tem e a altura de cada uma;
- um print no computador e outro no celular.

Ela é feita só com a empresa de demonstração, sem dado de cliente.

## Como você usa

**No dia a dia, você não faz nada.** A revisão de uma empresa usa a linha de base sozinha.

1. No painel, **Iscas → Abrir revisão** (ou, no terminal, `cd fabrica && ./fabricar.sh revisar isca:<slug>`).
2. Na tela, comece pelos itens **do topo, sem aviso**: são só desta empresa.
3. Os com o aviso **"Também aparece no modelo…"** vêm do modelo.
4. No alto, à direita, leia as linhas **"Comparado ao modelo… saíram / encurtaram / entraram"**. Seção que saiu
   é normal quando a empresa não tem aquele dado. Só olhe se ficou um buraco ou duas cores iguais grudadas.
5. O botão **Modelo** mostra o print do modelo por cima, para comparar. Clique de novo para fechar.

## Quando um item é "do modelo"

Você tem três escolhas:

| Escolha | Quando | O que acontece |
|---|---|---|
| **Recusar** | não é defeito, ou você gosta assim | não volta como novo nas próximas revisões |
| **Aceitar** | é defeito de verdade | peça ao Claude para corrigir **no modelo** e refazer a linha de base |
| Não mexer | ainda não sabe | continua no fim da lista |

Corrigir no modelo vale para as próximas empresas. Site já publicado só muda quando for publicado de novo.

## Quando refazer a linha de base

Só quando **o modelo mudar** (ou as partes comuns a todos, ou as regras de conferência):

```bash
node fabrica/revisao/linha-de-base.mjs dentista2
```

Sem nome, refaz todos (conte uns dois minutos por modelo):

```bash
node fabrica/revisao/linha-de-base.mjs
```

A `/novo-site` faz isso quando cria um modelo novo. Se um modelo estiver sem linha de base, a revisão avisa
e mostra o comando.

Depois de refazer, os arquivos da pasta `linha-de-base/` mudam e entram no próximo commit.

## Limites

- "Também aparece no modelo" quer dizer **parecido**: o mesmo tipo de problema no mesmo tipo de elemento.
  Numa dúvida, olhe o item.
- A comparação de seções pode apontar a seção errada se a empresa mudar muito a estrutura da página.
- Se a linha de base estiver velha, a revisão continua funcionando, só separa pior.
