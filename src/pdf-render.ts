import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import rendererUrl from 'pdfjs-dist/build/pdf.renderer.min.mjs?url';
import type { Input, Output } from './processing';
import type { Settings } from './registry';
import { pageNumbers } from './pdf-pages';

GlobalWorkerOptions.workerSrc = workerUrl;
GlobalWorkerOptions.rendererSrc = rendererUrl;

export async function exportPdf(input: Input, id: string, settings: Settings, name: string, stage: (label: string) => void, signal: AbortSignal): Promise<Output[]> {
  signal.throwIfAborted();
  const task = getDocument({
    data: await input.file.arrayBuffer(),
    standardFontDataUrl: new URL('/pdf-assets/standard_fonts/', location.href).href,
    cMapUrl: new URL('/pdf-assets/cmaps/', location.href).href,
    wasmUrl: new URL('/pdf-assets/wasm/', location.href).href,
    useSystemFonts: true,
    enableXfa: false,
    maxImageSize: 24_000_000,
    canvasMaxAreaInBytes: 96_000_000,
  });
  function abort() { void task.destroy().catch(() => {}); }
  signal.addEventListener('abort', abort, { once: true });
  try {
    const pdf = await task.promise;
    const textOnly = id === 'pdf-text';
    const pages = pageNumbers(settings.pages, pdf.numPages, textOnly ? 300 : 36);
    const text: string[] = [];
    const outputs: Output[] = [];
    let totalBytes = 0;
    for (const [index, number] of pages.entries()) {
      signal.throwIfAborted();
      stage(`Page ${index + 1} of ${pages.length}`);
      const page = await pdf.getPage(number);
      if (textOnly) {
        const content = await page.getTextContent();
        text.push(content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim());
      } else {
        const viewport = page.getViewport({ scale: settings.zoom ?? 1.5 });
        if (viewport.width * viewport.height > 16_000_000) throw new Error('This page is too large to render at the selected scale.');
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        await page.render({
          canvas,
          viewport,
          background: 'white',
        }).promise;
        const type = id === 'pdf-png' ? 'image/png' : 'image/jpeg';
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('The page image could not be encoded.')), type, 0.9));
        totalBytes += blob.size;
        if (totalBytes > 96 * 1024 ** 2) throw new Error('The rendered pages exceed 96 MB. Select fewer pages or a smaller scale.');
        const suffix = pages.length > 1 ? `-page-${number}-${index + 1}` : '';
        outputs.push({ name: name.replace(/(\.[^.]+)$/, suffix + '$1'), blob });
        canvas.width = 1;
        canvas.height = 1;
      }
      page.cleanup();
    }
    if (!textOnly) return outputs;
    if (!text.some(Boolean)) throw new Error('The selected pages have no readable text layer. They may be scanned images.');
    return [{ name, blob: new Blob([text.join('\n\n')], { type: 'text/plain' }) }];
  } finally {
    signal.removeEventListener('abort', abort);
    if (!signal.aborted) await task.destroy();
  }
}
