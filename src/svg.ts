import type { ConvertRequest, Output } from './processing';
import { basename } from './registry';
import { safeFile } from './archive';

const svgNs = 'http://www.w3.org/2000/svg';
const allowed = new Set(['svg','g','path','rect','line','circle','ellipse','polyline','polygon','text','tspan','title','desc','defs','linearGradient','radialGradient','stop','clipPath']);
const attributes = new Set('viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-opacity stroke-dasharray opacity transform id offset stop-color stop-opacity gradientUnits gradientTransform fx fy text-anchor dominant-baseline font-size font-family font-weight clip-path clip-rule preserveAspectRatio'.split(' '));
export async function rasterizeSvg(request:ConvertRequest,signal:AbortSignal):Promise<Output[]> {
  const input = request.inputs[0].file;
  if (input.size > 2*1024**2) throw new Error('SVG rasterization supports files up to 2 MB.');
  const text = await input.text();
  if (/<!\s*(?:doctype|entity)\b/i.test(text)) throw new Error('SVG document declarations are unsupported.');
  const doc = new DOMParser().parseFromString(text,'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.localName !== 'svg' || svg.namespaceURI !== svgNs || doc.querySelector('parsererror')) throw new Error('This file is not valid SVG markup.');
  const sanitized = document.implementation.createDocument(svgNs,'svg');
  let elements = 0;
  function copy(source:Element,target:Element,depth=0) {
    if (++elements > 15_000 || depth > 80) throw new Error('This SVG is too complex to rasterize safely.');
    for (const attr of source.attributes) {
      if (!attributes.has(attr.localName) || attr.namespaceURI || attr.value.length > 250_000) continue;
      if (/url\s*\(/i.test(attr.value) && !/^url\(#[A-Za-z0-9_.:-]+\)$/.test(attr.value)) throw new Error('External SVG resources are unsupported.');
      target.setAttribute(attr.localName,attr.value);
    }
    for (const child of source.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) target.append(sanitized.createTextNode(child.textContent ?? ''));
      if (!(child instanceof Element)) continue;
      if (!allowed.has(child.localName) || child.namespaceURI !== svgNs) throw new Error(`Unsupported SVG element: ${child.localName}.`);
      const converted = sanitized.createElementNS(svgNs,child.localName);
      target.append(converted);
      copy(child,converted,depth+1);
    }
  }
  copy(svg,sanitized.documentElement);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(sanitized)],{type:'image/svg+xml'}));
  try {
    signal.throwIfAborted();
    const image = new Image();
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    const width = request.settings.width || image.naturalWidth;
    const height = Math.round(image.naturalHeight * width / image.naturalWidth);
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width<1 || height<1 || width>12000 || height>12000 || width*height>24_000_000) throw new Error('The output image exceeds supported dimensions.');
    const canvas = new OffscreenCanvas(width,height);
    canvas.getContext('2d')!.drawImage(image,0,0,width,height);
    const stem = safeFile(request.name?.trim().replace(/\.png$/i,'') || basename(input.name));
    return [{name:stem+'.png',blob:await canvas.convertToBlob({type:'image/png'})}];
  } finally { URL.revokeObjectURL(url); }
}
