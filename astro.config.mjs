import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import remarkDirective from 'remark-directive';
import remarkCallouts from './src/shared/markdown/remark-callouts.js';
import remarkKoreanEmphasis from './src/shared/markdown/remark-korean-emphasis.js';
import rehypeLocalImages from './src/shared/markdown/rehype-local-images.js';

export default defineConfig({
  site: 'https://extransload.github.io',
  base: '/',
  vite: {
    optimizeDeps: {
      exclude: ['shiki', '@shikijs/engine-oniguruma', '@shikijs/langs'],
    },
  },
  integrations: [
    sitemap({
      filter: (page) =>
        !page.includes('/admin/') && !page.includes('/blog/search/') && !page.includes('/playroom/gomoku/'),
      // The NotePane product pages are static HTML in public/notepane/, so Astro does not see them.
      customPages: ['', 'download/', 'privacy/', 'ko/', 'ko/download/', 'ko/privacy/'].map(
        (page) => `https://extransload.github.io/notepane/${page}`,
      ),
    }),
  ],
  markdown: {
    remarkPlugins: [remarkDirective, remarkCallouts, remarkKoreanEmphasis],
    rehypePlugins: [rehypeLocalImages],
  },
});
