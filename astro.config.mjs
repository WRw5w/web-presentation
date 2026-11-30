import { defineConfig } from 'astro/config';

export default defineConfig({
  base: '/web-presentation',
  trailingSlash: 'always',
  build: { assets: 'web_presentation_white_figures/_astro' },
  // Preserve intentional whitespace in existing slide text and diagrams.
  compressHTML: false,
  devToolbar: { enabled: false },
});
