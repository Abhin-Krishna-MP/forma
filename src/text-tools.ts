import { bytesBlob } from './archive';
import { cleanHtml, safeXml } from './document-tools';
import type { Input, Output } from './processing';
import type { Settings } from './registry';

const lines = (value: string) => value.replace(/\r\n?/g, '\n').split('\n');

export async function textOperation(id: string, inputs: Input[], settings: Settings, name: string): Promise<Output> {
  const file = inputs[0].file;
  if (file.size > 16 * 1024 ** 2) throw new Error('Text transformations support files up to 16 MB.');
  const source = await file.text();
  let mime = 'text/plain';
  let value: string;
  switch (id) {
    case 'text-markdown':
      value = lines(source).map(line => Array.from(line, char => '!#()*+-.<>[\\]_`|{}~&'.includes(char) ? '\\' + char : char).join('')).join('\n\n');
      mime = 'text/markdown';
      break;
    case 'text-case': value = settings.mode === 'lowercase' ? source.toLowerCase() : source.toUpperCase(); break;
    case 'text-whitespace': value = lines(source).map(line => line.trim().replace(/\s+/gu,' ')).join('\n'); break;
    case 'text-nonempty': value = lines(source).filter(line => line.trim()).join('\n'); break;
    case 'text-reverse': {
      const rows = lines(source);
      const trailing = rows.length > 1 && rows.at(-1) === '';
      if (trailing) rows.pop();
      value = rows.reverse().join('\n') + (trailing ? '\n' : '');
      break;
    }
    case 'text-replace':
      if (!settings.text) throw new Error('Enter the literal text to find.');
      value = source.replaceAll(settings.text, () => settings.replacement ?? '');
      break;
    case 'text-count': {
      const words = [...new Intl.Segmenter(undefined,{ granularity:'word' }).segment(source)].filter(word => word.isWordLike).length;
      const rows = lines(source);
      value = `Words: ${words}\nCharacters: ${[...source].length}\nLines: ${rows.length - (rows.at(-1) === '' ? 1 : 0)}\n`;
      break;
    }
    case 'text-compare': {
      if (inputs.length !== 2 || inputs[1].file.size > 16 * 1024 ** 2) throw new Error('Choose two text files of up to 16 MB each.');
      const before = lines(source);
      const after = lines(await inputs[1].file.text());
      const changes: string[] = [];
      for (let i=0;i<Math.max(before.length,after.length);i++) if (before[i] !== after[i]) changes.push(`Line ${i+1}\n- ${before[i] ?? ''}\n+ ${after[i] ?? ''}`);
      value = changes.join('\n\n') || 'No differences.';
      break;
    }
    case 'text-url': value = encodeURIComponent(source); break;
    case 'text-unurl': value = decodeURIComponent(source.trim()); break;
    case 'text-encoding': value = new TextDecoder(settings.mode || 'utf-8', {fatal:true}).decode(await file.arrayBuffer()); break;
    case 'text-base64': {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pieces: string[] = [];
      for (let offset = 0; offset < bytes.length; offset += 24_576) pieces.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + 24_576))));
      value = pieces.join('');
      break;
    }
    case 'text-unbase64': return {name:name.replace(/\.file$/, '.bin'), blob:bytesBlob(Uint8Array.from(atob(source.trim()), char => char.charCodeAt(0)), 'application/octet-stream')};
    case 'text-html-md': {
      const { NodeHtmlMarkdown } = await import('node-html-markdown');
      value = NodeHtmlMarkdown.translate(await cleanHtml(source));
      mime = 'text/markdown';
      break;
    }
    case 'text-xml': {
      const tree = await safeXml(source, {order:true});
      const { XMLBuilder } = await import('fast-xml-parser');
      value = new XMLBuilder({ignoreAttributes:false,preserveOrder:true,format:true,suppressEmptyNode:true,processEntities:false}).build(tree);
      mime = 'application/xml';
      break;
    }
    case 'text-xml-min':
      await safeXml(source);
      if (/\S\s+</.test(source.replace(/<[^>]*>/g, ''))) throw new Error('Mixed-content XML is not supported by this minifier.');
      value = source.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|>\s+</g, match => match.startsWith('>') ? '><' : match).trim();
      mime = 'application/xml'; break;
    case 'text-xml-json': value = JSON.stringify(await safeXml(source,{decodeEntities:true}),null,2); mime = 'application/json'; break;
    case 'text-json-xml': {
      // JSON property names are data, not element names.
      const { XMLBuilder } = await import('fast-xml-parser');
      const tree = (item: unknown): unknown => item !== null && typeof item === 'object'
        ? Array.isArray(item) ? { item:item.map(tree) } : { entry:Object.entries(item).map(([key,val]) => ({'@_key':key, value:tree(val)})) }
        : { '@_type':item === null ? 'null' : typeof item, '#text':item === null ? '' : String(item) };
      value = new XMLBuilder({ignoreAttributes:false,format:true}).build({data:tree(JSON.parse(source))});
      mime = 'application/xml'; break;
    }
    case 'text-json-yaml':
    case 'text-yaml-json':
    case 'text-yaml':
    case 'text-validate': {
      const yaml = await import('yaml');
      const parsed = inputs[0].format === 'xml' ? await safeXml(source) : inputs[0].format === 'json' ? JSON.parse(source) : yaml.parse(source,{maxAliasCount:30,uniqueKeys:true});
      if (id === 'text-validate') value = `Valid ${inputs[0].format.toUpperCase()} document.\n`;
      else if (id === 'text-yaml-json') { value = JSON.stringify(parsed,null,2); mime = 'application/json'; }
      else { value = yaml.stringify(parsed); mime = 'application/yaml'; }
      break;
    }
    default: throw new Error('Unknown text operation.');
  }
  if (value.length > 48_000_000) throw new Error('The output exceeds the text size limit.');
  return {name, blob:new Blob([value],{type:mime})};
}
