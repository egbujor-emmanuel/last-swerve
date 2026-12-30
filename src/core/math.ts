/** Small maths helpers shared by the rules and the picture. Everything here is deterministic. */

export const clamp = (value: number, low: number, high: number): number =>
  value < low ? low : value > high ? high : value;

export const smoothstep = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Share of the remaining distance to close in `dt` seconds, whatever the frame rate. */
export const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export type Random = () => number;

/** Mulberry32: the same seed always gives the same numbers, so everyone flies the same canyon. */
export function seededRandom(seed: number): Random {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TABLE_SIZE = 65536;
const TABLE_MASK = TABLE_SIZE - 1;
const table = new Float32Array(TABLE_SIZE);
{
  const random = seededRandom(9);
  for (let i = 0; i < TABLE_SIZE; i++) table[i] = random() * 2 - 1;
}

/** Smooth 2D noise from -1 to 1. `layer` picks an unrelated pattern. */
export function noise(x: number, y: number, layer = 0): number {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const fade = (t: number) => t * t * (3 - 2 * t);
  const a = fade(x - column);
  const b = fade(y - row);
  const at = (p: number, q: number) => table[(p * 73 + q * 9176 + layer * 1237) & TABLE_MASK]!;
  const top = at(column, row);
  const bottom = at(column, row + 1);
  return (
    (top + (at(column + 1, row) - top) * a) * (1 - b) +
    (bottom + (at(column + 1, row + 1) - bottom) * a) * b
  );
}
