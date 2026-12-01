// Strength estimation. Everything here is an *estimate* of the entropy of how the value was generated.
// Time-to-crack assumes an offline attacker who can test GUESSES_PER_SECOND guesses against a fast hash
// and, on average, finds the secret after searching half of the space.
export const GUESSES_PER_SECOND = 1e12;

const MIN = 60, HOUR = 3600, DAY = 86400, MONTH = DAY * 30.44, YEAR = DAY * 365.25;

export function crackSeconds(bits) {
  return Math.pow(2, bits - 1) / GUESSES_PER_SECOND;
}

function n(value) {
  return value < 10 ? String(Math.round(value * 10) / 10) : String(Math.round(value));
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds >= YEAR * 1e9) return "more than a billion years";
  if (seconds < 1) return "less than a second";
  if (seconds < MIN) return `${n(seconds)} seconds`;
  if (seconds < HOUR) return `${n(seconds / MIN)} minutes`;
  if (seconds < DAY) return `${n(seconds / HOUR)} hours`;
  if (seconds < MONTH) return `${n(seconds / DAY)} days`;
  if (seconds < YEAR) return `${n(seconds / MONTH)} months`;
  const years = seconds / YEAR;
  if (years < 1000) return `${n(years)} years`;
  if (years < 1e6) return `${n(years / 1e3)} thousand years`;
  return `${n(years / 1e6)} million years`;
}

/** level 1–4 → Weak, Fair, Strong, Excellent. PINs are labelled separately: only safe with a lockout. */
export function rate(bits, kind = "password") {
  const seconds = crackSeconds(bits);
  const time = formatDuration(seconds);
  if (kind === "pin") return { level: 1, label: "PIN only", bits, time, seconds };
  const level = bits < 50 ? 1 : bits < 70 ? 2 : bits < 100 ? 3 : 4;
  return { level, label: ["Weak", "Fair", "Strong", "Excellent"][level - 1], bits, time, seconds };
}
