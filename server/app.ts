import express, { type ErrorRequestHandler, type Request } from 'express';
import { randomUUID } from 'node:crypto';
import { audioLimit, audioOperations, codecsAvailable, isAudioOperation, matchesAudio, processAudio, type AudioOperation } from './worker.ts';

import { availableNativeProfiles, nativeSettings, processNative, profiles, validateNativeInput } from './native.ts';
import type { Format, Settings } from '../src/registry.ts';

type Status = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
type Job = { id: string; owner: string; operation: AudioOperation | string; format?: Format; settings?: Settings; key: string; status: Status; input?: Buffer; output?: Buffer; controller: AbortController; expires?: number };

const duration = (seconds: number) => seconds * 1000;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const retention = duration(3600);

export async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  const operations = [...await codecsAvailable(), ...await availableNativeProfiles()];
  const allowedOrigin = process.env.FORMA_ALLOWED_ORIGIN;
  const jobs = new Map<string, Job>();
  const uploads = new Map<string, { cancelled: boolean }>();
  const limits = new Map<string, { count: number; expires: number }>();
  let processing = 0;

  function clean() {
    const now = Date.now();
    for (const [id, job] of jobs) if (job.expires && job.expires <= now) jobs.delete(id);
    for (const [key, limit] of limits) if (limit.expires <= now) limits.delete(key);
  }
  const cleanup = setInterval(clean, duration(60));
  cleanup.unref();

  function schedule() {
    for (const job of jobs.values()) {
      if (processing >= 2) return;
      if (job.status !== 'queued' || !job.input) continue;
      job.status = 'processing';
      processing++;
      const input = job.input;
      delete job.input;
      const profile = profiles.get(job.operation);
      const work = profile && job.format ? processNative(input,profile,job.format,job.settings ?? {},job.controller.signal)
        : processAudio(input,job.operation as AudioOperation,job.controller.signal);
      delete job.settings;
      void work.then(output => {
        if (!job.controller.signal.aborted) {
          job.output = output;
          job.status = 'completed';
        }
      }).catch(() => {
        if (!job.controller.signal.aborted) job.status = 'failed';
      }).finally(() => {
        job.expires = Date.now() + retention;
        processing--;
        schedule();
      });
    }
  }

  function owner(request: Request) {
    const token = request.get('authorization')?.replace(/^Bearer /i, '') ?? '';
    return uuid.test(token) ? token : undefined;
  }

  function publicJob(job: Job) {
    return { id: job.id, status: job.status, expires: job.expires, ...(job.status === 'failed' && { error: 'The processor could not complete this conversion. Check the file, settings, password, and tool limits.' }) };
  }

  app.use((request, response, next) => {
    const origin = request.get('origin');
    if (allowedOrigin && origin === allowedOrigin) {
      response.vary('Origin').set({
        'Access-Control-Allow-Origin':allowedOrigin,
        'Access-Control-Allow-Methods':'GET, POST, DELETE, OPTIONS',
        'Access-Control-Allow-Headers':'Authorization, Content-Type, Idempotency-Key, X-Forma-Format, X-Forma-Options',
        'Access-Control-Max-Age':'600',
      });
      if (request.method === 'OPTIONS') { response.status(204).end(); return; }
    } else if (request.method === 'OPTIONS') { response.status(403).end(); return; }
    response.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': allowedOrigin && origin === allowedOrigin ? 'cross-origin' : 'same-origin' });
    next();
  });
  app.get('/api/v1/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/v1/capabilities', (_req, res) => res.json({ operations, maxBytes: audioLimit, retentionSeconds: retention / 1000 }));
  app.post('/api/v1/conversions/:operation', (req, res, next) => {
    const session = owner(req);
    const key = req.get('idempotency-key');
    if (!session || !key || !uuid.test(key)) { res.status(400).json({ error: 'An anonymous session and request ID are required.' }); return; }
    const length = Number(req.get('content-length'));
    if (!Number.isInteger(length) || length < 1 || length > audioLimit || !req.is('application/octet-stream')) { res.status(413).json({ error: 'Send a file of 20 MB or less.' }); return; }
    clean();
    const prior = [...jobs.values()].find(job => job.owner === session && job.key === key);
    if (prior) {
      if (prior.operation !== req.params.operation) { res.status(409).json({ error: 'This request ID belongs to another operation.' }); return; }
      res.status(202).json(publicJob(prior)); return;
    }
    const address = req.ip ?? 'unknown';
    const limit = limits.get(address) ?? { count: 0, expires: Date.now() + duration(60) };
    if (limit.count >= 12 || jobs.size >= 12 || [...jobs.values()].filter(job => job.owner === session).length >= 4) { res.status(429).json({ error: 'The processing worker is busy. Remove completed results or try again later.' }); return; }
    const uploadId = `${session}:${key}`;
    if (uploads.has(uploadId)) { res.status(409).json({ error: 'This upload is already in progress.' }); return; }
    uploads.set(uploadId, { cancelled: false });
    res.once('close', () => uploads.delete(uploadId));
    limit.count++;
    limits.set(address, limit);
    next();
  }, express.raw({ type: 'application/octet-stream', limit: audioLimit, inflate: false }), (req, res) => {
    const operation = String(req.params.operation);
    const session = owner(req)!;
    const key = req.get('idempotency-key')!;
    if (uploads.get(`${session}:${key}`)?.cancelled) { res.status(409).json({ error: 'This upload was cancelled.' }); return; }
    const prior = [...jobs.values()].find(job => job.owner === session && job.key === key);
    if (prior) {
      if (prior.operation !== operation) { res.status(409).json({ error: 'This request ID belongs to another operation.' }); return; }
      res.status(202).json(publicJob(prior)); return;
    }
    if (jobs.size >= 12 || [...jobs.values()].filter(job => job.owner === session).length >= 4) { res.status(429).json({ error: 'The processing worker is busy. Try again later.' }); return; }
    const profile = profiles.get(operation);
    if (!operations.includes(operation) || !profile && !isAudioOperation(operation)) { res.status(404).json({error:'This processing engine is unavailable.'}); return; }
    const format = req.get('X-Forma-Format') as Format | undefined;
    if (!Buffer.isBuffer(req.body) || (profile ? !format || !validateNativeInput(profile,req.body,format) : !matchesAudio(req.body,operation as AudioOperation))) {
      res.status(422).json({error:'The file signature does not match the selected input format.'}); return;
    }
    let settings: Settings | undefined;
    try { if (profile) settings = nativeSettings(req.get('X-Forma-Options'),profile); }
    catch { res.status(400).json({error:'Invalid conversion settings.'}); return; }
    const job: Job = {id:randomUUID(),key,owner:session,operation,format,settings,status:'queued',controller:new AbortController(),input:req.body};
    jobs.set(job.id, job);
    schedule();
    res.status(202).json(publicJob(job));
  });

  function find(req: Request) {
    clean();
    const job = jobs.get(String(req.params.id));
    return job?.owner === owner(req) ? job : undefined;
  }

  app.get('/api/v1/conversions/:id', (req, res) => {
    const job = find(req);
    if (!job) { res.status(404).json({ error: 'This job is unavailable or has expired.' }); return; }
    res.json(publicJob(job));
  });
  app.get('/api/v1/results/:id/download', (req, res) => {
    const job = find(req);
    if (job?.status !== 'completed' || !job.output) { res.status(404).json({ error: 'This result is unavailable or has expired.' }); return; }
    const config = profiles.get(job.operation) ?? audioOperations[job.operation as AudioOperation];
    res.set({ 'Content-Type': config.mime, 'Content-Disposition': `attachment; filename="result.${config.output}"` }).send(job.output);
  });
  app.delete('/api/v1/conversions/:id', (req, res) => {
    const job = find(req);
    if (job) {
      job.status = 'cancelled';
      job.controller.abort();
      jobs.delete(job.id);
    }
    res.status(204).end();
  });
  app.delete('/api/v1/conversions', (req, res) => {
    const session = owner(req);
    if (!session) { res.status(400).json({ error: 'An anonymous session is required.' }); return; }
    const key = req.get('idempotency-key');
    const upload = uploads.get(`${session}:${key}`);
    if (upload) upload.cancelled = true;
    for (const job of jobs.values()) if (job.owner === session && job.key === key) {
      job.status = 'cancelled';
      job.controller.abort();
      jobs.delete(job.id);
    }
    res.status(204).end();
  });
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    if (res.headersSent) { _next(error); return; }
    const status = error?.status === 413 ? 413 : 400;
    res.status(status).json({ error: status === 413 ? 'The file exceeds the upload limit.' : 'The request could not be read.' });
  };
  app.use(errors);
  return app;
}
