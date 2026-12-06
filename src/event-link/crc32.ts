/**
 * CRC-32 (ISO-HDLC, as zlib, gzip and PNG use it), the event link's checksum. Event link
 * format versions depend on its exact output: never change it.
 */

/** The CRC-32 lookup table for the reflected polynomial 0xEDB88320 (as zlib, PNG and gzip use). */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

/** The standard CRC-32 of `bytes`, as an unsigned 32-bit number. */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
