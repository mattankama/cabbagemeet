import { describe, expect, test } from 'vitest';
import { createEvent, type EventDraft } from './event';

const today = '2026-12-06';

/** A valid draft, as the create-event form would hand it over. */
const draft: EventDraft = {
  title: 'Dinner',
  timeZone: 'Europe/London',
  dates: ['2026-12-08', '2026-12-10'],
  timeWindow: { start: 9, end: 17 },
  names: ['Ana', 'Ben'],
};

describe('creating an event', () => {
  test('a valid draft becomes an event with names trimmed, dates in order and everyone pending', () => {
    const result = createEvent(
      { ...draft, dates: ['2026-12-10', '2026-12-06', '2026-12-08'], names: ['  Ana ', 'Ben\t'] },
      today,
    );

    expect(result).toEqual({
      ok: true,
      event: {
        title: 'Dinner',
        timeZone: 'Europe/London',
        dates: ['2026-12-06', '2026-12-08', '2026-12-10'],
        timeWindow: { start: 9, end: 17 },
        participants: [
          { name: 'Ana', response: null },
          { name: 'Ben', response: null },
        ],
      },
    });
  });
});

describe('the title', () => {
  test.each(['', '   '])('is required (%j)', (title) => {
    expect(createEvent({ ...draft, title }, today)).toEqual({
      ok: false,
      problems: [{ field: 'title', kind: 'blank' }],
    });
  });

  test('may be up to 80 UTF-8 bytes', () => {
    expect(createEvent({ ...draft, title: 'x'.repeat(80) }, today).ok).toBe(true);
    expect(createEvent({ ...draft, title: '晚'.repeat(26) }, today).ok).toBe(true);
  });

  test.each([
    ['81 Latin letters', 'x'.repeat(81)],
    ['27 Chinese characters (81 bytes)', '晚'.repeat(27)],
  ])('is too long at %s', (_, title) => {
    expect(createEvent({ ...draft, title }, today)).toEqual({
      ok: false,
      problems: [{ field: 'title', kind: 'too-long' }],
    });
  });
});

describe('the names', () => {
  test('a blank name is reported against its own field', () => {
    expect(createEvent({ ...draft, names: ['Ana', 'Ben', '', 'Dara', '   '] }, today)).toEqual({
      ok: false,
      problems: [
        { field: 'name', index: 2, kind: 'blank' },
        { field: 'name', index: 4, kind: 'blank' },
      ],
    });
  });

  test("a blank host's name is reported against the first field", () => {
    expect(createEvent({ ...draft, names: ['  ', 'Ben'] }, today)).toEqual({
      ok: false,
      problems: [{ field: 'name', index: 0, kind: 'blank' }],
    });
  });

  test('a name may be up to 32 UTF-8 bytes once trimmed, in any script and with emoji', () => {
    const names = [
      'Ana',
      ` ${'x'.repeat(32)} `,
      'אבגדהוזחטיכלמנסע',
      '欧阳娜娜欧阳娜娜欧阳',
      '🥬'.repeat(8),
    ];
    expect(createEvent({ ...draft, names }, today).ok).toBe(true);
  });

  test('a name over 32 UTF-8 bytes is reported against its own field', () => {
    const names = ['Ana', 'x'.repeat(33), 'Ben', '欧阳娜娜欧阳娜娜欧阳娜'];
    expect(createEvent({ ...draft, names }, today)).toEqual({
      ok: false,
      problems: [
        { field: 'name', index: 1, kind: 'too-long' },
        { field: 'name', index: 3, kind: 'too-long' },
      ],
    });
  });

  test.each([
    ['surrounding spaces', 'Ana', '  Ana '],
    ['Unicode normalisation form', 'Jos\u00E9', 'Jose\u0301'],
    ['case', 'Ana', 'aNA'],
    ['all three', 'Jos\u00E9', ' JOSE\u0301'],
  ])(
    'names that differ only in %s are duplicates, reported against the later field',
    (_, first, later) => {
      expect(createEvent({ ...draft, names: [first, 'Ben', later] }, today)).toEqual({
        ok: false,
        problems: [{ field: 'name', index: 2, kind: 'duplicate' }],
      });
    },
  );

  test('every later copy of a name is reported against its own field', () => {
    expect(createEvent({ ...draft, names: ['Ana', 'Ben', 'ana', 'BEN', 'ANA'] }, today)).toEqual({
      ok: false,
      problems: [
        { field: 'name', index: 2, kind: 'duplicate' },
        { field: 'name', index: 3, kind: 'duplicate' },
        { field: 'name', index: 4, kind: 'duplicate' },
      ],
    });
  });

  test('blank names are blank, not duplicates of each other', () => {
    expect(createEvent({ ...draft, names: ['Ana', '', ' '] }, today)).toEqual({
      ok: false,
      problems: [
        { field: 'name', index: 1, kind: 'blank' },
        { field: 'name', index: 2, kind: 'blank' },
      ],
    });
  });
});
