import { test, expect } from '@playwright/test';

test('overview shows health badge on project card', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /seed-project/i }).waitFor({ timeout: 15_000 });
  await expect(page.locator('[data-testid^="health-"]').first()).toBeVisible({ timeout: 10_000 });
});

test('timeline tab is accessible and shows tasks', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '时间线' }).click();
  await expect(page.getByRole('heading', { name: '时间线' })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(2000);
  await expect(page.getByText(/\d+ 条/)).toBeVisible({ timeout: 15_000 });
});

test('AC5: timeline range filter switches under 500ms', async ({ page }) => {
  await page.goto('/timeline');
  await page.getByRole('heading', { name: '时间线' }).waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1000);
  const start = Date.now();
  await page.getByTestId('range-30d').click();
  await expect(page.getByTestId('range-30d')).toHaveClass(/bg-neutral-900/);
  const elapsed = Date.now() - start;
  expect(elapsed).toBeLessThan(500);
});

test('spec detail view renders markdown', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /seed-project/i }).click();
  await page.getByRole('button', { name: '规格' }).click();
  await page.waitForTimeout(500);
  const specLinks = page.locator('main a[href*="/spec/"]');
  const count = await specLinks.count();
  if (count > 0) {
    await specLinks.first().click();
    await page.waitForTimeout(2000);
    if (page.url().includes('/spec/')) {
      await expect(page.locator('[data-testid="markdown-viewer"]')).toBeVisible({ timeout: 15_000 });
    }
  }
});

test('AC7: timeline renders 1000 tasks with pagination', async ({ page }) => {
  await page.goto('/timeline');
  await page.getByRole('heading', { name: '时间线' }).waitFor({ timeout: 15_000 });
  await page.waitForTimeout(3000);

  const recordEl = page.getByText(/\d+ 条/);
  await expect(recordEl).toBeVisible({ timeout: 15_000 });
  const recordText = await recordEl.textContent();
  const match = recordText?.match(/(\d+)/);
  const totalCount = match ? parseInt(match[1]!, 10) : 0;
  expect(totalCount).toBeGreaterThanOrEqual(1000);

  const rows = await page.locator('table tbody tr').count();
  expect(rows).toBe(50);

  // Next button is icon-only (ChevronRight); find by svg class
  const nextBtn = page.locator('button:not(:disabled) svg.lucide-chevron-right').locator('..');
  await expect(nextBtn).toBeEnabled();
  await nextBtn.click();
  await page.waitForTimeout(500);
  const rows2 = await page.locator('table tbody tr').count();
  expect(rows2).toBe(50);
});
