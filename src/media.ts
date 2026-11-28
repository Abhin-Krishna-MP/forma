import type { Input, Output } from './processing';
import type { Format, Settings } from './registry';

const imageMime: Partial<Record<Format, string>> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif' };

export async function imageBlob(input: Input, output: Format, settings: Settings) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(input.file.slice(0, input.file.size, imageMime[input.format]));
  } catch {
    throw new Error('This image could not be decoded. Check that it opens in your browser.');
  }
  try {
    if (bitmap.width * bitmap.height > 40_000_000) throw new Error('Images must contain at most 40 megapixels.');
    const width = settings.width || bitmap.width;
    const height = Math.max(1, Math.round(bitmap.height * width / bitmap.width));
    if (width > 12_000 || height > 12_000 || width * height > 40_000_000) throw new Error('The output dimensions exceed the supported limits.');
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d')!;
    if (output === 'jpg' || settings.background) {
      ctx.fillStyle = settings.background || '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    const type = imageMime[output];
    const blob = await canvas.convertToBlob({ type, quality: (settings.quality ?? 88) / 100 });
    if (blob.type !== type) throw new Error(`Your browser cannot encode ${output.toUpperCase()}.`);
    return blob;
  } finally {
    bitmap.close();
  }
}

export async function imagesToPdf(inputs: Input[], settings: Settings, name: string): Promise<Output> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  for (const image of inputs) {
    const blob = await imageBlob(image, 'jpg', { quality: 93 });
    const embedded = await doc.embedJpg(await blob.arrayBuffer());
    const a4 = settings.paper === 'a4';
    const scale = a4 ? Math.min(547 / embedded.width, 794 / embedded.height) : Math.min(0.75, 3000 / Math.max(embedded.width, embedded.height));
    const width = embedded.width * scale;
    const height = embedded.height * scale;
    const page = doc.addPage(a4 ? [595, 842] : [width, height]);
    page.drawImage(embedded, { x: (page.getWidth() - width) / 2, y: (page.getHeight() - height) / 2, width, height });
  }
  return { name, blob: new Blob([(await doc.save()).slice().buffer], { type: 'application/pdf' }) };
}
