import { createEventScreen } from '../screens/create-event/create-event';
import { placeholderScreen } from '../screens/placeholder/placeholder';
import type { Screen } from '../screens/screen';

/** The screen for the event link in the hash. An empty hash starts a new event. */
function screenFor(hash: string): Screen {
  return hash === '' ? createEventScreen() : placeholderScreen();
}

/**
 * Mounts CabbageMeet into `root`: renders the screen for the current hash, and swaps it
 * for the next one whenever the hash changes. Returns a function that stops the app.
 */
export function startApp(root: HTMLElement): () => void {
  let screen = screenFor(location.hash);
  screen.render(root);

  const showScreenForHash = () => {
    screen.dispose();
    screen = screenFor(location.hash);
    screen.render(root);
  };
  window.addEventListener('hashchange', showScreenForHash);

  return () => {
    window.removeEventListener('hashchange', showScreenForHash);
    screen.dispose();
  };
}
