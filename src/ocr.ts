import type { ConvertRequest, Output } from './processing';
import { basename } from './registry';
import { safeFile } from './archive';

export async function recognize(request: ConvertRequest, signal: AbortSignal, stage: (label: string) => void): Promise<Output[]> {
  const source = request.inputs[0];
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(240_000)]);
  timeout.throwIfAborted();
  stage('Loading OCR engine and language model');
  const { createWorker } = await import('tesseract.js');
  let phase = '';
  const loading = createWorker(request.settings.mode === 'mal' ? 'mal' : 'eng', 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/tesseract-core-lstm.wasm.js',
    langPath: '/ocr',
    workerBlobURL: false,
    logger(message) {
      if (message.status === 'recognizing text') stage(`${phase} · ${Math.round(message.progress * 100)}%`);
    },
  });
  let stopLoading: (()=>void) | undefined;
  const cancelled = new Promise<never>((_resolve,reject)=>{
    stopLoading = () => reject(timeout.reason);
    if (timeout.aborted) stopLoading();
    else timeout.addEventListener('abort',stopLoading,{once:true});
  });
  const worker = await Promise.race([loading,cancelled]).catch((error:unknown)=>{
    if (timeout.aborted) void loading.then(value=>value.terminate(),()=>{});
    throw error;
  }).finally(()=>{if(stopLoading)timeout.removeEventListener('abort',stopLoading);});
  const abort = () => { void worker.terminate(); };
  timeout.addEventListener('abort', abort, {once:true});
  const run = async () => {
    timeout.throwIfAborted();
    let images = [source.file as Blob];
    if (source.format === 'pdf') {
      const { exportPdf } = await import('./pdf-render');
      const pages = await exportPdf(source,'ocr-raster',{pages:request.settings.pages,zoom:1.8},'scan.png',stage,timeout);
      images = pages.map(item => item.blob);
    } else if (source.format === 'tiff' || source.format === 'heic') {
      const { imageBlob } = await import('./media');
      images = [await imageBlob(source,'png',{})];
    }
    const outputPdf = request.operation === 'ocr-searchable';
    const texts: string[] = [];
    const pdfParts: Uint8Array[] = [];
    for (const [index,image] of images.entries()) {
      timeout.throwIfAborted();
      phase = `Recognizing ${index+1}/${images.length}`;
      stage(phase);
      let normalized = image;
      const degrees = request.settings.rotation ?? 0;
      const contrast=request.settings.contrast ?? 100;
      if (!Number.isFinite(contrast) || contrast<50 || contrast>200 || ![0,90,180,270].includes(degrees)) throw new Error('Invalid OCR image preprocessing settings.');
      if (degrees || request.settings.grayscale || contrast!==100) {
        const bitmap = await createImageBitmap(image);
        try {
          if (bitmap.width*bitmap.height > 24_000_000) throw new Error('OCR images must be 24 megapixels or less.');
          const swap = degrees === 90 || degrees === 270;
          const canvas = new OffscreenCanvas(swap ? bitmap.height : bitmap.width,swap ? bitmap.width : bitmap.height);
          const context = canvas.getContext('2d')!;
          context.filter = `${request.settings.grayscale?'grayscale(1) ':''}contrast(${contrast}%)`;
          context.translate(canvas.width/2,canvas.height/2);
          context.rotate(degrees*Math.PI/180);
          context.drawImage(bitmap,-bitmap.width/2,-bitmap.height/2);
          normalized = await canvas.convertToBlob();
        } finally { bitmap.close(); }
      }
      const {data} = await worker.recognize(normalized, {}, {text:true,pdf:outputPdf});
      texts.push(data.text.trim());
      if (data.pdf) pdfParts.push(new Uint8Array(data.pdf));
    }
    if (!texts.some(Boolean)) throw new Error('No text was recognized. Try a clearer image or a different language.');
    const extension = outputPdf ? 'pdf' : 'txt';
    const stem = safeFile(request.name?.trim().replace(new RegExp(`\\.${extension}$`,'i'),'') || basename(source.file.name));
    if (outputPdf) {
      if (pdfParts.length !== images.length) throw new Error('The OCR engine did not return all searchable pages.');
      const {PDFDocument} = await import('pdf-lib');
      const doc = await PDFDocument.create();
      for (const part of pdfParts) {
        const pdf = await PDFDocument.load(part);
        (await doc.copyPages(pdf,pdf.getPageIndices())).forEach(page => doc.addPage(page));
      }
      return [{name:`${stem}.pdf`,blob:new Blob([new Uint8Array(await doc.save()).buffer],{type:'application/pdf'})}];
    }
    return [{name:`${stem}.txt`,blob:new Blob([texts.join('\n\n') + '\n'],{type:'text/plain'})}];
  };
  try {
    return await new Promise<Output[]>((resolve,reject) => {
      const onAbort = () => reject(timeout.reason);
      timeout.addEventListener('abort',onAbort,{once:true});
      void run().then(resolve,reject).finally(() => timeout.removeEventListener('abort',onAbort));
    });
  } finally {
    timeout.removeEventListener('abort',abort);
    await worker.terminate();
  }
}
