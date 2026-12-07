import { expect, test } from 'vitest';

// ADR-0003: the core modules are framework-free and import nothing from screens/ or app/.
// Nor does dom/, the DOM builders that the core modules and the screens share.

/** Every script in the core modules, except the tests. */
const sources = import.meta.glob<string>(
  [
    '/src/{event,event-link,results,availability-grid,month-calendar,dom}/**/*.ts',
    '!/src/**/*.test.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
);

/** The module specifiers a source imports or re-exports, static or dynamic. */
const specifiers = (source: string) =>
  Array.from(
    source.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g),
    (match) => match[1] ?? '',
  );

test('the core modules import nothing from screens/ or app/', () => {
  expect(Object.keys(sources)).toContain('/src/availability-grid/availability-grid.ts');

  const reachingOut = Object.entries(sources).flatMap(([file, source]) =>
    specifiers(source)
      .filter((specifier) => specifier.startsWith('.'))
      .map((specifier) => new URL(specifier, `file://${file}`).pathname)
      .filter((path) => /^\/src\/(screens|app)\//.test(path))
      .map((path) => `${file} imports ${path}`),
  );

  expect(reachingOut).toEqual([]);
});
