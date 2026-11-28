import type { Input, Output } from './processing';
import type { Settings } from './registry';
import { bytesBlob, zipEntries, zipOutput } from './archive';
import { pageNumbers } from './pdf-pages';

const mimeDoc = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const mime: Record<string, string> = {
  docx: mimeDoc, pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const markup = new Set(['p','h1','h2','h3','h4','h5','h6','ol','ul','li','blockquote','pre','code','strong','em','del','br','hr','table','thead','tbody','tr','th','td','span','a']);
const blocked = new Set(['script','style','iframe','object','embed','template','svg','math','head']);
type Node = { nodeName:string; value?:string; childNodes?:Node[] };

function escape(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function cleanHtml(source: string, plain = false) {
  const { parseFragment } = await import('parse5');
  function render(node: Node): string {
    if (blocked.has(node.nodeName)) return '';
    if (node.nodeName === '#text') return plain ? node.value ?? '' : escape(node.value ?? '');
    const content = node.childNodes?.map(render).join('') ?? '';
    if (plain) return /^(p|br|div|section|h[1-6]|li|tr|pre|blockquote)$/.test(node.nodeName) ? content + '\n' : content;
    if (!markup.has(node.nodeName)) return content;
    return ['br','hr'].includes(node.nodeName) ? `<${node.nodeName}>` : `<${node.nodeName}>${content}</${node.nodeName}>`;
  }
  return render(parseFragment(source)).trim();
}

export async function markdownToHtml(source: string) {
  const { marked } = await import('marked');
  return cleanHtml(await marked.parse(source));
}

export async function safeXml(source: string, options: { order?: boolean; stripPrefixes?: boolean; decodeEntities?: boolean } = {}) {
  if (source.length > 4_000_000 || /<!\s*(DOCTYPE|ENTITY)\b/i.test(source)) throw new Error('XML exceeds the limit or contains an unsupported declaration.');
  const { XMLParser, XMLValidator } = await import('fast-xml-parser');
  const validation = XMLValidator.validate(source);
  if (validation !== true) throw new Error(validation.err.msg);
  return new XMLParser({ ignoreAttributes:false, preserveOrder:options.order, removeNSPrefix:options.stripPrefixes, parseTagValue:false, processEntities:options.decodeEntities ?? false }).parse(source);
}

async function officeParagraphs(source: string, prefix: string) {
  type Tag = Record<string, Tag[] | string | Record<string,string>>;
  const tree: Tag[] = await safeXml(source, { order:true,decodeEntities:true });
  function text(nodes: Tag[]): string {
    return nodes.flatMap(node => Object.entries(node).map(([tag,value]) => {
      if (tag === '#text') return typeof value === 'string' ? value : '';
      if (tag === prefix + ':tab') return '\t';
      if (tag === prefix + ':br') return '\n';
      return Array.isArray(value) ? text(value) : '';
    })).join('');
  }
  function paragraphs(nodes: Tag[]): string[] {
    return nodes.flatMap(node => Object.entries(node).flatMap(([tag,value]) => Array.isArray(value) ? tag === prefix + ':p' ? [text(value)] : paragraphs(value) : []));
  }
  return paragraphs(tree).join('\n');
}

export async function officeOperation(id: string, input: Input, settings: Settings, name: string): Promise<Output> {
  const file = input.file;
  if (file.size > 16 * 1024 ** 2) throw new Error('Document tools support files up to 16 MB.');
  if (['text-pdf','markdown-pdf','html-pdf','document-docx','document-md-docx','document-md-html'].includes(id)) {
    let text = await file.text();
    if (text.length > 1_000_000) throw new Error('Document text supports up to one million characters.');
    if (id === 'document-md-html') {
      const html = await markdownToHtml(text);
      return { name, blob: new Blob(['<!doctype html><html lang="en"><meta charset="utf-8"><title>Converted Markdown</title><body>',html,'</body></html>'], {type:'text/html'}) };
    }
    if (input.format === 'md') text = await cleanHtml(await markdownToHtml(text), true);
    if (input.format === 'html') text = await cleanHtml(text, true);
    if (id.endsWith('-pdf')) return (await import('./expanded-pdf')).printableText(text,name);
    const { Document, Packer, Paragraph } = await import('docx');
    const children = text.replace(/\r\n?/g,'\n').split('\n').map(line => new Paragraph(line));
    if (children.length > 15_000) throw new Error('Word generation supports up to 15,000 paragraphs.');
    const doc = new Document({ sections:[{ children }] });
    return {name, blob:await Packer.toBlob(doc)};
  }
  const entries = zipEntries(new Uint8Array(await file.arrayBuffer()));
  const byName = new Map(entries.map(item => [item.path,item]));
  const namespace = input.format === 'docx' ? 'word' : input.format === 'pptx' ? 'ppt' : 'xl';
  if (!byName.has('[Content_Types].xml') || !byName.has({word:'word/document.xml',ppt:'ppt/presentation.xml',xl:'xl/workbook.xml'}[namespace])) throw new Error('The file is missing required Office package parts.');
  const decode = (entry: (typeof entries)[number]) => new TextDecoder().decode(entry.unpack());
  if (id.endsWith('-images')) {
    return zipOutput(name, entries.filter(entry => entry.path.startsWith(namespace + '/media/') && /\.(?:png|jpe?g|bmp|gif|webp|tiff?)$/i.test(entry.path)).map(entry => [entry.path.split('/').pop()!,entry.unpack()]));
  }
  if (id === 'document-metadata') {
    const props = byName.get('docProps/core.xml');
    const metadata = props ? await safeXml(decode(props), {stripPrefixes:true,decodeEntities:true}) : {};
    return {name, blob:new Blob([JSON.stringify(metadata,null,2)], {type:'application/json'})};
  }
  if (id === 'document-strip') {
    const { zipSync } = await import('fflate');
    const packageFiles: Record<string,Uint8Array> = Object.create(null);
    const encoder = new TextEncoder();
    for (const entry of entries) {
      if (entry.path.endsWith('/')) continue;
      if (entry.path === 'docProps/core.xml') packageFiles[entry.path] = encoder.encode('<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"/>');
      else if (entry.path === 'docProps/custom.xml') packageFiles[entry.path] = encoder.encode('<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties"/>');
      else if (entry.path === 'docProps/app.xml') packageFiles[entry.path] = encoder.encode('<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"/>');
      else packageFiles[entry.path] = entry.unpack();
    }
    return {name: name.replace(/\.file$/, '.' + input.format), blob:bytesBlob(zipSync(packageFiles), mime[input.format])};
  }
  let contents: string;
  if (id === 'slides-text') {
    const slides = entries.filter(entry => /^ppt\/slides\/slide\d+\.xml$/.test(entry.path)).sort((a,b) => a.path.localeCompare(b.path, undefined, { numeric:true }));
    if (!slides.length) throw new Error('No slides were found.');
    const pages = pageNumbers(settings.pages, slides.length, 100);
    contents = (await Promise.all(pages.map(async index => `Slide ${index}\n${await officeParagraphs(decode(slides[index - 1]), 'a')}`))).join('\n\n');
  } else {
    contents = await officeParagraphs(decode(byName.get('word/document.xml')!), 'w');
  }
  if (!contents.trim()) throw new Error('No editable text was found.');
  return {name, blob:new Blob([contents], {type:'text/plain'})};
}
