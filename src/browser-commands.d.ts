// The browser commands vite.config.ts gives Browser Mode tests, typed for `commands` from
// `vitest/browser`.

export {};

declare module 'vitest/browser' {
  interface BrowserCommands {
    /** Turns the page's reduced-motion preference on or off. */
    emulateReducedMotion: (reduce: boolean) => Promise<void>;
  }
}
