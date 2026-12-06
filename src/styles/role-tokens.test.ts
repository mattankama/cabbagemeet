import { expect, test } from 'vitest';
import tokensCss from './tokens.css?raw';

// ADR-0005: components read role tokens only, never the hue-named palette.

/** The palette: every custom property that tokens.css sets to a raw hex colour. */
const palette = new Set(
  Array.from(tokensCss.matchAll(/(--[\w-]+)\s*:\s*#[\da-f]{3,8}\s*;/gi), (match) => match[1]),
);

/** Every stylesheet and script in src/, except the tokens file and the tests. */
const sources = import.meta.glob<string>(
  ['/src/**/*.{css,ts}', '!/src/styles/tokens.css', '!/src/**/*.test.ts'],
  { query: '?raw', import: 'default', eager: true },
);

test('tokens.css names the hue palette apart from the role tokens', () => {
  expect(palette).toContain('--gray-900');
  expect(palette).toContain('--sage-300');
  expect(palette).not.toContain('--color-bg');
  expect(palette).not.toContain('--color-heat-5');
});

test('nothing outside tokens.css reads a palette token', () => {
  expect(Object.keys(sources)).toContain('/src/styles/base.css');

  const misuses = Object.entries(sources).flatMap(([file, source]) =>
    Array.from(source.matchAll(/var\(\s*(--[\w-]+)/g), (match) => match[1])
      .filter((name) => name !== undefined && palette.has(name))
      .map((name) => `${file} reads ${name}`),
  );

  expect(misuses).toEqual([]);
});
