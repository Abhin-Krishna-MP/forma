import { basename, byId, setServerTools } from './registry';
import type { ConvertRequest, Output } from './processing';

let session: string | undefined;
let maxBytes = 20 * 1024 * 1024;

export async function discoverServer(signal: AbortSignal) {
  try {
    const response = await fetch('/api/v1/capabilities', { signal, cache: 'no-store' });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return false;
    const result = await response.json();
    if (!Array.isArray(result.operations)) return false;
    setServerTools(result.operations.filter((id: unknown) => typeof id === 'string' && byId.get(id)?.execution === 'server'));
    if (Number.isFinite(result.maxBytes)) maxBytes = Math.min(maxBytes, result.maxBytes);
    return result.operations.length > 0;
  } catch {
    return false;
  }
}

async function jsonResponse(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'The audio server is unavailable.');
  return body;
}

function wait(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, 450);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
  });
}

export async function convertOnServer(request: ConvertRequest, signal: AbortSignal, onStage: (label: string) => void): Promise<Output[]> {
  const operation = byId.get(request.operation);
  const file = request.inputs[0]?.file;
  if (operation?.execution !== 'server' || request.inputs.length !== 1 || !file || file.size > maxBytes) throw new Error('Audio uploads support one file of up to 20 MB per conversion.');
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(105_000)]);
  session ??= crypto.randomUUID();
  const key = crypto.randomUUID();
  const headers = { Authorization: `Bearer ${session}`, 'Idempotency-Key': key };
  let url = '/api/v1/conversions';
  try {
    onStage('Uploading to the audio server');
    let job = await jsonResponse(await fetch(`${url}/${operation.id}`, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/octet-stream' }, body: file, signal: timeout,
    }));
    if (typeof job.id !== 'string') throw new Error('The audio server returned an invalid job.');
    url += `/${encodeURIComponent(job.id)}`;
    while (job.status === 'queued' || job.status === 'processing') {
      onStage(job.status === 'queued' ? 'Queued on the audio server' : 'Processing on the audio server');
      await wait(timeout);
      job = await jsonResponse(await fetch(url, { headers, signal: timeout }));
    }
    if (job.status !== 'completed') throw new Error(job.error ?? 'The audio conversion stopped.');
    const response = await fetch(`/api/v1/results/${encodeURIComponent(job.id)}/download`, { headers, signal: timeout });
    if (!response.ok) throw new Error('The result could not be downloaded from the audio server.');
    // eslint-disable-next-line no-control-regex
    const stem = (request.name?.trim().replace(new RegExp(`\\.${operation.output}$`, 'i'), '') || basename(file.name)).replace(/[\\/\u0000-\u001f]/g, '_').slice(0, 140);
    return [{ name: `${stem}.${operation.output}`, blob: await response.blob() }];
  } finally {
    void fetch(url, { method: 'DELETE', headers, keepalive: true }).catch(() => {});
  }
}
