import { test, expect } from '@playwright/test';

async function gotoEvidenceTab(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.waitForTimeout(500);
  await page.getByRole('link', { name: /seed-project/i }).click();
  await expect(page.getByRole('heading', { name: 'seed-project' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: '任务' }).click();
  await page.getByRole('link', { name: /In progress task/i }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'In progress task' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: '证据' }).click({ force: true });
  await page.waitForTimeout(500);
}

test('Evidence tab shows gate results', async ({ page }) => {
  await gotoEvidenceTab(page);
  await expect(page.getByText('证据摘要')).toBeVisible({ timeout: 15_000 });
});

test('Evidence tab shows baseline diff section', async ({ page }) => {
  await gotoEvidenceTab(page);
  await expect(page.getByText('基线对比')).toBeVisible({ timeout: 15_000 });
});

test('Evidence tab shows plan readiness section', async ({ page }) => {
  await gotoEvidenceTab(page);
  await expect(page.getByRole('heading', { name: '规划就绪度' })).toBeVisible({ timeout: 15_000 });
});
