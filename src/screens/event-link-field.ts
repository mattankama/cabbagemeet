import './event-link-field.css';

/** One element, with its class and text. */
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** How long "Link copied" shows after a copy. */
const CONFIRMATION_MS = 3000;

/** What Share sends along with the event link. */
export interface ShareDetails {
  /** The event title. */
  readonly title: string;
  /** A line to go with the link, if any. */
  readonly text?: string;
}

/**
 * The event link in a read-only field, labelled "Event link", for a screen that hands it on,
 * with a Copy button and a Share button that sends `share` with the link. The field is
 * always there to copy from by hand, whatever the browser can do.
 */
export function eventLinkField(link: string, share: ShareDetails): HTMLElement {
  const field = element('div', 'event-link-field');
  const label = element('label', 'event-link-field__label', 'Event link');
  label.htmlFor = 'event-link-field-input';
  const input = element('input', 'event-link-field__input');
  input.id = 'event-link-field-input';
  input.type = 'text';
  input.readOnly = true;
  input.value = link;
  // A link is read as it is: no spelling or case fixes, and left to right.
  input.spellcheck = false;
  input.autocapitalize = 'off';
  input.dir = 'ltr';

  // The confirmation is a live region from the start, so screen readers announce it.
  const confirmation = element('p', 'event-link-field__confirmation');
  confirmation.setAttribute('role', 'status');
  let confirmationTimer: ReturnType<typeof setTimeout> | undefined;

  /** Puts "Link copied" away. */
  const hideConfirmation = () => {
    clearTimeout(confirmationTimer);
    confirmation.replaceChildren();
  };

  /**
   * Shows "Link copied" for a few seconds, from the start again if it's showing. It's a new
   * node each time, so it fades in again and screen readers announce it again.
   */
  const confirmCopy = () => {
    hideConfirmation();
    confirmation.append(element('span', 'event-link-field__copied', 'Link copied'));
    confirmationTimer = setTimeout(hideConfirmation, CONFIRMATION_MS);
  };

  /**
   * Writes the link to the clipboard. Called straight from the tap, which Safari needs. A
   * browser with no clipboard to write to (an insecure origin) fails the same way as a
   * refused write.
   */
  const writeToClipboard = async () => navigator.clipboard.writeText(link);

  /** Selects the whole link in the field, so it can be copied by hand. */
  const selectLink = () => {
    hideConfirmation();
    input.focus();
    // iOS Safari doesn't select an input's text with select(), only with a range.
    input.setSelectionRange(0, input.value.length);
  };

  const copy = element('button', 'event-link-field__copy', 'Copy');
  copy.type = 'button';
  copy.addEventListener('click', () => {
    writeToClipboard().then(confirmCopy, selectLink);
  });

  const actions = element('div', 'event-link-field__actions');
  actions.append(copy);
  // Share only where the browser has the Web Share API.
  if ('share' in navigator) {
    const shareButton = element('button', 'event-link-field__share', 'Share');
    shareButton.type = 'button';
    shareButton.addEventListener('click', () => {
      // A cancelled share is silent. So is a failed one: the field is still there to copy.
      navigator.share({ ...share, url: link }).catch(() => {});
    });
    actions.append(shareButton);
  }
  actions.append(confirmation);
  field.append(label, input, actions);
  return field;
}
