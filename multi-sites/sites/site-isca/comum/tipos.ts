// Formato de empresas/<slug>/dados.json. Bloco opcional ausente = bloco desligado.
export type Intervalo = [string, string]; // ["18:00", "23:30"]
export type Dia = 'dom' | 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab';

export interface Dados {
  template: string;
  cores: {
    marca: string;
    marcaEscura: string;
    destaque: string;
    textoDestaque: string;
    titulo: string;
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
  };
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
      icone?: string;
    }[];
  };
  comoFunciona?: { titulo: string; passos: { titulo: string; texto: string }[] };
  profissional?: { nome?: string; cro?: string; foto?: string }; // só dentista
  sobre?: {
    titulo: string;
    subtitulo?: string;
    paragrafos: string[];
    atributos?: string[];
    imagem?: string;
  };
  faq?: { pergunta: string; resposta: string }[];
  cta: { titulo: string; texto: string; botao: string };
  blog?: { titulo: string; descricao: string };
}
