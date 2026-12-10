import { test, expect } from '@playwright/test';

test('free cards render at tablet size without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:4173/test/visual/index.html');
  for (const tag of ['cyberdeck-thermostat', 'cyberdeck-covers', 'cyberdeck-energy']) {
    await expect(page.locator(tag).first()).toBeVisible();
  }
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test/visual/out/p1.png', fullPage: false });
  const heights = await page.$$eval('cyberdeck-thermostat, cyberdeck-covers, cyberdeck-energy', (els) => els.map((e) => e.getBoundingClientRect().height));
  for (const h of heights) expect(h).toBeLessThanOrEqual(420);
  const nan = await page.$$eval('cyberdeck-thermostat, cyberdeck-covers, cyberdeck-energy', (els) => els.some((e) => /NaN/.test(e.shadowRoot!.innerHTML)));
  expect(nan).toBe(false);
  const shells = await page.$$eval('cyberdeck-thermostat, cyberdeck-covers, cyberdeck-energy', (els) => els.map((e) => {
    const c = e.shadowRoot!.querySelector('ha-card') as HTMLElement; const cs = getComputedStyle(c);
    return { display: cs.display, bg: cs.backgroundImage, h: c.getBoundingClientRect().height, host: e.getBoundingClientRect().height };
  }));
  for (const s of shells) {
    expect(s.display).toBe('block');
    expect(s.bg).toContain('gradient');
    expect(Math.abs(s.h - s.host)).toBeLessThan(2);
  }
  expect(errors).toEqual([]);
});
