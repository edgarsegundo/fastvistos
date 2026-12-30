import express from 'express';
import { apiKeyAuth } from './auth.js';
import rateLimit from 'express-rate-limit';

const router = express.Router();

export default (BlogService) => {
  // Endpoint protegido para teste
  router.get('/test-hello', apiKeyAuth, async (req, res) => {
    res.json({ message: "Hello, world!" });
  });

  // Endpoint para criar um novo artigo de blog
  router.post('/blog-article', apiKeyAuth, async (req, res) => {
    try {
      const {
        business_id,
        blog_topic_slug,
        title,
        seo_description,
        show_in_hero,
        content_md,
        faq_json,
        type = 'internal',
        slug,
        published,
        image
      } = req.body;
      if (!business_id || !blog_topic_slug || !title) {
        return res.status(400).json({ error: 'business_id, blog_topic_slug e title são obrigatórios.' });
      }
      let blog_topic_id;
      try {
        const topic = await BlogService.getBlogTopicBySlug(blog_topic_slug, business_id);
        if (!topic || !topic.id) {
          return res.status(404).json({ error: 'Blog topic não encontrado para o slug informado.' });
        }
        blog_topic_id = topic.id;
      } catch (err) {
        return res.status(500).json({ error: 'Erro ao buscar blog topic.', details: err.message });
      }
      const TYPE_CHOICES = ['internal', 'public', 'restricted'];
      if (type && !TYPE_CHOICES.includes(type)) {
        return res.status(400).json({ error: `type deve ser um dos: ${TYPE_CHOICES.join(', ')}` });
      }
      const articleData = {
        business_id,
        blog_topic_id,
        title,
        seo_description,
        show_in_hero: !!show_in_hero,
        content_md,
        faq_json: faq_json || [],
        type,
        slug,
        published: published ? new Date(published) : null,
        image
      };
      let created;
      try {
        created = await BlogService.createBlogArticle(articleData);
      } catch (err) {
        return res.status(500).json({ error: 'Erro ao criar artigo.', details: err.message });
      }
      res.status(201).json({ success: true, article: created });
    } catch (error) {
      res.status(500).json({ error: 'Erro interno do servidor.' });
    }
  });

  // POST /publish-article
  router.post('/publish-article', async (req, res) => {
    try {
      const {
        url1,
        url2,
        topic_id,
        business_id,
        business_name,
        image_url,
        image_alt
      } = req.body;
      if (!url1 || !url2) {
        return res.status(400).json({success: false, error: 'Both url1 and url2 are required.' });
      }
      if (!topic_id) {
        return res.status(400).json({success: false, error: 'topic_id is required.' });
      }
      if (!business_id) {
        return res.status(400).json({success: false, error: 'business_id is required.' });
      }
      if (!business_name) {
        return res.status(400).json({success: false, error: 'business_name is required.' });
      }
      if (!image_url) {
        return res.status(400).json({success: false, error: 'image_url is required.' });
      }
      if (!image_alt) {
        return res.status(400).json({success: false, error: 'image_alt is required.' });
      }
      let artigo1 = null;
      let artigo2 = null;
      const timestamp = new Date().getTime();
      let newArticle =  {
        title: `Artigo Auto Gerado ${timestamp}`,
        seoMetaDescription: "Descrição otimizada para SEO",
        markdownText: "Texto completo do artigo em Markdown"
      };
      if (process.env.DEBUG === 'false') {
        try {
          artigo1 = await extractReadableText(url1);
        } catch (err) {
          return res.status(500).json({ success: false, error: 'Failed to extract article 1 from url1.' });
        }
        try {
          artigo2 = await extractReadableText(url2);
        } catch (err) {
          return res.status(500).json({ success: false, error: 'Failed to extract article 2 from url2.' });
        }
        try {
          newArticle =  await reescreverArtigo(openai, artigo1, artigo2);
        } catch (err) {
          return res.status(500).json({ success: false, error: 'Failed to rewrite articles.' });
        }
      }
      const fastVistosPromo = `\n👉 **Fast Vistos** – Assessoria Especializada para Vistos e Passaportes\n\nSabemos que sua rotina é corrida. Se você não tem tempo para **trâmites com vistos de turismo**, nós cuidamos de tudo para você. Nossa equipe garante que cada etapa seja feita com **eficiência, segurança e atenção aos detalhes]**, para que você possa focar no que realmente importa.\n\n💬 **Entre em contato e descubra como podemos ajudar você:**  \n**Telefone/WhatsApp:** ☎ (19) 2042-2785  \n**Site:** https://fastvistos.com.br  \n**E-mail:** contato@fastvistos.com.br\n\n[![Fast Vistos - Assessoria de Vistos](https://fastvistos.com.br/assets/images/blog/fastvistos__fastvistos-assessoria-de-vistos-com-sede-em-campinas.webp)](https://fastvistos.com.br/)  \n**Entre em contato pelo nosso <a href=\"https://wa.me/551920422785\" target=\"_blank\">WhatsApp ↗</a> sem compromisso!**\n        `;
      const content_md = `${newArticle.markdownText}\n\n${fastVistosPromo}`;
      let id = uuidv4();
      id = id.replace(/-/g, '');
      const title = newArticle.title;
      const type = 'public';
      const slug = slugify(title, {
        lower: true,
        strict: true,
        locale: 'pt'
      });
      const published = new Date();
      const image = image_url;
      const blog_topic_id = typeof topic_id === 'string' ? topic_id.replace(/-/g, '') : topic_id;
      const businessIdNoDash = typeof business_id === 'string' ? business_id.replace(/-/g, '') : business_id;
      const seo_description = newArticle.seoMetaDescription;
      const seo_image_caption = newArticle.title;
      const seo_image_height = 600;
      const seo_image_width = 800;
      if (process.env.DEBUG === 'false') {
        try {
          await BlogService.createBlogArticle({
            id,
            title,
            content_md,
            type,
            slug,
            published,
            image,
            business_id: businessIdNoDash,
            blog_topic_id,
            seo_description,
            seo_image_caption,
            seo_image_height,
            seo_image_width,
          });
        } catch (err) {
          return res.status(500).json({ success: false, error: 'Failed to create article.' });
        }
      }
      const charCount = content_md ? content_md.length : 0;
      const blogUrl = `https://fastvistos.com.br/blog/${slug}/?debug=true`;
      try {
        if (process.env.DEBUG === 'false') {
          await publishSiteFromVps(business_name);
        }
      } catch (err) {
        return res.status(500).json({ success: false, error: 'Failed to execute publish-from-vps.sh' });
      }
      res.json({
        success: true,
        charCount,
        blogUrl,
        title: newArticle.title
      });
    } catch (error) {
      res.status(500).json({ success: false, error: 'Internal server error.' });
    }
  });

  // POST endpoint to receive email data from Postfix/Go pipeline
  router.post('/postfix/receive-email', async (req, res) => {
    try {
      const { from, subject, body, nome, valor, data } = req.body;
      if (!from || !subject || !body) {
        return res.status(400).json({ error: 'Missing required fields: from, subject, body.' });
      }
      res.status(200).json({ 
        success: true, 
        message: 'Email received and processed successfully.' 
      });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  // Rate limiting for /next-articles
  const nextArticlesLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    message: { error: "Too many requests, please try again later." }
  });

  // GET endpoint to fetch next articles for carousel
  router.get('/next-articles', nextArticlesLimiter, async (req, res) => {
    try {
      const { business_id, blog_topic_id, offset, limit } = req.query;
      if (
        typeof business_id !== 'string' ||
        typeof blog_topic_id !== 'string' ||
        isNaN(Number(offset)) ||
        isNaN(Number(limit)) ||
        Number(limit) > 20 || Number(limit) < 1 ||
        Number(offset) < 0
      ) {
        return res.status(400).json({ error: 'Invalid query parameters.' });
      }
      if (Number(limit) > 10) {
        // Optionally log suspicious requests
      }
      const DEBUG_NEXT_ARTICLES = process.env.DEBUG_NEXT_ARTICLES === 'true';
      if (DEBUG_NEXT_ARTICLES) {
        const articles = Array.from({ length: Number(limit) }, (_, i) => {
          const idx = Number(offset) + i + 1;
          return {
            id: `mock-${blog_topic_id}-${idx}`,
            slug: `article-${blog_topic_id}-${idx}`,
            title: `Artigo ${idx} do Tópico ${blog_topic_id}`,
            image: '',
            published: new Date().toISOString(),
            seo_description: `SEO description for artigo ${idx}`,
          };
        });
        return res.json({ articles });
      }
      const articles = await BlogService.getArticlesByTopicIdWithOffset(business_id, blog_topic_id, Number(offset), Number(limit));
      return res.json({ articles });
    } catch (error) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  // POST /article-image
  router.post('/article-image', async (req, res) => {
    const { businessId, slug, image, seo_image_url, seo_image_caption, seo_image_width, seo_image_height } = req.body;
    if (!businessId || !slug) {
      return res.status(400).json({ error: 'businessId e slug são obrigatórios' });
    }
    try {
      const result = await BlogService.updateArticleImage(businessId, slug, {
        image,
        seo_image_url,
        seo_image_caption: seo_image_caption || null,
        seo_image_width:  seo_image_width  ? Number(seo_image_width)  : undefined,
        seo_image_height: seo_image_height ? Number(seo_image_height) : undefined,
      });
      res.json({ ok: true, count: result.count });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // POST /execute-publish-script
  //
  // Runs publish-from-vps-v2.sh, which already tees its own full output to
  // ~/deploy_logs/deploy_<site_id>_<timestamp>.log. We deliberately do NOT
  // capture stdout here (spawn + stdio 'ignore' instead of exec()): exec()'s
  // default 1MB combined stdout+stderr buffer was silently SIGTERM-ing the
  // script mid-deploy for sites with enough images/build output to cross that
  // limit (observed on fastvistos, ~1.05MB of rsync progress output) — the
  // process died with zero error output, since Node kills it before the
  // script can log anything about it. Only stderr is kept (capped) for
  // diagnostics; success/failure is judged by the exit code alone.
  const emExecucao = new Set(); // publicações em andamento, uma por site: duas juntas disputariam o mesmo dist/ e sitemap

  router.post('/execute-publish-script', async (req, res) => {
    const { site_id } = req.body;
    if (!site_id) {
      return res.status(400).json({ success: false, error: 'site_id é obrigatório.' });
    }
    if (typeof site_id !== 'string' || !/^[a-z0-9_-]+$/i.test(site_id)) {
      return res.status(400).json({ success: false, error: 'site_id inválido.' });
    }
    const scriptPath = '/home/edgar/Repos/fastvistos/publish-from-vps-v2.sh';
    if (emExecucao.has(site_id)) {
      return res.status(409).json({ success: false, error: `já há uma publicação em andamento para ${site_id}` });
    }
    emExecucao.add(site_id);
    try {
      const { spawn } = await import('child_process');
      const { code, stderr } = await new Promise((resolve, reject) => {
        const child = spawn(scriptPath, [site_id], {
          cwd: '/home/edgar/Repos/fastvistos',
          env: process.env,
          stdio: ['ignore', 'ignore', 'pipe'],
        });
        let stderrTail = '';
        child.stderr.on('data', (chunk) => {
          stderrTail = (stderrTail + chunk.toString()).slice(-200_000);
        });
        child.on('error', reject);
        child.on('close', (code) => resolve({ code, stderr: stderrTail }));
      });

      if (code !== 0) {
        console.error(`[execute-publish-script] site_id=${site_id} exited with code ${code}\n${stderr}`);
        return res.status(500).json({
          success: false,
          error: `publish script exited with code ${code}`,
          stderr: stderr.slice(-4000),
        });
      }

      res.status(200).json({ success: true });
    } catch (error) {
      console.error(`[execute-publish-script] site_id=${site_id} failed to start:`, error);
      res.status(500).json({ success: false, error: error.message });
    } finally {
      emExecucao.delete(site_id);
    }
  });

  // --- Publicação incremental (sem rebuild): renderiza só o artigo e as páginas afetadas. Ver docs/render-sob-demanda.md.
  // Roda scripts/publicar-artigo.mjs / publicar-vencidos.mjs; a última linha do stdout é um JSON com o resultado.
  const REPO_DIR = process.env.FASTVISTOS_DIR || '/home/edgar/Repos/fastvistos';
  const SITE_RE = /^[a-z0-9_-]+$/i;
  const SLUG_RE = /^[\p{L}\p{N}][\p{L}\p{N}-]*$/u; // há slugs com acento no banco
  async function rodarScript(res, rotulo, site_id, args) {
    if (emExecucao.has(site_id)) {
      return res.status(409).json({ success: false, error: `já há uma publicação em andamento para ${site_id}` });
    }
    emExecucao.add(site_id);
    try {
      const { spawn } = await import('child_process');
      const { code, stdout, stderr } = await new Promise((resolve, reject) => {
        const child = spawn('node', args, { cwd: REPO_DIR, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        let err = '';
        child.stdout.on('data', (c) => { out = (out + c.toString()).slice(-50_000); });
        child.stderr.on('data', (c) => { err = (err + c.toString()).slice(-50_000); });
        const timer = setTimeout(() => child.kill('SIGKILL'), 10 * 60 * 1000);
        child.on('error', reject);
        child.on('close', (c) => { clearTimeout(timer); resolve({ code: c, stdout: out, stderr: err }); });
      });
      if (code !== 0) {
        console.error(`[${rotulo}] site_id=${site_id} saiu com código ${code}\n${stderr}`);
        return res.status(500).json({ success: false, error: `script saiu com código ${code}`, stderr: stderr.slice(-4000) });
      }
      let resultado = null;
      try { resultado = JSON.parse(stdout.trim().split('\n').pop()); } catch { /* saída sem JSON */ }
      res.status(200).json({ success: true, resultado });
    } catch (error) {
      console.error(`[${rotulo}] site_id=${site_id} falhou:`, error);
      res.status(500).json({ success: false, error: error.message });
    } finally {
      emExecucao.delete(site_id);
    }
  }

  // Publica, atualiza ou despublica UM artigo (o script decide pelo estado no banco).
  router.post('/render-article', apiKeyAuth, async (req, res) => {
    const { site_id, slug } = req.body || {};
    if (!SITE_RE.test(site_id || '') || !SLUG_RE.test(slug || '')) {
      return res.status(400).json({ success: false, error: 'site_id e slug são obrigatórios (formato inválido).' });
    }
    await rodarScript(res, 'render-article', site_id, ['scripts/publicar-artigo.mjs', site_id, slug]);
  });

  // Publica os agendados que já venceram e ainda não têm página.
  router.post('/render-due', apiKeyAuth, async (req, res) => {
    const { site_id } = req.body || {};
    if (!SITE_RE.test(site_id || '')) {
      return res.status(400).json({ success: false, error: 'site_id é obrigatório (formato inválido).' });
    }
    await rodarScript(res, 'render-due', site_id, ['scripts/publicar-vencidos.mjs', site_id]);
  });

  // --- Só leitura, para o painel (mesmo que as opções "pm2" e "último log" do help.sh) ---
  router.get('/ops/pm2', apiKeyAuth, async (req, res) => {
    try {
      const { execFile } = await import('child_process');
      const saida = await new Promise((resolve, reject) => {
        execFile('pm2', ['jlist'], { timeout: 20_000, maxBuffer: 20 * 1024 * 1024 }, (erro, out) => (erro ? reject(erro) : resolve(out)));
      });
      const inicio = saida.indexOf('[{'); // o pm2 às vezes escreve avisos antes do JSON
      const processos = (inicio < 0 ? [] : JSON.parse(saida.slice(inicio))).map((p) => ({
        nome: p.name,
        estado: p.pm2_env.status,
        mb: Math.round((p.monit?.memory || 0) / 1048576),
        reinicios: p.pm2_env.restart_time,
      }));
      res.json({ processos });
    } catch (error) {
      console.error('[ops/pm2]', error);
      res.status(500).json({ error: 'não consegui consultar o pm2' });
    }
  });

  // site-config.ts em JSON, para o painel importar.
  router.get('/ops/site-config', apiKeyAuth, async (req, res) => {
    const site = String(req.query.site_id || '');
    if (!SITE_RE.test(site)) return res.status(400).json({ error: 'site_id inválido' });
    try {
      const { execFile } = await import('child_process');
      const saida = await new Promise((resolve, reject) => {
        execFile('node', ['scripts/site-config.mjs', 'exportar', site], { cwd: REPO_DIR, timeout: 30_000 }, (erro, out) =>
          erro ? reject(erro) : resolve(out));
      });
      res.json({ config: JSON.parse(saida.trim().split('\n').pop()) });
    } catch (error) {
      console.error('[ops/site-config]', error);
      res.status(500).json({ error: 'não consegui ler o site-config.ts' });
    }
  });

  router.get('/ops/deploy-log', apiKeyAuth, async (req, res) => {
    const site = String(req.query.site_id || '');
    if (!SITE_RE.test(site)) return res.status(400).json({ error: 'site_id inválido' });
    try {
      const fs = await import('fs/promises');
      const pasta = `${process.env.HOME}/deploy_logs`;
      const nomes = await fs.readdir(pasta).catch(() => []);
      // deploy_<site>_AAAAMMDD_HHMMSS.log: a ordem alfabética é a cronológica
      const ultimo = nomes.filter((n) => new RegExp(`^deploy_${site}_\\d{8}_\\d{6}\\.log$`).test(n)).sort().pop();
      if (!ultimo) return res.json({ arquivo: null, linhas: '' });
      const texto = await fs.readFile(`${pasta}/${ultimo}`, 'utf8');
      // eslint-disable-next-line no-control-regex
      const linhas = texto.replace(/\u001b\[[0-9;]*m/g, '').split('\n').slice(-80).join('\n');
      res.json({ arquivo: ultimo, linhas });
    } catch (error) {
      console.error('[ops/deploy-log]', error);
      res.status(500).json({ error: 'não consegui ler o log' });
    }
  });

  // Pré-visualização fiel: roda o MESMO pipeline da página do blog (scripts/preview-markdown.mjs) sobre o markdown enviado
  // e devolve o HTML do corpo. Usado pelo editor do microservicesadm. Não grava nada; ContentBlock/RelatedArticle leem o banco.
  router.post('/preview-markdown', apiKeyAuth, async (req, res) => {
    const { site_id, markdown } = req.body || {};
    if (!SITE_RE.test(site_id || '') || typeof markdown !== 'string' || markdown.length > 500_000) {
      return res.status(400).json({ success: false, error: 'site_id e markdown (até 500 mil caracteres) são obrigatórios.' });
    }
    try {
      const { spawn } = await import('child_process');
      const { code, stdout, stderr } = await new Promise((resolve, reject) => {
        const child = spawn('node', ['--import', 'tsx', 'scripts/preview-markdown.mjs', site_id], {
          cwd: REPO_DIR, env: process.env, stdio: ['pipe', 'pipe', 'pipe'],
        });
        let out = '';
        let err = '';
        child.stdout.on('data', (c) => { out += c.toString(); });
        child.stderr.on('data', (c) => { err = (err + c.toString()).slice(-4_000); });
        const timer = setTimeout(() => child.kill('SIGKILL'), 30 * 1000);
        child.on('error', reject);
        child.on('close', (c) => { clearTimeout(timer); resolve({ code: c, stdout: out, stderr: err }); });
        child.stdin.on('error', () => {}); // processo pode morrer antes de ler tudo
        child.stdin.end(markdown);
      });
      if (code !== 0) {
        console.error(`[preview-markdown] site_id=${site_id} saiu com código ${code}\n${stderr}`);
        return res.status(500).json({ success: false, error: `preview saiu com código ${code}`, stderr: stderr.slice(-1000) });
      }
      const resultado = JSON.parse(stdout.trim().split('\n').pop());
      res.status(200).json({ success: true, html: resultado.html });
    } catch (error) {
      console.error('[preview-markdown] falhou:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
};
