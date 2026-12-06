import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type * as eventModule from './event';

// The spec's own numbers: a 32-byte name fits 32 Latin letters, 16 Hebrew letters,
// 10 Chinese characters or 8 emoji.

/** Firefox before 125 (the floor is 114) has no Intl.Segmenter. */
function withoutIntlSegmenter() {
  vi.stubGlobal('Intl', Object.create(Intl, { Segmenter: { value: undefined } }));
}

describe.each([
  ['where Intl.Segmenter exists', () => {}],
  ['where Intl.Segmenter is missing', withoutIntlSegmenter],
])('fitting text to a byte limit, %s', (_, setUp) => {
  let fitToByteLimit: typeof eventModule.fitToByteLimit;

  beforeEach(async () => {
    setUp();
    // Load the module afresh, the way a browser without Intl.Segmenter would load it.
    vi.resetModules();
    ({ fitToByteLimit } = await import('./event'));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('text within the limit is kept whole, with the room left', () => {
    expect(fitToByteLimit('Ana', 32)).toEqual({ text: 'Ana', bytesLeft: 29 });
  });

  test('Latin text over the limit stops at the limit', () => {
    expect(fitToByteLimit('Maximiliana Alexandra Konstantinopoulou', 32)).toEqual({
      text: 'Maximiliana Alexandra Konstantin',
      bytesLeft: 0,
    });
  });

  test('Hebrew fits 16 letters in 32 bytes', () => {
    expect(fitToByteLimit('אבגדהוזחטיכלמנסעפצקר', 32)).toEqual({
      text: 'אבגדהוזחטיכלמנסע',
      bytesLeft: 0,
    });
  });

  test('a Hebrew letter keeps its vowel points', () => {
    // Shalom with vowel points: shin with its dot and qamats (6 bytes), lamed (2),
    // vav with holam (4), final mem (2).
    const shalom = '\u05E9\u05C1\u05B8\u05DC\u05D5\u05B9\u05DD';
    expect(fitToByteLimit(shalom, 11)).toEqual({
      text: '\u05E9\u05C1\u05B8\u05DC',
      bytesLeft: 3,
    });
  });

  test('Chinese fits 10 characters in 32 bytes, with 2 bytes left', () => {
    expect(fitToByteLimit('欧阳娜娜欧阳娜娜欧阳娜娜', 32)).toEqual({
      text: '欧阳娜娜欧阳娜娜欧阳',
      bytesLeft: 2,
    });
  });

  test('emoji fit 8 in 32 bytes', () => {
    expect(fitToByteLimit('🥬🥬🥬🥬🥬🥬🥬🥬🥬🥬', 32)).toEqual({
      text: '🥬🥬🥬🥬🥬🥬🥬🥬',
      bytesLeft: 0,
    });
  });

  test.each([
    ['a family joined by zero-width joiners', '👨‍👩‍👧', 18],
    ['a flag', '🇮🇱', 8],
    ['a skin tone', '👍🏽', 8],
    ['a keycap', '1️⃣', 7],
    ['a subdivision flag', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', 28],
  ])('a multi-code-point emoji (%s) is kept whole or left out whole', (_, emoji, bytes) => {
    expect(fitToByteLimit(`Ana ${emoji}`, 4 + bytes)).toEqual({
      text: `Ana ${emoji}`,
      bytesLeft: 0,
    });
    expect(fitToByteLimit(`Ana ${emoji}`, 4 + bytes - 1)).toEqual({
      text: 'Ana ',
      bytesLeft: bytes - 1,
    });
  });
});
