/**
 * Raw DEFLATE (RFC 1951), through the platform's `CompressionStream` and
 * `DecompressionStream`. Compressed bytes may differ between browsers, but each inflates
 * any other's.
 */

/** `bytes`, compressed with raw DEFLATE. */
export function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  return pipe(bytes, new CompressionStream('deflate-raw'), Number.POSITIVE_INFINITY);
}

/**
 * `bytes`, decompressed from raw DEFLATE. Rejects when they aren't valid raw DEFLATE, or
 * when they would decompress to more than `maxLength` bytes.
 */
export function inflateRaw(bytes: Uint8Array, maxLength: number): Promise<Uint8Array> {
  return pipe(bytes, new DecompressionStream('deflate-raw'), maxLength);
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  maxLength: number,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  // Errors surface on the readable side, below; these promises only echo them.
  writer.write(Uint8Array.from(bytes)).catch(() => {});
  writer.close().catch(() => {});

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > maxLength) {
      await reader.cancel();
      throw new RangeError(`Decompresses to more than ${maxLength} bytes`);
    }
    chunks.push(value);
  }
  const whole = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    whole.set(chunk, at);
    at += chunk.length;
  }
  return whole;
}
