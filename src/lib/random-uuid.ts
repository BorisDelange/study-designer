/**
 * A random UUID (v4), also on a page outside a secure context: a server reached over plain HTTP
 * at an address other than localhost, where browsers withhold `crypto.randomUUID` but keep
 * `crypto.getRandomValues`.
 */
export function randomUUID(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  c.getRandomValues(bytes);
  return uuidFromBytes(bytes);
}

/** RFC 9562's layout of 16 random bytes: version 4, variant 10. */
export function uuidFromBytes(bytes: Uint8Array): string {
  const b = Uint8Array.from(bytes);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
