/** Rock and metal break into Voronoi pieces: each piece is all the space nearest to one seed point. */
import * as THREE from 'three';
import type { Point } from '../core/canyon';
import { seededRandom } from '../core/math';
import { shardsFragment, shardsVertex, stone } from './shaders';
import { cross, normalise, type Triple } from './terrain';
import { worldMaterial } from './world';

const LIFETIME = 3.2;
/** What the shader is told: rock, a burning wreck, or the steel plates of the gate. */
const MADE = { rock: 0, metal: 1, plate: 2 } as const;
type Face = Triple[];

const dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Triple, b: Triple): Triple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

function cubeFaces(): Face[] {
  const faces: Face[] = [];
  for (let axis = 0; axis < 3; axis++)
    for (const end of [-1, 1]) {
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => {
        const corner: Triple = [0, 0, 0];
        corner[axis] = end;
        corner[(axis + 1) % 3] = a!;
        corner[(axis + 2) % 3] = b!;
        return corner;
      });
      faces.push(end > 0 ? corners : corners.reverse());
    }
  return faces;
}

/** Cuts a solid with a plane, keeps the inside, and closes the hole with a new face. */
function cutSolid(faces: Face[], normal: Triple, offset: number): Face[] {
  const kept: Face[] = [];
  const edge: Triple[] = [];
  for (const face of faces) {
    const inside: Face = [];
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length]!;
      const da = dot(a, normal) - offset;
      const db = dot(b, normal) - offset;
      if (da <= 1e-9) inside.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db);
        const crossing: Triple = [
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          a[2] + (b[2] - a[2]) * t,
        ];
        inside.push(crossing);
        edge.push(crossing);
      }
    });
    if (inside.length > 2) kept.push(inside);
  }
  if (edge.length > 2) kept.push(sortAround(edge, normalise(normal)));
  return kept;
}

function sortAround(points: Triple[], normal: Triple): Triple[] {
  const middle = [0, 1, 2].map(
    (k) => points.reduce((sum, point) => sum + point[k]!, 0) / points.length,
  ) as Triple;
  const u = cross(normal, Math.abs(normal[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]);
  const v = cross(normal, u);
  const angle = (point: Triple) => {
    const from = minus(point, middle);
    return Math.atan2(dot(from, v), dot(from, u));
  };
  return [...points].sort((a, b) => angle(a) - angle(b));
}

export function shatterGeometry(pieces = 30): THREE.BufferGeometry {
  const random = seededRandom(77);
  const seeds = Array.from({ length: pieces }, (): Triple => [
    random() * 2 - 1,
    random() * 2 - 1,
    random() * 2 - 1,
  ]);
  const positions: number[] = [];
  const normals: number[] = [];
  const centres: number[] = [];
  const randoms: number[] = [];
  seeds.forEach((seed, i) => {
    let faces = cubeFaces();
    seeds.forEach((other, j) => {
      if (i !== j)
        faces = cutSolid(faces, minus(other, seed), (dot(other, other) - dot(seed, seed)) / 2);
    });
    const own = random();
    for (const face of faces)
      for (let k = 1; k < face.length - 1; k++) {
        const triangle = [face[0]!, face[k]!, face[k + 1]!] as const;
        const normal = normalise(
          cross(minus(triangle[1], triangle[0]), minus(triangle[2], triangle[0])),
        );
        for (const point of triangle) {
          positions.push(...minus(point, seed));
          normals.push(...normal);
          centres.push(...seed);
          randoms.push(own);
        }
      }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('cen', new THREE.Float32BufferAttribute(centres, 3));
  geometry.setAttribute('rn', new THREE.Float32BufferAttribute(randoms, 1));
  return geometry;
}

interface Break {
  readonly at: Point;
  readonly size: Point;
  readonly heading: number;
  readonly push: THREE.Vector3;
  readonly made?: 'rock' | 'metal' | 'plate';
}

/** A small pool, reused: breaking things never creates new objects during play. */
export class Shards {
  readonly meshes: THREE.Mesh[];
  private readonly pieces;
  private next = 0;

  constructor(count = 7) {
    const geometry = shatterGeometry();
    this.pieces = Array.from({ length: count }, () => {
      const uniforms = {
        o: { value: new THREE.Vector3() },
        sz: { value: new THREE.Vector3(1, 1, 1) },
        hd: { value: 0 },
        t: { value: 0 },
        imp: { value: new THREE.Vector3() },
        metal: { value: 0 },
      };
      const mesh = new THREE.Mesh(
        geometry,
        worldMaterial(shardsVertex, stone + shardsFragment, { uniforms }),
      );
      mesh.frustumCulled = false;
      mesh.visible = false;
      return { mesh, uniforms };
    });
    this.meshes = this.pieces.map((piece) => piece.mesh);
  }

  break({ at, size, heading, push, made = 'rock' }: Break): void {
    const { mesh, uniforms } = this.pieces[this.next++ % this.pieces.length]!;
    uniforms.o.value.set(...at);
    uniforms.sz.value.set(...size);
    uniforms.hd.value = heading;
    uniforms.imp.value.copy(push);
    uniforms.t.value = 0;
    uniforms.metal.value = MADE[made];
    mesh.visible = true;
  }

  update(dt: number): void {
    for (const { mesh, uniforms } of this.pieces) {
      if (!mesh.visible) continue;
      uniforms.t.value += dt;
      if (uniforms.t.value > LIFETIME) mesh.visible = false;
    }
  }

  clear(): void {
    for (const { mesh } of this.pieces) mesh.visible = false;
  }
}
