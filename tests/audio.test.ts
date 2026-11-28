import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { codecsAvailable, matchesAudio, processAudio } from '../server/worker';
import { sampleWav } from './wav';

describe('audio worker', () => {
  it('rejects a MIME-only impostor', () => {
    expect(matchesAudio(Buffer.from('type=audio/wav'), 'wav-mp3')).toBe(false);
  });
  it('encodes an audible sample, scopes job access, deduplicates, and confirms deletion', async context => {
    if (!(await codecsAvailable()).includes('wav-mp3')) context.skip('FFmpeg or libmp3lame is unavailable.');
    const app = await createApp();
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Expected a TCP server');
      const base = `http://127.0.0.1:${address.port}/api/v1`;
      const headers = { Authorization: `Bearer ${randomUUID()}`, 'Content-Type': 'application/octet-stream', 'Idempotency-Key': randomUUID() };
      const source = sampleWav();
      const create = () => fetch(`${base}/conversions/wav-mp3`, { method: 'POST', headers, body: new Uint8Array(source) });
      const first = await create();
      expect(first.status).toBe(202);
      const job = await first.json();
      expect((await (await create()).json()).id).toBe(job.id);
      const status = `${base}/conversions/${job.id}`;
      expect((await fetch(status, { headers: { Authorization: `Bearer ${randomUUID()}` } })).status).toBe(404);
      await expect.poll(async () => (await (await fetch(status, { headers })).json()).status, { timeout: 3500 }).toBe('completed');
      const resultUrl = `${base}/results/${job.id}/download`;
      const result = await fetch(resultUrl, { headers });
      expect(result.headers.get('content-type')).toBe('audio/mpeg');
      const mp3 = Buffer.from(await result.arrayBuffer());
      expect(matchesAudio(mp3, 'mp3-wav')).toBe(true);
      const wav = await processAudio(mp3, 'mp3-wav', new AbortController().signal);
      expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
      expect(wav.readUInt16LE(22)).toBe(2);
      expect(wav.readUInt32LE(24)).toBe(44_100);
      expect(wav.length).toBeGreaterThan(4000);
      expect((await fetch(status, { method: 'DELETE', headers })).status).toBe(204);
      expect((await fetch(resultUrl, { headers })).status).toBe(404);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });
});
