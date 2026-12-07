import { type EventValue, isComplete, pendingParticipants } from '../../event/event';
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

export interface HandoffOptions {
  /** Called when the participant asks for Results, once the event is complete. */
  readonly onSeeResults?: () => void;
}

/** While participants are pending: send the link on to one of them, by direct message. */
function sendItOn(event: EventValue): HTMLElement[] {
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
  return [heading, instruction, names];
}

/** Once the event is complete: send the link back to the host, who chooses a time. */
function sendItBack(event: EventValue): HTMLElement[] {
  const heading = element('h1', '', 'Everyone has responded');
  // The host's name is first on the roster.
  const instruction = element('p', '', 'Send this link back to ');
  instruction.append(element('bdi', 'handoff__name', event.participants[0]?.name ?? ''), '.');
  return [heading, instruction];
}

/** "See results", for whoever wants to see the outcome now. */
function seeResults(onSeeResults: (() => void) | undefined): HTMLElement {
  const button = element('button', 'handoff__see-results', 'See results');
  button.type = 'button';
  button.addEventListener('click', () => onSeeResults?.());
  return button;
}

/**
 * The handoff screen, after a participant submits. While participants are pending, it says
 * who to send the new event link to, one person at a time by direct message; once the event
 * is complete, it says to send the link back to the host and offers "See results". Both
 * show the link. `link` is the whole event link, as the address bar shows it.
 */
export function handoffScreen(
  event: EventValue,
  link: string,
  { onSeeResults }: HandoffOptions = {},
): Screen {
  let main: HTMLElement | undefined;

  return {
    render(root) {
      main = element('main', 'page handoff');
      // Both states share the link the same way.
      const linkField = eventLinkField(link, {
        title: event.title,
        text: "Add when you're free, then pass it on.",
      });
      if (isComplete(event)) {
        main.append(...sendItBack(event), linkField, seeResults(onSeeResults));
      } else {
        main.append(...sendItOn(event), linkField);
      }
      root.append(main);
    },
    dispose() {
      main?.remove();
      main = undefined;
    },
  };
}
