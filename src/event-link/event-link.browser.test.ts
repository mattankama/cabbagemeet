import { describe, expect, test, vi } from 'vitest';
import { decode, encode } from './event-link';
import { v1Fixtures } from './fixtures-v1';

const { partlyAnswered, worstCase } = v1Fixtures;

describe.each(Object.entries(v1Fixtures))(
  'the frozen v1 fixture %s, in this browser',
  (_, fixture) => {
    test('decodes to its event', async () => {
      expect(await decode(fixture.payload)).toEqual({ ok: true, event: fixture.event });
    });

    test('has an event that encodes, then decodes back to it', async () => {
      expect(await decode(await encode(fixture.event))).toEqual({ ok: true, event: fixture.event });
    });
  },
);

// The compressed fixtures, so this browser's DecompressionStream meets damaged input.
describe.each([
  ['nobodyFreeAnywhere', v1Fixtures.nobodyFreeAnywhere.payload],
  ['worstCase', worstCase.payload],
])('the frozen v1 fixture %s, damaged, in this browser', (_, payload) => {
  test('decodes as damaged when cut short anywhere', async () => {
    for (let length = 0; length < payload.length; length++) {
      const result = await decode(payload.slice(0, length));
      expect(result, `cut to ${length}`).toEqual({ ok: false, reason: 'damaged' });
    }
  });

  test('decodes to a failure when any character is swapped for another', async () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    for (let at = 0; at < payload.length; at++) {
      for (const flip of [0b000001, 0b100000, 0b111111]) {
        const other = alphabet[alphabet.indexOf(payload.charAt(at)) ^ flip];
        const altered = payload.slice(0, at) + other + payload.slice(at + 1);
        expect((await decode(altered)).ok, `${other} at ${at}`).toBe(false);
      }
    }
  });
});

describe('the realistic worst case, in this browser', () => {
  test('encodes to an event link of at most 2,000 characters', async () => {
    const link = `https://mattankama.github.io/cabbagemeet/#${await encode(worstCase.event)}`;
    expect(link.length).toBeLessThanOrEqual(2000);
  });
});

type Base64Methods = {
  toBase64?: (options?: object) => string;
  fromBase64?: (text: string, options?: object) => Uint8Array;
};
const uint8ArrayPrototype = Uint8Array.prototype as Uint8Array & Base64Methods;
const uint8ArrayClass = Uint8Array as typeof Uint8Array & Base64Methods;

/** Runs `body` with the native base64 methods taken away, as on browsers before 2025. */
async function withoutNativeBase64(body: () => Promise<void>): Promise<void> {
  const toBase64 = Object.getOwnPropertyDescriptor(uint8ArrayPrototype, 'toBase64');
  const fromBase64 = Object.getOwnPropertyDescriptor(uint8ArrayClass, 'fromBase64');
  delete uint8ArrayPrototype.toBase64;
  delete uint8ArrayClass.fromBase64;
  try {
    await body();
  } finally {
    if (toBase64 !== undefined) Object.defineProperty(uint8ArrayPrototype, 'toBase64', toBase64);
    if (fromBase64 !== undefined) Object.defineProperty(uint8ArrayClass, 'fromBase64', fromBase64);
  }
}

describe('in a browser with Uint8Array.toBase64 and Uint8Array.fromBase64', () => {
  test('encodes with Uint8Array.toBase64 and decodes with Uint8Array.fromBase64', async () => {
    const toBase64 = vi.spyOn(uint8ArrayPrototype as Required<Base64Methods>, 'toBase64');
    const fromBase64 = vi.spyOn(uint8ArrayClass as Required<Base64Methods>, 'fromBase64');
    try {
      const { event } = partlyAnswered;
      expect(await decode(await encode(event))).toEqual({ ok: true, event });
      expect(toBase64).toHaveBeenCalled();
      expect(fromBase64).toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });

  test('writes the same payloads without them, and reads every fixture back', async () => {
    const withNative = await Promise.all(Object.values(v1Fixtures).map((f) => encode(f.event)));
    await withoutNativeBase64(async () => {
      for (const [i, { payload, event }] of Object.values(v1Fixtures).entries()) {
        expect(await encode(event)).toBe(withNative[i]);
        expect(await decode(payload)).toEqual({ ok: true, event });
      }
    });
  });
});
