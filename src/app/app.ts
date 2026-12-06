import { isComplete } from '../event/event';
import { decode } from '../event-link/event-link';
import { brokenLinkScreen } from '../screens/broken-link/broken-link';
import { createEventScreen } from '../screens/create-event/create-event';
import { eventPageScreen } from '../screens/event-page/event-page';
import { resultsScreen } from '../screens/results/results';
import { createScreenChanges, type View } from './screen-changes';

/**
 * What the event link in the hash calls for: an empty hash starts a new event, a link that
 * can't be read shows why, a complete event opens Results, and any other the event page.
 */
async function viewFor(hash: string): Promise<View> {
  const payload = hash.replace(/^#/, '');
  if (payload === '') return { screen: createEventScreen() };
  const decoded = await decode(payload);
  if (!decoded.ok) return { screen: brokenLinkScreen(decoded.reason) };
  const { event } = decoded;
  const screen = isComplete(event) ? resultsScreen(event) : eventPageScreen(event);
  return { screen, eventTitle: event.title };
}

/**
 * Mounts CabbageMeet into `root`: shows the screen for the event link in the hash, and
 * changes it whenever the hash changes. Returns a function that stops the app.
 */
export function startApp(root: HTMLElement): () => void {
  const screens = createScreenChanges(root);
  let stopped = false;
  /** Counts the times the app has gone to show a view, so only the latest one shows. */
  let requests = 0;

  const showViewForHash = async () => {
    const request = ++requests;
    const view = await viewFor(location.hash);
    if (!stopped && request === requests) screens.show(view);
  };
  void showViewForHash();
  window.addEventListener('hashchange', showViewForHash);

  return () => {
    stopped = true;
    window.removeEventListener('hashchange', showViewForHash);
    screens.stop();
  };
}
