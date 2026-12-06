/**
 * base64url without padding (RFC 4648 §5), the outer layer of every event link format
 * version: only URL-safe characters, so nothing is percent-encoded. It uses
 * `Uint8Array.toBase64` and `Uint8Array.fromBase64` where they exist (Safari 18.2,
 * Chrome 140, Firefox 133), and `btoa` and `atob` otherwise (ADR-0002).
 */

/** The native base64 methods, which the browser floor (Safari 16.4) doesn't have. */
interface NativeBase64 {
  toBase64?(options: { alphabet: 'base64url'; omitPadding: boolean }): string;
  fromBase64?(text: string, options: { alphabet: 'base64url' }): Uint8Array;
}

/** `bytes` in base64url, without padding. */
export function toBase64Url(bytes: Uint8Array): string {
  const native = bytes as Uint8Array & NativeBase64;
  if (typeof native.toBase64 === 'function') {
    return native.toBase64({ alphabet: 'base64url', omitPadding: true });
  }
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/**
 * The bytes `text` spells in base64url without padding, or `null` when it isn't exactly how
 * `toBase64Url` would spell them: another character, padding, or stray bits in the last one.
 */
export function fromBase64Url(text: string): Uint8Array | null {
  // Both decoders below skip spaces and accept padding, so only the alphabet gets this far.
  if (!/^[\w-]*$/.test(text) || text.length % 4 === 1) return null;
  const bytes = fromAlphabet(text);
  return toBase64Url(bytes) === text ? bytes : null;
}

function fromAlphabet(text: string): Uint8Array {
  const native = Uint8Array as typeof Uint8Array & NativeBase64;
  if (typeof native.fromBase64 === 'function') {
    return native.fromBase64(text, { alphabet: 'base64url' });
  }
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
