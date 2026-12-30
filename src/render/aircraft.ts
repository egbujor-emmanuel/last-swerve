/** The jet, the enemy ships and the missile, built in code from cross-sections and flat plates. */
import * as THREE from 'three';
import { flameFragment, flameVertex, hullFragment, hullVertex } from './shaders';
import { cross, normalise, type Triple } from './terrain';
import { worldMaterial } from './world';

/** Red, green, blue, then how shiny it is. Above 1.5 it glows. */
type Paint = readonly [number, number, number, number];
/** A cross-section: place along the body, half width, half height, then an optional shift up. */
type Section = readonly [z: number, width: number, height: number, lift?: number];
/** A corner of a wing: x, y, z and how thick it is there. */
type Corner = readonly [x: number, y: number, z: number, thickness?: number];

interface LoftOptions {
  /** -1 builds the mirrored part on the other side. */
  readonly mirror?: number;
  readonly x?: number;
  readonly y?: number;
  /** 1 is round; less is squarer. */
  readonly roundness?: number;
}

const BOTH_SIDES = [1, -1] as const;
const TURN = 6.28319;

class HullBuilder {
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
function createFlame(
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

const assemble = (hull: HullBuilder, flame: THREE.Mesh): Aircraft => {
  const model = new THREE.Group();
  model.add(hull.build(), flame);
  return { model, flame };
};

export function createJet(): Aircraft {
  const grey: Paint = [0.04, 0.045, 0.053, 0.46];
  const belly: Paint = [0.066, 0.073, 0.084, 0.4];
  const dark: Paint = [0.02, 0.022, 0.027, 0.5];
  const blue: Paint = [0, 0.3, 0.62, 0.4];
  const glass: Paint = [0.02, 0.03, 0.05, 1];
  const hull = new HullBuilder();

  hull.loft(
    [
      [-10.9, 0.03, 0.03, -0.18],
      [-10.1, 0.17, 0.16, -0.16],
      [-9, 0.38, 0.36, -0.1],
      [-7.4, 0.62, 0.6, 0],
      [-5.8, 0.84, 0.82, 0.1],
      [-4, 1.06, 0.92, 0.12],
      [-2, 1.32, 0.92, 0.1],
      [0.4, 1.62, 0.88, 0.06],
      [3, 1.74, 0.84, 0.02],
      [5.4, 1.66, 0.76, 0],
      [7, 1.4, 0.62, 0],
      [7.6, 1.05, 0.48, 0],
    ],
    28,
    (point, section) => (section < 2 ? dark : point[1] < -0.25 ? belly : grey),
  );
  hull.loft(
    [
      [-7.2, 0.05, 0.03, 0.52],
      [-6.6, 0.34, 0.32, 0.62],
      [-5.5, 0.5, 0.62, 0.72],
      [-4.2, 0.52, 0.7, 0.76],
      [-2.7, 0.42, 0.5, 0.74],
      [-1, 0.2, 0.2, 0.72],
      [0.6, 0.04, 0.04, 0.7],
    ],
    20,
    glass,
    { roundness: 1 },
  );
  for (const mirror of BOTH_SIDES) {
    const engine = { mirror, x: 1.42, y: -0.18 };
    hull.loft(
      [
        [-3.7, 0.62, 0.56],
        [-3.5, 0.7, 0.64],
        [-1, 0.74, 0.66],
        [3, 0.8, 0.7],
        [6.2, 0.8, 0.72],
        [7.6, 0.74, 0.7],
        [8.7, 0.6, 0.6],
        [8.55, 0.48, 0.48],
        [7.7, 0.4, 0.4],
      ],
      20,
      (_, section) => (section > 4 ? dark : belly),
      { ...engine, roundness: 0.9 },
    );
    hull.loft(
      [
        [-3.74, 0.5, 0.44],
        [-3.5, 0.48, 0.42],
        [-3, 0.05, 0.05],
      ],
      14,
      [0.008, 0.008, 0.01, 0.1],
      { ...engine, roundness: 0.9 },
    );
    hull.loft(
      [
        [8.3, 0.46, 0.46],
        [8.28, 0.02, 0.02],
      ],
      16,
      [2.6, 1, 0.34, 2],
      { ...engine, roundness: 1 },
    );
  }

  hull
    .plates(
      [
        [0.8, 0.12, -6.8],
        [1.75, 0.06, -2.6],
        [1.7, 0.02, 1.2],
        [0.9, 0.1, 0],
      ],
      0.07,
      grey,
    )
    .plates(
      [
        [1.5, 0.02, -2.9],
        [7.9, -0.1, 3.3, 0.4],
        [8, -0.1, 4.7, 0.4],
        [6.2, -0.06, 5, 0.6],
        [1.6, 0, 5.7],
      ],
      0.13,
      grey,
    )
    .plates(
      [
        [7.25, -0.09, 2.7, 0.5],
        [7.95, -0.1, 3.36, 0.5],
        [8.04, -0.1, 4.74, 0.5],
        [7.25, -0.09, 4.85, 0.5],
      ],
      0.135,
      blue,
    )
    .plates(
      [
        [1.7, -0.05, 6.1],
        [4.9, -0.12, 8.3, 0.5],
        [4.9, -0.12, 9.5, 0.5],
        [1.8, -0.05, 8.9],
      ],
      0.09,
      grey,
    )
    .plates(
      [
        [1.35, 0.45, 3.7],
        [2.55, 3.9, 7.1, 0.5],
        [2.62, 3.9, 8.3, 0.5],
        [1.5, 0.45, 7.6],
      ],
      0.09,
      grey,
    )
    .plates(
      [
        [2.28, 3.1, 6.32, 0.6],
        [2.56, 3.93, 7.1, 0.6],
        [2.63, 3.93, 8.32, 0.6],
        [2.33, 3.1, 8.14, 0.6],
      ],
      0.095,
      blue,
    );

  for (const mirror of BOTH_SIDES) {
    hull.loft(
      [
        [1.2, 0.02, 0.02],
        [1.8, 0.13, 0.13],
        [6, 0.13, 0.13],
        [6.2, 0.02, 0.02],
      ],
      8,
      [0.22, 0.23, 0.24, 0.3],
      { mirror, x: 8.02, y: -0.1, roundness: 1 },
    );
    for (const [x, z] of [
      [3.3, -0.8],
      [4.6, 0.2],
      [5.9, 1.3],
    ] as const) {
      hull.loft(
        [
          [z, 0.02, 0.02],
          [z + 0.7, 0.18, 0.18],
          [z + 4.2, 0.18, 0.18],
          [z + 4.4, 0.05, 0.05],
        ],
        8,
        (_, section) => (section < 1 ? [0.5, 0.1, 0.05, 0.3] : [0.3, 0.31, 0.32, 0.25]),
        { mirror, x, y: -0.68, roundness: 1 },
      );
      hull.loft(
        [
          [z + 1.4, 0.05, 0.16],
          [z + 3, 0.05, 0.16],
        ],
        4,
        dark,
        {
          mirror,
          x,
          y: -0.36,
          roundness: 1,
        },
      );
    }
    // red on one wingtip and green on the other, as on a real aircraft
    hull.loft(
      [
        [3.3, 0.03, 0.03],
        [3.45, 0.13, 0.13],
        [3.7, 0.13, 0.13],
        [3.85, 0.03, 0.03],
      ],
      6,
      mirror > 0 ? [0.3, 9, 1.6, 2] : [9, 0.5, 0.3, 2],
      { mirror, x: 8.2, y: -0.02, roundness: 1 },
    );
  }
  return assemble(
    hull,
    createFlame(
      [
        [1.42, -0.18],
        [-1.42, -0.18],
      ],
      8.35,
      0.5,
      7.5,
    ),
  );
}

/** Another jet of the same kind that shares its shape and paint, so eight of them cost little. */
export function copyAircraft(original: Aircraft): Aircraft {
  const model = original.model.clone();
  return { model, flame: model.children[1] as THREE.Mesh };
}

export function createShip(): Aircraft {
  const dark: Paint = [0.045, 0.05, 0.06, 0.35];
  const plate: Paint = [0.075, 0.08, 0.09, 0.3];
  const fire: Paint = [6, 1.1, 0.22, 2];
  const red: Paint = [7, 0.35, 0.2, 2];
  const hull = new HullBuilder();
  hull.loft(
    [
      [-22, 0.3, 0.2, 0],
      [-19, 2, 1, 0],
      [-13, 4.2, 2.2, 0.2],
      [-5, 5.6, 3.1, 0.4],
      [4, 6, 3.4, 0.5],
      [12, 5.2, 3, 0.6],
      [16, 3.6, 2.3, 0.7],
      [17, 2.6, 1.7, 0.7],
    ],
    26,
    (point) => (point[1] > 1.2 ? plate : dark),
  );
  hull.loft(
    [
      [-9, 0.3, 0.2, 3],
      [-6, 1.6, 1.3, 3.4],
      [2, 2, 2, 3.9],
      [8, 1.4, 1.4, 4],
      [11, 0.3, 0.3, 3.6],
    ],
    18,
    plate,
  );
  hull
    .plates(
      [
        [4.6, 0.4, -9],
        [21, 1.8, 5, 0.4],
        [21, 1.8, 10, 0.4],
        [5, 0.6, 12],
      ],
      0.5,
      dark,
    )
    .plates(
      [
        [2.4, 2.6, 9],
        [7, 9.6, 16.5, 0.5],
        [7, 9.6, 19.5, 0.5],
        [2.4, 2.6, 17],
      ],
      0.36,
      plate,
    );
  for (const mirror of BOTH_SIDES) {
    const engine = { mirror, x: 10.4, y: 0.4, roundness: 1 };
    hull.loft(
      [
        [-6, 2.1, 2],
        [-5.4, 2.5, 2.4],
        [2, 2.7, 2.6],
        [12, 2.5, 2.4],
        [15, 2.05, 2.05],
        [14.6, 1.75, 1.75],
      ],
      20,
      dark,
      engine,
    );
    hull.loft(
      [
        [14.5, 1.7, 1.7],
        [14.4, 0.03, 0.03],
      ],
      18,
      fire,
      engine,
    );
    hull.loft(
      [
        [4, 0.05, 0.05],
        [4.6, 0.42, 0.42],
        [10.4, 0.42, 0.42],
        [10.8, 0.05, 0.05],
      ],
      8,
      red,
      { mirror, x: 21, y: 1.8, roundness: 1 },
    );
  }
  hull.loft(
    [
      [17.05, 1.9, 0.42],
      [17.1, 0.03, 0.03],
    ],
    16,
    fire,
    { y: 0.7, roundness: 1 },
  );
  return assemble(
    hull,
    createFlame(
      [
        [10.4, 0.4],
        [-10.4, 0.4],
      ],
      14.4,
      1.8,
      15,
    ),
  );
}

export function createMissile(): Aircraft {
  const hull = new HullBuilder();
  hull.loft(
    [
      [-5, 0.03, 0.03],
      [-4.2, 0.32, 0.32],
      [-3, 0.42, 0.42],
      [3.6, 0.42, 0.42],
      [4, 0.34, 0.34],
    ],
    12,
    [0.55, 0.55, 0.54, 0.3],
  );
  hull.loft(
    [
      [-2.9, 0.44, 0.44],
      [-2.2, 0.44, 0.44],
    ],
    12,
    [0.6, 0.06, 0.03, 0.3],
  );
  hull.loft(
    [
      [4.02, 0.32, 0.32],
      [4.05, 0.02, 0.02],
    ],
    12,
    [9, 4, 1.3, 2],
  );
  hull.plates(
    [
      [0.3, 0, 1.8],
      [1.5, 0, 3.4],
      [1.5, 0, 4],
      [0.3, 0, 3.9],
    ],
    0.05,
    [0.3, 0.3, 0.3, 0.3],
  );
  const missile = assemble(hull, createFlame([[0, 0]], 4, 0.42, 11));
  missile.model.scale.setScalar(1.35);
  return missile;
}
