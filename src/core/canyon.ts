/**
 * The canyon. Everything in the rules lives in "canyon space":
 *   s = distance flown along the river, u = left/right of its middle, y = height over the water.
 * The picture is built from these same functions, so a wall is exactly where it looks.
 */
import { clamp, noise, seededRandom, smoothstep } from './math';

/** Long enough for a slow run through any level. */
export const CANYON_LENGTH = 40000;
/** Rocks stand closer together until here, and no closer after it. */
const HARDEST_AT = 26000;
const SAMPLE_SPACING = 2;
const FIRST_OBSTACLE = 1150;

export type Side = -1 | 1;

export interface Pillar {
  readonly kind: 'pillar';
  readonly id: number;
  readonly s: number;
  readonly u: number;
  readonly radius: number;
  readonly height: number;
}

export interface Arch {
  readonly kind: 'arch';
  readonly id: number;
  readonly s: number;
  readonly y: number;
  /** Half thickness along the river, and up and down. */
  readonly depth: number;
  readonly thickness: number;
}

export type Obstacle = Pillar | Arch;
export type Point = readonly [x: number, y: number, z: number];

export interface Canyon {
  readonly seed: number;
  /** Above the clouds: no water, no walls and no rock. */
  readonly open: boolean;
  /** Which of the 50 canyon shapes this is. */
  readonly shape: number;
  readonly obstacles: readonly Obstacle[];
  heading(s: number): number;
  /** Canyon space to world space. */
  position(s: number, u: number, y: number): Point;
}

/** Height of the top edge of the wall. */
export const rimHeight = (side: Side, s: number, shape: number): number =>
  158 + 46 * noise(s / 260, side * 7 + shape, 1) + 14 * noise(s / 60, side * 3, 2);

/** Distance from the middle of the river to the rock, at this place and height. */
export function wallDistance(side: Side, s: number, y: number, shape: number): number {
  const width = 88 + 20 * noise(s / 520, shape, 3) + 7 * noise(s / 170, side * 5 + shape, 4);
  const layer = y / 31 + noise(s / 210, side + shape, 5) * 0.8;
  const level = Math.floor(layer);
  const ledge = 8.5 * (level + smoothstep(0.62, 1, layer - level));
  const ridge = 1 - Math.abs(noise(s / 78, y / 330 + side * 9, 6));
  const buttress = ridge * ridge * 25;
  return Math.max(
    44,
    width +
      ledge +
      y * 0.05 -
      buttress +
      4.5 * (1 - Math.abs(noise(s / 47, y / 190 + side * 13, 7)) * 2) -
      1 +
      2.4 * noise(s / 9, y / 30 + side * 17, 8),
  );
}

/** Arches sag towards the walls. */
export const archHeight = (arch: Arch, u: number): number => arch.y + 13 * (1 - (u * u) / 9000);

/** Pillars narrow towards the top; zero above it. */
export const pillarRadius = (pillar: Pillar, y: number): number =>
  y > pillar.height ? 0 : pillar.radius * (1.12 - (0.42 * y) / pillar.height);

function placeObstacles(random: () => number): Obstacle[] {
  const obstacles: Obstacle[] = [];
  let s = FIRST_OBSTACLE;
  let side = 1;
  while (s < CANYON_LENGTH) {
    const progress = Math.min(1, s / HARDEST_AT);
    if (random() < 0.24) {
      const y = 84 + random() * 26;
      const depth = 13 + random() * 8;
      const thickness = 10 + random() * 5;
      obstacles.push({ kind: 'arch', s, y, depth, thickness, id: obstacles.length });
    } else {
      side = random() < 0.68 ? -side : side;
      const radius = 11 + random() * 9;
      const u = side * (12 + random() * 40);
      const height = 95 + random() * 95;
      obstacles.push({ kind: 'pillar', s, u, radius, height, id: obstacles.length });
      // later in the run, a second pillar often stands opposite and leaves a gate to fly through
      if (random() < 0.18 + progress * 0.4) {
        const gateS = s + 30 + random() * 50;
        const gateU = u - side * (62 + random() * 18);
        const gateRadius = 10 + random() * 7;
        const gateHeight = 80 + random() * 90;
        obstacles.push({
          kind: 'pillar',
          s: gateS,
          u: gateU,
          radius: gateRadius,
          height: gateHeight,
          id: obstacles.length,
        });
      }
    }
    s += 340 - progress * 110 + random() * 190;
  }
  return obstacles;
}

/** A straight path with nothing on it, for flying above the clouds. */
export const openSky = (seed: number): Canyon => ({
  seed,
  open: true,
  shape: seed % 50,
  obstacles: [],
  heading: () => 0,
  position: (s, u, y) => [u, y, -s],
});

export function createCanyon(seed: number): Canyon {
  const shape = seed % 50;
  const samples = CANYON_LENGTH / SAMPLE_SPACING + 800;
  const xs = new Float64Array(samples);
  const zs = new Float64Array(samples);
  const headings = new Float64Array(samples);
  let x = 0;
  let z = 0;
  for (let i = 0; i < samples; i++) {
    const s = i * SAMPLE_SPACING;
    const bend = noise(s / 900, shape, 9) * 0.75 + noise(s / 390, shape, 10) * 0.32;
    const heading = smoothstep(0, 900, s) * bend;
    headings[i] = heading;
    xs[i] = x;
    zs[i] = z;
    x += Math.sin(heading) * SAMPLE_SPACING;
    z -= Math.cos(heading) * SAMPLE_SPACING;
  }
  const sample = (values: Float64Array, s: number): number => {
    const at = clamp(s / SAMPLE_SPACING, 0, samples - 2);
    const i = Math.floor(at);
    return values[i]! + (values[i + 1]! - values[i]!) * (at - i);
  };
  return {
    seed,
    open: false,
    shape,
    obstacles: placeObstacles(seededRandom(seed * 977 + 5)),
    heading: (s) => sample(headings, s),
    position(s, u, y) {
      const heading = sample(headings, s);
      return [sample(xs, s) + Math.cos(heading) * u, y, sample(zs, s) + Math.sin(heading) * u];
    },
  };
}
