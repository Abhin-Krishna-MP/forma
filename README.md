# Forma

**Every file. Every form.** Forma is a file conversion workspace with browser-based tools and an optional native processing server.

## Develop locally

Install Node.js 24 or newer and use a current Chromium, Firefox, or Safari release. Local image support depends on browser decoders and OffscreenCanvas. Use localhost or HTTPS for secure-context APIs.

```sh
npm ci
npm run dev
```

Open the address Vite prints. Add files by dropping them onto the workspace, browsing, or pasting from the clipboard. Select an operation for each file, then convert and download individual results or a ZIP. Tools also accepts an operation first. Open the command palette with **Ctrl+K** or **Cmd+K**.

The browser workflow needs no account, service, secret, or database. If the managed environment has a read-only home directory, use `npm ci --cache /workspace/.cache/forma-npm`.

## Optional processing worker

For isolated native processing, use the Docker deployment below. To develop locally, install the engines you want to test. FFmpeg and FFprobe enable media, LibreOffice enables advanced Office conversion, qpdf enables PDF passwords, Ghostscript compresses PDF images, Poppler renders slides and extracts PDF images, and 7-Zip/libarchive provide supported archive tools. Start Forma’s API in one terminal and proxy it through Vite in another.

```sh
npm run api
FORMA_API_PROXY=http://127.0.0.1:8787 npm run dev
```

You can copy `.env.example` to `.env` to persist the configuration. Use the same proxy variable with `npm run preview`. The catalog discovers installed engines and asks for consent before uploading files. Use isolated containers for untrusted input.

## Validate

```sh
npm run check
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium` if system Chromium is already installed. With FFmpeg available, run `FORMA_E2E_AUDIO=1 npm run test:e2e` to include the upload consent flow. Set `FORMA_E2E_DEV=1` to check Vite's development server. The offline test requires a production build, and the native audio integration test skips when its encoder is unavailable.

## Deploy

For browser-only deployment, serve `dist/` from the origin root over HTTPS after `npm run build`. Serve `.mjs` files as JavaScript and `.wasm` as `application/wasm`. Preserve the same-origin paths for the precached PDF fonts, CMaps, and workers. The included [Nginx configuration](docker/nginx.conf) provides a starting point for headers and static delivery.

```sh
docker build --target web -t forma-web .
docker run --rm -p 127.0.0.1:4180:80 forma-web
```

To also deploy the optional processor, use `docker compose up --build`. The web container listens on host loopback port 4180 and proxies the private processing service. For remote access, put a TLS reverse proxy in front of the web container. Keep the processing container private on the internal network. If your Docker build uses a corporate HTTPS proxy, pass its trusted CA bundle with `--secret id=build_ca,src=/path/to/ca-bundle.pem` or configure that secret for both builds in a local Compose override.

For editable PDF-to-Word reconstruction, build the optional variant with `FORMA_PROCESSOR_TARGET=reconstruction docker compose up --build`. It adds the pinned pdf2docx package and its Python dependencies. Reconstruction is limited to text-layer PDFs of up to 60 pages. Test complex documents and review the dependency licenses before distributing this variant.

### Vercel

Import the GitHub repository with the Vite preset, Node.js 24, build command `npm run build` and output directory `dist`. The browser tools need no environment variables. OCR, HEIF and AVIF load the corresponding engine assets when first used.

To connect the optional processor, host the Compose deployment behind HTTPS on a separate origin. Set `FORMA_ALLOWED_ORIGIN` to the exact Vercel site origin in the worker environment. Add `VITE_FORMA_PROCESSOR_URL` with the HTTPS processor origin in Vercel, then redeploy the frontend. Omit both variables to use the browser-only deployment or the same-origin Docker deployment. Keep the processor private behind the Compose web proxy and expose only HTTPS publicly.

See the [conversion matrix](docs/capabilities.md) and [architecture, privacy, and dependency notes](docs/architecture.md).
