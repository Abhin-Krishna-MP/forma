import { accepts, basename, byId, maxBatchFiles, maxBatchSize, maxFileSize, type Settings } from './registry';
import { expandedOperations } from './expanded-registry';
import { identify } from './detect';
import type { ConvertRequest, Output, WorkerMessage } from './processing';

const expandedIds = new Set(expandedOperations.map(tool => tool.id));
const send = (data: WorkerMessage) => self.postMessage(data);
const stage = (label: string) => send({ type: 'stage', label });
// eslint-disable-next-line no-control-regex
const safeName = (name: string) => name.replace(/[\\/\u0000-\u001f\u007f]/g, '_').trim().slice(0, 140).replace(/^\.+$/, '') || 'file';

function validate(settings: Settings) {
  if (settings.count !== undefined && (!Number.isInteger(settings.count) || settings.count < 1 || settings.count > 2000)) throw new Error('Enter a whole number from 1 to 2,000.');
  if ([settings.text,settings.replacement,settings.selection,settings.mode].some(value => value && value.length > 16000)) throw new Error('A setting exceeds 16,000 characters.');
  if (settings.height !== undefined && (!Number.isInteger(settings.height) || settings.height<1 || settings.height>12000)) throw new Error('Enter a height from 1 to 12,000.');
  if (settings.width !== undefined && (!Number.isInteger(settings.width) || settings.width < 1 || settings.width > 12_000)) throw new Error('Enter a width from 1 to 12,000 pixels.');
  if (settings.quality !== undefined && (!Number.isFinite(settings.quality) || settings.quality < 1 || settings.quality > 100)) throw new Error('Choose a quality from 1 to 100.');
  if (settings.zoom !== undefined && (!Number.isFinite(settings.zoom) || settings.zoom < 0.5 || settings.zoom > 3)) throw new Error('Choose a scale from 0.5× to 3×.');
  if (settings.rotation !== undefined && ![0, 90, 180, 270].includes(settings.rotation)) throw new Error('Choose a supported rotation.');
  if (settings.background && !/^#[a-f\d]{6}$/i.test(settings.background)) throw new Error('Enter a six-digit background color.');
}

async function run(request: ConvertRequest): Promise<Output[]> {
  const { operation: id, inputs } = request;
  const operation = byId.get(id);
  if (!operation || operation.execution === 'server' || !inputs.length || inputs.length > (id === 'create-zip' ? 128 : maxBatchFiles) || (!operation.batch && inputs.length !== 1)) throw new Error('Choose a supported operation and compatible files.');
  if (inputs.some(({ file }) => file.size > maxFileSize) || inputs.reduce((size, input) => size + input.file.size, 0) > maxBatchSize) throw new Error('This batch exceeds the size limit.');
  const settings = { ...operation.defaults, ...request.settings };
  validate(settings);
  stage('Checking files');
  for (const { file, format } of inputs) {
    if (!accepts(operation, format) || operation.accepts !== 'any' && await identify(file) !== format) throw new Error(`${file.name} is incompatible with ${operation.title}.`);
  }
  const input = inputs[0];
  const name = `${safeName(request.name?.trim().replace(new RegExp(`\\.${operation.output}$`, 'i'), '') || (inputs.length > 1 ? operation.id : id === 'archive-gzip' ? input.file.name : basename(input.file.name)))}.${operation.output}`;
  stage('Processing on your device');
  if (id === 'image-pdf') return [await (await import('./media')).imagesToPdf(inputs, settings, name)];
  if (id === 'merge-pdf' || id === 'split-pdf' || id === 'organize-pdf') return (await import('./pdf')).manipulatePdf(inputs, id, settings, name);
  if (expandedIds.has(id)) {
    if (id.startsWith('pdf-')) return (await import('./expanded-pdf')).pdfTools(id,inputs,settings,name);
    if (id.startsWith('archive-')) return (await import('./archive')).archiveOperation(id,inputs,settings,name);
    if (id.startsWith('utility-')) return [await (await import('./file-utilities')).fileUtility(id,inputs,settings,name)];
    if (id.startsWith('document-') || id.startsWith('slides-') || ['text-pdf','markdown-pdf','html-pdf'].includes(id)) return [await (await import('./document-tools')).officeOperation(id,input,settings,name)];
    if (id.startsWith('text-')) return [await (await import('./text-tools')).textOperation(id,inputs,settings,name)];
    if (id.startsWith('table-')) return [await (await import('./table')).expandedTable(id,inputs,settings,name)];
    if (id === 'image-inspect') {
      const bitmap = await (await import('./media')).decodeImage(input);
      try {
        return [{name,blob:new Blob([JSON.stringify({format:input.format,width:bitmap.width,height:bitmap.height,bytes:input.file.size},null,2)],{type:'application/json'})}];
      } finally {bitmap.close();}
    }
    if (['image-contact','image-gif','image-frames'].includes(id)) return (await import('./image-extras')).compoundImage(id,inputs,settings,name);
  }
  if (id.startsWith('image-')) return [{ name, blob: await (await import('./media')).imageBlob(input, operation.output, settings, id) }];
  if (id.startsWith('table-')) return [await (await import('./table')).tableOutput(input, operation.output, settings, name)];
  if (id === 'create-zip') {
    const { zipSync } = await import('fflate');
    const archive: Record<string, Uint8Array> = Object.create(null);
    for (const { file } of inputs) {
      const original = safeName(file.name);
      let entry = original;
      let i = 2;
      while (Object.hasOwn(archive, entry)) entry = `${i++}-${original}`;
      archive[entry] = new Uint8Array(await file.arrayBuffer());
    }
    return [{ name, blob: new Blob([zipSync(archive, { level: 3 }).slice().buffer], { type: 'application/zip' }) }];
  }
  if (id === 'sha256') {
    const hash = await crypto.subtle.digest('SHA-256', await input.file.arrayBuffer());
    const hex = Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('');
    return [{ name, blob: new Blob([`${hex}\n`], { type: 'text/plain' }) }];
  }
  const contents = await input.file.text();
  if (operation.output === 'json') {
    const data: unknown = JSON.parse(contents);
    return [{ name, blob: new Blob([JSON.stringify(data, null, id === 'format-json' ? 2 : 0)], { type: 'application/json' }) }];
  }
  const lines = contents.replace(/\r\n?/g, '\n').split('\n');
  const endsInNewline = lines.at(-1) === '';
  if (endsInNewline) lines.pop();
  const output = id === 'sort-lines' ? [...lines].sort() : [...new Set(lines)];
  return [{ name, blob: new Blob([output.join('\n') + (endsInNewline ? '\n' : '')], { type: 'text/plain' }) }];
}

self.onmessage = ({ data }: MessageEvent<ConvertRequest>) => {
  void run(data).then(outputs => send({ type: 'done', outputs })).catch((error: unknown) => {
    const raw = error instanceof Error ? error.message : '';
    const message = /encrypted|password/i.test(raw) ? 'This file is password-protected. Open an unlocked copy and retry.' : raw || 'The file could not be processed. Check that it opens in its original application.';
    send({ type: 'error', message: message.slice(0, 320) });
  });
};
