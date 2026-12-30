/** The rock, the cloud noise and the smoke are all made here in code. Nothing is downloaded. */
import * as THREE from 'three';
import { seededRandom } from '../core/math';

type Field = (x: number, y: number) => number;
/** Height in the first place, a second pattern in the other. */
type Pair = [height: number, detail: number];

/** Smooth noise that repeats every `period` cells, so the texture has no seam. */
function repeatingNoise(period: number, seed: number): Field {
  const values = Float32Array.from({ length: period * period }, seededRandom(seed));
  const wrap = (n: number) => ((n % period) + period) % period;
  const fade = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const column = Math.floor(x);
    const row = Math.floor(y);
    const a = fade(x - column);
    const b = fade(y - row);
    const at = (p: number, q: number) => values[wrap(q) * period + wrap(p)]!;
    return (
      (at(column, row) * (1 - a) + at(column + 1, row) * a) * (1 - b) +
      (at(column, row + 1) * (1 - a) + at(column + 1, row + 1) * a) * b
    );
  };
}

/** Flat broken faces with dark cracks between them: Voronoi cells, each tilted its own way. */
function brokenFaces(columns: number, rows: number, seed: number) {
  const random = seededRandom(seed);
  const cells = Array.from({ length: columns * rows }, () => ({
    x: random(),
    y: random(),
    height: random(),
    tiltX: random() * 2 - 1,
    tiltY: random() * 2 - 1,
  }));
  return (x: number, y: number): [height: number, crack: number] => {
    const px = x * columns;
    const py = y * rows;
    const column = Math.floor(px);
    const row = Math.floor(py);
    let nearest = 9;
    let second = 9;
    let height = 0;
    for (let n = -1; n < 2; n++)
      for (let m = -1; m < 2; m++) {
        const cell =
          cells[((row + n + rows) % rows) * columns + ((column + m + columns) % columns)]!;
        const dx = column + m + 0.1 + cell.x * 0.8 - px;
        const dy = row + n + 0.1 + cell.y * 0.8 - py;
        const distance = Math.max(Math.abs(dx) * 0.8 + Math.abs(dy) * 0.25, Math.abs(dy));
        if (distance < nearest) {
          second = nearest;
          nearest = distance;
          height = cell.height * 0.62 + 0.2 + (dx * cell.tiltX + dy * cell.tiltY) * 0.42;
        } else if (distance < second) second = distance;
      }
    return [height, Math.min(1, (second - nearest) * 7)];
  };
}

/** Packs height, its two slopes and a second pattern into one RGBA texture. */
function reliefTexture(
  size: number,
  field: (x: number, y: number) => Pair,
  slope: number,
  anisotropy: number,
): THREE.DataTexture {
  const heights = new Float32Array(size * size);
  const details = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [height, detail] = field(x / size, y / size);
      heights[y * size + x] = height;
      details[y * size + x] = detail;
    }
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)]!;
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      pixels[i] = Math.floor(heights[y * size + x]! * 255);
      pixels[i + 1] = Math.floor(128 + (at(x + 1, y) - at(x - 1, y)) * slope);
      pixels[i + 2] = Math.floor(128 + (at(x, y + 1) - at(x, y - 1)) * slope);
      pixels[i + 3] = Math.floor(details[y * size + x]! * 255);
    }
  const texture = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function noiseVolume(size: number): THREE.Data3DTexture {
  const data = Uint8Array.from({ length: size ** 3 }, seededRandomByte(4));
  const volume = new THREE.Data3DTexture(data, size, size, size);
  volume.format = THREE.RedFormat;
  volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping;
  volume.magFilter = volume.minFilter = THREE.LinearFilter;
  volume.unpackAlignment = 1;
  volume.needsUpdate = true;
  return volume;
}

function seededRandomByte(seed: number): () => number {
  const random = seededRandom(seed);
  return () => random() * 255;
}

export interface WorldTextures {
  readonly rock: THREE.DataTexture;
  readonly soft: THREE.DataTexture;
  readonly smoke: THREE.Data3DTexture;
}

export function createTextures(): WorldTextures {
  const periods = [4, 8, 16, 32, 64, 128];
  const octaves = periods.map((period, i) => repeatingNoise(period, 31 + i));
  const octave = (i: number, x: number, y: number) => octaves[i]!(x * periods[i]!, y * periods[i]!);

  const slabs = brokenFaces(5, 11, 61);
  const blocks = brokenFaces(13, 27, 62);
  const chips = brokenFaces(34, 62, 63);
  const rock = reliefTexture(
    512,
    (x, y) => {
      const wx = (x + (octave(1, x, y) - 0.5) * 0.05 + 1) % 1;
      const wy = (y + (octave(2, x, y) - 0.5) * 0.03 + 1) % 1;
      const [slab, slabCrack] = slabs(wx, wy);
      const [block, blockCrack] = blocks(wx, wy);
      const [chip, chipCrack] = chips(x, y);
      const grain = octave(4, x, y) * 0.5 + octave(5, x, y) * 0.5;
      return [
        (slab * 0.44 + block * 0.3 + chip * 0.14 + grain * 0.16) *
          (0.55 + 0.45 * slabCrack) *
          (0.72 + 0.28 * blockCrack) *
          (0.86 + 0.14 * chipCrack),
        octave(1, x, y) * 0.5 + octave(4, x, y) * 0.3 + octave(5, x, y) * 0.2,
      ];
    },
    330,
    4,
  );
  const soft = reliefTexture(
    256,
    (x, y) => {
      let sum = 0;
      let weight = 0;
      for (let i = 0, share = 1; i < 5; i++, share /= 2) {
        sum += octave(i, x, y) * share;
        weight += share;
      }
      return [sum / weight, octave(3, x, y)];
    },
    700,
    2,
  );
  return { rock, soft, smoke: noiseVolume(32) };
}
