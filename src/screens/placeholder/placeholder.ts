import type { Screen } from '../screen';

/**
 * Shown for any non-empty hash, until #15 opens event links on the event page or the
 * broken-link screen.
 */
export function placeholderScreen(): Screen {
  let main: HTMLElement | undefined;

  return {
    render(root) {
      main = document.createElement('main');
      main.className = 'page';
      main.innerHTML = `
        <h1>Coming soon</h1>
        <p>CabbageMeet can't open event links yet.</p>
      `;
      root.append(main);
    },
    dispose() {
      main?.remove();
      main = undefined;
    },
  };
}
