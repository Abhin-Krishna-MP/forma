import type { PDFDocument as PdfDocument } from 'pdf-lib';
import type { Input, Output } from './processing';
import type { Settings } from './registry';
import { pageNumbers } from './pdf-pages';

export async function manipulatePdf(inputs: Input[], id: string, settings: Settings, name: string): Promise<Output[]> {
  const { PDFDocument, degrees } = await import('pdf-lib');
  const result = await PDFDocument.create();
  const outputs: Output[] = [];
  async function serialize(document: PdfDocument, filename: string) {
    return { name: filename, blob: new Blob([(await document.save()).slice().buffer], { type: 'application/pdf' }) };
  }
  let totalPages = 0;
  for (const input of inputs) {
    const source = await PDFDocument.load(await input.file.arrayBuffer());
    const draft: unknown = id === 'organize-pdf' && settings.selection ? JSON.parse(settings.selection) : undefined;
    const edits: {page:number;rotation:number}[] = Array.isArray(draft) ? draft : [];
    if (edits.length && (edits.length>300 || edits.some(edit=>!edit || !Number.isInteger(edit.page) || edit.page<1 || edit.page>source.getPageCount() || ![0,90,180,270].includes(edit.rotation)))) throw new Error('The visual page selection is invalid.');
    const pages = edits.length ? edits.map(page=>page.page) : pageNumbers(settings.pages, source.getPageCount(), id === 'split-pdf' ? 60 : 300);
    totalPages += pages.length;
    if (totalPages > 300) throw new Error('A merged PDF can contain at most 300 pages.');
    if (id === 'split-pdf') {
      for (const [index, number] of pages.entries()) {
        const slice = await PDFDocument.create();
        const [copied] = await slice.copyPages(source, [number - 1]);
        slice.addPage(copied);
        outputs.push(await serialize(slice, name.replace(/\.pdf$/, `-page-${number}-${index + 1}.pdf`)));
      }
    } else {
      const copied = await result.copyPages(source, pages.map(page => page - 1));
      for (const [index,page] of copied.entries()) {
        page.setRotation(degrees(page.getRotation().angle + (edits[index]?.rotation ?? settings.rotation ?? 0)));
        result.addPage(page);
      }
    }
  }
  return id === 'split-pdf' ? outputs : [await serialize(result, name)];
}
