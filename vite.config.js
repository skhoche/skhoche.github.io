import { defineConfig } from 'vite';
import { resolve } from 'path';

// Multi-page site: the homepage at / and a subpage at /ideabyafriend

// serve /ideabyafriend (no trailing slash) like the hosts will, in both dev and preview
function pretty(req, _res, next) {
  if (req.url === '/ideabyafriend' || req.url?.startsWith('/ideabyafriend?')) req.url = req.url.replace('/ideabyafriend', '/ideabyafriend/');
  next();
}
export default defineConfig({
  appType: 'mpa',
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        ideabyafriend: resolve(import.meta.dirname, 'ideabyafriend/index.html'),
      },
    },
  },
  plugins: [
    {
      // let /ideabyafriend (no trailing slash) work in dev, like it will on the host
      name: 'pretty-subpage-url',
      configureServer(server) { server.middlewares.use(pretty); },
      configurePreviewServer(server) { server.middlewares.use(pretty); },
    },
  ],
});
