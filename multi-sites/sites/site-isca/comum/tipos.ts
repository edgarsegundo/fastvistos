// Formato de empresas/<slug>/dados.json. Bloco opcional ausente = bloco desligado.
export type Intervalo = [string, string]; // ["18:00", "23:30"]
export type Dia = 'dom' | 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab';

export interface Foto { arquivo: string; alt: string }

export interface Dados {
  template: string;
  paralaxe?: boolean; // ausente = ligado
  cores: {
    marca: string;
    marcaEscura: string;
    destaque: string;
    textoDestaque: string;
    titulo: string;
    areia?: string; // só mostruario: fundo das faixas alternadas
  };
  negocio: {
    nome: string;
    categoria: string;
    tipoSchema?: string; // Restaurant, HairSalon, AutoRepair... (padrão: LocalBusiness)
    cidade: string;
    uf: string;
    telefone: string; // só dígitos, com DDD
    logradouro?: string;
    bairro?: string;
    cep?: string;
    coordenadas?: { lat: number; lng: number };
    mapsUrl?: string;
    logo?: string;
    email?: string;
    cnpj?: string;
    razaoSocial?: string;
    whatsapp?: boolean; // o número fixo atende no WhatsApp
    horarios?: Partial<Record<Dia, Intervalo[]>>;
    avaliacao?: { nota: number; total: number };
  };
  seo: { titulo: string; descricao: string };
  hero: {
    chamada: string;
    titulo: string;
    subtitulo: string;
    botao: string;
    imagem: string;
    imagemAlt: string;
    botaoSecundario?: string;
  };
  fotos?: Foto[]; // só dentista4: abertura, faixa larga e fecho
  // blocos do mostruario
  painel?: {
    nome: string;
    legenda?: string;
    grupos: { titulo: string; itens: string[] }[];
    abas?: string[];
    imagens?: Foto[];
  };
  marcas?: { titulo: string; nomes: string[] };
  pesquisa?: { titulo: string; texto: string; busca: string; imagens: Foto[] };
  relato?: { texto: string; autor: string; detalhe: string };
  leque?: { titulo: string; texto: string; botao: string; imagens: Foto[] };
  problema?: { titulo: string; itens: { titulo: string; texto: string }[] };
  servicos: {
    titulo: string;
    // dentista usa "icone"; os outros templates usam rotulo, topicos e imagem
    itens: {
      titulo: string;
      texto: string;
      rotulo?: string;
      topicos?: string[];
      imagem?: string;
      imagemAlt?: string;
      icone?: string;
    }[];
    subtitulo?: string;
    menu?: string;
  };
  comoFunciona?: {
    titulo: string;
    menu?: string;
    passos: { titulo: string; texto: string; rotulo?: string }[];
  };
  profissional?: { nome?: string; cro?: string; foto?: string }; // só dentista
  sobre?: {
    titulo: string;
    subtitulo?: string;
    paragrafos: string[];
    atributos?: string[];
    imagem?: string;
    imagemAlt?: string;
    imagem2?: Foto;
    menu?: string;
    botao?: string;
    nota?: string;
    pedido?: string;
    legenda?: string;
  };
  faq?: { pergunta: string; resposta: string }[];
  cta: { titulo: string; texto: string; botao: string; imagem?: string; imagemAlt?: string };
  blog?: { titulo: string; descricao: string };
}
