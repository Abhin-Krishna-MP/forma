import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import rendererUrl from 'pdfjs-dist/build/pdf.renderer.min.mjs?url';
import type { Input, Output } from './processing';
import type { Settings } from './registry';
import { pageNumbers } from './pdf-pages';

GlobalWorkerOptions.workerSrc = workerUrl;
GlobalWorkerOptions.rendererSrc = rendererUrl;

export async function pdfPageCount(input:Input, signal:AbortSignal) {
  const task = getDocument({data:await input.file.arrayBuffer(),enableXfa:false});
  const abort = () => { void task.destroy().catch(()=>{}); };
  signal.addEventListener('abort',abort,{once:true});
  try {
    signal.throwIfAborted();
    const pdf = await task.promise;
    if (pdf.numPages>300) throw new Error('The organizer supports up to 300 pages.');
    return pdf.numPages;
  } finally {
    signal.removeEventListener('abort',abort);
    if (!signal.aborted) await task.destroy();
  }
}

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
    const tabular = id === 'pdf-excel';
    const textOnly = id === 'pdf-text' || tabular;
    const boundaries = settings.selection?.split(',').map(value=>Number(value.trim())) ?? [];
    if (tabular && (!boundaries.length || boundaries.length > 64 || boundaries.some((x,i)=>!Number.isFinite(x) || x<=0 || i>0 && x<=boundaries[i-1]))) throw new Error('Enter one or more increasing column boundaries in PDF points, for example 150, 320.');
    const table: string[][] = [];
    const pages = pageNumbers(settings.pages, pdf.numPages, textOnly ? 300 : id === 'ocr-raster' ? 12 : 36);
    const text: string[] = [];
    const outputs: Output[] = [];
    let totalBytes = 0;
    for (const [index, number] of pages.entries()) {
      signal.throwIfAborted();
      stage(`Page ${index + 1} of ${pages.length}`);
      const page = await pdf.getPage(number);
      if (textOnly) {
        const content = await page.getTextContent();
        if (tabular) {
          const rows = new Map<number,{x:number;value:string}[]>();
          for (const item of content.items) {
            if (!('str' in item) || !item.str.trim()) continue;
            const y = Math.round(item.transform[5] / 3) * 3;
            rows.set(y,[...(rows.get(y) ?? []),{x:item.transform[4],value:item.str.trim()}]);
          }
          for (const [,items] of [...rows].sort((a,b)=>b[0]-a[0])) {
            if (table.length >= 29_999) throw new Error('PDF table output exceeds the row limit.');
            const cells = Array.from({length:boundaries.length+1},()=> '');
            for (const {x,value} of items.sort((a,b)=>a.x-b.x)) {
              const index = boundaries.findIndex(boundary => x<boundary);
              const col = index < 0 ? boundaries.length : index;
              cells[col] = (cells[col] + ' ' + value).trim();
            }
            table.push(cells);
          }
        } else text.push(content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim());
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
        const type = id === 'pdf-png' || id === 'ocr-raster' || id === 'pdf-raster-flatten' ? 'image/png' : id === 'pdf-webp' ? 'image/webp' : 'image/jpeg';
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('The page image could not be encoded.')), type, 0.9));
        if (blob.type !== type) throw new Error('Your browser cannot encode this image format.');
        totalBytes += blob.size;
        if (totalBytes > 96 * 1024 ** 2) throw new Error('The rendered pages exceed 96 MB. Select fewer pages or a smaller scale.');
        const suffix = pages.length > 1 ? `-page-${number}-${index + 1}` : '';
        outputs.push({ name: name.replace(/(\.[^.]+)$/, suffix + '$1'), blob });
        canvas.width = 1;
        canvas.height = 1;
      }
      page.cleanup();
    }
    if (tabular) {
      if (!table.length) throw new Error('No text-based table cells were found.');
      const {writeRows} = await import('./table');
      return [await writeRows([boundaries.map((_,i)=>'Column '+(i+1)).concat('Column '+(boundaries.length+1)),...table],'xlsx',name)];
    }
    if (id === 'pdf-raster-flatten') {
      const {PDFDocument} = await import('pdf-lib');
      const doc = await PDFDocument.create();
      const scale = settings.zoom ?? 1.5;
      for (const rendered of outputs) {
        signal.throwIfAborted();
        const image = await doc.embedPng(await rendered.blob.arrayBuffer());
        const width = image.width/scale, height = image.height/scale;
        doc.addPage([width,height]).drawImage(image,{x:0,y:0,width,height});
      }
      return [{name,blob:new Blob([new Uint8Array(await doc.save()).buffer],{type:'application/pdf'})}];
    }
    if (!textOnly) return outputs;
    if (!text.some(Boolean)) throw new Error('The selected pages have no readable text layer. They may be scanned images.');
    return [{ name, blob: new Blob([text.join('\n\n')], { type: 'text/plain' }) }];
  } finally {
    signal.removeEventListener('abort', abort);
    if (!signal.aborted) await task.destroy();
  }
}
