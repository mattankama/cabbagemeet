import { Buffer } from 'node:buffer';
import { crc32, inflateRawSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { type EventValue, heatmap, isComplete, pendingParticipants } from '../event/event';
import { bestTimeRanges } from '../results/results';
import { decode, encode } from './event-link';
import { v1Fixtures } from './fixtures-v1';

const dinner: EventValue = {
  title: 'Dinner',
  timeZone: 'Europe/London',
  dates: ['2026-12-10', '2026-12-11'],
  timeWindow: { start: 18, end: 22 },
  participants: [
    { name: 'Ana', response: null },
    { name: 'Ben', response: null },
  ],
};

const damaged = { ok: false, reason: 'damaged' };

/** Only base64url's characters, and no `=` padding. */
const BASE64URL_ONLY = /^[A-Za-z0-9_-]+$/;
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

describe.each(Object.entries(v1Fixtures))('the frozen v1 fixture %s', (_, { payload, event }) => {
  test('decodes to its event', async () => {
    expect(await decode(payload)).toEqual({ ok: true, event });
  });

  test('is written in base64url only, with no padding', () => {
    expect(payload).toMatch(BASE64URL_ONLY);
  });

  test('has an event that encodes to base64url with no padding, then decodes back to it', async () => {
    const encoded = await encode(event);
    expect(encoded).toMatch(BASE64URL_ONLY);
    expect(await decode(encoded)).toEqual({ ok: true, event });
  });

  test('decodes as damaged when cut short anywhere', async () => {
    for (let length = 0; length < payload.length; length++) {
      expect(await decode(payload.slice(0, length)), `cut to ${length}`).toEqual(damaged);
    }
  });

  test('decodes to a failure when any bit of any byte is flipped', async () => {
    const bytes = Buffer.from(payload, 'base64url');
    for (let at = 0; at < bytes.length; at++) {
      for (let bit = 0; bit < 8; bit++) {
        const altered = Buffer.from(bytes);
        altered[at] = (altered[at] ?? 0) ^ (1 << bit);
        const result = await decode(altered.toString('base64url'));
        expect(result.ok, `byte ${at}, bit ${bit}`).toBe(false);
      }
    }
  });

  test('decodes to a failure when any character is swapped for another', async () => {
    // Each character's lowest bit (in the last one, a bit no byte uses), its highest, and all six.
    for (let at = 0; at < payload.length; at++) {
      for (const flip of [0b000001, 0b100000, 0b111111]) {
        const other = BASE64URL[BASE64URL.indexOf(payload.charAt(at)) ^ flip];
        const altered = payload.slice(0, at) + other + payload.slice(at + 1);
        expect((await decode(altered)).ok, `${other} at ${at}`).toBe(false);
      }
    }
  });
});

describe('the v1 fixtures, by name', () => {
  const pendingNames = (event: EventValue) => pendingParticipants(event).map(({ name }) => name);
  const { notAnsweredYet, partlyAnswered, complete, emptyResponse, nobodyFreeAnywhere } =
    v1Fixtures;

  test('notAnsweredYet has every participant pending', () => {
    expect(pendingNames(notAnsweredYet.event)).toEqual(['Ana', 'Ben', 'Chloé']);
  });

  test('partlyAnswered has the host and one other answered, and two pending', () => {
    expect(pendingNames(partlyAnswered.event)).toEqual(['Chloé', 'Dev']);
  });

  test('complete and nobodyFreeAnywhere are complete, and no other fixture but the worst case is', () => {
    const completeOnes = Object.entries(v1Fixtures).filter(([, f]) => isComplete(f.event));
    expect(completeOnes.map(([name]) => name)).toEqual([
      'complete',
      'nobodyFreeAnywhere',
      'worstCase',
    ]);
    expect(complete.event.participants).toHaveLength(4);
  });

  test('complete ranks the time ranges its comment names, and nobodyFreeAnywhere has none', () => {
    const ranked = bestTimeRanges(complete.event).map(
      ({ date, startMinutes, endMinutes, cant }) => ({
        date,
        startMinutes,
        endMinutes,
        cant,
      }),
    );
    expect(ranked).toEqual([
      { date: '2027-01-14', startMinutes: 19.5 * 60, endMinutes: 21 * 60, cant: [] },
      { date: '2027-01-12', startMinutes: 20 * 60, endMinutes: 21 * 60, cant: [] },
      { date: '2027-01-12', startMinutes: 21 * 60, endMinutes: 22 * 60, cant: ['Dev'] },
      { date: '2027-01-13', startMinutes: 18 * 60, endMinutes: 19 * 60, cant: ['Chloé'] },
      { date: '2027-01-13', startMinutes: 19 * 60, endMinutes: 20 * 60, cant: ['Ben'] },
    ]);
    expect(bestTimeRanges(nobodyFreeAnywhere.event)).toEqual([]);
  });

  test('emptyResponse has a participant who answered free at none of the times', () => {
    expect(emptyResponse.event.participants[1]).toEqual({ name: 'Ben', response: new Set() });
  });

  test('nobodyFreeAnywhere has nobody free at any slot', () => {
    expect(heatmap(nobodyFreeAnywhere.event).every(({ free }) => free.length === 0)).toBe(true);
  });
});

describe('the realistic worst case', () => {
  const { payload, event } = v1Fixtures.worstCase;

  test('has 20 participants, all answered, 14 dates of 48 slots and the longest names', () => {
    expect(event.participants).toHaveLength(20);
    expect(event.participants.every(({ response }) => response !== null)).toBe(true);
    expect(event.dates).toHaveLength(14);
    expect(event.timeWindow).toEqual({ start: 0, end: 24 });
    expect(Buffer.byteLength(event.title)).toBe(80);
    // 10 Chinese characters of 3 bytes each: the most that fit in 32 bytes.
    for (const { name } of event.participants) expect(Buffer.byteLength(name)).toBe(30);
    // The longest IANA name browsers accept: an alias, 2 characters longer than any canonical name.
    expect(event.timeZone).toBe('America/Argentina/ComodRivadavia');
  });

  test('fits in a 2,000-character event link, as frozen and as encoded today', async () => {
    const link = (p: string) => `https://mattankama.github.io/cabbagemeet/#${p}`;
    expect(link(payload).length).toBeLessThanOrEqual(2000);
    expect(link(await encode(event)).length).toBeLessThanOrEqual(2000);
  });
});

describe('encoding then decoding', () => {
  test('gives back dates years apart', async () => {
    const event: EventValue = { ...dinner, dates: ['2026-12-31', '2027-01-01', '2031-02-28'] };
    expect(await decode(await encode(event))).toEqual({ ok: true, event });
  });
});

describe('encoding an event an event link cannot hold as it is', () => {
  test.each<[string, EventValue]>([
    ['one the event rules reject', { ...dinner, participants: [{ name: 'Ana', response: null }] }],
    [
      // Dinner has 2 dates of 8 slots: slots 0 to 15.
      'a response with a slot outside the event',
      {
        ...dinner,
        participants: [{ name: 'Ana', response: new Set([16]) }, ...dinner.participants.slice(1)],
      },
    ],
    ['a date that does not exist', { ...dinner, dates: ['2026-02-28', '2026-02-30'] }],
    ['a date not written YYYY-MM-DD', { ...dinner, dates: ['2026-12-1'] }],
    ['a date before 1970', { ...dinner, dates: ['1969-12-31'] }],
  ])('rejects %s', async (_, event) => {
    await expect(encode(event)).rejects.toThrow(RangeError);
  });
});

describe('a payload from a newer version of CabbageMeet', () => {
  /** A payload whose version byte names `version`, in its top six bits, followed by `rest`. */
  const fromVersion = (version: number, ...rest: number[]) =>
    Buffer.of(version << 2, ...rest).toString('base64url');

  test.each([
    ['format version 2, with nothing after it', fromVersion(2)],
    ['format version 2, with bytes this version cannot read', fromVersion(2, 0xff, 0, 7)],
    ['the highest format version', fromVersion(63, 1, 2, 3, 4, 5)],
  ])('decodes as newer version: %s', async (_, payload) => {
    expect(await decode(payload)).toEqual({ ok: false, reason: 'newer-version' });
  });

  test('decodes as damaged when its version byte names format version 0', async () => {
    expect(await decode(fromVersion(0, 1, 2, 3, 4, 5))).toEqual(damaged);
  });
});

describe('a format version 1 payload built by hand', () => {
  /** Text as format version 1 writes it: its UTF-8 length in one byte, then its bytes. */
  const text = (value: string) => {
    const bytes = Buffer.from(value, 'utf8');
    return [bytes.length, ...bytes];
  };

  /**
   * A whole uncompressed version 1 payload: the version byte (version 1, no flags, unless
   * given), the body, then the CRC-32 of both, most significant byte first.
   */
  const v1Payload = (body: number[], versionByte = 1 << 2) => {
    const bytes = Buffer.of(versionByte, ...body);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(bytes));
    return Buffer.concat([bytes, checksum]).toString('base64url');
  };

  /** 2026-12-10 is day 20,797 after 1970-01-01, as a varint: 0xBD 0xA2 0x01. */
  const DECEMBER_10 = [0xbd, 0xa2, 0x01];

  /** 9999-12-31 is day 2,932,896, and 10000-01-01 the day after: 0xA1 0x81 0xB3 0x01. */
  const YEAR_10000 = [0xa1, 0x81, 0xb3, 0x01];

  const body = ({
    dates = [2, ...DECEMBER_10, 1],
    timeWindow = [18, 22],
    roster = [2, ...text('Ana'), ...text('Ben')],
    responded = 0b0000_0000,
  } = {}) => [
    ...text('Dinner'),
    ...text('Europe/London'),
    ...dates,
    ...timeWindow,
    ...roster,
    responded,
  ];

  test('decodes to its event', async () => {
    expect(await decode(v1Payload(body()))).toEqual({ ok: true, event: dinner });
  });

  test.each([
    ['one participant', body({ roster: [1, ...text('Ana')] })],
    ['two participants with the same name', body({ roster: [2, ...text('Ana'), ...text('ana')] })],
    ['the same date twice', body({ dates: [2, ...DECEMBER_10, 0] })],
    ['a time window ending before it starts', body({ timeWindow: [22, 18] })],
  ])('decodes as damaged when its checksum is right but it holds %s', async (_, bytes) => {
    expect(await decode(v1Payload(bytes))).toEqual(damaged);
  });

  test.each([
    ['a flag this version does not have', v1Payload(body(), (1 << 2) | 0b10)],
    ['stray bits after the last "responded" bit', v1Payload(body({ responded: 0b0000_0001 }))],
    ['bytes after the last response', v1Payload([...body(), 0])],
    ['a date after 9999-12-31', v1Payload(body({ dates: [1, ...YEAR_10000] }))],
    ['UTF-8 that is not valid', v1Payload(body({ roster: [2, ...text('Ana'), 2, 0xc3, 0x28] }))],
    [
      'a number written with more bytes than it needs',
      v1Payload(body({ roster: [0x82, 0x00, ...text('Ana'), ...text('Ben')] })),
    ],
    [
      'a roster count far beyond the bytes that follow',
      v1Payload(body({ roster: [0xff, 0xff, 0xff, 0x7f, ...text('Ana'), ...text('Ben')] })),
    ],
  ])('decodes as damaged when its checksum is right but it has %s', async (_, payload) => {
    expect(await decode(payload)).toEqual(damaged);
  });
});

describe('compression', () => {
  /** 20 participants free at the same times on 14 dates, 48 slots a date: very repetitive. */
  const repetitive: EventValue = {
    ...dinner,
    dates: Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 10).padStart(2, '0')}`),
    timeWindow: { start: 0, end: 24 },
    participants: Array.from({ length: 20 }, (_, i) => ({
      name: `Participant ${i + 1}`,
      response: new Set(Array.from({ length: 14 }, (_, date) => date * 48 + 20)),
    })),
  };

  test('keeps the body compressed with deflate-raw when that is shorter, flagged in bit 0 of the version byte, with the CRC-32 over the bytes before it and the uncompressed body', async () => {
    const bytes = Buffer.from(await encode(repetitive), 'base64url');
    const versionByte = bytes.subarray(0, 1);
    const compressed = bytes.subarray(1, -4);
    const body = inflateRawSync(compressed);

    expect(versionByte[0]).toBe((1 << 2) | 0b01);
    expect(body.length).toBeGreaterThan(bytes.length);
    expect(bytes.readUInt32BE(bytes.length - 4)).toBe(
      crc32(Buffer.concat([versionByte, compressed, body])),
    );
    expect(await decode(bytes.toString('base64url'))).toEqual({ ok: true, event: repetitive });
  });

  test('keeps the body as it is when compressing would not shorten it', async () => {
    const bytes = Buffer.from(await encode(dinner), 'base64url');
    expect(bytes[0]).toBe(1 << 2);
  });
});

describe('where Uint8Array.toBase64 and Uint8Array.fromBase64 are missing', () => {
  /** Runs `body` with the native base64 methods taken away, as on browsers before 2025. */
  async function withoutNativeBase64(body: () => Promise<void>): Promise<void> {
    const uint8ArrayPrototype: object = Uint8Array.prototype;
    const uint8ArrayClass: object = Uint8Array;
    const toBase64 = Object.getOwnPropertyDescriptor(uint8ArrayPrototype, 'toBase64');
    const fromBase64 = Object.getOwnPropertyDescriptor(uint8ArrayClass, 'fromBase64');
    Reflect.deleteProperty(uint8ArrayPrototype, 'toBase64');
    Reflect.deleteProperty(uint8ArrayClass, 'fromBase64');
    try {
      await body();
    } finally {
      if (toBase64) Object.defineProperty(uint8ArrayPrototype, 'toBase64', toBase64);
      if (fromBase64) Object.defineProperty(uint8ArrayClass, 'fromBase64', fromBase64);
    }
  }

  test('decodes every v1 fixture, and encodes and decodes its event, with btoa and atob', async () => {
    await withoutNativeBase64(async () => {
      for (const { payload, event } of Object.values(v1Fixtures)) {
        expect(await decode(payload)).toEqual({ ok: true, event });
        const encoded = await encode(event);
        expect(encoded).toMatch(BASE64URL_ONLY);
        expect(await decode(encoded)).toEqual({ ok: true, event });
      }
    });
  });
});
