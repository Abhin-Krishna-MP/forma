import { PDFCheckBox, PDFDocument, PDFDropdown, PDFName, PDFOptionList, PDFRadioGroup, PDFRef, PDFTextField, StandardFonts, degrees, rgb } from 'pdf-lib';
import type { Input, Output } from './processing';
import type { Settings } from './registry';
import { pageNumbers } from './pdf-pages';
import { bytesBlob } from './archive';

const result = async (doc: PDFDocument, name: string) => ({ name, blob: bytesBlob(await doc.save(), 'application/pdf') });

export async function pdfTools(id: string, inputs: Input[], settings: Settings, name: string): Promise<Output[]> {
  async function load(input: Input) {
    const doc = await PDFDocument.load(await input.file.arrayBuffer(), { updateMetadata: false });
    if (doc.getPageCount() > 300) throw new Error('This PDF exceeds the 300-page limit.');
    return doc;
  }
  if (id === 'pdf-combine') {
    const out = await PDFDocument.create();
    const sections = settings.selection?.trim().split(';').filter(value => value.trim()) ?? [];
    const ranges = sections.length ? sections.map(section => {
      const match = /^\s*(\d+)\s*:\s*(.+)$/.exec(section);
      if (!match || !inputs[Number(match[1]) - 1]) throw new Error('Use file ranges such as 1:1-2; 2:3.');
      return { input: inputs[Number(match[1]) - 1], specification: match[2] };
    }) : inputs.map(input => ({ input, specification: undefined }));
    for (const {input, specification} of ranges) {
      const source = await load(input);
      const selected = pageNumbers(specification, source.getPageCount(), 300);
      if (out.getPageCount() + selected.length > 300) throw new Error('The combined PDF exceeds 300 pages.');
      (await out.copyPages(source, selected.map(page => page - 1))).forEach(page => out.addPage(page));
    }
    return [await result(out, name)];
  }
  if (id === 'pdf-image-mark') {
    const pdf = inputs.find(input=>input.format==='pdf');
    const picture = inputs.find(input=>input.format==='png'||input.format==='jpg');
    if (inputs.length !== 2 || !pdf || !picture) throw new Error('Add one PDF and one PNG or JPEG watermark image.');
    const doc = await load(pdf);
    if (picture.file.size > 8*1024**2) throw new Error('Use a watermark image of at most 8 MB.');
    const bytes = await picture.file.arrayBuffer();
    const image = picture.format === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    for (const number of pageNumbers(settings.pages,doc.getPageCount(),300)) {
      const page = doc.getPage(number-1);
      const bounds = page.getCropBox();
      const size = image.scaleToFit(bounds.width*0.62,bounds.height*0.62);
      page.drawImage(image,{...size,x:bounds.x+(bounds.width-size.width)/2,y:bounds.y+(bounds.height-size.height)/2,opacity:(settings.quality ?? 30)/100});
    }
    return [await result(doc,name)];
  }
  const doc = await load(inputs[0]);
  const count = doc.getPageCount();
  if (!count) throw new Error('This PDF has no pages.');
  if (id === 'pdf-metadata' || id === 'pdf-fields') {
    const data = id === 'pdf-fields' ? doc.getForm().getFields().map(field => ({ name: field.getName(), type: field.constructor.name })) : {
      pages: count, title: doc.getTitle(), author: doc.getAuthor(), subject: doc.getSubject(),
      keywords: doc.getKeywords(), creator: doc.getCreator(), producer: doc.getProducer(),
      created: doc.getCreationDate(), modified: doc.getModificationDate(),
    };
    return [{name, blob: new Blob([JSON.stringify(data, null, 2)], { type:'application/json' })}];
  }
  if (id === 'pdf-strip') {
    const info = doc.context.trailerInfo.Info;
    const xmp = doc.catalog.get(PDFName.of('Metadata'));
    if (info instanceof PDFRef) doc.context.delete(info);
    if (xmp instanceof PDFRef) doc.context.delete(xmp);
    doc.context.trailerInfo.Info = undefined;
    doc.catalog.delete(PDFName.of('Metadata'));
  }
  if (id === 'pdf-pack') return [await result(doc, name)];
  if (id === 'pdf-blank') {
    const pages = settings.count ?? 1;
    if (pages > 30 || count + pages > 300) throw new Error('Add at most 30 blank pages, with 300 pages total.');
    for (let i = 0; i < pages; i++) doc.addPage([595.28, 841.89]);
  }
  if (id === 'pdf-reverse' || id === 'pdf-group') {
    const indices = doc.getPageIndices();
    const group = settings.count ?? 5;
    if (id === 'pdf-reverse') indices.reverse();
    if (id === 'pdf-group' && Math.ceil(count / group) > 60) throw new Error('Choose a group size that produces at most 60 PDFs.');
    const stride = id === 'pdf-reverse' ? count : group;
    const outputs: Output[] = [];
    for (let offset = 0; offset < count; offset += stride) {
      const out = await PDFDocument.create();
      (await out.copyPages(doc, indices.slice(offset, offset + stride))).forEach(page => out.addPage(page));
      outputs.push(await result(out, id === 'pdf-reverse' ? name : name.replace(/\.pdf$/, `-${Math.floor(offset / stride) + 1}.pdf`)));
    }
    return outputs;
  }
  if (id === 'pdf-fill' || id === 'pdf-flatten') {
    const form = doc.getForm();
    if (id === 'pdf-flatten') form.flatten();
    else {
      const values: unknown = JSON.parse(settings.text || '{}');
      if (!values || typeof values !== 'object' || Array.isArray(values) || !Object.keys(values).length) throw new Error('Enter field values as a JSON object.');
      for (const [label, value] of Object.entries(values)) {
        const field = form.getFieldMaybe(label);
        if (field instanceof PDFTextField && typeof value === 'string') field.setText(value);
        else if (field instanceof PDFCheckBox && typeof value === 'boolean') { if (value) field.check(); else field.uncheck(); }
        else if (field instanceof PDFRadioGroup && typeof value === 'string') field.select(value);
        else if ((field instanceof PDFDropdown || field instanceof PDFOptionList) && typeof value === 'string') field.select(value);
        else throw new Error(`Unsupported field or value for "${label}".`);
      }
      form.updateFieldAppearances();
    }
  }
  if (['pdf-crop','pdf-size','pdf-header','pdf-watermark','pdf-number'].includes(id)) {
    const selected = new Set(pageNumbers(settings.pages, count, 300));
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (const number of selected) {
      const page = doc.getPage(number - 1);
      const { x, y, width, height } = page.getCropBox();
      if (id === 'pdf-size') {
        if (!settings.width || !settings.height) throw new Error('Enter both page dimensions in PDF points.');
        page.setSize(settings.width,settings.height);
        page.setCropBox(x,y,settings.width,settings.height);
        continue;
      }
      if (id === 'pdf-crop') {
        const inset = settings.width ?? 18;
        if (inset * 2 >= Math.min(width, height)) throw new Error('Crop margin is larger than the page.');
        page.setCropBox(x + inset, y + inset, width - inset * 2, height - inset * 2);
        continue;
      }
      const text = settings.text?.trim().slice(0, 160);
      if (id === 'pdf-watermark') {
        if (!text) throw new Error('Enter watermark text in Advanced settings.');
        const size = Math.min(48, (width * 0.72) / font.widthOfTextAtSize(text, 1));
        page.drawText(text, { font, size, rotate: degrees(28), x:x + width * 0.16, y:y + height * 0.37, opacity:(settings.quality ?? 24) / 100, color:rgb(0.25, 0.25, 0.25) });
      } else if (id === 'pdf-number') {
        const label = String(number);
        page.drawText(label, { font, size:10, x:x + (width - font.widthOfTextAtSize(label,10)) / 2, y:y + 18 });
      } else {
        const footer = settings.replacement?.trim().slice(0, 160);
        if (!text && !footer) throw new Error('Enter a header or footer.');
        if (text) page.drawText(text, { font, size:10, x:x + 24, y:y + height - 20, maxWidth:width - 48 });
        if (footer) page.drawText(footer, { font, size:10, x:x + 24, y:y + 18, maxWidth:width - 48 });
      }
    }
  }
  return [await result(doc, name)];
}

export async function printableText(text: string, name: string): Promise<Output> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const size = 11, width = 499;
  let page = doc.addPage([595, 842]);
  let y = 790;
  function draw(line: string) {
    if (y < 50) {
      if (doc.getPageCount() >= 300) throw new Error('This text exceeds 300 printed pages.');
      page = doc.addPage([595, 842]); y = 790;
    }
    page.drawText(line, {font, size, x:48, y});
    y -= 15;
  }
  if (text.length > 240_000) throw new Error('Text PDF export supports up to 240,000 characters.');
  for (const source of text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')) {
    let line = '';
    let measure = 0;
    // eslint-disable-next-line no-control-regex
    for (const char of source.replace(/[\u0000-\u001f]/g, ' ')) {
      let next: number;
      try { next = font.widthOfTextAtSize(char, size); } catch (error) { throw new Error('PDF text export currently supports Western European characters. Use DOCX for other scripts.', {cause:error}); }
      if (measure + next > width) { draw(line); line = ''; measure = 0; }
      line += char; measure += next;
    }
    draw(line);
  }
  return result(doc, name);
}
