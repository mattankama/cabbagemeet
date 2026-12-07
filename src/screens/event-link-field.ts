import './event-link-field.css';

/**
 * The event link in a read-only field, labelled "Event link", for a screen that hands it on.
 * It's always there to copy from by hand, whatever the browser can do.
 */
export function eventLinkField(link: string): HTMLElement {
  const field = document.createElement('div');
  field.className = 'event-link-field';
  const label = document.createElement('label');
  label.className = 'event-link-field__label';
  label.htmlFor = 'event-link-field-input';
  label.textContent = 'Event link';
  const input = document.createElement('input');
  input.className = 'event-link-field__input';
  input.id = 'event-link-field-input';
  input.type = 'text';
  input.readOnly = true;
  input.value = link;
  // A link is read as it is: no spelling or case fixes, and left to right.
  input.spellcheck = false;
  input.autocapitalize = 'off';
  input.dir = 'ltr';
  field.append(label, input);
  return field;
}
