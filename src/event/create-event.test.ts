import { describe, expect, test } from 'vitest';
import { createEvent, DEFAULT_TIME_WINDOW, type EventDraft } from './event';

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

  test('a draft with every field wrong gets every problem at once, in the form’s order', () => {
    const result = createEvent(
      {
        title: ' ',
        timeZone: 'Europe/London',
        dates: [],
        timeWindow: { start: 17, end: 9 },
        names: [''],
      },
      today,
    );

    expect(result).toEqual({
      ok: false,
      problems: [
        { field: 'title', kind: 'blank' },
        { field: 'dates', kind: 'none' },
        { field: 'time-window', kind: 'end-not-after-start' },
        { field: 'name', index: 0, kind: 'blank' },
        { field: 'roster', kind: 'too-few' },
      ],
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

describe('the dates', () => {
  /** `count` consecutive dates from 2026-12-07 on. */
  const dates = (count: number) =>
    Array.from({ length: count }, (_, i) => `2026-12-${String(7 + i).padStart(2, '0')}`);

  test('need at least one date', () => {
    expect(createEvent({ ...draft, dates: [] }, today)).toEqual({
      ok: false,
      problems: [{ field: 'dates', kind: 'none' }],
    });
  });

  test('take 1 to 14 dates', () => {
    expect(createEvent({ ...draft, dates: dates(1) }, today).ok).toBe(true);
    expect(createEvent({ ...draft, dates: dates(14) }, today).ok).toBe(true);
  });

  test('take no more than 14 dates', () => {
    expect(createEvent({ ...draft, dates: dates(15) }, today)).toEqual({
      ok: false,
      problems: [{ field: 'dates', kind: 'too-many' }],
    });
  });

  test('may start today, in the host’s calendar', () => {
    expect(createEvent({ ...draft, dates: ['2026-12-06'] }, today).ok).toBe(true);
  });

  test.each([
    ['yesterday', ['2026-12-05', '2026-12-08']],
    ['last year', ['2025-12-31']],
  ])('can’t be in the past (%s)', (_, pastDates) => {
    expect(createEvent({ ...draft, dates: pastDates }, today)).toEqual({
      ok: false,
      problems: [{ field: 'dates', kind: 'past' }],
    });
  });

  test('are a set: the same date picked twice counts once', () => {
    const result = createEvent(
      { ...draft, dates: ['2026-12-09', '2026-12-08', '2026-12-09'] },
      today,
    );
    expect(result.ok && result.event.dates).toEqual(['2026-12-08', '2026-12-09']);
  });
});

describe('the time window', () => {
  test('defaults to 9:00–17:00, which is valid', () => {
    expect(DEFAULT_TIME_WINDOW).toEqual({ start: 9, end: 17 });
    expect(createEvent({ ...draft, timeWindow: DEFAULT_TIME_WINDOW }, today).ok).toBe(true);
  });

  test.each([
    [0, 24],
    [23, 24],
    [0, 1],
  ])('may run from %i:00 to %i:00, ending as late as midnight', (start, end) => {
    expect(createEvent({ ...draft, timeWindow: { start, end } }, today).ok).toBe(true);
  });

  test.each([
    ['ends when it starts', 9, 9],
    ['ends before it starts', 17, 9],
    ['runs overnight', 22, 2],
  ])('is a problem when it %s', (_, start, end) => {
    expect(createEvent({ ...draft, timeWindow: { start, end } }, today)).toEqual({
      ok: false,
      problems: [{ field: 'time-window', kind: 'end-not-after-start' }],
    });
  });

  test.each([
    [9.5, 17],
    [9, 16.5],
  ])('is in whole hours (%d to %d is not)', (start, end) => {
    expect(createEvent({ ...draft, timeWindow: { start, end } }, today)).toEqual({
      ok: false,
      problems: [{ field: 'time-window', kind: 'not-whole-hours' }],
    });
  });

  test.each([
    [-1, 17],
    [9, 25],
  ])('stays within one day (%i to %i does not)', (start, end) => {
    expect(createEvent({ ...draft, timeWindow: { start, end } }, today)).toEqual({
      ok: false,
      problems: [{ field: 'time-window', kind: 'outside-the-day' }],
    });
  });
});

describe('the roster', () => {
  /** `count` distinct names, the host's first. */
  const names = (count: number) => Array.from({ length: count }, (_, i) => `Person ${i + 1}`);

  test('needs at least one other participant besides the host', () => {
    expect(createEvent({ ...draft, names: ['Ana'] }, today)).toEqual({
      ok: false,
      problems: [{ field: 'roster', kind: 'too-few' }],
    });
  });

  test('takes 2 to 20 participants', () => {
    expect(createEvent({ ...draft, names: names(2) }, today).ok).toBe(true);
    expect(createEvent({ ...draft, names: names(20) }, today).ok).toBe(true);
  });

  test('takes no more than 20 participants', () => {
    expect(createEvent({ ...draft, names: names(21) }, today)).toEqual({
      ok: false,
      problems: [{ field: 'roster', kind: 'too-many' }],
    });
  });
});
