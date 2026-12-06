import type { Screen } from '../screen';
import './create-event.css';

/** A placeholder until #17 builds the create-event form. */
export function createEventScreen(): Screen {
  let main: HTMLElement | undefined;

  return {
    render(root) {
      main = document.createElement('main');
      main.className = 'page create-event';
      main.innerHTML = `
        <h1>Create an event</h1>
        <p>Find a time to meet: add when you're free, then pass the link on.</p>
        <p class="create-event__note">The form for creating an event is coming soon.</p>
      `;
      root.append(main);
    },
    dispose() {
      main?.remove();
      main = undefined;
    },
  };
}
