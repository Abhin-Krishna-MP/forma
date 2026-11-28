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
    const sheets = await readSheets(input.file);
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

async function readSheets(file: File) {
  if (file.size > 16 * 1024 ** 2) throw new Error('Tabular conversions support files up to 16 MB.');
  const buffer = await file.arrayBuffer();
  checkWorkbook(buffer);
  const {default:readWorkbook} = await import('read-excel-file/browser');
  return readWorkbook(new Blob([buffer]));
}

export async function tableOutput(input: Input, format: Format, settings: Settings, name: string): Promise<Output> {
  return writeRows(await readRows(input, settings.sheet), format, name);
}

export async function writeRows(rows: Cell[][], format: Format, name: string): Promise<Output> {
  validateRows(rows);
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

export async function expandedTable(id: string, inputs: Input[], settings: Settings, name: string): Promise<Output> {
  if (id === 'table-xml') {
    const {safeXml} = await import('./document-tools');
    const {file} = inputs[0];
    if (file.size > 4 * 1024 ** 2) throw new Error('XML tables must be 4 MB or smaller.');
    const tree: unknown = await safeXml(await file.text(),{decodeEntities:true});
    function at(value: unknown, path: string): unknown {
      return path.split('.').reduce((node:unknown,key) => node !== null && typeof node === 'object' && Object.hasOwn(node,key) ? (node as Record<string,unknown>)[key] : undefined,value);
    }
    const columns = settings.text?.split(',').map(value => value.trim()).filter(Boolean) ?? [];
    if (!settings.selection?.trim() || !columns.length || columns.length > 512) throw new Error('Enter the record path and comma-separated field paths.');
    const node = at(tree,settings.selection.trim());
    const items = Array.isArray(node) ? node : node && typeof node === 'object' ? [node] : [];
    if (!items.length || items.length > maxRows || items.length * columns.length > maxCells) throw new Error('The record path did not match a bounded table.');
    return writeRows([columns,...items.map(item => columns.map(column => {
      const value = at(item,column);
      return value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    }))], 'csv',name);
  }
  if (id === 'table-all-csv') {
    const {safeFile,zipOutput} = await import('./archive');
    const sheets = await readSheets(inputs[0].file);
    if (!sheets.length || sheets.length > 64) throw new Error('This export supports up to 64 worksheets.');
    const files: [string,Uint8Array][] = [];
    for (const sheet of sheets) {
      const filename = safeFile(sheet.sheet) + '.csv';
      const csv = await writeRows(sheet.data as Cell[][],'csv',filename);
      files.push([filename,new Uint8Array(await csv.blob.arrayBuffer())]);
    }
    return zipOutput(name,files);
  }
  let rows = await readRows(inputs[0],settings.sheet);
  if (id === 'table-combine') {
    const header = JSON.stringify(rows[0]);
    for (const input of inputs.slice(1)) {
      const other = await readRows(input,settings.sheet);
      if (JSON.stringify(other[0]) !== header) throw new Error(`Column headings do not match in ${input.file.name}.`);
      rows = validateRows(rows.concat(other.slice(1)));
    }
  } else if (id === 'table-dedupe') {
    const seen = new Set<string>();
    rows = [rows[0],...rows.slice(1).filter(row => {
      const key = JSON.stringify(row);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })];
  } else if (id === 'table-clean' || id === 'table-transpose') {
    const width = rows.reduce((largest,row) => Math.max(largest,row.length),0);
    if (id === 'table-transpose') {
      if (rows.length > 512 || width * rows.length > maxCells) throw new Error('Transposed data would exceed the column limit.');
      rows = Array.from({length:width},(_,col) => rows.map(row => row[col] ?? null));
    } else {
      const nonempty = (value:Cell|undefined) => value !== null && value !== undefined && String(value).trim() !== '';
      const columns = Array.from({length:width},(_,index) => index).filter(index => rows.some(row => nonempty(row[index])));
      rows = rows.filter(row => row.some(nonempty)).map(row => columns.map(index => row[index] ?? null));
    }
  } else if (id === 'table-rename') {
    const mapping:unknown = JSON.parse(settings.text || '{}');
    if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping) || !Object.keys(mapping).length) throw new Error('Enter a JSON map of existing and new column names.');
    const labels = new Set(rows[0].map(cell=>String(cell ?? '')));
    for (const [key,value] of Object.entries(mapping)) if (!labels.has(key) || typeof value!=='string' || !value.trim()) throw new Error('Every rename must match an existing column and supply a new name.');
    rows = [rows[0].map(cell=>Object.hasOwn(mapping,String(cell ?? '')) ? (mapping as Record<string,string>)[String(cell ?? '')] : cell),...rows.slice(1)];
  } else if (id === 'table-range') {
    const match = /^([a-z]{1,3})([1-9]\d*):([a-z]{1,3})([1-9]\d*)$/i.exec(settings.selection?.trim() ?? '');
    if (!match) throw new Error('Enter a rectangle such as A1:D20.');
    const column = (value:string)=>[...value.toUpperCase()].reduce((total,letter)=>total*26 + letter.charCodeAt(0)-64,0);
    const from=column(match[1]), to=column(match[3]), first=Number(match[2]), last=Number(match[4]);
    if (from>to || first>last || last>rows.length || to>512 || (to-from+1)*(last-first+1)>maxCells) throw new Error('The selected range exceeds the table or cell limits.');
    rows = rows.slice(first-1,last).map(row=>Array.from({length:to-from+1},(_,i)=>row[from-1+i] ?? null));
  } else if (id === 'table-columns' || id === 'table-sort') {
    const selected = settings.selection?.split(',').map(value => value.trim()).filter(Boolean) ?? [];
    const indices = selected.map(column => rows[0].findIndex(value => String(value ?? '').trim() === column));
    if (!indices.length || indices.some(index => index < 0)) throw new Error('Enter existing column headings.');
    if (id === 'table-columns') rows = rows.map(row => indices.map(index => row[index] ?? null));
    else rows = [rows[0],...rows.slice(1).sort((a,b) => String(a[indices[0]] ?? '').localeCompare(String(b[indices[0]] ?? ''),undefined,{numeric:true}))];
  }
  return writeRows(rows,'xlsx',name);
}
