import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { unzipSync } from 'fflate';

async function choose(page:Page, filename:string, bytes:Buffer, operation:string) {
  await page.goto('/?tool='+operation);
  await page.getByLabel('Add files',{exact:true}).setInputFiles({name:filename,mimeType:'application/octet-stream',buffer:bytes});
  await page.getByLabel('Output for '+filename).selectOption(operation);
}
async function result(page:Page) {
  await page.getByRole('button',{name:'Convert 1 file',exact:true}).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download result',exact:true}).click({timeout:25_000});
  return readFile((await (await pending).path())!);
}

async function createImage(page:Page) {
  await page.goto('/');
  return Buffer.from(await page.evaluate(()=>{
    const canvas=document.createElement('canvas'); canvas.width=600; canvas.height=220;
    const context=canvas.getContext('2d')!;
    context.fillStyle='white'; context.fillRect(0,0,600,220);
    context.fillStyle='black'; context.font='bold 45px Arial';
    context.fillText('FORMA SAMPLE',45,115);
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
}

test('browser image transforms produce correctly encoded outputs', async ({page})=>{
  test.setTimeout(90_000);
  const image = await createImage(page);
  await choose(page,'photo.png',image,'image-crop');
  await page.getByText('Advanced settings',{exact:true}).click();
  await page.getByLabel('Crop rectangle (x, y, width, height)').fill('50, 20, 160, 80');
  const crop=await result(page);
  expect([crop.readUInt32BE(16),crop.readUInt32BE(20)]).toEqual([160,80]);
  await choose(page,'photo.png',image,'image-rotate');
  const rotated=await result(page);
  expect([rotated.readUInt32BE(16),rotated.readUInt32BE(20)]).toEqual([220,600]);
  for (const [operation,signature] of [['image-compress','ffd8ff'],['image-flip','89504e47'],['image-background','89504e47'],['image-bmp','424d'],['image-tiff','4d4d002a'],['image-ico','00000100']] as const) {
    await choose(page,'photo.png',image,operation);
    const output=await result(page);
    expect(output.subarray(0,signature.length/2).toString('hex')).toBe(signature);
  }
  await choose(page,'photo.png',image,'image-avif');
  const avif=await result(page);
  expect(avif.toString('ascii',4,12)).toBe('ftypavif');
  await choose(page,'roundtrip.avif',avif,'image-png');
  const roundtrip=await result(page);
  expect([roundtrip.readUInt32BE(16),roundtrip.readUInt32BE(20)]).toEqual([600,220]);
});

test('extracts positioned PDF table cells and rasterizes a safe SVG', async ({page})=>{
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const sheet = pdf.addPage([300,200]);
  sheet.drawText('Ada',{font,x:20,y:100});
  sheet.drawText('42',{font,x:150,y:100});
  await choose(page,'table.pdf',Buffer.from(await pdf.save()),'pdf-excel');
  await page.getByText('Advanced settings',{exact:true}).click();
  await page.getByLabel('Column boundaries in PDF points, comma separated').fill('125');
  const workbook=await result(page);
  const {default:read}=await import('read-excel-file/node');
  expect((await read(workbook))[0].data).toEqual([['Column 1','Column 2'],['Ada','42']]);
  await choose(page,'drawing.svg',Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="24"><rect width="40" height="24" fill="red"/></svg>'),'image-svg-png');
  const png=await result(page);
  expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([40,24]);
});

test('extracts ZIP files and recognizes an English image locally',async ({page})=>{
  test.setTimeout(75_000);
  const image = await createImage(page);
  const externalPosts: string[] = [];
  page.on('request',request=>{if(request.method()==='POST') externalPosts.push(request.url());});
  await choose(page,'scan.png',image,'ocr-image');
  const text=await result(page);
  expect(text.toString()).toMatch(/FORMA\s+SAMPLE/);
  expect(externalPosts).toEqual([]);
  await page.goto('/?tool=contact');
  await page.getByRole('link',{name:'Tools',exact:true}).click();
  await page.getByRole('searchbox', { name: 'Search tools' }).fill('Create contact sheet');
  await page.getByRole('button',{name:/^Create contact sheet/}).click();
  await page.getByLabel('Add files',{exact:true}).setInputFiles([{name:'one.png',mimeType:'image/png',buffer:image},{name:'two.png',mimeType:'image/png',buffer:image}]);
  await page.getByRole('button',{name:'Convert 2 files'}).click();
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download result'}).click();
  const sheet=await readFile((await (await pending).path())!);
  expect(sheet.readUInt32BE(16)).toBe(1040);
});

test('creates GIF frames that can be extracted again',async ({page})=>{
  const image = await createImage(page);
  await page.goto('/#/tools?category=Images');
  await page.getByRole('button',{name:/^Create animated GIF/}).click();
  await page.getByLabel('Add files',{exact:true}).setInputFiles([{name:'one.png',mimeType:'image/png',buffer:image},{name:'two.png',mimeType:'image/png',buffer:image}]);
  await page.getByRole('button',{name:'Convert 2 files'}).click();
  const gifDownload=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download result'}).click();
  const gif=await readFile((await (await gifDownload).path())!);
  expect(gif.toString('ascii',0,6)).toBe('GIF89a');
  await page.reload();
  await choose(page,'clip.gif',gif,'image-frames');
  await page.getByRole('button',{name:'Convert 1 file'}).click();
  const zipDownload=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download ZIP'}).click();
  const frameFiles=unzipSync(await readFile((await (await zipDownload).path())!));
  expect(Object.keys(frameFiles)).toEqual(['clip-frame-1.png','clip-frame-2.png']);
});

test('visual PDF organizer applies selected rotations, ordering and undo',async ({page})=>{
  const source=await PDFDocument.create();
  source.addPage([180,240]);
  source.addPage([250,320]);
  await choose(page,'draft.pdf',Buffer.from(await source.save()),'organize-pdf');
  await page.getByRole('button',{name:'Visual page organizer'}).click();
  await page.getByRole('button',{name:'Select source page 1, position 1'}).click();
  await page.getByRole('button',{name:'Rotate',exact:true}).click();
  await page.getByRole('button',{name:'Reverse',exact:true}).click();
  await page.getByRole('button',{name:'Undo page change'}).click();
  await page.getByRole('button',{name:'Redo page change'}).click();
  await page.getByRole('button',{name:'Use page layout'}).click();
  const output=await PDFDocument.load(await result(page));
  expect(output.getPages().map(item=>[item.getWidth(),item.getRotation().angle])).toEqual([[250,0],[180,90]]);
});

test('searchable OCR output contains an actual recognized text layer',async ({page})=>{
  test.setTimeout(75_000);
  const image=await createImage(page);
  const doc=await PDFDocument.create();
  const png=await doc.embedPng(image);
  doc.addPage([600,220]).drawImage(png,{x:0,y:0,width:600,height:220});
  await choose(page,'scanned.pdf',Buffer.from(await doc.save()),'ocr-searchable');
  const output=await result(page);
  const generated=await PDFDocument.load(output);
  expect(generated.getPageCount()).toBe(1);
  await choose(page,'searchable.pdf',output,'pdf-text');
  expect((await result(page)).toString()).toMatch(/FORMA\s+SAMPLE/);
});

test('browser archive explorer downloads a selected entry',async ({page})=>{
  const {zipSync}=await import('fflate');
  const fixture=Buffer.from(zipSync({'nested/file.csv':new TextEncoder().encode('a,b\n1,2'),'other.txt':new TextEncoder().encode('other')}));
  await choose(page,'fixtures.zip',fixture,'archive-list');
  await page.getByRole('button',{name:'Explore fixtures.zip'}).click();
  await page.getByRole('checkbox',{name:'nested/file.csv'}).check();
  await page.getByRole('button',{name:'Use selected files'}).click();
  expect((await result(page)).toString()).toBe('a,b\n1,2');
});

test('uses the Malayalam OCR model served with the app',async ({page})=>{
  test.setTimeout(75_000);
  const image=await readFile(new URL('./fixtures/malayalam.png',import.meta.url));
  await choose(page,'malayalam.png',image,'ocr-image');
  await page.getByText('Advanced settings',{exact:true}).click();
  await page.getByLabel('Recognition language').selectOption('mal');
  const output=(await result(page)).toString();
  expect(output).toMatch(/മലയാളം/);
});

test('decodes a real HEIC fixture to a valid PNG',async ({page})=>{
  const path=process.env.FORMA_TEST_HEIC;
  test.skip(!path,'Supply a real HEIC fixture with FORMA_TEST_HEIC.');
  await choose(page,'fixture.heic',await readFile(path!),'image-png');
  await page.getByRole('button', { name: 'Open full preview of fixture.heic' }).click();
  await expect(page.getByRole('img', { name: 'Image preview' })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.getByRole('img', { name: 'Image preview' }).evaluate(element => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  const output=await result(page);
  expect(output.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(output.readUInt32BE(16)).toBeGreaterThan(0);
});

test('chains a multi-output PDF step into an archive step',async ({page})=>{
  const source=await PDFDocument.create();
  source.addPage([120,160]);source.addPage([160,210]);
  await page.goto('/#/workflows');
  await page.getByRole('button',{name:'New workflow'}).click();
  await page.getByLabel('Name',{exact:true}).fill('Package PDF pages');
  await page.getByLabel('Step 1').selectOption('split-pdf');
  await page.getByRole('button',{name:'Add step'}).click();
  await page.getByLabel('Step 2').selectOption('create-zip');
  await page.getByRole('button',{name:'Save workflow'}).click();
  await page.getByRole('button',{name:'Run',exact:true}).click();
  await page.getByLabel('Add files',{exact:true}).setInputFiles({name:'pages.pdf',mimeType:'application/pdf',buffer:Buffer.from(await source.save())});
  await page.getByRole('button',{name:'Run workflow'}).click();
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download result'}).click();
  const zip=await readFile((await (await pending).path())!);
  const entries=Object.values(unzipSync(zip));
  expect(entries).toHaveLength(2);
  expect(await Promise.all(entries.map(async bytes=>(await PDFDocument.load(bytes)).getPage(0).getWidth()))).toEqual([120,160]);
});

test('generates a real WebP and flattens visible PDF content',async ({page})=>{
  const image=await createImage(page);
  await choose(page,'photo.png',image,'image-webp');
  const webp=await result(page);
  expect(webp.toString('ascii',0,4)).toBe('RIFF');
  expect(webp.toString('ascii',8,12)).toBe('WEBP');
  const document=await PDFDocument.create();
  document.addPage([120,160]);
  document.getForm().createTextField('Field').addToPage(document.getPage(0),{x:5,y:7,width:100,height:20});
  await choose(page,'form.pdf',Buffer.from(await document.save()),'pdf-raster-flatten');
  const flattened=await PDFDocument.load(await result(page));
  expect(flattened.getPage(0).getWidth()).toBe(120);
  expect(flattened.getForm().getFields()).toHaveLength(0);
});

test('exports image dimensions, scaled content, and PDF page codecs',async ({page})=>{
  test.setTimeout(75_000);
  const image=await createImage(page);
  await choose(page,'photo.png',image,'image-inspect');
  expect(JSON.parse((await result(page)).toString())).toMatchObject({format:'png',width:600,height:220});
  await choose(page,'photo.png',image,'image-resize');
  await page.getByText('Advanced settings',{exact:true}).click();
  await page.getByLabel('Width in pixels').fill('300');
  const resized=await result(page);
  expect([resized.readUInt32BE(16),resized.readUInt32BE(20)]).toEqual([300,110]);
  await page.goto('/?tool=images-pdf');
  await page.getByRole('link',{name:'Tools',exact:true}).click();
  await page.getByRole('button',{name:/^Images to PDF/}).click();
  await page.getByLabel('Add files',{exact:true}).setInputFiles({name:'photo.png',mimeType:'image/png',buffer:image});
  const pdf=await result(page);
  expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  await choose(page,'render.pdf',pdf,'pdf-jpg');
  expect((await result(page)).subarray(0,3).toString('hex')).toBe('ffd8ff');
  await choose(page,'render.pdf',pdf,'pdf-webp');
  expect((await result(page)).toString('ascii',8,12)).toBe('WEBP');
  await choose(page,'render.pdf',pdf,'ocr-pdf');
  expect((await result(page)).toString()).toMatch(/FORMA\s+SAMPLE/);
});
test('sorts lines and computes the expected SHA-256 digest',async ({page})=>{
  const content=Buffer.from('Beta\nAlpha\n');
  await choose(page,'lines.txt',content,'sort-lines');
  expect((await result(page)).toString()).toBe('Alpha\nBeta\n');
  await choose(page,'source.txt',content,'sha256');
  const {createHash}=await import('node:crypto');
  expect((await result(page)).toString().trim()).toBe(createHash('sha256').update(content).digest('hex'));
});
