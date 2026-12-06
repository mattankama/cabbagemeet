import { expect, type Page, test } from '@playwright/test';

/** A CSS time in milliseconds. The minifier may write 200ms as .2s. */
function toMs(time: string): number {
  const match = /^(-?[\d.]+)(ms|s)$/.exec(time);
  if (!match) throw new Error(`Not a CSS time: "${time}"`);
  return Number(match[1]) * (match[2] === 's' ? 1000 : 1);
}

/** Every --motion-* token in the page's stylesheets, with its computed duration on :root in ms. */
async function motionDurations(page: Page): Promise<Record<string, number>> {
  const values = await page.evaluate(() => {
    const names = new Set<string>();
    const visit = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSStyleRule) {
          for (const name of Array.from(rule.style)) {
            if (name.startsWith('--motion-')) names.add(name);
          }
        }
        if ('cssRules' in rule) visit((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of Array.from(document.styleSheets)) visit(sheet.cssRules);

    const root = getComputedStyle(document.documentElement);
    return [...names].sort().map((name) => [name, root.getPropertyValue(name).trim()] as const);
  });
  return Object.fromEntries(values.map(([name, value]) => [name, toMs(value)]));
}

test('motion uses the motion tokens by default', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');

  expect(await motionDurations(page)).toEqual({
    '--motion-base': 200,
    '--motion-fast': 120,
    '--motion-slow': 320,
  });
});

test('reduced motion sets every motion duration to 0', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');

  const durations = await motionDurations(page);
  expect(Object.keys(durations)).toEqual(['--motion-base', '--motion-fast', '--motion-slow']);
  for (const [name, value] of Object.entries(durations)) {
    expect(value, name).toBe(0);
  }
});
