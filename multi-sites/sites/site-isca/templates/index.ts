// Template novo: crie templates/<nome>/paginas/ com as mesmas 4 páginas e registre aqui.
import FvHome from './fastvistos/paginas/Home.astro';
import FvBlog from './fastvistos/paginas/Blog.astro';
import FvArtigo from './fastvistos/paginas/Artigo.astro';
import FvPrivacidade from './fastvistos/paginas/Privacidade.astro';
import EaHome from './ea/paginas/Home.astro';
import EaBlog from './ea/paginas/Blog.astro';
import EaArtigo from './ea/paginas/Artigo.astro';
import EaPrivacidade from './ea/paginas/Privacidade.astro';
import DeHome from './dentista/paginas/Home.astro';
import DeBlog from './dentista/paginas/Blog.astro';
import DeArtigo from './dentista/paginas/Artigo.astro';
import DePrivacidade from './dentista/paginas/Privacidade.astro';

const REGISTRO = {
  fastvistos: { Home: FvHome, Blog: FvBlog, Artigo: FvArtigo, Privacidade: FvPrivacidade },
    ea: { Home: EaHome, Blog: EaBlog, Artigo: EaArtigo, Privacidade: EaPrivacidade },
  dentista: { Home: DeHome, Blog: DeBlog, Artigo: DeArtigo, Privacidade: DePrivacidade },
};

export function templates(nome: string) {
  const template = REGISTRO[nome as keyof typeof REGISTRO];
  if (!template) throw new Error(`Template desconhecido: ${nome}`);
  return template;
}
