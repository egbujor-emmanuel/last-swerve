/** Hulls and flames: how everything that is not rock or water is built, in code. */
import * as THREE from 'three';
import { flameFragment, flameVertex, hullFragment, hullVertex } from './shaders';
import { cross, normalise, type Triple } from './terrain';
import { worldMaterial } from './world';

/** Red, green, blue, then how shiny it is. Above 1.5 it glows. */
export type Paint = readonly [number, number, number, number];
/** A cross-section: place along the body, half width, half height, then an optional shift up. */
export type Section = readonly [z: number, width: number, height: number, lift?: number];
/** A corner of a wing: x, y, z and how thick it is there. */
export type Corner = readonly [x: number, y: number, z: number, thickness?: number];

interface LoftOptions {
  /** -1 builds the mirrored part on the other side. */
  readonly mirror?: number;
  readonly x?: number;
  readonly y?: number;
  /** 1 is round; less is squarer. */
  readonly roundness?: number;
}

export const BOTH_SIDES = [1, -1] as const;
const TURN = 6.28319;

export class HullBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  private readonly index: number[] = [];

  /** Stretches a skin over a row of cross-sections. */
  loft(
    sections: readonly Section[],
    segments: number,
    paint: Paint | ((point: Triple, section: number) => Paint),
    { mirror = 1, x = 0, y = 0, roundness = 0.82 }: LoftOptions = {},
  ): this {
    const base = this.positions.length / 3;
    const last = sections.length - 1;
    const pointAt = (i: number, j: number): Triple => {
      const [z, width, height, lift = 0] = sections[Math.max(0, Math.min(last, i))]!;
      const angle = (j / segments) * TURN;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      return [
        mirror * (x + Math.sign(c) * Math.pow(Math.abs(c), roundness) * width),
        y + lift + Math.sign(s) * Math.pow(Math.abs(s), roundness) * height,
        z,
      ];
    };
    const between = (a: Triple, b: Triple): Triple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    for (let i = 0; i <= last; i++)
      for (let j = 0; j <= segments; j++) {
        const point = pointAt(i, j);
        const normal = normalise(
          cross(
            between(pointAt(i, j + 1), pointAt(i, j - 1)),
            between(pointAt(i + 1, j), pointAt(i - 1, j)),
          ),
        );
        this.positions.push(...point);
        this.normals.push(normal[0] * mirror, normal[1] * mirror, normal[2] * mirror);
        this.colours.push(...(typeof paint === 'function' ? paint(point, i) : paint));
        if (i < last && j < segments) {
          const v = base + i * (segments + 1) + j;
          this.index.push(v, v + 1, v + segments + 1, v + 1, v + segments + 2, v + segments + 1);
        }
      }
    return this;
  }

  /** A wing or fin, on both sides of the body. */
  plates(corners: readonly Corner[], thickness: number, paint: Paint): this {
    for (const side of BOTH_SIDES) {
      const points = corners.map(([x, y, z, share = 1]) => ({
        at: [x * side, y, z] as Triple,
        half: thickness * share,
      }));
      const [a, b, c] = points.map((point) => point.at) as [Triple, Triple, Triple];
      const normal = normalise(
        cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]),
      );
      const push = (point: (typeof points)[number], face: number) =>
        this.positions.push(...point.at.map((v, k) => v + normal[k]! * point.half * face));
      for (const face of BOTH_SIDES) {
        const base = this.positions.length / 3;
        for (const point of points) {
          push(point, face);
          this.normals.push(normal[0] * face, normal[1] * face, normal[2] * face);
          this.colours.push(...paint);
        }
        for (let i = 1; i < points.length - 1; i++) this.index.push(base, base + i, base + i + 1);
      }
      points.forEach((from, i) => {
        const to = points[(i + 1) % points.length]!;
        const base = this.positions.length / 3;
        for (const [point, face] of [
          [from, 1],
          [to, 1],
          [to, -1],
          [from, -1],
        ] as const) {
          push(point, face);
          this.normals.push(0, 0, 1);
          this.colours.push(paint[0] * 0.7, paint[1] * 0.7, paint[2] * 0.7, paint[3]);
        }
        this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
    }
    return this;
  }

  /** A flat bar between two points, facing along the body. */
  bar(from: Triple, to: Triple, half: number, paint: Paint): this {
    const along = normalise([to[0] - from[0], to[1] - from[1], 0]);
    const side: Triple = [-along[1] * half, along[0] * half, 0];
    const base = this.positions.length / 3;
    for (const [end, way] of [
      [from, 1],
      [to, 1],
      [to, -1],
      [from, -1],
    ] as const) {
      this.positions.push(end[0] + side[0] * way, end[1] + side[1] * way, end[2]);
      this.normals.push(0, 0, 1);
      this.colours.push(...paint);
    }
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    return this;
  }

  build(): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('col', new THREE.Float32BufferAttribute(this.colours, 4));
    geometry.setIndex(this.index);
    const mesh = new THREE.Mesh(
      geometry,
      worldMaterial(hullVertex, hullFragment, { side: THREE.DoubleSide }),
    );
    mesh.frustumCulled = false;
    return mesh;
  }
}

/** Engine flames: two glowing cones, one inside the other, that flicker and fade. */
export function createFlame(
  engines: readonly (readonly [x: number, y: number])[],
  start: number,
  radius: number,
  length: number,
): THREE.Mesh {
  const positions: number[] = [];
  const along: number[] = [];
  const index: number[] = [];
  const segments = 14;
  const rings = 7;
  for (const [x, y] of engines)
    for (const scale of [1, 0.55]) {
      const base = positions.length / 3;
      for (let i = 0; i < rings; i++)
        for (let j = 0; j <= segments; j++) {
          const t = i / (rings - 1);
          const angle = (j / segments) * TURN;
          const width = radius * scale * (1 + 0.25 * Math.sin(t * 3.1)) * (1 - t * 0.72);
          positions.push(
            x + Math.cos(angle) * width,
            y + Math.sin(angle) * width,
            start + t * length * scale,
          );
          along.push(t, scale);
          if (i < rings - 1 && j < segments) {
            const v = base + i * (segments + 1) + j;
            index.push(v, v + 1, v + segments + 1, v + 1, v + segments + 2, v + segments + 1);
          }
        }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('q', new THREE.Float32BufferAttribute(along, 2));
  geometry.setIndex(index);
  const flame = new THREE.Mesh(
    geometry,
    worldMaterial(flameVertex, flameFragment, {
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  flame.frustumCulled = false;
  flame.renderOrder = 4;
  return flame;
}

export interface Aircraft {
  readonly model: THREE.Group;
  /** Flames are light, so they cast no shadow. */
  readonly flame: THREE.Mesh;
}

export const assemble = (hull: HullBuilder, flame: THREE.Mesh): Aircraft => {
  const model = new THREE.Group();
  model.add(hull.build(), flame);
  return { model, flame };
};
