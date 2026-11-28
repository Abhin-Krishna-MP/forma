import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { unzipSync } from 'fflate';

test('converts CSV, downloads actual JSON, and remembers completed metadata', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Transform Your Files' })).toBeVisible();
  await expect(page.getByText('No recent conversions')).toBeVisible();
  await page.getByLabel('Add files', { exact: true }).setInputFiles({ name: 'sample.csv', mimeType: 'text/csv', buffer: Buffer.from('name,score\nAda,42') });
  await page.getByLabel('Output for sample.csv').selectOption('table-json');
  await page.getByRole('button', { name: 'Convert 1 file' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download result' }).click();
  const result = await downloadPromise;
  expect(result.suggestedFilename()).toBe('sample.json');
  expect(JSON.parse(await readFile((await result.path())!, 'utf8'))).toEqual([{ name: 'Ada', score: '42' }]);

  await page.getByRole('link', { name: 'History', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'History', exact: true })).toBeVisible();
  await expect(page.getByRole('list').filter({ hasText: 'sample.csv' }).getByText('sample.csv', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Result expired')).toBeVisible();
});

test('renders a PDF page, extracts text, and packages multiple results', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const word of ['First page', 'Second page']) {
    pdf.addPage([240, 120]).drawText(word, { x: 24, y: 64, font });
  }
  const buffer = Buffer.from(await pdf.save());
  await page.goto('/');
  await page.getByLabel('Add files', { exact: true }).setInputFiles([{ name: 'render.pdf', mimeType: 'application/pdf', buffer }, { name: 'words.pdf', mimeType: 'application/pdf', buffer }]);
  await page.getByLabel('Output for render.pdf').selectOption('pdf-png');
  await page.getByLabel('Output for words.pdf').selectOption('pdf-text');
  await page.getByRole('button', { name: 'Convert 2 files' }).click();
  await expect(page.getByText('words.txt', { exact: true })).toBeVisible({timeout:15_000});
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download ZIP' }).click();
  const output = unzipSync(await readFile((await (await downloadPromise).path())!));
  const image = output['render-page-1-1.png'];
  expect([...image.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(new DataView(image.buffer, image.byteOffset).getUint32(16)).toBe(360);
  expect(new TextDecoder().decode(output['words.txt'])).toMatch(/First page\s+Second page/);
});

test('mobile navigation, command palette, and theme controls work', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Drop your files here or click to browse' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder('Try “Excel to CSV” or “merge PDFs”').fill('merge PDF');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Merge PDF' })).toBeVisible();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Tools', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tools', exact: true })).toBeVisible();
});

test('converts a PNG into a valid JPEG and creates a real Excel workbook in the same batch', async ({ page }) => {
  await page.goto('/');
  const png = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 8;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#426653';
    context.fillRect(0, 0, 16, 8);
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
  await page.getByLabel('Add files', { exact: true }).setInputFiles([
    { name: 'one.png', mimeType: 'image/png', buffer: png },
    { name: 'data.csv', mimeType: 'text/csv', buffer: Buffer.from('item,quantity\napples,3') },
  ]);
  await page.getByLabel('Output for one.png').selectOption('image-jpg');
  await page.getByLabel('Output for data.csv').selectOption('table-xlsx');
  await page.getByRole('button', { name: 'Convert 2 files' }).click();
  await expect(page.getByText('data.xlsx', { exact: true })).toBeVisible();
  await expect(page.getByText('one.jpg', { exact: true })).toBeVisible();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download ZIP' }).click();
  const outputs = unzipSync(await readFile((await (await pending).path())!));
  expect([...outputs['one.jpg'].subarray(0, 3)]).toEqual([255, 216, 255]);
  const { default: readWorkbook } = await import('read-excel-file/node');
  const sheets = await readWorkbook(Buffer.from(outputs['data.xlsx']));
  expect(sheets[0].data).toEqual([['item', 'quantity'], ['apples', '3']]);
  await page.getByRole('button', { name: 'Continue with data.xlsx' }).click();
  await page.getByLabel('Output for data.xlsx').selectOption('table-csv');
  await page.getByRole('button', { name: 'Convert 1 file' }).click();
  await expect(page.getByRole('button', { name: 'Download data.csv', exact: true })).toBeVisible();
});

test('keeps local conversions available after going offline', async ({ page, context }) => {
  test.skip(process.env.FORMA_E2E_DEV === '1', 'The service worker is registered in production builds.');
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Offline · Cached conversion tools are available.')).toBeVisible();
  await page.getByLabel('Add files', { exact: true }).setInputFiles({ name: 'offline.txt', mimeType: 'text/plain', buffer: Buffer.from('z\na\na') });
  await page.getByLabel('Output for offline.txt').selectOption('unique-lines');
  await page.getByRole('button', { name: 'Convert 1 file' }).click();
  await expect(page.getByRole('button', { name: 'Download result' })).toBeVisible();
});

test('asks for consent before uploading audio', async ({ page }) => {
  test.skip(process.env.FORMA_E2E_AUDIO !== '1', 'The optional FFmpeg server is required.');
  const { sampleWav } = await import('./wav');
  let uploads = 0;
  page.on('request', request => { if (request.method() === 'POST' && request.url().includes('/api/v1/conversions/')) uploads++; });
  await page.goto('/#/tools');
  await expect(page.getByRole('button', { name: /WAV to MP3.*Upload required/ })).toBeVisible();
  await page.getByRole('button', { name: /WAV to MP3.*Upload required/ }).click();
  await page.getByLabel('Add files', { exact: true }).setInputFiles({ name: 'tone.wav', mimeType: 'audio/wav', buffer: sampleWav() });
  await page.getByRole('button', { name: 'Convert 1 file' }).click();
  await expect(page.getByRole('dialog', { name: 'Upload audio for conversion?' })).toBeVisible();
  expect(uploads).toBe(0);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(uploads).toBe(0);
  await page.getByRole('button', { name: 'Convert 1 file' }).click();
  await page.getByRole('button', { name: 'Upload and convert' }).click();
  await expect(page.getByRole('button', { name: 'Download result' })).toBeVisible();
  expect(uploads).toBe(1);
  await expect(page.getByText(/Server processed/)).toBeVisible();
});

test('saves and applies a two-step workflow', async ({ page }) => {
  await page.goto('/#/workflows');
  await page.getByRole('button', { name: 'New workflow' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Normalize data');
  await page.getByLabel('Step 1').selectOption('format-json');
  await page.getByRole('button', { name: 'Add step' }).click();
  await page.getByLabel('Step 2').selectOption('minify-json');
  await page.getByRole('button', { name: 'Save workflow' }).click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  await page.getByLabel('Add files', { exact: true }).setInputFiles({ name: 'data.json', mimeType: 'application/json', buffer: Buffer.from('{ "x": [ 1, 2 ] }') });
  await page.getByRole('button', { name: 'Run workflow' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download result' }).click();
  expect(await readFile((await (await pending).path())!, 'utf8')).toBe('{"x":[1,2]}');
});

test('organizes and merges PDFs by selected order', async ({ page }) => {
  const first = await PDFDocument.create();
  first.addPage([220, 110]);
  first.addPage([240, 120]);
  const second = await PDFDocument.create();
  second.addPage([260, 130]);
  await page.goto('/');
  await page.getByRole('button', { name: 'Merge PDF', exact: true }).click();
  await page.getByLabel('Add files', { exact: true }).setInputFiles([
    { name: 'two.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await first.save()) },
    { name: 'one.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await second.save()) },
  ]);
  await page.getByRole('button', { name: 'Move one.pdf up' }).click();
  await page.getByRole('button', { name: 'Convert 2 files' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download result' }).click();
  const pdf = await PDFDocument.load(await readFile((await (await pending).path())!));
  expect(pdf.getPages().map(item => item.getWidth())).toEqual([260, 220, 240]);
});
