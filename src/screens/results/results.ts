import type { EventValue } from '../../event/event';
import type { Screen } from '../screen';

/** Results, for a complete event link. A placeholder with the title until #19 builds it. */
export function resultsScreen(event: EventValue): Screen {
  let main: HTMLElement | undefined;

  return {
    render(root) {
      main = document.createElement('main');
      main.className = 'page';
      const title = document.createElement('h1');
      title.dir = 'auto';
      title.textContent = event.title;
      const note = document.createElement('p');
      note.textContent = 'Everyone has responded. Results are coming soon.';
      main.append(title, note);
      root.append(main);
    },
    dispose() {
      main?.remove();
      main = undefined;
    },
  };
}
