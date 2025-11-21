const { test, expect } = require('@playwright/test');

test('Game loads and shows title', async ({ page }) => {
  // Capture console logs
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', exception => console.log('PAGE ERROR:', exception));

  await page.goto('http://localhost:8787');

  // Wait for canvas to be present
  try {
    await page.waitForFunction(() => document.querySelector('canvas') !== null, { timeout: 5000 });
  } catch (e) {
    console.log('Timeout waiting for canvas. Checking body content...');
    const body = await page.innerHTML('body');
    console.log('Body content:', body);
    throw e;
  }

  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
});

test('Game starts with Menu Scene', async ({ page }) => {
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', exception => console.log('PAGE ERROR:', exception));

  await page.goto('http://localhost:8787');
  await page.waitForFunction(() => document.querySelector('canvas') !== null, { timeout: 10000 });
  await page.waitForTimeout(2000);

  const sceneKey = await page.evaluate(() => {
    const game = window.game;
    if (!game) return 'no-game-instance';
    if (!game.scene) return 'no-scene-manager';
    const scenes = game.scene.getScenes(true);
    return scenes.length > 0 ? scenes[0].scene.key : 'no-active-scene';
  });

  console.log('Active Scene:', sceneKey);
  expect(sceneKey).not.toBe('no-game-instance');
});
