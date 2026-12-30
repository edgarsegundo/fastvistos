import type { Dados, Dia } from './tipos';

export const DIAS: [Dia, string, string][] = [
  ['seg', 'Segunda', 'Monday'],
  ['ter', 'Terça', 'Tuesday'],
  ['qua', 'Quarta', 'Wednesday'],
  ['qui', 'Quinta', 'Thursday'],
  ['sex', 'Sexta', 'Friday'],
  ['sab', 'Sábado', 'Saturday'],
  ['dom', 'Domingo', 'Sunday'],
];

// Aceita o número com ou sem +55 e formatação. Só tira o 55 quando sobram dígitos (DDD 55 existe).
export function telefone(dados: Dados) {
  const digitos = String(dados.negocio.telefone).replace(/\D/g, '');
  const n = digitos.length > 11 && digitos.startsWith('55') ? digitos.slice(2) : digitos;
  if (n.length !== 10 && n.length !== 11) {
    throw new Error(
      `Telefone inválido em ${dados.negocio.nome}: "${dados.negocio.telefone}" (use DDD + número)`
    );
  }
  return n;
}

const FUSOS: Record<string, string> = {
  AC: 'America/Rio_Branco',
  AM: 'America/Manaus',
  MS: 'America/Campo_Grande',
  MT: 'America/Cuiaba',
  RO: 'America/Porto_Velho',
  RR: 'America/Boa_Vista',
};

export function fuso(uf: string) {
  return FUSOS[uf.toUpperCase()] ?? 'America/Sao_Paulo';
}

// WhatsApp só em celular (11 dígitos, 9 depois do DDD). Fixo vira ligação.
export function contato(dados: Dados) {
  const n = telefone(dados);
  const movel = n.length === 11 && n[2] === '9';
  const celular = movel || dados.negocio.whatsapp === true;
  const formatado = movel
    ? `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`
    : `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  const mensagem = encodeURIComponent(
    dados.template.startsWith('dentista')
      ? 'Olá! Vim pelo site e gostaria de agendar uma consulta.'
      : `Olá! Vi o site da ${dados.negocio.nome} e quero mais informações.`
  );
  return {
    celular,
    formatado,
    tel: `tel:+55${n}`,
    link: celular ? `https://wa.me/55${n}?text=${mensagem}` : `tel:+55${n}`,
    // WhatsApp abre em outra aba para o visitante não perder o site; ligação (tel:) fica na mesma.
    externo: celular ? { target: '_blank', rel: 'noopener noreferrer' } : {},
  };
}

export function endereco(dados: Dados) {
  const { logradouro, bairro, cidade, uf, cep } = dados.negocio;
  return [logradouro, bairro, `${cidade} - ${uf}`, cep].filter(Boolean).join(', ');
}

// Nunca buscar pelo nome: se o Google não achar a empresa, o mapa lista os concorrentes dela.
export function mapaEmbed(dados: Dados) {
  const { coordenadas } = dados.negocio;
  const consulta = coordenadas ? `${coordenadas.lat},${coordenadas.lng}` : endereco(dados);
  return `https://www.google.com/maps?q=${encodeURIComponent(consulta)}&output=embed`;
}

// Sem aggregateRating de propósito: a nota é do Google, não coletada no site.
export function jsonLd(dados: Dados, url: string, imagem: string) {
  const n = dados.negocio;
  const negocio = {
    '@context': 'https://schema.org',
    '@type': n.tipoSchema || 'LocalBusiness',
    name: n.nome,
    url,
    image: imagem,
    telephone: `+55${telefone(dados)}`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: n.logradouro,
      addressLocality: n.cidade,
      addressRegion: n.uf,
      postalCode: n.cep,
      addressCountry: 'BR',
    },
    geo: n.coordenadas && {
      '@type': 'GeoCoordinates',
      latitude: n.coordenadas.lat,
      longitude: n.coordenadas.lng,
    },
    openingHoursSpecification: n.horarios
      ? DIAS.flatMap(([dia, , diaSchema]) =>
          (n.horarios?.[dia] ?? []).map(([opens, closes]) => ({
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: diaSchema,
            opens,
            closes,
          }))
        )
      : undefined,
  };
  const faq = dados.faq?.length && {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: dados.faq.map((f) => ({
      '@type': 'Question',
      name: f.pergunta,
      acceptedAnswer: { '@type': 'Answer', text: f.resposta },
    })),
  };
  return [negocio, faq].filter(Boolean);
}
