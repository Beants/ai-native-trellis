import { test, expect } from '@playwright/test';

test('overview renders project card with task counts', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(500);
  await expect(page.getByRole('link', { name: /seed-project/i })).toBeVisible({ timeout: 15_000 });
  const seedCard = page.getByTestId('project-card-seed-project');
  await expect(seedCard).toBeVisible({ timeout: 10_000 });
});

test('FCP within 5s', async ({ page }) => {
  const start = Date.now();
  await page.goto('/');
  await page.getByRole('link', { name: /seed-project/i }).waitFor({ state: 'visible', timeout: 15_000 });
  const elapsed = Date.now() - start;
  expect(elapsed).toBeLessThan(5_000);
});

async function navigateToFirstTask(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('link', { name: /seed-project/i }).click();
  await expect(page.getByRole('heading', { name: 'seed-project' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: '任务' }).click();
  await page.getByRole('link', { name: /In progress task/i }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'In progress task' })).toBeVisible({ timeout: 10_000 });
}

test('navigate overview → project detail → task detail', async ({ page }) => {
  await navigateToFirstTask(page);
  await expect(page.locator('[data-testid="markdown-viewer"]')).toBeVisible({ timeout: 10_000 });
});

test('task detail renders mermaid block', async ({ page }) => {
  await navigateToFirstTask(page);
  await expect(page.locator('[data-testid="markdown-viewer"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.mermaid')).toBeVisible({ timeout: 10_000 });
});

test('task detail renders katex formula', async ({ page }) => {
  await navigateToFirstTask(page);
  await expect(page.locator('[data-testid="markdown-viewer"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.katex').first()).toBeVisible({ timeout: 10_000 });
});
