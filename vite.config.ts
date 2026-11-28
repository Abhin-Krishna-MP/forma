import { createReadStream, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

function engineResources(): Plugin {
  const require = createRequire(import.meta.url);
  const root = dirname(require.resolve('pdfjs-dist/package.json'));
  const assets = new Map<string, string>(['standard_fonts', 'cmaps', 'wasm'].flatMap(directory => readdirSync(join(root, directory)).map(name => [`/pdf-assets/${directory}/${name}`, join(root, directory, name)] as const)));
  const tesseract = dirname(require.resolve('tesseract.js/package.json'));
  const core = dirname(require.resolve('tesseract.js-core/package.json'));
  assets.set('/ocr/worker.min.js',join(tesseract,'dist/worker.min.js'));
  assets.set('/ocr/tesseract-core-lstm.wasm.js',join(core,'tesseract-core-lstm.wasm.js'));
  for (const lang of ['eng','mal']) {
    const model = dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`));
    assets.set(`/ocr/${lang}.traineddata.gz`,join(model,`4.0.0_best_int/${lang}.traineddata.gz`));
  }
  return {
    name: 'forma-engine-resources',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = assets.get((request.url ?? '').split('?')[0]);
        if (!path) return next();
        const extension = basename(path).split('.').pop();
        response.setHeader('Content-Type', extension === 'wasm' ? 'application/wasm' : extension === 'js' ? 'text/javascript' : 'application/octet-stream');
        createReadStream(path).pipe(response);
      });
    },
    generateBundle() {
      for (const [publicPath, file] of assets) this.emitFile({ type: 'asset', source: readFileSync(file), fileName: publicPath.slice(1) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const target = process.env.FORMA_API_PROXY || loadEnv(mode, process.cwd(), 'FORMA_').FORMA_API_PROXY;
  const proxy = target ? { '/api': { target } } : undefined;
  return {
    plugins: [
      react(),
      engineResources(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['forma.svg', 'forma-192.png', 'forma-512.png'],
        manifest: {
          name: 'Forma — File Transformation Workspace',
          short_name: 'Forma',
          description: 'Convert and organize files on your device.',
          theme_color: '#151715',
          background_color: '#151715',
          display: 'standalone',
          icons: [
            { src: '/forma-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/forma-512.png', sizes: '512x512', type: 'image/png' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,mjs,html,woff,woff2,css,svg,png,webp,wasm,bcmap,pfb,ttf}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globIgnores: ['ocr/**','assets/heic-to-*.js','assets/avif_enc*-*.js','assets/avif_enc*.wasm'],
          runtimeCaching: [{ urlPattern: ({url}) => url.origin === self.location.origin && (url.pathname.startsWith('/ocr/') || /^\/assets\/(?:heic-to-|avif_enc)/.test(url.pathname)), handler:'CacheFirst', options:{cacheName:'forma-lazy-engines-v1', expiration:{maxEntries:20}} }],
          navigateFallbackDenylist: [/^\/api\//, /^\/ocr\//],
        },
      }),
    ],
    optimizeDeps: {
      include: ['pdf-lib', 'pdfjs-dist', 'fflate', 'papaparse', 'read-excel-file/browser', 'write-excel-file/browser', 'tesseract.js', 'utif', 'gifenc', 'gifuct-js', 'docx', 'marked', 'parse5', 'fast-xml-parser', 'yaml', 'node-html-markdown'],
    },
    worker: { format: 'es' },
    server: { proxy },
    preview: { proxy },
  };
});
