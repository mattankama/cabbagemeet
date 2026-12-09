import { describe, expect, test } from 'vitest';
import {
  type EventValue,
  HOST,
  host,
  isComplete,
  isPending,
  pendingParticipants,
  submitResponse,
} from './event';

const event: EventValue = {
  title: 'Dinner',
  timeZone: 'Europe/London',
  dates: ['2026-12-08', '2026-12-10'],
  timeWindow: { start: 9, end: 17 },
  participants: [
    { name: 'Ana', response: new Set([0, 1, 2]) },
    { name: 'Ben', response: null },
    { name: 'Chen', response: new Set() },
    { name: 'Dara', response: null },
  ],
};

describe('the host', () => {
  test('is the first participant on the roster', () => {
    expect(host(event)).toBe(event.participants[0]);
    expect(event.participants[HOST]?.name).toBe('Ana');
  });
});

describe('pending participants', () => {
  test('are the participants with no response yet, in roster order', () => {
    expect(pendingParticipants(event)).toEqual([
      { index: 1, name: 'Ben' },
      { index: 3, name: 'Dara' },
    ]);
    expect(isComplete(event)).toBe(false);
  });

  test('don’t include a participant whose response is empty', () => {
    expect(pendingParticipants(event).map(({ name }) => name)).not.toContain('Chen');
  });

  test('are none once everyone has responded, and the event is complete', () => {
    const everyone: EventValue = {
      ...event,
      participants: event.participants.map(({ name }) => ({ name, response: new Set([5]) })),
    };
    expect(pendingParticipants(everyone)).toEqual([]);
    expect(isComplete(everyone)).toBe(true);
  });
});

describe('a pending participant', () => {
  test('is a participant on the roster with no response yet', () => {
    expect(isPending(event, 1)).toBe(true);
    expect(isPending(event, 3)).toBe(true);
  });

  test('is not a participant who has responded, even with an empty response', () => {
    expect(isPending(event, HOST)).toBe(false);
    expect(isPending(event, 2)).toBe(false);
  });

  test.each([-1, 4, 1.5])('is not someone who isn’t on the roster (index %d)', (index) => {
    expect(isPending(event, index)).toBe(false);
  });
});

describe('submitting a response', () => {
  test('returns a new event with that participant’s response, leaving the old one unchanged', () => {
    const result = submitResponse(event, 1, new Set([3, 4]));

    expect(result).toEqual({
      ok: true,
      event: {
        ...event,
        participants: [
          { name: 'Ana', response: new Set([0, 1, 2]) },
          { name: 'Ben', response: new Set([3, 4]) },
          { name: 'Chen', response: new Set() },
          { name: 'Dara', response: null },
        ],
      },
    });
    expect(event.participants[1]).toEqual({ name: 'Ben', response: null });
  });

  test('takes an empty response', () => {
    const result = submitResponse(event, 3, new Set());
    expect(result.ok && result.event.participants[3]).toEqual({
      name: 'Dara',
      response: new Set(),
    });
  });

  test('the last pending participant’s response completes the event', () => {
    const afterBen = submitResponse(event, 1, new Set([3]));
    if (!afterBen.ok) throw new Error(`Ben's response was refused: ${afterBen.reason}`);
    expect(isComplete(afterBen.event)).toBe(false);

    const afterDara = submitResponse(afterBen.event, 3, new Set([3]));
    expect(afterDara.ok && isComplete(afterDara.event)).toBe(true);
  });

  test('keeps the response as submitted, even if the submitted set changes later', () => {
    const slots = new Set([3, 4]);
    const result = submitResponse(event, 1, slots);
    slots.add(5);
    expect(result.ok && result.event.participants[1]?.response).toEqual(new Set([3, 4]));
  });

  test('refuses a participant who already has a response', () => {
    expect(submitResponse(event, 0, new Set([7]))).toEqual({
      ok: false,
      reason: 'already-responded',
    });
    expect(submitResponse(event, 2, new Set([7]))).toEqual({
      ok: false,
      reason: 'already-responded',
    });
  });

  test('refuses a second submit for the same participant', () => {
    const first = submitResponse(event, 1, new Set([3]));
    expect(first.ok && submitResponse(first.event, 1, new Set([4]))).toEqual({
      ok: false,
      reason: 'already-responded',
    });
  });

  test.each([-1, 4, 1.5])('refuses someone who isn’t on the roster (index %d)', (index) => {
    expect(submitResponse(event, index, new Set())).toEqual({ ok: false, reason: 'not-on-roster' });
  });
});
