import { expect, test } from '@playwright/test';

test('la page publique affiche le titre principal', async ({ page }) => {
  await page.goto('/');

  await expect(
    page.getByRole('heading', { name: /D&D Compagnon/i })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: /Commencer gratuitement/i })
  ).toBeVisible();
});

test('la page de connexion est accessible et responsive', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/login');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Sceau Email')).toBeVisible();
  await expect(page.getByLabel('Mot de Passe')).toBeVisible();

  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const widths = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(widths.content, `débordement horizontal à ${width}px`).toBe(widths.viewport);
  }
});

test('la page d’accueil ne déborde pas sur mobile, tablette et ordinateur', async ({ page }) => {
  await page.goto('/');

  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const widths = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(widths.content, `débordement horizontal à ${width}px`).toBe(widths.viewport);
  }
});

test('les routes SEO répondent', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  const sitemap = await request.get('/sitemap.xml');

  expect(robots.status()).toBe(200);
  expect(sitemap.status()).toBe(200);
});
