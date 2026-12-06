/**
 * The event link codec (ADR-0004): an event becomes the payload of an event link,
 * `https://mattankama.github.io/cabbagemeet/#<payload>`, and back again. The payload is
 * base64url without padding, and its first byte names its format version in its top six
 * bits, in every format version there will ever be.
 *
 * Adding a format version. Any change to what a payload holds or how is a new version:
 *
 * 1. Write `format-v2.ts` beside `format-v1.ts`, with a version byte naming 2.
 * 2. Add its decoder to `DECODERS`, and make `encode` and `CURRENT_VERSION` use it.
 * 3. Add `fixtures-v2.ts` beside `fixtures-v1.ts`, with fixture links encoded by it, and
 *    test them as the v1 fixtures are tested.
 * 4. Leave `format-v1.ts` and `fixtures-v1.ts` as they are, with their tests: links made in
 *    format version 1 keep opening forever.
 */

import { type EventValue, validateEvent } from '../event/event';
import { fromBase64Url, toBase64Url } from './base64url';
import { decodeV1, encodeV1, VERSION as V1 } from './format-v1';

/**
 * What an event link's payload holds: its event, or why it can't be read. A *damaged* link
 * was cut short or altered; a *newer version* link was made by a newer CabbageMeet, so a
 * reload fixes it.
 */
export type DecodeResult =
  | { readonly ok: true; readonly event: EventValue }
  | { readonly ok: false; readonly reason: 'damaged' | 'newer-version' };

/** The format version `encode` writes. */
const CURRENT_VERSION = V1;

/** Every released format version's decoder, by version. Each stays forever. */
const DECODERS: Readonly<Record<number, (payload: Uint8Array) => Promise<EventValue>>> = {
  [V1]: decodeV1,
};

const DAMAGED: DecodeResult = { ok: false, reason: 'damaged' };

/**
 * The payload of the event link that holds `event`. Rejects with a RangeError, rather than
 * write a link that would decode to something else, when the event rules reject `event` or
 * the link can't hold it as it is.
 */
export async function encode(event: EventValue): Promise<string> {
  const problems = validateEvent(event);
  if (problems.length > 0) {
    throw new RangeError(`The event rules reject this event: ${JSON.stringify(problems)}`);
  }
  return toBase64Url(await encodeV1(event));
}

/**
 * The event an event link's payload (the part after `#`) holds. Never throws: a payload cut
 * short or altered, or one that holds an event the event rules reject, is *damaged*.
 */
export async function decode(payload: string): Promise<DecodeResult> {
  try {
    const bytes = fromBase64Url(payload);
    if (bytes === null || bytes[0] === undefined) return DAMAGED;
    const version = bytes[0] >> 2;
    if (version > CURRENT_VERSION) return { ok: false, reason: 'newer-version' };
    const decoder = DECODERS[version];
    if (decoder === undefined) return DAMAGED;
    const event = await decoder(bytes);
    return validateEvent(event).length === 0 ? { ok: true, event } : DAMAGED;
  } catch {
    return DAMAGED;
  }
}
