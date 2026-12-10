import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'discord-mcbe',
    compatibilityDate: '2026-05-05',
    assets: {
      notFoundHandling: '404-page',
    },
  },
});
