import { basename, byId, type Format, type Settings } from './registry';

export type Input = { file: File; format: Format };
export type Output = { name: string; blob: Blob };
export type ConvertRequest = { operation: string; inputs: Input[]; settings: Settings; name?: string };
export type WorkerMessage =
  | { type: 'stage'; label: string }
  | { type: 'done'; outputs: Output[] }
  | { type: 'error'; message: string };

export function convert(request: ConvertRequest, signal: AbortSignal, onStage: (label: string) => void) {
  if (request.operation === 'image-svg-png') return import('./svg').then(module => module.rasterizeSvg(request,signal));
  if (request.operation.startsWith('ocr-')) return import('./ocr').then(module => module.recognize(request,signal,onStage));
  if (['pdf-png', 'pdf-jpg', 'pdf-webp', 'pdf-text', 'pdf-excel', 'pdf-raster-flatten'].includes(request.operation)) {
    const input = request.inputs[0];
    const output = byId.get(request.operation)!.output;
    // eslint-disable-next-line no-control-regex
    const stem = (request.name?.trim().replace(new RegExp(`\\.${output}$`, 'i'), '') || basename(input.file.name)).replace(/[\\/\u0000-\u001f]/g, '_').slice(0, 140);
    const timeout = AbortSignal.any([signal, AbortSignal.timeout(120_000)]);
    onStage('Opening PDF on your device');
    return import('./pdf-render').then(module => module.exportPdf(input, request.operation, request.settings, `${stem}.${output}`, onStage, timeout)).catch((error: unknown) => {
      if (timeout.aborted) throw timeout.reason;
      if (error instanceof Error && /password/i.test(error.name + error.message)) throw new Error('This PDF is password-protected. Open an unlocked copy and retry.', { cause: error });
      throw error;
    });
  }
  return new Promise<Output[]>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Conversion cancelled.', 'AbortError'));
      return;
    }
    const worker = new Worker(new URL('./convert.worker.ts', import.meta.url), { type: 'module' });
    const timer = setTimeout(() => {
      dispose();
      reject(new Error('This conversion exceeded two minutes. Try fewer pages or a smaller file.'));
    }, 120_000);
    function dispose() {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      worker.terminate();
    }
    function abort() {
      dispose();
      reject(new DOMException('Conversion cancelled.', 'AbortError'));
    }
    signal.addEventListener('abort', abort, { once: true });
    worker.onerror = () => {
      dispose();
      reject(new Error('The conversion worker stopped. Try a smaller file or a current browser.'));
    };
    worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
      if (data.type === 'stage') {
        onStage(data.label);
        return;
      }
      if (data.type !== 'done' && data.type !== 'error') return;
      dispose();
      if (data.type === 'done') resolve(data.outputs);
      else reject(new Error(data.message));
    };
    try {
      worker.postMessage(request);
    } catch (error) {
      dispose();
      reject(error);
    }
  });
}

export function download(output: Output) {
  const url = URL.createObjectURL(output.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = output.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
