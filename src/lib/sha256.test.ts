import { describe, expect, it } from "vitest";
import { sha256, sha256Sync } from "./sha256";

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const bytes = (s: string) => new TextEncoder().encode(s);

describe("sha256Sync, the digest without Web Crypto", () => {
  it("matches FIPS 180-4's examples", () => {
    expect(hex(sha256Sync(bytes("")))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(hex(sha256Sync(bytes("abc")))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hex(sha256Sync(bytes("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")))).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  });

  it("agrees with Web Crypto across the padding's block boundaries and on non-ASCII text", async () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000]) {
      const data = bytes("é".repeat(n).slice(0, n) + "x".repeat(n));
      const web = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
      expect(hex(sha256Sync(data))).toBe(hex(web));
    }
  });

  it("is what sha256 returns when the page has no crypto.subtle (plain HTTP)", async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "crypto")!;
    Object.defineProperty(globalThis, "crypto", { value: { getRandomValues: crypto.getRandomValues.bind(crypto) }, configurable: true });
    try {
      expect(hex(await sha256(bytes("abc")))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    } finally {
      Object.defineProperty(globalThis, "crypto", original);
    }
  });
});
