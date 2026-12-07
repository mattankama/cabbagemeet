import { type EventValue, pendingParticipants } from '../../event/event';
import { eventLinkField } from '../event-link-field';
import type { Screen } from '../screen';
import './handoff.css';

/** One element, with its class and text. */
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * The handoff screen, after a participant submits: it says who to send the new event link
 * to, one person at a time by direct message, and shows the link. `link` is the whole event
 * link, as the address bar shows it.
 */
export function handoffScreen(event: EventValue, link: string): Screen {
  let main: HTMLElement | undefined;

  return {
    render(root) {
      const heading = element('h1', '', 'Send it to the next person');
      const instruction = element(
        'p',
        '',
        'Send this link by direct message to one of these people, not to a group chat:',
      );
      instruction.id = 'handoff-instruction';
      const names = element('ul', 'handoff__names');
      names.setAttribute('aria-labelledby', instruction.id);
      for (const { name } of pendingParticipants(event)) {
        // Each name in its own direction, without turning the list around.
        const item = element('li', 'handoff__name');
        item.append(element('bdi', '', name));
        names.append(item);
      }

      main = element('main', 'page handoff');
      main.append(
        heading,
        instruction,
        names,
        eventLinkField(link, {
          title: event.title,
          text: "Add when you're free, then pass it on.",
        }),
      );
      root.append(main);
    },
    dispose() {
      main?.remove();
      main = undefined;
    },
  };
}
