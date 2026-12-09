import type { TabHistory } from './screen-history';

/**
 * The tab's own history and address: the history seam's adapter for the browser. The event
 * link is the URL's hash, and `history.state` names the screen (ADR-0011).
 *
 * It smooths over two things the browser does. A new hash fires both `popstate` and
 * `hashchange`, so a move is reported once, when where the tab is has changed. And the
 * `popstate` that its own `back()` causes, plus any `hashchange` after it, isn't reported.
 */
export function windowHistory(): TabHistory {
  /** Where the tab is: the hash and the state. */
  const here = () => `${location.hash}\n${JSON.stringify(history.state)}`;
  /** Where the tab was when a move was last reported, or when this wrote an entry. */
  let last = here();
  /** Set while `back()` waits for its `popstate`. */
  let goingBack = false;

  const eventLink = (payload: string) => `${location.origin}${location.pathname}#${payload}`;
  const url = (payload: string | undefined) =>
    payload === undefined ? undefined : eventLink(payload);

  return {
    current: () => ({ payload: location.hash.replace(/^#/, ''), state: history.state }),
    push(state, payload) {
      history.pushState(state, '', url(payload));
      last = here();
    },
    replace(state, payload) {
      history.replaceState(state, '', url(payload));
      last = here();
    },
    back() {
      return new Promise((resolve) => {
        goingBack = true;
        window.addEventListener(
          'popstate',
          () => {
            goingBack = false;
            last = here();
            resolve();
          },
          { once: true },
        );
        history.back();
      });
    },
    onMove(listener) {
      const moved = () => {
        if (goingBack || here() === last) return;
        last = here();
        listener();
      };
      window.addEventListener('popstate', moved);
      window.addEventListener('hashchange', moved);
      return () => {
        window.removeEventListener('popstate', moved);
        window.removeEventListener('hashchange', moved);
      };
    },
    eventLink,
  };
}
