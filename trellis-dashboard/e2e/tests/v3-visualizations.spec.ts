import { test, expect } from '@playwright/test';

async function openTrend(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('link', { name: /seed-project/i }).waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1000);
  // Click the trend toggle button
  const trendBtn = page.locator('button', { hasText: '趋势' });
  await trendBtn.click();
  await page.waitForTimeout(500);
}

test('overview shows health trend chart when toggled', async ({ page }) => {
  await openTrend(page);
  await expect(page.getByTestId('health-trend-chart')).toBeVisible({ timeout: 10_000 });
});

test('timeline has list/gantt toggle', async ({ page }) => {
  await page.goto('/timeline');
  await page.getByRole('heading', { name: '时间线' }).waitFor({ timeout: 15_000 });
  await expect(page.getByTestId('view-list')).toBeVisible();
  await expect(page.getByTestId('view-gantt')).toBeVisible();
});

test('timeline switches to gantt mode', async ({ page }) => {
  await page.goto('/timeline');
  await page.getByRole('heading', { name: '时间线' }).waitFor({ timeout: 15_000 });
  await page.waitForTimeout(2000);
  await page.getByTestId('view-gantt').click();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('gantt-chart')).toBeVisible({ timeout: 10_000 });
});

test('gantt chart renders task bars as rect elements', async ({ page }) => {
  await page.goto('/timeline');
  await page.getByRole('heading', { name: '时间线' }).waitFor({ timeout: 15_000 });
  await page.waitForTimeout(2000);
  await page.getByTestId('view-gantt').click();
  await page.waitForTimeout(1000);
  const rectCount = await page.locator('[data-testid="gantt-chart"] rect').count();
  expect(rectCount).toBeGreaterThan(0);
});

test('gantt chart supports granularity switch', async ({ page }) => {
  await page.goto('/timeline');
  await page.getByRole('heading', { name: '时间线' }).waitFor({ timeout: 15_000 });
  await page.waitForTimeout(2000);
  await page.getByTestId('view-gantt').click();
  await page.waitForTimeout(500);
  // Granularity buttons use text '周' '月' etc, inside the trend toggle section
  const trendToggle = page.locator('button', { hasText: '趋势' });
  if (await trendToggle.isVisible()) {
    await trendToggle.click();
    await page.waitForTimeout(300);
  }
  // Click '周' granularity
  const weekBtn = page.getByText('周', { exact: true });
  if (await weekBtn.first().isVisible()) {
    await weekBtn.first().click();
    await page.waitForTimeout(500);
  }
  await expect(page.getByTestId('gantt-chart')).toBeVisible();
});

test('timeline supports custom date range', async ({ page }) => {
  await page.goto('/timeline');
  await page.getByRole('heading', { name: '时间线' }).waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1000);
  await page.getByTestId('range-custom').click();
  await expect(page.getByTestId('custom-start')).toBeVisible();
  await expect(page.getByTestId('custom-end')).toBeVisible();
});

test('overview trend supports granularity switch', async ({ page }) => {
  await openTrend(page);
  await expect(page.getByTestId('health-trend-chart')).toBeVisible({ timeout: 10_000 });
  // Granularity buttons are text '周' '月' '季' '年'
  const weekBtn = page.getByText('周', { exact: true }).first();
  await expect(weekBtn).toBeVisible({ timeout: 5_000 });
  await weekBtn.click();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('health-trend-chart')).toBeVisible();
});
