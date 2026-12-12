// SITE_ID único que abriga todos os sites-isca: site.ea.tv.br/<empresa>/
// Os dados de cada empresa ficam em empresas/<slug>/dados.json (fora do Git).
export const siteConfig = {
  // seu WhatsApp (55 + DDD + número) para o botão "Quero esse site"; vazio = botão escondido
  vendasWhatsapp: '5519991113176',
  // página de planos e Pix (Django, app "assinaturas"); vazio = convite escondido
  assinaturaUrl: '/assinar/',
  site: {
    id: 'site-isca',
    siteName: 'Prévias EA',
    domain: 'site.ea.tv.br',
    canonical: 'https://site.ea.tv.br/',
  },
};
