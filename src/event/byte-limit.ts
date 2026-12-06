const utf8 = new TextEncoder();

/** How many bytes `text` takes in UTF-8, the encoding the event link uses. */
export function utf8Length(text: string): number {
  return utf8.encode(text).length;
}

/**
 * One grapheme, near enough, for browsers without `Intl.Segmenter` (Firefox before 125):
 * a CR LF pair; a flag (two regional indicators); or a character with its combining marks,
 * variation selectors, skin tones and emoji tags, joined by zero-width joiners to the next.
 * The last alternative takes any stray code point, so the pieces always add up to the text.
 */
const ROUGH_GRAPHEME =
  /\r\n|\p{Regional_Indicator}{2}|\P{M}(?:\p{M}|\p{Emoji_Modifier}|[\u{E0020}-\u{E007F}])*(?:\u200D\P{M}(?:\p{M}|\p{Emoji_Modifier}|[\u{E0020}-\u{E007F}])*)*|./gsu;

/** Splits text into graphemes: with `Intl.Segmenter` where it exists, else roughly. */
function splitGraphemes(text: string): Iterable<string> {
  if (typeof Intl.Segmenter !== 'function') return text.match(ROUGH_GRAPHEME) ?? [];
  const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text);
  return Array.from(segments, ({ segment }) => segment);
}

/** Text cut to fit a byte limit, and how many UTF-8 bytes of room are left after it. */
export interface FittedText {
  readonly text: string;
  readonly bytesLeft: number;
}

/**
 * Cuts `text` to at most `maxBytes` UTF-8 bytes without splitting a grapheme, for inputs
 * that stop at their limit and for their counters.
 */
export function fitToByteLimit(text: string, maxBytes: number): FittedText {
  let fitted = '';
  let bytesLeft = maxBytes;
  for (const grapheme of splitGraphemes(text)) {
    const bytes = utf8Length(grapheme);
    if (bytes > bytesLeft) break;
    fitted += grapheme;
    bytesLeft -= bytes;
  }
  return { text: fitted, bytesLeft };
}
