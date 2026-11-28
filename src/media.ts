import type { Input, Output } from './processing';
import type { Format, Settings } from './registry';

const imageMime: Partial<Record<Format, string>> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif' };

export async function decodeImage(input: Input): Promise<ImageBitmap> {
  try {
    if (input.format === 'heic') {
      if (input.file.size > 16 * 1024 ** 2) throw new Error('HEIF decoding accepts files up to 16 MB.');
      const { heicTo } = await import('heic-to/next');
      return heicTo({ blob: input.file, type: 'bitmap' });
    }
    if (input.format === 'tiff') {
      const UTIF = await import('utif');
      const buffer = await input.file.arrayBuffer();
      const page = UTIF.decode(buffer)[0];
      const width = (page?.t256 as number[] | undefined)?.[0] ?? 0;
      const height = (page?.t257 as number[] | undefined)?.[0] ?? 0;
      dimensions(width,height);
      UTIF.decodeImage(buffer,page);
      return await createImageBitmap(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(page)), width, height));
    }
    return await createImageBitmap(input.file.slice(0, input.file.size, imageMime[input.format]));
  } catch (error) {
    throw new Error('This image could not be decoded. Check that your browser and its image decoder support the file.', {cause:error});
  }
}

function dimensions(width: number, height: number) {
  if (width < 1 || height < 1 || width > 12_000 || height > 12_000 || width * height > 40_000_000) throw new Error('The image exceeds the supported dimensions or 40 megapixels.');
}

export async function imageCanvas(input: Input, output: Format, settings: Settings, id = '') {
  const bitmap = await decodeImage(input);
  try {
    dimensions(bitmap.width,bitmap.height);
    let source = [0,0,bitmap.width,bitmap.height];
    if (id === 'image-crop') {
      if (!settings.selection || !/^\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*\d+\s*$/.test(settings.selection)) throw new Error('Enter crop coordinates as x, y, width, height.');
      source = settings.selection.split(',').map(Number);
      if (!source[2] || !source[3] || source[0] + source[2] > bitmap.width || source[1] + source[3] > bitmap.height) throw new Error('The crop rectangle must fit inside the image.');
    }
    const [x,y,sourceWidth,sourceHeight] = source;
    const stretch = id === 'image-resize' && settings.mode === 'stretch';
    const proportional = Math.min(settings.width ? settings.width/sourceWidth : Infinity, settings.height ? settings.height/sourceHeight : Infinity);
    const scale = Number.isFinite(proportional) ? proportional : 1;
    const width = id === 'image-ico' ? 32 : stretch ? settings.width || sourceWidth : Math.max(1,Math.round(sourceWidth*scale));
    const height = id === 'image-ico' ? 32 : stretch ? settings.height || sourceHeight : Math.max(1,Math.round(sourceHeight*scale));
    dimensions(width,height);
    const turn = id === 'image-rotate' ? settings.rotation ?? 90 : 0;
    const swap = turn === 90 || turn === 270;
    const canvas = new OffscreenCanvas(swap ? height : width, swap ? width : height);
    const ctx = canvas.getContext('2d')!;
    if (output === 'jpg' || output === 'bmp' || settings.background) {
      ctx.fillStyle = settings.background || '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(turn * Math.PI / 180);
    if (id === 'image-flip') ctx.scale(settings.mode === 'vertical' ? 1 : -1, settings.mode === 'vertical' ? -1 : 1);
    if (id === 'image-ico') {
      const scale = Math.min(width / sourceWidth, height / sourceHeight);
      const w = sourceWidth * scale, h = sourceHeight * scale;
      ctx.drawImage(bitmap,-w/2,-h/2,w,h);
    } else ctx.drawImage(bitmap,x,y,sourceWidth,sourceHeight,-width / 2,-height / 2,width,height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

export async function imageBlob(input: Input, output: Format, settings: Settings, id = '') {
  const canvas = await imageCanvas(input, output, settings, id);
  if (output === 'ico') {
    const png = await canvas.convertToBlob({type:'image/png'});
    const header = new ArrayBuffer(22), view = new DataView(header);
    view.setUint16(2,1,true); view.setUint16(4,1,true);
    view.setUint8(6,32); view.setUint8(7,32);
    view.setUint16(10,1,true); view.setUint16(12,32,true);
    view.setUint32(14,png.size,true); view.setUint32(18,22,true);
    return new Blob([header,png],{type:'image/x-icon'});
  }
  if (output === 'bmp') {
    const width = canvas.width, height = canvas.height;
    const stride = (width * 3 + 3) & ~3;
    if (stride * height > 64 * 1024 ** 2) throw new Error('BMP export is limited to 64 MB.');
    const pixels = canvas.getContext('2d')!.getImageData(0,0,width,height).data;
    const result = new ArrayBuffer(54 + stride * height), view = new DataView(result);
    view.setUint16(0,0x4d42,true); view.setUint32(2,result.byteLength,true); view.setUint32(10,54,true);
    view.setUint32(14,40,true); view.setInt32(18,width,true); view.setInt32(22,height,true);
    view.setUint16(26,1,true); view.setUint16(28,24,true); view.setUint32(34,stride * height,true);
    const data = new Uint8Array(result);
    for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
      const source = (y*width+x)*4, target = 54 + (height-y-1)*stride + x*3;
      data[target] = pixels[source+2]; data[target+1] = pixels[source+1]; data[target+2] = pixels[source];
    }
    return new Blob([result],{type:'image/bmp'});
  }
  if (output === 'avif' || output === 'tiff') {
    if (canvas.width * canvas.height > 16_000_000) throw new Error('AVIF and TIFF export are limited to 16 megapixels.');
    const pixels = canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height);
    if (output === 'avif') {
      const { default:encode } = await import('@jsquash/avif/encode.js');
      return new Blob([await encode(pixels,{ quality:settings.quality ?? 65, speed:8 })],{type:'image/avif'});
    }
    const { encodeImage } = await import('utif');
    return new Blob([encodeImage(new Uint8Array(pixels.data),canvas.width,canvas.height)],{type:'image/tiff'});
  }
  const type = imageMime[output];
  const blob = await canvas.convertToBlob({ type, quality: (settings.quality ?? 88) / 100 });
  if (!type || blob.type !== type) throw new Error(`Your browser cannot encode ${output.toUpperCase()}.`);
  return blob;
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
