/** Canyon walls, water, pillars and arches, shaped by the same functions that decide a crash. */
import * as THREE from 'three';
import {
  archHeight,
  pillarRadius,
  rimHeight,
  wallDistance,
  type Arch,
  type Canyon,
  type Obstacle,
  type Pillar,
  type Point,
  type Side,
} from '../core/canyon';
import { noise } from '../core/math';
import { rockFragment, rockVertex, stone, waterFragment, waterVertex } from './shaders';
import { worldMaterial } from './world';

export const CHUNK_LENGTH = 160;
const ROWS = 41;
const ROW_SPACING = CHUNK_LENGTH / (ROWS - 1);
const WALL_COLUMNS = 34;
/** Distances back from the rim, for the land behind it. */
const LAND = [14, 40, 90, 180, 330];
const TURN = 6.28319;

export const createRockMaterial = () =>
  worldMaterial(rockVertex, stone + rockFragment, { side: THREE.DoubleSide });
export const createWaterMaterial = () => worldMaterial(waterVertex, waterFragment);

/** A grid of points with smooth normals; hollows are darker than edges. */
function gridGeometry(
  rows: number,
  columns: number,
  pointAt: (row: number, column: number) => Point,
  openness: (row: number, column: number) => number,
): THREE.BufferGeometry {
  // one extra ring of points on every side, so neighbouring pieces meet without a visible seam
  const ring = new Float64Array((rows + 2) * (columns + 2) * 3);
  for (let i = -1; i <= rows; i++)
    for (let j = -1; j <= columns; j++)
      ring.set(pointAt(i, j), ((i + 1) * (columns + 2) + j + 1) * 3);
  const at = (i: number, j: number, axis: number) =>
    ring[((i + 1) * (columns + 2) + j + 1) * 3 + axis]!;

  const positions = new Float32Array(rows * columns * 3);
  const normals = new Float32Array(rows * columns * 3);
  const occlusion = new Float32Array(rows * columns);
  const index: number[] = [];
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < columns; j++) {
      const vertex = i * columns + j;
      const along = [0, 1, 2].map((k) => at(i + 1, j, k) - at(i - 1, j, k)) as Triple;
      const across = [0, 1, 2].map((k) => at(i, j + 1, k) - at(i, j - 1, k)) as Triple;
      const normal = normalise(cross(along, across));
      let hollow = 0;
      for (let k = 0; k < 3; k++) {
        const here = at(i, j, k);
        const around = (at(i + 1, j, k) + at(i - 1, j, k) + at(i, j + 1, k) + at(i, j - 1, k)) / 4;
        positions[vertex * 3 + k] = here;
        normals[vertex * 3 + k] = normal[k]!;
        hollow += (around - here) * normal[k]!;
      }
      occlusion[vertex] = Math.max(0.25, Math.min(1.15, openness(i, j) - hollow * 0.17));
      if (i < rows - 1 && j < columns - 1) index.push(vertex, vertex + columns, vertex + 1);
      if (i < rows - 1 && j < columns - 1)
        index.push(vertex + 1, vertex + columns, vertex + columns + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('ao', new THREE.BufferAttribute(occlusion, 1));
  geometry.setIndex(index);
  return geometry;
}

export type Triple = [number, number, number];
export const cross = (a: Triple, b: Triple): Triple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const normalise = (v: Triple): Triple => {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

function wallGeometry(canyon: Canyon, start: number, side: Side): THREE.BufferGeometry {
  const columns = WALL_COLUMNS + LAND.length;
  const { shape } = canyon;
  // the right-hand wall is built back to front so that both face the river
  const columnOf = (j: number) => (side > 0 ? columns - 1 - j : j);
  return gridGeometry(
    ROWS,
    columns,
    (i, j) => {
      const s = start + i * ROW_SPACING;
      const column = columnOf(j);
      const rim = rimHeight(side, s, shape);
      if (column < WALL_COLUMNS) {
        const y = -7 + (rim + 7) * Math.max(-0.02, column / (WALL_COLUMNS - 1));
        return canyon.position(s, side * wallDistance(side, s, Math.max(0, y), shape), y);
      }
      const step = column - WALL_COLUMNS;
      const back = LAND[Math.min(step, LAND.length - 1)]! * (step >= LAND.length ? 1.3 : 1);
      const hills = 26 * noise(s / 150, back / 110 + side * 3, 12);
      const y = rim + 5 * noise(s / 40, back / 40 + side * 5, 11) + back * 0.1 + hills;
      return canyon.position(s, side * (wallDistance(side, s, rim, shape) + back), y);
    },
    (_, j) => {
      const column = columnOf(j);
      return column < WALL_COLUMNS
        ? 0.42 + 0.58 * Math.min(1, (column / WALL_COLUMNS) * 1.25)
        : 1.05;
    },
  );
}

function waterGeometry(canyon: Canyon, start: number): THREE.BufferGeometry {
  const size = 11;
  const positions = new Float32Array(size * size * 3);
  const edges = new Float32Array(size * size);
  const places = new Float32Array(size * size * 2);
  const index: number[] = [];
  for (let i = 0; i < size; i++)
    for (let j = 0; j < size; j++) {
      const vertex = i * size + j;
      const s = start + (i * CHUNK_LENGTH) / (size - 1);
      const across = (j / (size - 1)) * 2 - 1;
      const width = wallDistance(across < 0 ? -1 : 1, s, 0, canyon.shape);
      const u = across * (width + 34);
      const [x, , z] = canyon.position(s, u, 0);
      positions.set([x, 0, z], vertex * 3);
      edges[vertex] = Math.abs(u) / width;
      places.set([s, u], vertex * 2);
      if (i < size - 1 && j < size - 1) {
        index.push(vertex, vertex + 1, vertex + size);
        index.push(vertex + 1, vertex + size + 1, vertex + size);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('edge', new THREE.BufferAttribute(edges, 1));
  geometry.setAttribute('su', new THREE.BufferAttribute(places, 2));
  geometry.setIndex(index);
  return geometry;
}

/** One length of canyon: both walls, the land above them, and the river. */
export function createChunk(
  canyon: Canyon,
  index: number,
  rock: THREE.Material,
  water: THREE.Material,
): THREE.Group {
  const start = index * CHUNK_LENGTH;
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(wallGeometry(canyon, start, -1), rock),
    new THREE.Mesh(wallGeometry(canyon, start, 1), rock),
    new THREE.Mesh(waterGeometry(canyon, start), water),
  );
  return group;
}

function pillarGeometry(canyon: Canyon, pillar: Pillar): THREE.BufferGeometry {
  const rows = 30;
  const cap = [1, 0.8, 0.4, 0];
  return gridGeometry(
    rows,
    25,
    (i, j) => {
      const step = i - rows + 3;
      const isCap = step >= 0;
      const y = isCap
        ? pillar.height + step * 1.2
        : -6 + (pillar.height + 6) * Math.max(-0.03, i / (rows - 4));
      const angle = (-j / 24) * TURN;
      const c = Math.cos(angle);
      const n = Math.sin(angle);
      const radius =
        pillarRadius(pillar, Math.min(Math.max(0, y), pillar.height)) *
        (isCap ? (cap[step] ?? 0) : 1);
      const layer = y / 17 + pillar.id;
      const rough =
        1.03 +
        0.17 * noise(c * 1.6 + pillar.id * 3, n * 1.6 + y / 42, 13) +
        0.1 * noise(c * 4 + pillar.id, n * 4 + y / 13, 14) -
        (layer - Math.floor(layer) > 0.8 ? 0.09 : 0);
      return canyon.position(pillar.s + n * radius * rough, pillar.u + c * radius * rough, y);
    },
    (i) => 0.5 + 0.6 * Math.min(1, (i / rows) * 1.4),
  );
}

function archGeometry(canyon: Canyon, arch: Arch): THREE.BufferGeometry {
  const rows = 44;
  return gridGeometry(
    rows,
    19,
    (i, j) => {
      const u = ((i / (rows - 1)) * 2 - 1) * 150;
      const angle = (j / 18) * TURN;
      const c = Math.cos(angle);
      const n = Math.sin(angle);
      const flare = 1 + Math.pow(Math.abs(u) / 105, 3) * 1.1;
      const rough =
        (1 +
          0.24 * noise(u / 19 + arch.id, c * 1.7 + n * 2.2, 15) +
          0.12 * noise(u / 7, c * 4 + n * 3 + arch.id, 16)) *
        flare;
      const y = archHeight(arch, Math.max(-120, Math.min(120, u)));
      return canyon.position(arch.s + c * arch.depth * rough, u, y + n * arch.thickness * rough);
    },
    (_, j) => 0.78 + 0.3 * Math.sin((j / 18) * 6.28),
  );
}

export const createObstacle = (canyon: Canyon, rock: Obstacle, material: THREE.Material) =>
  new THREE.Mesh(
    rock.kind === 'pillar' ? pillarGeometry(canyon, rock) : archGeometry(canyon, rock),
    material,
  );
