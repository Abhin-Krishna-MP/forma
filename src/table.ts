import type { Input, Output } from './processing';
import type { Format, Settings } from './registry';

type Cell = string | number | boolean | Date | null;
const maxRows = 30_000;
const maxCells = 500_000;
const xlsxMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function checkWorkbook(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  let end = view.byteLength - 22;
  for (; end >= Math.max(0, view.byteLength - 65_557); end--) {
    if (view.getUint32(end, true) === 0x06054b50 && end + 22 + view.getUint16(end + 20, true) === view.byteLength) break;
  }
  if (end < Math.max(0, view.byteLength - 65_557)) throw new Error('The Excel archive is damaged.');
  const entries = view.getUint16(end + 10, true);
  let position = view.getUint32(end + 16, true);
  if (entries > 1_000 || view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) throw new Error('This Excel archive exceeds the supported limits.');
  let total = 0;
  let workbook = false;
  const names = new TextDecoder();
  for (let i = 0; i < entries; i++) {
    if (position + 46 > end || view.getUint32(position, true) !== 0x02014b50) throw new Error('The Excel archive is damaged.');
    const nameSize = view.getUint16(position + 28, true);
    if (position + 46 + nameSize > end) throw new Error('The Excel archive is damaged.');
    const name = names.decode(new Uint8Array(buffer, position + 46, nameSize));
    workbook ||= name === 'xl/workbook.xml';
    total += view.getUint32(position + 24, true);
    if (total > 64 * 1024 ** 2) throw new Error('The Excel archive expands beyond the 64 MB limit.');
    position += 46 + nameSize + view.getUint16(position + 30, true) + view.getUint16(position + 32, true);
  }
  if (!workbook) throw new Error('This ZIP does not contain an Excel workbook.');
}

function validateRows(rows: Cell[][]) {
  if (!rows.length || !rows[0].length) throw new Error('The selected table is empty.');
  if (rows.length > maxRows || rows.some(row => row.length > 512) || rows.reduce((total, row) => total + row.length, 0) > maxCells) {
    throw new Error('Limit the table to 30,000 rows, 512 columns, and 500,000 cells.');
  }
  return rows;
}

async function readRows(input: Input, sheet?: string): Promise<Cell[][]> {
  if (input.file.size > 16 * 1024 ** 2) throw new Error('Tabular conversions support files up to 16 MB.');
  if (input.format === 'xlsx') {
    const buffer = await input.file.arrayBuffer();
    checkWorkbook(buffer);
    const { default: readWorkbook } = await import('read-excel-file/browser');
    const sheets = await readWorkbook(new Blob([buffer]));
    const name = sheet?.trim();
    const selection = name ? sheets.find(item => item.sheet === name) : sheets[0];
    if (!selection) throw new Error(`Choose an available worksheet: ${sheets.slice(0, 12).map(item => item.sheet).join(', ')}.`);
    return validateRows(selection.data as Cell[][]);
  }
  const source = await input.file.text();
  if (input.format === 'json') {
    const value: unknown = JSON.parse(source);
    if (!Array.isArray(value) || !value.length || value.length >= maxRows || value.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
      throw new Error('Use a non-empty JSON array of objects for spreadsheet export.');
    }
    const records = value as Record<string, unknown>[];
    const keys = [...new Set(records.flatMap(Object.keys))];
    if (keys.length > 512 || (records.length + 1) * keys.length > maxCells) throw new Error('This JSON table exceeds the supported cell limit.');
    const rows = records.map(record => keys.map(key => {
      const value = Object.hasOwn(record, key) ? record[key] : null;
      return typeof value === 'object' && value !== null ? JSON.stringify(value) : value as Cell;
    }));
    return validateRows([keys, ...rows]);
  }
  const { default: Papa } = await import('papaparse');
  const result = Papa.parse<string[]>(source, { delimiter: input.format === 'tsv' ? '\t' : ',', skipEmptyLines: true });
  if (result.errors.length) throw new Error(`Invalid delimited data: ${result.errors[0].message}`);
  return validateRows(result.data);
}

export async function tableOutput(input: Input, format: Format, settings: Settings, name: string): Promise<Output> {
  const rows = await readRows(input, settings.sheet);
  if (format === 'csv' || format === 'tsv') {
    const { default: Papa } = await import('papaparse');
    const text = Papa.unparse(rows, { delimiter: format === 'tsv' ? '\t' : ',', escapeFormulae: true });
    return { name, blob: new Blob([text], { type: format === 'tsv' ? 'text/tab-separated-values' : 'text/csv' }) };
  }
  if (format === 'json') {
    const [header, ...body] = rows;
    const keys = header.map(value => String(value ?? '').trim());
    if (keys.some(key => !key) || new Set(keys).size !== keys.length || body.some(row => row.length > keys.length)) {
      throw new Error('Use unique, non-empty column headings and include a heading for every column.');
    }
    const objects = body.map(row => Object.fromEntries(keys.map((key, i) => [key, row[i] ?? null])));
    return { name, blob: new Blob([JSON.stringify(objects, null, 2)], { type: 'application/json' }) };
  }
  const { default: writeWorkbook } = await import('write-excel-file/browser');
  const blob = await writeWorkbook(rows.map(row => row.map(value => value === null ? null : { value }))).toBlob();
  return { name, blob: new Blob([blob], { type: xlsxMime }) };
}
