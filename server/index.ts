import { createApp } from './app.ts';

const port = Number(process.env.FORMA_API_PORT ?? 8787);
const host = process.env.FORMA_API_HOST ?? '127.0.0.1';
const app = await createApp();
const server = app.listen(port, host, () => console.log(`Forma audio worker is listening on ${host}:${port}`));
server.requestTimeout = 60_000;
server.headersTimeout = 15_000;
server.maxConnections = 16;
