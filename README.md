# Forma

**Every file. Every form.** Forma is a file conversion workspace with browser-based tools and an optional audio server.

## Develop locally

Install Node.js 24 or newer and use a current Chromium, Firefox, or Safari release. Local image support depends on browser decoders and OffscreenCanvas. Use localhost or HTTPS for secure-context APIs.

```sh
npm ci
npm run dev
```

Open the address Vite prints. Add files by dropping them onto the workspace, browsing, or pasting from the clipboard. Select an operation for each file, then convert and download individual results or a ZIP. Tools also accepts an operation first. Open the command palette with **Ctrl+K** or **Cmd+K**.

The browser workflow needs no account, service, secret, or database. If the managed environment has a read-only home directory, use `npm ci --cache /workspace/.cache/forma-npm`.

## Optional audio worker

Install FFmpeg with the libmp3lame and PCM encoders. Start it in one terminal and proxy it through Vite in another.

```sh
npm run api
FORMA_API_PROXY=http://127.0.0.1:8787 npm run dev
```

You can copy `.env.example` to `.env` to persist the configuration. Use the same proxy variable with `npm run preview`. The catalog discovers the server's actual encoders and asks for consent before uploading audio.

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

To also deploy the FFmpeg worker, use `docker compose up --build`. The web container listens on host loopback port 4180 and proxies the private audio service. For remote access, put a TLS reverse proxy in front of the web container. Keep the audio container private on the internal network. If your Docker build uses a corporate HTTPS proxy, pass its trusted CA bundle with `--secret id=build_ca,src=/path/to/ca-bundle.pem` or configure that secret for both builds in a local Compose override.

See the [conversion matrix](docs/capabilities.md) and [architecture, privacy, and dependency notes](docs/architecture.md).
