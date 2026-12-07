/**
 * Event link format version 1 (ADR-0004).
 *
 * FROZEN from the moment it first reached `main`: event links in this format are out in the
 * world and must decode the same way forever. Never change what this file, or anything it
 * imports, reads or writes; the v1 fixtures in `fixtures-v1.ts` are the test of that. A new
 * layout is a new format version in a file of its own, beside this one: see `event-link.ts`.
 *
 * A payload's bytes, before base64url:
 *
 * 1. The version byte: the format version (1) in its top six bits, and two flag bits. Bit 0
 *    says the body is compressed with raw DEFLATE; bit 1 is always 0.
 * 2. The body, compressed only when that makes it shorter.
 * 3. A CRC-32, most significant byte first, over the version byte and the body as stored
 *    and, when it's stored compressed, over the uncompressed body as well.
 *
 * The body, uncompressed:
 *
 * - the title, then the host's time zone by its IANA name: each its UTF-8 length, then its
 *   UTF-8 bytes;
 * - the number of dates; the first date as days after 1970-01-01; each later date as days
 *   after the one before;
 * - the time window: its start hour, then its end hour;
 * - the number of participants, then each name, written like the title, in roster order;
 * - one bit per participant, in roster order: 1 if they've responded;
 * - for each participant who has responded, in roster order, one bit per slot, in slot
 *   order (`SlotIndex`): 1 if they're free.
 *
 * Numbers are unsigned LEB128 varints, at most four bytes long. Bits fill each byte from its
 * top bit down, and each run of bits ends with zeros to a whole byte.
 */

import type { EventValue, IsoDate, Participant, TimeWindow } from '../event/event';
import { crc32 } from './crc32';
import { deflateRaw, inflateRaw } from './deflate';

/** This format's version, in the top six bits of the version byte. */
export const VERSION = 1;

/** Flag bit 0 of the version byte: the body is compressed with raw DEFLATE. */
const COMPRESSED = 0b01;

/** Far more than any valid event's body, so a damaged payload can't inflate without limit. */
const MAX_BODY_BYTES = 64 * 1024;

/**
 * How many slots each date has in this format: two an hour, 30 minutes each. This format's
 * own count, so that nothing outside the file can change how many bits a response takes.
 */
function slotsPerDate({ start, end }: TimeWindow): number {
  return (end - start) * 2;
}

/**
 * The bytes of the format version 1 payload that holds `event`, which must pass the event
 * rules. Throws a RangeError for what this format can't hold as it is: a date that isn't a
 * real `YYYY-MM-DD` date from 1970 to 9999, or a response with a slot outside the event.
 */
export async function encodeV1(event: EventValue): Promise<Uint8Array> {
  const out = new ByteWriter();
  out.text(event.title);
  out.text(event.timeZone);
  out.varint(event.dates.length);
  let previous = 0;
  event.dates.forEach((date, i) => {
    const day = dayNumber(date);
    out.varint(i === 0 ? day : day - previous);
    previous = day;
  });
  out.varint(event.timeWindow.start);
  out.varint(event.timeWindow.end);
  out.varint(event.participants.length);
  for (const { name } of event.participants) out.text(name);
  out.bits(event.participants.map(({ response }) => response !== null));
  const slotCount = event.dates.length * slotsPerDate(event.timeWindow);
  for (const { response } of event.participants) {
    if (response === null) continue;
    for (const slot of response) {
      if (!(Number.isInteger(slot) && slot >= 0 && slot < slotCount)) {
        throw new RangeError(`Slot ${slot} is outside the event`);
      }
    }
    out.bits(Array.from({ length: slotCount }, (_, slot) => response.has(slot)));
  }
  const body = out.done();

  const compressed = await deflateRaw(body);
  const isCompressed = compressed.length < body.length;
  const versionByte = Uint8Array.of((VERSION << 2) | (isCompressed ? COMPRESSED : 0));
  const stored = isCompressed ? compressed : body;
  const crc = checksum(versionByte, stored, isCompressed ? body : undefined);
  return concat(versionByte, stored, uint32(crc));
}

/**
 * The event in the bytes of a format version 1 payload. Throws when they're damaged; the
 * event rules are left to the caller.
 */
export async function decodeV1(payload: Uint8Array): Promise<EventValue> {
  // The version byte, at least one byte of body, and the checksum.
  if (payload.length < 6) throw new RangeError('Too short');
  const versionByte = payload.subarray(0, 1);
  const flags = (versionByte[0] ?? 0) & 0b11;
  if ((flags & ~COMPRESSED) !== 0) throw new RangeError('A flag this version does not have');
  const isCompressed = (flags & COMPRESSED) !== 0;
  const stored = payload.subarray(1, -4);
  const body = isCompressed ? await inflateRaw(stored, MAX_BODY_BYTES) : stored;
  const crc = checksum(versionByte, stored, isCompressed ? body : undefined);
  if (!sameBytes(uint32(crc), payload.subarray(-4))) throw new RangeError('Checksum mismatch');

  const input = new ByteReader(body);
  const title = input.text();
  const timeZone = input.text();
  const dates: IsoDate[] = [];
  const dateCount = input.varint();
  let day = 0;
  for (let i = 0; i < dateCount; i++) {
    day += input.varint();
    dates.push(isoDate(day));
  }
  const start = input.varint();
  const end = input.varint();
  const names: string[] = [];
  const nameCount = input.varint();
  // One at a time: each name takes at least a byte, so a damaged count runs out of bytes.
  for (let i = 0; i < nameCount; i++) names.push(input.text());
  const responded = input.bits(names.length);
  const slotCount = dates.length * slotsPerDate({ start, end });
  const participants: Participant[] = names.map((name, i) => {
    if (!responded[i]) return { name, response: null };
    const free = input.bits(slotCount);
    return { name, response: new Set(free.flatMap((isFree, slot) => (isFree ? [slot] : []))) };
  });
  if (!input.atEnd) throw new RangeError('Bytes left over');
  return { title, timeZone, dates, timeWindow: { start, end }, participants };
}

/**
 * The CRC-32 over the version byte, the body as stored and, when it's stored compressed, the
 * uncompressed body. ADR-0004 asks for the uncompressed body; the stored bytes are checked too
 * because DEFLATE has slack (padding bits, or a back-reference to identical bytes), so an
 * altered compressed body can inflate to the very same bytes and pass unnoticed.
 */
function checksum(versionByte: Uint8Array, stored: Uint8Array, uncompressed?: Uint8Array): number {
  const covered = [versionByte, stored];
  if (uncompressed !== undefined) covered.push(uncompressed);
  return crc32(concat(...covered));
}

/** `value` as four bytes, most significant first. */
function uint32(value: number): Uint8Array {
  return Uint8Array.of(value >>> 24, value >>> 16, value >>> 8, value);
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

const DAY_MS = 86_400_000;

/** 9999-12-31, as days after 1970-01-01: the last date with a four-digit year. */
const LAST_DAY = 2_932_896;

/** Days after 1970-01-01 to `date`. Throws unless it's a real date from 1970 to 9999. */
function dayNumber(date: IsoDate): number {
  const day = Date.parse(`${date}T00:00:00Z`) / DAY_MS;
  if (!(Number.isInteger(day) && day >= 0 && day <= LAST_DAY && isoDate(day) === date)) {
    throw new RangeError(`${date} is not a YYYY-MM-DD date from 1970-01-01 to 9999-12-31`);
  }
  return day;
}

/** The date `day` days after 1970-01-01. Throws past 9999-12-31. */
function isoDate(day: number): IsoDate {
  if (day > LAST_DAY) throw new RangeError('Date out of range');
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

const utf8Encoder = new TextEncoder();
// `ignoreBOM` keeps a leading U+FEFF instead of dropping it, so text comes back as written.
const utf8Decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** The most bytes a varint takes: 28 bits, far more than any number in a valid event. */
const MAX_VARINT_BYTES = 4;

/** Writes a body: unsigned varints, UTF-8 text and runs of bits. */
class ByteWriter {
  readonly #bytes: number[] = [];

  /** Unsigned LEB128: seven bits a byte, lowest first, with the top bit set on all but the last. */
  varint(value: number): void {
    let rest = value;
    while (rest >= 0x80) {
      this.#bytes.push((rest % 0x80) | 0x80);
      rest = Math.floor(rest / 0x80);
    }
    this.#bytes.push(rest);
  }

  /** Text's UTF-8 length in bytes, then its UTF-8 bytes. */
  text(value: string): void {
    const bytes = utf8Encoder.encode(value);
    this.varint(bytes.length);
    this.#bytes.push(...bytes);
  }

  /** One bit per value, the first in the top bit, then zeros to a whole byte. */
  bits(values: readonly boolean[]): void {
    for (let i = 0; i < values.length; i += 8) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) if (values[i + bit]) byte |= 0x80 >> bit;
      this.#bytes.push(byte);
    }
  }

  done(): Uint8Array {
    return Uint8Array.from(this.#bytes);
  }
}

/** Reads what a ByteWriter wrote. Throws on reading past the end or anything not canonical. */
class ByteReader {
  readonly #bytes: Uint8Array;
  #at = 0;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
  }

  get atEnd(): boolean {
    return this.#at === this.#bytes.length;
  }

  varint(): number {
    let value = 0;
    for (let i = 0; i < MAX_VARINT_BYTES; i++) {
      const byte = this.#byte();
      value += (byte & 0x7f) * 2 ** (7 * i);
      if (byte === 0 && i > 0) throw new RangeError('Varint longer than it needs');
      if (byte < 0x80) return value;
    }
    throw new RangeError('Varint too long');
  }

  text(): string {
    const length = this.varint();
    const bytes = this.#bytes.subarray(this.#at, this.#at + length);
    if (bytes.length !== length) throw new RangeError('Read past the end');
    this.#at += length;
    return utf8Decoder.decode(bytes);
  }

  bits(count: number): boolean[] {
    const values: boolean[] = [];
    for (let i = 0; i < count; i += 8) {
      const byte = this.#byte();
      for (let bit = 0; bit < 8; bit++) {
        const value = (byte & (0x80 >> bit)) !== 0;
        if (i + bit < count) values.push(value);
        else if (value) throw new RangeError('Padding bits not zero');
      }
    }
    return values;
  }

  #byte(): number {
    const value = this.#bytes[this.#at++];
    if (value === undefined) throw new RangeError('Read past the end');
    return value;
  }
}
