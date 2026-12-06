import { describe, expect, test } from 'vitest';
import { type EventValue, validateEvent } from './event';

/** An event as a decoded event link might hold it: its dates long past, one response in. */
const event: EventValue = {
  title: 'Dinner',
  timeZone: 'Europe/London',
  dates: ['2025-03-03', '2025-03-05'],
  timeWindow: { start: 9, end: 17 },
  participants: [
    { name: 'Ana', response: new Set([0, 1, 2]) },
    { name: 'Ben', response: null },
  ],
};

describe('validating an event from an event link', () => {
  test('finds no problems with a valid event, even once its dates have passed', () => {
    expect(validateEvent(event)).toEqual([]);
  });

  test.each([
    ['out of order', ['2025-03-05', '2025-03-03']],
    ['repeated', ['2025-03-03', '2025-03-03']],
  ])('finds dates %s', (_, dates) => {
    expect(validateEvent({ ...event, dates })).toEqual([{ field: 'dates', kind: 'not-in-order' }]);
  });

  const pending = (name: string) => ({ name, response: null });
  const people = (count: number) => Array.from({ length: count }, (_, i) => pending(`P${i}`));
  const days = (count: number) =>
    Array.from({ length: count }, (_, i) => `2025-03-${String(i + 1).padStart(2, '0')}`);

  test.each<[string, Partial<EventValue>, unknown]>([
    ['a blank title', { title: '' }, { field: 'title', kind: 'blank' }],
    ['a title over 80 bytes', { title: 'x'.repeat(81) }, { field: 'title', kind: 'too-long' }],
    ['no dates', { dates: [] }, { field: 'dates', kind: 'none' }],
    ['15 dates', { dates: days(15) }, { field: 'dates', kind: 'too-many' }],
    [
      'a time window ending before it starts',
      { timeWindow: { start: 17, end: 9 } },
      { field: 'time-window', kind: 'end-not-after-start' },
    ],
    [
      'a time window past midnight',
      { timeWindow: { start: 9, end: 25 } },
      { field: 'time-window', kind: 'outside-the-day' },
    ],
    [
      'a blank name',
      { participants: [pending('Ana'), pending('')] },
      { field: 'name', index: 1, kind: 'blank' },
    ],
    [
      'a name over 32 bytes',
      { participants: [pending('Ana'), pending('x'.repeat(33))] },
      { field: 'name', index: 1, kind: 'too-long' },
    ],
    [
      'a duplicate name',
      { participants: [pending('Ana'), pending('ANA')] },
      { field: 'name', index: 1, kind: 'duplicate' },
    ],
    ['one participant', { participants: people(1) }, { field: 'roster', kind: 'too-few' }],
    ['21 participants', { participants: people(21) }, { field: 'roster', kind: 'too-many' }],
  ])('finds %s, as for a new event', (_, change, problem) => {
    expect(validateEvent({ ...event, ...change })).toEqual([problem]);
  });
});
