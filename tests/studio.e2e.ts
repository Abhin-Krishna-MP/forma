import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

test('a tool saved in the catalog becomes a home shortcut', async ({ page }) => {
  await page.goto('/#/tools?category=PDF');
  await page.getByRole('button', { name: 'Favorite Split PDF', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Favorite Split PDF', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your shortcuts' })).toBeVisible();
  await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Split PDF' })).toBeVisible();
});

test('compatible output search selects a real tool and shows conversion progress', async ({ page }) => {
  const document = await PDFDocument.create();
  document.addPage([140, 160]);
  await page.goto('/');
  await page.getByLabel('Add files', { exact: true }).setInputFiles({ name: 'one.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await document.save()) });
  await expect(page.locator('[aria-current="step"]')).toHaveText('2Choose output');
  await page.getByRole('button', { name: 'Search output tools for one.pdf' }).click();
  await page.getByRole('combobox', { name: 'Search compatible output tools' }).fill('PDF to PNG');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('combobox', { name: 'Output for one.pdf' })).toHaveValue('pdf-png');
  await page.getByRole('button', { name: 'Convert 1 file' }).click();
  await expect(page.getByRole('button', { name: 'Download result', exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[aria-current="step"]')).toHaveText('3Get results');
});

test('workflow templates open as editable drafts', async ({ page }) => {
  await page.goto('/#/workflows');
  await page.getByRole('button', { name: /Package PDF pages/ }).click();
  await expect(page.getByRole('dialog', { name: 'Workflow builder' })).toBeVisible();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Package PDF pages');
  await expect(page.getByLabel('Step 1')).toHaveValue('split-pdf');
  await expect(page.getByLabel('Step 2')).toHaveValue('create-zip');
  await page.getByRole('button', { name: 'Save workflow' }).click();
  await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeVisible();
});
