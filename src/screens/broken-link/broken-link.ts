import type { DecodeResult } from '../../event-link/event-link';
import type { Screen } from '../screen';
import './broken-link.css';

/** Why an event link can't be opened: decoding it failed for this reason. */
export type BrokenLinkReason = Extract<DecodeResult, { ok: false }>['reason'];

/** The message for each reason: the problem as the heading, then what to do about it. */
const MESSAGES: Readonly<Record<BrokenLinkReason, { problem: string; remedy: string }>> = {
  damaged: {
    problem: 'This link is damaged or incomplete.',
    remedy: 'Ask the person who sent it to send it again.',
  },
  'newer-version': {
    problem: 'This link was made with a newer version of CabbageMeet.',
    remedy: 'Reload the page.',
  },
};

/** The broken-link screen: the event link couldn't be read, so it shows no event data. */
export function brokenLinkScreen(reason: BrokenLinkReason): Screen {
  let main: HTMLElement | undefined;

  return {
    render(root) {
      const { problem, remedy } = MESSAGES[reason];
      main = document.createElement('main');
      main.className = 'page broken-link';
      const heading = document.createElement('h1');
      heading.className = 'broken-link__problem';
      heading.textContent = problem;
      const paragraph = document.createElement('p');
      paragraph.textContent = remedy;
      // The space between them keeps the two sentences apart in the page's text.
      main.append(heading, ' ', paragraph);
      root.append(main);
    },
    dispose() {
      main?.remove();
      main = undefined;
    },
  };
}
