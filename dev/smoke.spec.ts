import { test, expect } from '@playwright/test';

const BG = [51, 102, 153];

function isBackground(px: number[]): boolean {
  return Math.abs(px[0] - BG[0]) < 12 && Math.abs(px[1] - BG[1]) < 12 && Math.abs(px[2] - BG[2]) < 12;
}

async function waitReady(page) {
  await page.waitForFunction(() => (window as any).__metrics && (window as any).__metrics().ready, null, {
    timeout: 15000,
  });
}

test('card renders the model to the canvas', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  await page.goto('/dev/harness.html?file=cube.glb');
  await waitReady(page);

  const metrics = await page.evaluate(() => (window as any).__metrics());
  expect(metrics.ready).toBe(true);
  expect(metrics.canvasWidth).toBeLessThanOrEqual(1600);

  const center = await page.evaluate(() => (window as any).__samplePixel(400, 260));
  expect(center).not.toBeNull();
  expect(isBackground(center as number[])).toBe(false);

  expect(errors, 'no console errors during load').toEqual([]);
});

test('pixel ratio is capped by max_pixel_ratio', async ({ page }) => {
  await page.goto('/dev/harness.html?file=cube.glb&dpr=1');
  await waitReady(page);
  const metrics = await page.evaluate(() => (window as any).__metrics());
  expect(metrics.canvasWidth).toBe(800);
  expect(metrics.canvasHeight).toBe(520);
});

test('type3d: icon adds a sprite above the bound object', async ({ page }) => {
  await page.goto('/dev/harness.html?feat=icon');
  await waitReady(page);

  await page.waitForFunction(
    () => {
      const w: any = window;
      const s = w.__findSprite && w.__findSprite('_icon');
      return s && s.material && s.material.map;
    },
    null,
    { timeout: 5000 },
  );

  const info = await page.evaluate(() => {
    const w: any = window;
    const sprite: any = w.__findSprite('_icon');
    return {
      found: !!sprite,
      visible: sprite && sprite.visible,
      hasMap: !!(sprite && sprite.material && sprite.material.map),
      name: sprite && sprite.name,
    };
  });
  expect(info.found).toBe(true);
  expect(info.name).toBe('Box_1_icon');
  expect(info.visible).toBe(true);
  expect(info.hasMap).toBe(true);
});

test('type3d: screen replaces the mesh material with an f3dmat texture', async ({ page }) => {
  await page.goto('/dev/harness.html?feat=screen');
  await waitReady(page);

  await page.waitForFunction(
    () => {
      const w: any = window;
      const name = w.__findMeshMaterialName && w.__findMeshMaterialName('Box_1');
      return name && name.indexOf('f3dmat') === 0;
    },
    null,
    { timeout: 5000 },
  );

  const name = await page.evaluate(() => (window as any).__findMeshMaterialName('Box_1'));
  expect(name).toMatch(/^f3dmat/);
});

test('swipe gesture on a bound mesh dispatches the matching swipe_*_action', async ({ page }) => {
  await page.goto('/dev/harness.html?feat=swipe');
  await waitReady(page);

  await page.waitForFunction(
    () => {
      const w: any = window;
      const card: any = w.__card;
      return card && card._controls;
    },
    null,
    { timeout: 5000 },
  );

  await page.evaluate(async () => {
    const w: any = window;
    await w.__sendMouseGesture(400, 260, 460, 260, 80);
  });

  const calls = await page.evaluate(() => (window as any).__serviceCalls);
  const swipeRight = (calls as any[]).find((c) => c.service === 'swipe_right');
  expect(swipeRight).toBeTruthy();
});
