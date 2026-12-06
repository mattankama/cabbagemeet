import { describe, expect, test } from 'vitest';
import { type EventValue, heatmap, type Participant } from './event';

/** An event on `dates` with a time window of `start` to `end`, and these participants. */
function eventWith(
  participants: Participant[],
  { dates = ['2026-12-08'], start = 9, end = 17 } = {},
): EventValue {
  return {
    title: 'Dinner',
    timeZone: 'Europe/London',
    dates,
    timeWindow: { start, end },
    participants,
  };
}

const pending = (name: string): Participant => ({ name, response: null });

describe('the heatmap', () => {
  test('with no responses to count, has every slot of every date at level 0', () => {
    const event = eventWith([pending('Ana'), pending('Ben')], {
      dates: ['2026-12-08', '2026-12-09'],
      start: 9,
      end: 11,
    });

    expect(heatmap(event)).toEqual(Array(8).fill({ level: 0, free: [], cant: [] }));
  });

  /**
   * `count` participants, each with a response, on one date: slot k has the first k of
   * them free, so slot k's free count is k.
   */
  function staircase(count: number): Participant[] {
    return Array.from({ length: count }, (_, i) => ({
      name: `P${i}`,
      response: new Set(Array.from({ length: 48 }, (_, slot) => slot).filter((slot) => slot > i)),
    }));
  }

  // Bands: 0 nobody, 1 under 25%, 2 25–49%, 3 50–74%, 4 75–99%, 5 everyone.

  describe('with 20 responses counted', () => {
    const levels = heatmap(eventWith(staircase(20), { start: 0, end: 24 })).map(
      ({ level }) => level,
    );

    test.each([
      [0, 0],
      [1, 1], // 5%
      [4, 1], // 20%
      [5, 2], // 25%
      [9, 2], // 45%
      [10, 3], // 50%
      [14, 3], // 70%
      [15, 4], // 75%
      [19, 4], // 95%
      [20, 5],
    ])('%i free is level %i', (free, level) => {
      expect(levels[free]).toBe(level);
    });
  });

  describe('with one participant left out and the other 8 responses counted', () => {
    // "You" sit fourth on the roster and are free everywhere, so counting you would shift
    // every level.
    const you: Participant = {
      name: 'You',
      response: new Set(Array.from({ length: 48 }, (_, slot) => slot)),
    };
    const others = staircase(8);
    const event = eventWith([...others.slice(0, 3), you, ...others.slice(3)], {
      start: 0,
      end: 24,
    });
    const levels = heatmap(event, { except: 3 }).map(({ level }) => level);

    test.each([
      [0, 0],
      [1, 1], // 12.5%
      [2, 2], // 25%
      [3, 2], // 37.5%
      [4, 3], // 50%
      [5, 3], // 62.5%
      [6, 4], // 75%
      [7, 4], // 87.5%
      [8, 5],
    ])('%i free is level %i', (free, level) => {
      expect(levels[free]).toBe(level);
    });
  });

  test('with only the left-out participant’s response, has every slot at level 0', () => {
    const you: Participant = { name: 'You', response: new Set([0, 1, 2]) };
    const event = eventWith([pending('Ana'), you, pending('Ben')], { start: 9, end: 11 });

    expect(heatmap(event, { except: 1 })).toEqual(Array(4).fill({ level: 0, free: [], cant: [] }));
  });

  describe('on two dates of two slots each, with Ben still pending', () => {
    // Slots: 0 is 8 Dec 9:00, 1 is 8 Dec 9:30, 2 is 9 Dec 9:00, 3 is 9 Dec 9:30.
    const event = eventWith(
      [
        { name: 'Ana', response: new Set([0, 1, 2]) },
        pending('Ben'),
        { name: 'Chen', response: new Set([1, 3]) },
        { name: 'Dara', response: new Set([1]) },
      ],
      { dates: ['2026-12-08', '2026-12-09'], start: 9, end: 10 },
    );

    test('names who is free and who can’t make each slot, never counting Ben as busy', () => {
      expect(heatmap(event)).toEqual([
        { level: 2, free: ['Ana'], cant: ['Chen', 'Dara'] },
        { level: 5, free: ['Ana', 'Chen', 'Dara'], cant: [] },
        { level: 2, free: ['Ana'], cant: ['Chen', 'Dara'] },
        { level: 2, free: ['Chen'], cant: ['Ana', 'Dara'] },
      ]);
    });

    test('leaves the left-out participant out of the names too', () => {
      expect(heatmap(event, { except: 2 })).toEqual([
        { level: 3, free: ['Ana'], cant: ['Dara'] },
        { level: 5, free: ['Ana', 'Dara'], cant: [] },
        { level: 3, free: ['Ana'], cant: ['Dara'] },
        { level: 0, free: [], cant: ['Ana', 'Dara'] },
      ]);
    });
  });
});
