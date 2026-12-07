import type { Screen } from '../screens/screen';

const APP_NAME = 'CabbageMeet';

/** What the app shows: one screen, and the title of the event it's about, if any. */
export interface View {
  readonly screen: Screen;
  readonly eventTitle?: string;
}

export interface ScreenChanges {
  /**
   * Shows `view` in place of the current screen: the old screen is disposed, focus moves to
   * the new screen's main heading, and the document title names the event.
   */
  show(view: View): void;
  /** Disposes the current screen. Nothing shows after this. */
  stop(): void;
}

/**
 * Screen changes in `root`. Each one is a same-document View Transition where the browser
 * has them, and an instant swap otherwise and under reduced motion (ADR-0006). The first
 * screen just appears.
 */
export function createScreenChanges(root: HTMLElement): ScreenChanges {
  let current: Screen | undefined;
  let stopped = false;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // An enhancement: Safari 16.4, the browser floor, doesn't have them (ADR-0002).
  const viewTransitions = 'startViewTransition' in document;

  const swap = ({ screen, eventTitle }: View) => {
    if (stopped) return;
    current?.dispose();
    current = screen;
    screen.render(root);
    document.title = eventTitle === undefined ? APP_NAME : `${eventTitle} · ${APP_NAME}`;
    // The heading isn't a control, so it takes focus from script only.
    const heading = root.querySelector('h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  };

  return {
    show(view) {
      if (current === undefined || reducedMotion.matches || !viewTransitions) {
        swap(view);
      } else {
        document.startViewTransition(() => swap(view));
      }
    },
    stop() {
      stopped = true;
      current?.dispose();
      current = undefined;
    },
  };
}
