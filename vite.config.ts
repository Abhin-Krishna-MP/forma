import { createReadStream, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

function pdfResources(): Plugin {
  const require = createRequire(import.meta.url);
  const root = dirname(require.resolve('pdfjs-dist/package.json'));
  const assets = new Map<string, string>(['standard_fonts', 'cmaps', 'wasm'].flatMap(directory => readdirSync(join(root, directory)).map(name => [`/pdf-assets/${directory}/${name}`, join(root, directory, name)] as const)));
  return {
    name: 'forma-pdf-resources',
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
      pdfResources(),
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
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
    ],
    optimizeDeps: {
      include: ['pdf-lib', 'pdfjs-dist', 'fflate', 'papaparse', 'read-excel-file/browser', 'write-excel-file/browser'],
    },
    worker: { format: 'es' },
    server: { proxy },
    preview: { proxy },
  };
});
