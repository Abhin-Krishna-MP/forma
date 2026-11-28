import { describe, expect, it } from 'vitest';
import { zipSync, unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream, StandardFonts } from 'pdf-lib';
import { pdfTools, printableText } from '../src/expanded-pdf';
import { archiveOperation, zipEntries } from '../src/archive';
import { officeOperation } from '../src/document-tools';
import { expandedTable } from '../src/table';
import { textOperation } from '../src/text-tools';
import { fileUtility } from '../src/file-utilities';
import { type Format, operations } from '../src/registry';
import type { Input } from '../src/processing';

function input(content: string | Uint8Array, format:Format, name = 'sample.'+format):Input {
  return {file:new File([typeof content === 'string' ? content : new Uint8Array(content).buffer],name),format};
}
async function pdfFixture() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const width of [300,400,500]) doc.addPage([width,240]).drawText('Fixture',{font,x:30,y:70});
  doc.setTitle('A private title');
  doc.getForm().createTextField('Name').addToPage(doc.getPage(0),{x:40,y:88,width:100,height:20});
  return input(await doc.save(),'pdf');
}
function pageOperators(pdf: PDFDocument) {
  const entries = pdf.getPage(0).node.Contents();
  const streams = entries instanceof PDFArray ? entries.asArray().map(ref=>pdf.context.lookup(ref)) : [entries];
  return streams.map(stream=>stream instanceof PDFRawStream ? new TextDecoder().decode(decodePDFRawStream(stream).decode()) : '').join('\n');
}
describe('expanded PDF operations',()=>{
  it('changes crop boxes, form values, page order, and page group counts',async()=>{
    const source=await pdfFixture();
    const crop=await pdfTools('pdf-crop',[source],{pages:'2',width:15},'crop.pdf');
    const cropped=await PDFDocument.load(await crop[0].blob.arrayBuffer());
    expect(cropped.getPage(1).getCropBox()).toEqual({x:15,y:15,width:370,height:210});
    expect(cropped.getPage(0).getCropBox().width).toBe(300);
    const filled=await pdfTools('pdf-fill',[source],{text:'{"Name":"Ada"}'},'filled.pdf');
    const fill=await PDFDocument.load(await filled[0].blob.arrayBuffer());
    expect(fill.getForm().getTextField('Name').getText()).toBe('Ada');
    const flattened=await pdfTools('pdf-flatten',[input(new Uint8Array(await filled[0].blob.arrayBuffer()),'pdf')],{},'flat.pdf');
    expect((await PDFDocument.load(await flattened[0].blob.arrayBuffer())).getForm().getFields()).toHaveLength(0);
    const rev=await pdfTools('pdf-reverse',[source],{},'rev.pdf');
    expect((await PDFDocument.load(await rev[0].blob.arrayBuffer())).getPages().map(page=>page.getWidth())).toEqual([500,400,300]);
    const groups=await pdfTools('pdf-group',[source],{count:2},'groups.pdf');
    expect(await Promise.all(groups.map(async output=>(await PDFDocument.load(await output.blob.arrayBuffer())).getPageCount()))).toEqual([2,1]);
    const mix=await pdfTools('pdf-combine',[source,source],{selection:'2:3; 1:1-2'},'mix.pdf');
    expect((await PDFDocument.load(await mix[0].blob.arrayBuffer())).getPages().map(page=>page.getWidth())).toEqual([500,300,400]);
  });
  it('writes content and removes standard metadata',async()=>{
    const source=await pdfFixture();
    const metadata=await pdfTools('pdf-metadata',[source],{},'meta.json');
    expect(JSON.parse(await metadata[0].blob.text()).title).toBe('A private title');
    const stripped=await pdfTools('pdf-strip',[source],{},'strip.pdf');
    expect((await PDFDocument.load(await stripped[0].blob.arrayBuffer(),{updateMetadata:false})).getTitle()).toBeUndefined();
    const fields=await pdfTools('pdf-fields',[source],{},'fields.json');
    expect(JSON.parse(await fields[0].blob.text())).toEqual([{name:'Name',type:'PDFTextField'}]);
    for (const [id,settings] of [['pdf-number',{}],['pdf-watermark',{text:'DRAFT'}],['pdf-header',{text:'Header',replacement:'Footer'}],['pdf-blank',{count:2}],['pdf-pack',{}]] as const) {
      const [output]=await pdfTools(id,[source],settings,'output.pdf');
      const pdf = await PDFDocument.load(await output.blob.arrayBuffer());
      expect(pdf.getPageCount()).toBe(id==='pdf-blank'?5:3);
      const textHex = id === 'pdf-watermark' ? '4452414654' : id === 'pdf-header' ? '486561646572' : id === 'pdf-number' ? '31' : '46697874757265';
      expect(pageOperators(pdf).toLowerCase()).toContain(textHex.toLowerCase());
    }
    const watermark = input(await readFile(new URL('./fixtures/malayalam.png',import.meta.url)),'png');
    const [overlaid] = await pdfTools('pdf-image-mark',[source,watermark],{pages:'1'},'marked.pdf');
    expect(pageOperators(await PDFDocument.load(await overlaid.blob.arrayBuffer()))).toMatch(/Image[^ ]* Do/);
    const resized=await pdfTools('pdf-size',[source],{width:250,height:200,pages:'1'},'resized.pdf');
    const sized=await PDFDocument.load(await resized[0].blob.arrayBuffer());
    expect(sized.getPage(0).getSize()).toEqual({width:250,height:200});
    const exported=await printableText('Example document\nWith two lines.','x.pdf');
    expect((await PDFDocument.load(await exported.blob.arrayBuffer())).getPageCount()).toBe(1);
  });
});
describe('archives and file utilities',()=>{
  it('round-trips ZIP entries, gzip and USTAR and rejects traversal',async()=>{
    const files=[input('apple','txt','apple.txt'),input('pear','txt','pear.txt')];
    const zip=zipSync({'records/apple.txt':new TextEncoder().encode('apple'),'pear.txt':new TextEncoder().encode('pear')});
    const archive=input(zip,'zip');
    const [selected]=await archiveOperation('archive-unzip',[archive],{selection:'records/apple.txt'},'x.file');
    expect(selected.name).toBe('apple.txt');
    expect(await selected.blob.text()).toBe('apple');
    const [list]=await archiveOperation('archive-list',[archive],{},'x.json');
    expect(JSON.parse(await list.blob.text())).toEqual(expect.arrayContaining([expect.objectContaining({path:'pear.txt',size:4})]));
    const [tar]=await archiveOperation('archive-tar',files,{},'x.tar');
    const extracted=await archiveOperation('archive-untar',[input(new Uint8Array(await tar.blob.arrayBuffer()),'tar')],{},'x.file');
    expect(await Promise.all(extracted.map(file=>file.blob.text()))).toEqual(['apple','pear']);
    const [gzip]=await archiveOperation('archive-gzip',[files[0]],{},'apple.txt.gz');
    const [unzipped]=await archiveOperation('archive-gunzip',[input(new Uint8Array(await gzip.blob.arrayBuffer()),'gz','apple.txt.gz')],{},'x.file');
    expect([unzipped.name,await unzipped.blob.text()]).toEqual(['apple.txt','apple']);
    expect(()=>zipEntries(zipSync({'../private':new Uint8Array([1])}))).toThrow('unsafe path');
  });
  it('verifies digests, distinguishes duplicates and renames without changing bytes',async()=>{
    const files=[input('apple','txt','a.txt'),input('apple','txt','b.txt'),input('pear','txt','c.txt')];
    const report=await fileUtility('utility-dupes',files,{},'r.json');
    expect(JSON.parse(await report.blob.text()).duplicates[0].files).toEqual(['a.txt','b.txt']);
    const info=await fileUtility('utility-info',files,{},'r.json');
    expect(JSON.parse(await info.blob.text()).totalBytes).toBe(14);
    const hash=(await (await fileUtility('utility-sha512',[files[0]],{},'hash.txt')).blob.text()).trim();
    expect(hash).toHaveLength(128);
    expect(await (await fileUtility('utility-verify',[files[0]],{text:hash},'verify.txt')).blob.text()).toContain('Checksum matches');
    const renamed=await fileUtility('utility-rename',files,{text:'fruit'},'r.zip');
    expect(new TextDecoder().decode(unzipSync(new Uint8Array(await renamed.blob.arrayBuffer()))['fruit-001.txt'])).toBe('apple');
  });
});
describe('text, Office and tables',()=>{
  it('round-trips value tables and maps XML by explicit paths',async()=>{
    const a=input('name,count\nAda,2\nAda,2\nLin,3','csv');
    const result=await expandedTable('table-dedupe',[a],{},'clean.xlsx');
    const {default:read}=await import('read-excel-file/node');
    expect((await read(Buffer.from(await result.blob.arrayBuffer())))[0].data).toEqual([['name','count'],['Ada','2'],['Lin','3']]);
    const roundTrip=input(new Uint8Array(await result.blob.arrayBuffer()),'xlsx');
    for (const [id,inputs,settings] of [
      ['table-combine',[a,a],{}],['table-sheet',[roundTrip],{}],['table-clean',[a],{}],
      ['table-transpose',[a],{}],['table-columns',[a],{selection:'count'}],['table-sort',[a],{selection:'name'}],
    ] as const) {
      const updated=await expandedTable(id,[...inputs],settings,'r.xlsx');
      expect((await read(Buffer.from(await updated.blob.arrayBuffer())))[0].data.length).toBeGreaterThan(1);
    }
    const renamed=await expandedTable('table-rename',[a],{text:'{"name":"Person"}'},'rename.xlsx');
    expect((await read(Buffer.from(await renamed.blob.arrayBuffer())))[0].data[0]).toEqual(['Person','count']);
    const range=await expandedTable('table-range',[a],{selection:'A2:B3'},'range.xlsx');
    expect((await read(Buffer.from(await range.blob.arrayBuffer())))[0].data).toEqual([['Ada','2'],['Ada','2']]);
    const {tableOutput}=await import('../src/table');
    expect(await (await tableOutput(a,'tsv',{},'x.tsv')).blob.text()).toContain('Ada\t2');
    const zip=await expandedTable('table-all-csv',[roundTrip],{},'tables.zip');
    expect(Object.values(unzipSync(new Uint8Array(await zip.blob.arrayBuffer()))).map(bytes=>new TextDecoder().decode(bytes))).toEqual(['name,count\r\nAda,2\r\nLin,3']);
    const xml=input('<root><row><name>Ada</name><count>2</count></row></root>','xml');
    expect(await (await expandedTable('table-xml',[xml],{selection:'root.row',text:'name,count'},'x.csv')).blob.text()).toBe('name,count\r\nAda,2');
  });
  it('produces editable DOCX and extracts OOXML text while stripping active HTML',async()=>{
    const source=await officeOperation('document-docx',input('Hello world','txt'),{},'x.docx');
    const file=input(new Uint8Array(await source.blob.arrayBuffer()),'docx');
    const text=await officeOperation('document-txt',file,{},'x.txt');
    expect(await text.blob.text()).toContain('Hello world');
    const stripped=await officeOperation('document-strip',file,{},'x.file');
    expect(stripped.name).toBe('x.docx');
    const safe=await officeOperation('document-md-html',input('# Hello\n<script>alert(1)</script>\n[link](javascript:alert)','md'),{},'x.html');
    const output=await safe.blob.text();
    expect(output).toContain('<h1>Hello</h1>');
    expect(output).not.toMatch(/script|javascript|href/);
    for (const [op,material] of [['markdown-pdf',input('# Forma content','md')],['html-pdf',input('<h1>Forma content</h1>','html')]] as const) {
      const pdf=await officeOperation(op,material,{},'content.pdf');
      expect(pageOperators(await PDFDocument.load(await pdf.blob.arrayBuffer())).toLowerCase()).toContain(Buffer.from('Forma content').toString('hex'));
    }
    const docx=await officeOperation('document-md-docx',input('# Forma content','md'),{},'content.docx');
    expect(new TextDecoder().decode(unzipSync(new Uint8Array(await docx.blob.arrayBuffer()))['word/document.xml'])).toContain('Forma content');
    const {Document,ImageRun,Paragraph,Packer}=await import('docx');
    const png=await readFile(new URL('./fixtures/malayalam.png',import.meta.url));
    const original=await Packer.toBuffer(new Document({creator:'Fixture author',sections:[{children:[new Paragraph({children:[new ImageRun({type:'png',data:png,transformation:{width:50,height:25}})]})]}]}));
    const docInput=input(original,'docx');
    const found=await officeOperation('document-images',docInput,{},'embedded.zip');
    expect(Object.values(unzipSync(new Uint8Array(await found.blob.arrayBuffer())))[0]).toEqual(new Uint8Array(png));
    const metadata=await officeOperation('document-metadata',docInput,{},'meta.json');
    expect(await metadata.blob.text()).toContain('Fixture author');
    const deck=input(await readFile(new URL('./fixtures/slides.pptx',import.meta.url)),'pptx');
    const slideText=await officeOperation('slides-text',deck,{pages:'2'},'slides.txt');
    expect(await slideText.blob.text()).toContain('Forma slide two');
    const embedded=await officeOperation('slides-images',deck,{},'embedded.zip');
    expect(Object.values(unzipSync(new Uint8Array(await embedded.blob.arrayBuffer())))[0]).toEqual(new Uint8Array(png));
  });
  it('transforms structured data, encodings and literal text',async()=>{
    const matrix: [string,Input[], Parameters<typeof textOperation>[2], RegExp][] = [
      ['text-json-yaml',[input('{"a":1}','json')],{},/a: 1/],
      ['text-yaml-json',[input('a: 1','yaml')],{},/"a": 1/],
      ['text-yaml',[input('a:   1','yaml')],{},/a: 1/],
      ['text-xml',[input('<root><x>1</x></root>','xml')],{},/\n\s*<x>1<\/x>/],
      ['text-xml-min',[input('<root>\n<x>1</x>\n</root>','xml')],{},/^<root><x>1<\/x><\/root>$/],
      ['text-xml-json',[input('<root><x>1</x></root>','xml')],{},/"x": "1"/],
      ['text-json-xml',[input('{"a&b":"<tag>"}','json')],{},/a&amp;b/],
      ['text-validate',[input('true','json')],{},/Valid JSON/],
      ['text-markdown',[input('# title','txt')],{},/^\\# title$/],
      ['text-case',[input('Ab','txt')],{mode:'lowercase'},/^ab$/],
      ['text-whitespace',[input('  a    b   ','txt')],{},/^a b$/],
      ['text-nonempty',[input('a\n\nb','txt')],{},/^a\nb$/],
      ['text-reverse',[input('a\nb\n','txt')],{},/^b\na\n$/],
      ['text-replace',[input('a+b a+b','txt')],{text:'a+b',replacement:'$'},/^\$ \$$/],
      ['text-count',[input('Two words','txt')],{},/Words: 2/],
      ['text-compare',[input('before','txt'),input('after','txt')],{},/\+ after/],
      ['text-url',[input('hello world','txt')],{},/hello%20world/],
      ['text-unurl',[input('hello%20world','txt')],{},/hello world/],
      ['text-encoding',[input(new Uint8Array([0x63,0x61,0x66,0xe9]),'file')],{mode:'windows-1252'},/^café$/],
      ['text-base64',[input('data','txt')],{},/^ZGF0YQ==$/],
      ['text-unbase64',[input('ZGF0YQ==','txt')],{},/^data$/],
      ['text-html-md',[input('<h1>Subject</h1><script>bad()</script>','html')],{},/# Subject/],
    ];
    for (const [id,inputs,settings,expected] of matrix) {
      expect(await (await textOperation(id,inputs,settings,'result.txt')).blob.text(),id).toMatch(expected);
    }
    await expect(textOperation('text-xml',[input('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///secret">]><x>&e;</x>','xml')],{},'x.xml')).rejects.toThrow('declaration');
  });
  it('uses unique ids and leaves the original registry entries present',()=>{
    expect(new Set(operations.map(tool=>tool.id)).size).toBe(operations.length);
    expect(operations.find(tool=>tool.id==='image-webp')).toBeDefined();
  });
});
