import { describe, expect, it } from 'vitest';
import { detectFormat } from '../src/detect';
import { pageNumbers } from '../src/pdf-pages';
import { accepts, byId, searchTools } from '../src/registry';
import { tableOutput } from '../src/table';

const encode = (text: string) => new TextEncoder().encode(text);

describe('format routing', () => {
  it('prioritizes known binary signatures over file extensions', () => {
    expect(detectFormat(encode('%PDF-1.7'), 'example.txt')).toBe('pdf');
    expect(detectFormat(Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), 'photo.jpg')).toBe('png');
    expect(detectFormat(encode('column,value\na,b'), 'table.csv')).toBe('csv');
    expect(detectFormat(encode('{"test":true}'), 'unknown')).toBe('json');
    expect(detectFormat(Uint8Array.of(0, 0, 0, 0), 'unexpected.csv')).toBe('file');
  });
  it('keeps incompatible formats out of relevant tools', () => {
    expect(accepts(byId.get('merge-pdf')!, 'pdf')).toBe(true);
    expect(accepts(byId.get('merge-pdf')!, 'jpg')).toBe(false);
    expect(searchTools('Excel to CSV')[0].id).toBe('table-csv');
    expect(searchTools('join my images into a PDF')[0].id).toBe('image-pdf');
    expect(searchTools('merg PDFs')[0].id).toBe('merge-pdf');
  });
});

describe('PDF page selection', () => {
  it('retains order and repeated pages', () => expect(pageNumbers('3, 1-2, 3', 3, 8)).toEqual([3, 1, 2, 3]));
  it('rejects invalid or large selections', () => {
    expect(() => pageNumbers('4', 3, 8)).toThrow('between 1 and 3');
    expect(() => pageNumbers('', 40, 36)).toThrow('at most 36');
    expect(() => pageNumbers('', 301, 300)).toThrow('300-page');
  });
});

describe('table conversion', () => {
  it('extracts actual rows and neutralizes spreadsheet formulas in CSV output', async () => {
    const source = new File(['[{"name":"Alpha","value":"=1+1"}]'], 'items.json');
    const result = await tableOutput({ file: source, format: 'json' }, 'csv', {}, 'items.csv');
    expect(await result.blob.text()).toBe('name,value\r\nAlpha,"\'=1+1"');
  });
  it('rejects ambiguous headings', async () => {
    const source = new File(['x,x\n1,2'], 'items.csv');
    await expect(tableOutput({ file: source, format: 'csv' }, 'json', {}, 'items.json')).rejects.toThrow('unique');
  });
});
