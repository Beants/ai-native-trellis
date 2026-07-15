import { test, expect } from '@playwright/test';

test('settings renders and shows seed project', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: '设置' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('seed-project', { exact: true })).toBeVisible();
});

test('add a project via settings', async ({ page }) => {
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: '设置' })).toBeVisible({ timeout: 15_000 });

  const nameInput = page.getByPlaceholder('名称');
  const pathInput = page.getByPlaceholder('/绝对/路径');
  await expect(nameInput).toBeVisible({ timeout: 5_000 });
  await nameInput.fill('test-add');
  await pathInput.fill('/tmp/test-add-path');
  await page.getByRole('button', { name: '添加' }).click();

  await expect(page.getByText('test-add', { exact: true })).toBeVisible({ timeout: 10_000 });
});
