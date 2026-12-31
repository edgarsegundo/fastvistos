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
import D2Home from './dentista2/paginas/Home.astro';
import D2Blog from './dentista2/paginas/Blog.astro';
import D2Artigo from './dentista2/paginas/Artigo.astro';
import D2Privacidade from './dentista2/paginas/Privacidade.astro';
import D3Home from './dentista3/paginas/Home.astro';
import D3Blog from './dentista3/paginas/Blog.astro';
import D3Artigo from './dentista3/paginas/Artigo.astro';
import D3Privacidade from './dentista3/paginas/Privacidade.astro';
import D4Home from './dentista4/paginas/Home.astro';
import D4Blog from './dentista4/paginas/Blog.astro';
import D4Artigo from './dentista4/paginas/Artigo.astro';
import D4Privacidade from './dentista4/paginas/Privacidade.astro';
import D5Home from './dentista5/paginas/Home.astro';
import D5Blog from './dentista5/paginas/Blog.astro';
import D5Artigo from './dentista5/paginas/Artigo.astro';
import D5Privacidade from './dentista5/paginas/Privacidade.astro';
import D6Home from './dentista6/paginas/Home.astro';
import D6Blog from './dentista6/paginas/Blog.astro';
import D6Artigo from './dentista6/paginas/Artigo.astro';
import D6Privacidade from './dentista6/paginas/Privacidade.astro';
import MoHome from './mostruario/paginas/Home.astro';
import MoBlog from './mostruario/paginas/Blog.astro';
import MoArtigo from './mostruario/paginas/Artigo.astro';
import MoPrivacidade from './mostruario/paginas/Privacidade.astro';

const REGISTRO = {
  mostruario: { Home: MoHome, Blog: MoBlog, Artigo: MoArtigo, Privacidade: MoPrivacidade },
  fastvistos: { Home: FvHome, Blog: FvBlog, Artigo: FvArtigo, Privacidade: FvPrivacidade },
    ea: { Home: EaHome, Blog: EaBlog, Artigo: EaArtigo, Privacidade: EaPrivacidade },
  dentista: { Home: DeHome, Blog: DeBlog, Artigo: DeArtigo, Privacidade: DePrivacidade },
  dentista2: { Home: D2Home, Blog: D2Blog, Artigo: D2Artigo, Privacidade: D2Privacidade },
  dentista4: { Home: D4Home, Blog: D4Blog, Artigo: D4Artigo, Privacidade: D4Privacidade },
  dentista6: { Home: D6Home, Blog: D6Blog, Artigo: D6Artigo, Privacidade: D6Privacidade },
  dentista5: { Home: D5Home, Blog: D5Blog, Artigo: D5Artigo, Privacidade: D5Privacidade },
  dentista3: { Home: D3Home, Blog: D3Blog, Artigo: D3Artigo, Privacidade: D3Privacidade },
};

export function templates(nome: string) {
  const template = REGISTRO[nome as keyof typeof REGISTRO];
  if (!template) throw new Error(`Template desconhecido: ${nome}`);
  return template;
}
