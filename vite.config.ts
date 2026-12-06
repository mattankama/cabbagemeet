import { playwright } from '@vitest/browser-playwright';
import { configDefaults, defineConfig } from 'vitest/config';

/** Browser Mode in every engine, with the device locale fixed, since Intl formats with it. */
const browserMode = (locale: string) => ({
  enabled: true,
  headless: true,
  provider: playwright({ contextOptions: { locale } }),
  instances: [
    { browser: 'chromium' as const },
    { browser: 'firefox' as const },
    { browser: 'webkit' as const },
  ],
});

/** Browser tests that check formatting in a second locale: day-first dates, 24-hour time. */
const enGbTests = 'src/**/*.en-GB.browser.test.ts';

export default defineConfig({
  // GitHub Pages serves the site under the repo name (ADR-0008).
  base: '/cabbagemeet/',
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: ['src/**/*.browser.test.ts'],
          environment: 'node',
          // Vitest empties CSS by default, even `?raw` imports; the role-token rule reads them.
          css: true,
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['src/**/*.browser.test.ts'],
          exclude: [...configDefaults.exclude, enGbTests],
          browser: browserMode('en-US'),
        },
      },
      {
        extends: true,
        test: {
          name: 'browser-en-GB',
          include: [enGbTests],
          browser: browserMode('en-GB'),
        },
      },
    ],
  },
});
