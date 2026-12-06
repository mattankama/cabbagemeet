import { expect, test } from 'vitest';
import { slotsPerDate } from './event';

test.each([
  [9, 17, 16],
  [0, 24, 48],
  [23, 24, 2],
])('a time window from %i:00 to %i:00 has %i 30-minute slots per date', (start, end, slots) => {
  expect(slotsPerDate({ start, end })).toBe(slots);
});
