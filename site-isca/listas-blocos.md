# Sem Site: listas de blocos

Projeto: descobrir empresas que não têm site, criar o site automaticamente com IA e oferecer 7 dias grátis.

Após os 7 dias, a empresa pode continuar hospedando no nosso domínio por uma mensalidade (valor a definir, ex.: R$ 29,90/mês).

## Lista 1: grátis, sem contato com a empresa

Fontes: Google Maps (Places API), dados públicos e imagens genéricas. A IA gera apenas texto a partir de campos e modelos.

| Bloco | Fonte | Observação |
| --- | --- | --- |
| Hero | Nome, categoria, cidade, telefone | CTA para WhatsApp ou ligação |
| Serviços (no lugar de Features) | Categoria do Maps + atributos (entrega, aceita cartão, estacionamento) | Benefícios genéricos por categoria |
| Sobre | Categoria, cidade, descrição do Maps | Só fatos verificáveis. Sem "anos de experiência" inventado |
| Horário e endereço (NAP) | Maps | Com `LocalBusiness` no JSON-LD |
| Mapa e área de atendimento | Coordenadas e cidade do endereço | Só a cidade-sede. Lista de bairros fica na lista 2 |
| Avaliação média | Nota e número de avaliações do Maps | Texto com atribuição do Google. Não usar em `aggregateRating` |
| FAQ | Perguntas-modelo por categoria | Respostas só com dados reais (horário, pagamento, entrega) |
| Como funciona | Modelo por categoria | Ex.: pedido → preparo → entrega |
| Problema/dor | Modelo por categoria | Curto e específico, para não soar genérico |
| WhatsApp flutuante | Telefone do Maps | Só celular (11 dígitos com 9). Fixo não tem WhatsApp |
| Aberto agora | Horário do Maps | Substitui o Fakebar. Real e atualizado sozinho |
| Formulário de contato | Nenhum | Leads chegam para nós |
| CTA final | Nome e telefone | "Solicite um orçamento" |
| Rodapé | Dados do Maps | Nome, endereço, telefone e link legal |

## Lista 2: após a empresa aceitar e pagar a mensalidade

Só a empresa tem essas informações, ou elas exigem autorização ou produção.

*   Vídeo: gravação própria ou apresentação do negócio.
*   Fotos reais do negócio: equipe, produtos, ambiente (capa e galeria).
*   Depoimentos: citações de clientes, com autorização. Não reaproveitar textos de avaliações do Google.
*   Cases e antes/depois: resultados concretos.
*   Equipe: nomes, cargos e fotos.
*   Números e estatísticas: anos de experiência, clientes atendidos (só se confirmado pela empresa).
*   Garantia: prazo e política reais.
*   Preço e planos: valores reais, com "a partir de".
*   Serviços detalhados: cards com descrição própria e link para cada serviço.
*   Selos, certificações e parceiros: registros de órgãos e logos de clientes.
*   Lista de bairros ou cidades atendidas: cobertura completa.
*   Agendamento e orçamento integrados: calendário ou formulário que chegue na agenda ou no WhatsApp da empresa.
*   Blog e artigos: exige conteúdo contínuo.
*   Domínio próprio e e-mail profissional.

## Itens removidos da lista original

*   Countdown: removido. Sem oferta real, é pressão falsa.
*   Fakebar: trocado por "Aberto agora" (lista 1). Notificações de compra inventadas não entram.
*   Preço/Planos: na lista 1 vira "Solicite orçamento"; a tabela real fica na lista 2.

## Cuidados

1.  Termos do Google Maps Platform: usar a API oficial (Places). Scraping viola os termos. Conferir limite de armazenamento e exigências de atribuição antes de gerar em escala.
2.  Schema de avaliações: não colocar a nota do Maps em `aggregateRating` no JSON-LD. As diretrizes do Google costumam exigir avaliações coletadas no próprio site. Confirmar.
3.  Fotos do Maps: têm direitos do dono e termos próprios. Na lista 1, usar imagens de banco (Pexels) combinadas com a categoria.
4.  IA não deve afirmar fatos que não estejam nos dados (prazos, certificações, anos). Preferir templates com campos a texto livre.
5.  LGPD: telefone e endereço comercial são públicos. Não publicar nome de pessoa física (ex.: dono) sem base legal.