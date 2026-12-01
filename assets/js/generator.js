// KeyForge generator core — pure functions, no DOM access, fully unit-tested.
// All randomness comes from crypto.getRandomValues with rejection sampling (no modulo bias).
import { WORDS } from "./wordlist.js";

export const CLASSES = Object.freeze({
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?",
});
export const AMBIGUOUS = "Il1O0";
export const SEPARATORS = Object.freeze(["-", ".", "_", " ", ""]);
export const LIMITS = Object.freeze({
  length: [4, 128],
  words: [3, 12],
  pin: [4, 12],
  tokenBytes: [8, 128],
});

export class GeneratorError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "GeneratorError";
    this.code = code;
  }
}

const defaultRng = {
  getRandomValues(array) {
    const c = globalThis.crypto;
    if (!c || typeof c.getRandomValues !== "function") {
      throw new GeneratorError("no-crypto", "Secure randomness is not available here. Use a current browser over HTTPS.");
    }
    return c.getRandomValues(array);
  },
};

/** Uniform integer in [0, max) using rejection sampling over 32-bit values. */
export function secureInt(max, rng = defaultRng) {
  if (!Number.isInteger(max) || max < 1 || max > 2 ** 32) {
    throw new RangeError("max must be an integer between 1 and 2^32");
  }
  if (max === 1) return 0;
  const buf = new Uint32Array(1);
  const limit = Math.floor(2 ** 32 / max) * max;
  for (;;) {
    rng.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

function intInRange(value, [min, max], name) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new GeneratorError("range", `${name} must be a whole number from ${min} to ${max}.`);
  }
  return n;
}

/** log2 of a positive BigInt (accurate for arbitrarily large values). */
export function log2Big(n) {
  if (n <= 0n) return 0;
  const s = n.toString(2);
  if (s.length <= 53) return Math.log2(Number(n));
  return Math.log2(parseInt(s.slice(0, 53), 2)) + (s.length - 53);
}

/**
 * Number of strings of `length` over the union of the pools that contain at least
 * one character from every pool (inclusion–exclusion). Pools must be disjoint.
 */
export function countConstrained(poolSizes, length) {
  const total = poolSizes.reduce((a, b) => a + b, 0);
  let sum = 0n;
  for (let mask = 0; mask < 1 << poolSizes.length; mask++) {
    let remaining = total;
    let picked = 0;
    for (let i = 0; i < poolSizes.length; i++) {
      if (mask >> i & 1) { remaining -= poolSizes[i]; picked++; }
    }
    const term = BigInt(remaining) ** BigInt(length);
    sum += picked % 2 ? -term : term;
  }
  return sum;
}

export function buildPools(options = {}) {
  const excluded = new Set([...(options.exclude ?? "")]);
  const pools = [];
  for (const key of ["upper", "lower", "digits", "symbols"]) {
    if (!options[key]) continue;
    const chars = [...CLASSES[key]].filter(
      (c) => !(options.avoidAmbiguous && AMBIGUOUS.includes(c)) && !excluded.has(c),
    );
    if (chars.length) pools.push(chars);
  }
  return pools;
}

/**
 * Random password. Every selected character type appears at least once; this is
 * enforced by rejection (resampling), so the result is uniform over all valid strings
 * and `bits` is the exact base-2 logarithm of the number of valid strings.
 */
export function generatePassword(options = {}, rng = defaultRng) {
  const length = intInRange(options.length, LIMITS.length, "Length");
  const pools = buildPools(options);
  if (!pools.length) throw new GeneratorError("no-pools", "Select at least one character type.");
  if (length < pools.length) throw new GeneratorError("too-short", "Length is shorter than the number of selected character types.");

  const all = pools.flat();
  const poolOf = new Map();
  pools.forEach((pool, i) => pool.forEach((c) => poolOf.set(c, i)));

  for (let attempt = 0; attempt < 10000; attempt++) {
    const out = new Array(length);
    const seen = new Set();
    for (let i = 0; i < length; i++) {
      const c = all[secureInt(all.length, rng)];
      out[i] = c;
      seen.add(poolOf.get(c));
    }
    if (seen.size === pools.length) {
      return { value: out.join(""), bits: log2Big(countConstrained(pools.map((p) => p.length), length)), kind: "password" };
    }
  }
  throw new GeneratorError("unsatisfiable", "Could not satisfy the selected options. Try a longer length or fewer exclusions.");
}

export function generatePassphrase(options = {}, rng = defaultRng, words = WORDS) {
  const count = intInRange(options.words ?? 7, LIMITS.words, "Word count");
  const separator = options.separator ?? "-";
  if (!SEPARATORS.includes(separator)) throw new GeneratorError("separator", "Unsupported separator.");
  let picked = Array.from({ length: count }, () => words[secureInt(words.length, rng)]);
  if (options.capitalize) picked = picked.map((w) => w[0].toUpperCase() + w.slice(1));
  if (options.number) picked.push(String(secureInt(1000, rng)).padStart(3, "0"));
  const bits = count * Math.log2(words.length) + (options.number ? Math.log2(1000) : 0);
  return { value: picked.join(separator), bits, kind: "passphrase" };
}

export function generatePin(options = {}, rng = defaultRng) {
  const length = intInRange(options.length ?? 6, LIMITS.pin, "PIN length");
  let value = "";
  for (let i = 0; i < length; i++) value += secureInt(10, rng);
  return { value, bits: length * Math.log2(10), kind: "pin" };
}

const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function generateToken(options = {}, rng = defaultRng) {
  const bytes = intInRange(options.bytes ?? 32, LIMITS.tokenBytes, "Token size");
  const format = options.format ?? "hex";
  if (format !== "hex" && format !== "base64url") throw new GeneratorError("format", "Unsupported token format.");
  const raw = new Uint8Array(bytes);
  rng.getRandomValues(raw);
  let value = "";
  if (format === "hex") {
    for (const b of raw) value += b.toString(16).padStart(2, "0");
  } else {
    for (let i = 0; i < raw.length; i += 3) {
      const n = (raw[i] << 16) | ((raw[i + 1] ?? 0) << 8) | (raw[i + 2] ?? 0);
      const chars = Math.min(4, Math.ceil(((raw.length - i) * 8) / 6));
      for (let j = 0; j < chars; j++) value += B64URL[(n >> (18 - 6 * j)) & 63];
    }
  }
  return { value, bits: bytes * 8, kind: "token" };
}

export function generate(mode, options, rng = defaultRng) {
  switch (mode) {
    case "password": return generatePassword(options, rng);
    case "passphrase": return generatePassphrase(options, rng);
    case "pin": return generatePin(options, rng);
    case "token": return generateToken(options, rng);
    default: throw new GeneratorError("mode", "Unknown generator mode.");
  }
}
