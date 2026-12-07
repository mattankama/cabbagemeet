import { charactersLeft, fitToByteLimit } from '../../event/event';

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/**
 * Fits an edit to a byte limit the way `maxlength` fits one to a number of characters: of
 * the new text, as many whole characters as fit are kept, and the text around the edit is
 * left as it was. `caret` is where the edit ends in `next`.
 */
function fitEdit(previous: string, next: string, caret: number, maxBytes: number) {
  // The edit lies between a start and an end that it left unchanged.
  let start = 0;
  const startMax = Math.min(caret, previous.length);
  while (start < startMax && next[start] === previous[start]) start++;
  let end = 0;
  const endMax = Math.min(next.length - caret, previous.length - start);
  while (end < endMax && next.at(-1 - end) === previous.at(-1 - end)) end++;
  // Neither may end half-way through a code point.
  if (start > 0 && isHighSurrogate(next.charCodeAt(start - 1))) start--;
  if (end > 0 && isLowSurrogate(next.charCodeAt(next.length - end))) end--;

  const before = next.slice(0, start);
  const after = next.slice(next.length - end);
  const room = fitToByteLimit(after, maxBytes).bytesLeft;
  // Fitted together with the text before it, so an emoji or a mark that joins onto the
  // last character there is kept whole or not at all.
  const kept = fitToByteLimit(next.slice(0, next.length - end), room).text;
  // The new text would split the character before it, so none of it fits.
  if (kept.length < before.length) return { value: before + after, caret: before.length };
  return { value: kept + after, caret: kept.length };
}

/** A text field that stops at its byte limit, with the counter that goes with it. */
export interface ByteLimitedInput {
  readonly input: HTMLInputElement;
  /**
   * How many more characters like the last one typed fit, as "2 left", once a quarter of
   * the limit's bytes or less is left; empty and hidden before that. So it counts down by
   * one a character in any script: 10 Chinese characters in a 32-byte name leave "0 left".
   */
  readonly counter: HTMLElement;
}

/**
 * A text field that stops at `maxBytes` UTF-8 bytes and never splits a character. Text
 * typed while an input method is composing is fitted once it's done. `onInput` is called
 * after every edit, with the value as fitted. The input's id is `id`, and its counter's is
 * `id` followed by "-counter".
 */
export function byteLimitedInput(
  id: string,
  value: string,
  maxBytes: number,
  onInput: (value: string) => void,
  signal: AbortSignal,
): ByteLimitedInput {
  const input = document.createElement('input');
  input.id = id;
  input.className = 'create-event__input';
  input.type = 'text';
  input.dir = 'auto';
  input.autocomplete = 'off';
  // Polite, so it's heard while typing near the limit, and only then.
  const counter = document.createElement('span');
  counter.id = `${id}-counter`;
  counter.className = 'create-event__counter';
  counter.setAttribute('aria-live', 'polite');

  const showRoomLeft = () => {
    const { bytesLeft } = fitToByteLimit(input.value, maxBytes);
    const near = bytesLeft * 4 <= maxBytes;
    counter.textContent = near ? `${charactersLeft(input.value, maxBytes)} left` : '';
    counter.hidden = !near;
  };
  let accepted = fitToByteLimit(value, maxBytes).text;
  input.value = accepted;
  showRoomLeft();

  const fitValue = () => {
    const next = input.value;
    if (fitToByteLimit(next, maxBytes).text !== next) {
      const fitted = fitEdit(accepted, next, input.selectionEnd ?? next.length, maxBytes);
      input.value = fitted.value;
      input.setSelectionRange(fitted.caret, fitted.caret);
    }
    accepted = input.value;
    showRoomLeft();
    onInput(accepted);
  };
  input.addEventListener(
    'input',
    (event) => {
      if (!(event instanceof InputEvent && event.isComposing)) fitValue();
    },
    { signal },
  );
  input.addEventListener('compositionend', fitValue, { signal });
  return { input, counter };
}
