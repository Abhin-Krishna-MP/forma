import type { Settings } from './registry';
import type { Input, Output } from './processing';
import { decodeImage } from './media';
import { bytesBlob } from './archive';
import { pageNumbers } from './pdf-pages';

export async function compoundImage(id: string, inputs: Input[], settings: Settings, name: string): Promise<Output[]> {
  if (id === 'image-frames') {
    const {parseGIF,decompressFrame} = await import('gifuct-js');
    const source = await inputs[0].file.arrayBuffer();
    const gif = parseGIF(source);
    const {width,height} = gif.lsd;
    const raw = gif.frames.filter(frame => 'image' in frame);
    if (width*height > 4_000_000 || raw.length > 120) throw new Error('GIF extraction supports up to 4 megapixels and 120 frames.');
    const chosen = new Set(pageNumbers(settings.pages,raw.length,36));
    const canvas = new OffscreenCanvas(width,height), ctx = canvas.getContext('2d',{willReadFrequently:true})!;
    const outputs: Output[] = [];
    let previous: { rect:{left:number;top:number;width:number;height:number}; disposal:number; restore?:ImageData } | undefined;
    for (let i=0;i<Math.max(...chosen);i++) {
      const original = raw[i];
      if (!('image' in original)) continue;
      const {width:w,height:h,left,top} = original.image.descriptor;
      if (w*h > 4_000_000 || left+w > width || top+h > height) throw new Error('GIF frame exceeds the animation canvas.');
      if (previous?.disposal === 2) ctx.clearRect(previous.rect.left,previous.rect.top,previous.rect.width,previous.rect.height);
      if (previous?.disposal === 3 && previous.restore) ctx.putImageData(previous.restore,0,0);
      const frame = decompressFrame(original,gif.gct,true);
      const restore = frame.disposalType === 3 ? ctx.getImageData(0,0,width,height) : undefined;
      const tile = new OffscreenCanvas(w,h);
      tile.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(frame.patch!),w,h),0,0);
      ctx.drawImage(tile,left,top);
      previous = {rect:frame.dims,disposal:frame.disposalType,restore};
      if (chosen.has(i+1)) outputs.push({name:name.replace(/\.png$/,`-frame-${i+1}.png`),blob:await canvas.convertToBlob({type:'image/png'})});
    }
    return outputs;
  }

  if (id === 'image-gif') {
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
    const gif = GIFEncoder(), width = 512, height = 512;
    const canvas = new OffscreenCanvas(width,height), ctx = canvas.getContext('2d',{willReadFrequently:true})!;
    const delay = settings.count ?? 250;
    if (delay < 40 || delay > 2000) throw new Error('Choose a frame duration from 40 to 2,000 ms.');
    for (const input of inputs) {
      const image = await decodeImage(input);
      try {
        ctx.fillStyle = '#fff'; ctx.fillRect(0,0,width,height);
        const scale = Math.min(width/image.width,height/image.height);
        const w = image.width*scale, h = image.height*scale;
        ctx.drawImage(image,(width-w)/2,(height-h)/2,w,h);
        const pixels = ctx.getImageData(0,0,width,height).data;
        const palette = quantize(pixels,256);
        gif.writeFrame(applyPalette(pixels,palette),width,height,{palette,delay});
      } finally { image.close(); }
    }
    gif.finish();
    return [{name,blob:bytesBlob(gif.bytes(),'image/gif')}];
  }

  const columns = settings.count ?? 4;
  if (columns > 8) throw new Error('Choose between one and eight contact sheet columns.');
  const cellW = 260, cellH = 208;
  const width = columns*cellW, height = Math.ceil(inputs.length/columns)*cellH;
  const canvas = new OffscreenCanvas(width,height), ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0,0,width,height);
  ctx.font = '13px sans-serif';
  for (const [index,input] of inputs.entries()) {
    const bmp = await decodeImage(input);
    try {
      const row = Math.floor(index/columns), col = index%columns;
      const scale = Math.min((cellW-16)/bmp.width,(cellH-28)/bmp.height);
      const w = bmp.width*scale,h=bmp.height*scale;
      ctx.drawImage(bmp,col*cellW+(cellW-w)/2,row*cellH+(cellH-23-h)/2,w,h);
      ctx.fillStyle = '#20211f';
      ctx.fillText(input.file.name.slice(0,55),col*cellW+8,(row+1)*cellH-8,cellW-16);
    } finally { bmp.close(); }
  }
  return [{name,blob:await canvas.convertToBlob({type:'image/png'})}];
}
