/** The big steel things of the later levels: the gate, its lock, the flagship and its mines. */
import * as THREE from 'three';
import { ENGINES } from '../core/targets';
import { BOTH_SIDES, HullBuilder, createFlame, type Paint } from './hull';

const STEEL: Paint = [0.15, 0.16, 0.175, 0.25];
const PLATE: Paint = [0.23, 0.24, 0.26, 0.2];
const DARK: Paint = [0.03, 0.033, 0.04, 0.3];
const STRIPE: Paint = [0.62, 0.3, 0.03, 0.25];
/** The flagship is colder than the gate, so that it stands out from red rock. */
const HULL: Paint = [0.12, 0.14, 0.175, 0.35];
const DECK: Paint = [0.2, 0.225, 0.27, 0.3];
const FIRE: Paint = [2.1, 0.42, 0.05, 2];
const WHITE_HOT: Paint = [5, 2.4, 0.7, 2];
/** An engine that is shut, or a lamp seen through dirt. */
const EMBER: Paint = [0.1, 0.012, 0.004, 2];
const RED: Paint = [8, 0.4, 0.2, 2];
/** The two engines in the middle sit one above the other, so they are smaller. */
const engineRadius = (u: number): number => (u === 0 ? 1.55 : 2.1);

export interface Machine {
  readonly model: THREE.Group;
}

const machine = (...parts: THREE.Object3D[]): Machine => {
  const model = new THREE.Group();
  model.add(...parts);
  model.visible = false;
  return { model };
};

// ---- the gate

/** Built this much smaller and then enlarged, so that its steel plates look their true size. */
const GATE_SCALE = 8;
const GATE_WIDTH = 23;
const GATE_HEIGHT = 18.5;

/** Drawn lying down, x across and z up, then stood upright. The side facing the jet is -y. */
export function createGate(): Machine {
  const hull = new HullBuilder();
  const box = (x: number, wide: number, low: number, high: number, y: number) =>
    [
      [x, y, low],
      [x + wide, y, low],
      [x + wide, y, high],
      [x, y, high],
    ] as const satisfies readonly (readonly [number, number, number])[];
  const block = (
    x: number,
    wide: number,
    low: number,
    high: number,
    y: number,
    thick: number,
    paint: Paint,
  ) => hull.plates(box(x, wide, low, high, y), thick, paint);

  block(0, GATE_WIDTH, -1, GATE_HEIGHT, 0, 0.3, DARK);
  const panel = 2.3;
  for (let i = 0; i < GATE_WIDTH / panel; i++)
    for (let row = 0; row < 4; row++) {
      const low = row * 4.6;
      const paint = (i + row) % 3 ? STEEL : PLATE;
      block(i * panel + 0.08, panel - 0.16, low + 0.1, low + 4.45, -0.42, 0.12, paint);
    }
  // uprights that stand out from the plates, each with a lamp at the top
  for (let i = 1; i < GATE_WIDTH / panel; i += 2) {
    const x = i * panel;
    block(x - 0.3, 0.6, -1, GATE_HEIGHT + 0.7, -0.85, 0.42, DARK);
    block(x - 0.16, 0.32, GATE_HEIGHT + 0.7, GATE_HEIGHT + 1.1, -0.9, 0.2, RED);
  }
  // the seam where the two halves meet, painted as a warning
  for (let row = 0; row < 14; row++)
    block(0, 0.42, row * 1.35, row * 1.35 + 0.7, -0.6, 0.12, STRIPE);
  block(0, GATE_WIDTH, GATE_HEIGHT - 0.5, GATE_HEIGHT, -0.9, 0.5, STEEL);
  const mesh = hull.build();
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.setScalar(GATE_SCALE);
  return machine(mesh);
}

/** The rail that the lock slides on. */
export function createRail(): Machine {
  const hull = new HullBuilder();
  for (const y of [-5.5, 5.5])
    hull.loft(
      [
        [-1.2, 46, 1],
        [1.2, 46, 1],
        [1.25, 45, 0.6],
      ],
      16,
      PLATE,
      { y, roundness: 0.2 },
    );
  for (const y of [-5.5, 5.5])
    for (let x = 3; x < 46; x += 6)
      for (const mirror of BOTH_SIDES)
        hull.loft(
          [
            [1.2, 1.7, 0.45],
            [1.6, 1.7, 0.45],
            [1.65, 0.02, 0.02],
          ],
          6,
          FIRE,
          { mirror, x, y, roundness: 0.3 },
        );
  return machine(hull.build());
}

/** The one part that breaks: a round lock, burning in the middle. */
export function createLock(): Machine {
  const hull = new HullBuilder();
  const ring = (radius: number, from: number, to: number, paint: Paint) =>
    hull.loft(
      [
        [from, radius, radius],
        [to, radius, radius],
        [to + 0.4, radius * 0.94, radius * 0.94],
        [to + 0.4, 0.05, 0.05],
      ],
      36,
      paint,
      { roundness: 1 },
    );
  ring(15, -3, 1, DARK);
  ring(12.6, 0, 1.6, FIRE);
  ring(10.8, 0, 2.2, STEEL);
  ring(7.6, 0, 2.8, FIRE);
  ring(6, 0, 3.4, WHITE_HOT);
  for (let i = 0; i < 8; i++) {
    const angle = ((i + 0.5) / 8) * Math.PI * 2;
    hull.loft(
      [
        [-1, 1.3, 1.3],
        [2.8, 1.3, 1.3],
        [3.1, 0.1, 0.1],
      ],
      10,
      PLATE,
      { x: Math.cos(angle) * 13.4, y: Math.sin(angle) * 13.4, roundness: 1 },
    );
  }
  return machine(hull.build());
}

// ---- the flagship

const SHIP_SCALE = 4;

export interface Flagship extends Machine {
  /** Each engine can go out by itself. */
  readonly engines: readonly {
    /** Shut, and waiting its turn. */
    readonly ember: THREE.Mesh;
    /** Open: the one to hit. */
    readonly glow: THREE.Mesh;
    readonly flame: THREE.Mesh;
  }[];
}

export function createFlagship(): Flagship {
  const engines = ENGINES.map(({ u, y }) => {
    const at = { x: u / SHIP_SCALE, y: y / SHIP_SCALE };
    const radius = engineRadius(u);
    const glow = new HullBuilder()
      .loft(
        [
          [0.5, radius, radius],
          [0.45, 0.03, 0.03],
        ],
        26,
        FIRE,
        { ...at, roundness: 1 },
      )
      .loft(
        [
          [0.62, radius * 0.55, radius * 0.55],
          [0.6, 0.03, 0.03],
        ],
        22,
        WHITE_HOT,
        { ...at, roundness: 1 },
      )
      .build();
    const ember = new HullBuilder()
      .loft(
        [
          [0.5, radius, radius],
          [0.45, 0.03, 0.03],
        ],
        26,
        EMBER,
        { ...at, roundness: 1 },
      )
      .build();
    return { ember, glow, flame: createFlame([[at.x, at.y]], 0.6, radius * 0.86, 7) };
  });
  const parts = [
    createFlagshipHull(),
    ...engines.flatMap(({ ember, glow, flame }) => [ember, glow, flame]),
  ];
  for (const part of parts) part.scale.setScalar(SHIP_SCALE);
  return { ...machine(...parts), engines };
}

/** The tail, which is all the player ever sees, is at z = 0. The rest of it lies ahead. */
function createFlagshipHull(): THREE.Mesh {
  const hull = new HullBuilder();
  hull.loft(
    [
      [-34, 0.6, 0.2, 0],
      [-28, 3.6, 1.2, 0],
      [-18, 7.6, 2.5, 0.1],
      [-6, 11.2, 3.4, 0.2],
      [-1.6, 11.8, 3.4, 0.2],
      [-0.9, 10.8, 2.8, 0.2],
      [-0.8, 0.1, 0.1, 0.2],
    ],
    34,
    (point) => (point[1] > 1.1 ? DECK : HULL),
    { roundness: 0.42 },
  );
  // armoured decks, each one sloping up to the bridge at the back
  for (const [z, width, height, lift] of [
    [-24, 7.6, 1.3, 3.4],
    [-13, 3.6, 1.5, 5],
  ] as const)
    hull.loft(
      [
        [z, width * 0.2, 0.1, lift - height],
        [z * 0.55, width * 0.8, height * 0.6, lift - height * 0.3],
        [-3, width, height, lift],
        [-1.7, width * 0.8, height * 0.72, lift],
        [-1.65, 0.1, 0.1, lift],
      ],
      30,
      lift > 4 ? HULL : DECK,
      { roundness: 0.34 },
    );
  // the bridge is one long slit of light
  hull.loft(
    [
      [-1.6, 2.5, 0.16],
      [-1.5, 2.5, 0.16],
      [-1.49, 0.01, 0.01],
    ],
    12,
    RED,
    { y: 5.3, roundness: 0.3 },
  );
  hull
    .plates(
      [
        [8.6, 0.3, -20],
        [18.5, -0.9, -5.5, 0.5],
        [18.5, -0.9, -1.2, 0.5],
        [8.8, 0.3, -1],
      ],
      0.55,
      HULL,
    )
    .plates(
      [
        [18.1, -5, -8, 0.6],
        [18.8, 4.6, -4, 0.6],
        [18.8, 4.6, -1, 0.6],
        [18.1, -5, -1, 0.6],
      ],
      0.34,
      DARK,
    )
    .plates(
      [
        [6.6, 2.6, -14],
        [11.6, 9.6, -3, 0.5],
        [11.6, 9.6, -1.2, 0.5],
        [7.6, 2.6, -1],
      ],
      0.34,
      DECK,
    )
    .plates(
      [
        [15.9, -0.68, -3.2],
        [16.8, -0.74, -3.2],
        [16.8, -0.74, -0.95],
        [15.9, -0.68, -0.95],
      ],
      0.62,
      STRIPE,
    );
  ENGINES.forEach(({ u, y }, i) => {
    const radius = engineRadius(u);
    hull.loft(
      [
        [-9, radius * 0.7, radius * 0.7],
        [-7.6, radius * 1.24, radius * 1.24],
        [-1.4, radius * 1.32, radius * 1.32],
        [0.9, radius * 1.18, radius * 1.18],
        [0.8, radius * 1.02, radius * 1.02],
        [-0.6, radius, radius],
        [-0.7, 0.05, 0.05],
      ],
      28,
      (_, section) => (section > 3 ? DARK : section === 2 ? DECK : HULL),
      { x: u / SHIP_SCALE, y: y / SHIP_SCALE, roundness: 1 },
    );
    // blades and a hub, which show dark against the fire
    for (const turn of [0, 1, 2]) {
      const angle = (turn / 3) * Math.PI + i;
      const [c, s] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      const [x, up] = [u / SHIP_SCALE, y / SHIP_SCALE];
      hull.bar([x - c, up - s, 0.72], [x + c, up + s, 0.72], 0.09, DARK);
    }
    hull.loft(
      [
        [0.4, radius * 0.3, radius * 0.3],
        [0.85, radius * 0.24, radius * 0.24],
        [1.1, 0.02, 0.02],
      ],
      16,
      DARK,
      { x: u / SHIP_SCALE, y: y / SHIP_SCALE, roundness: 1 },
    );
  });
  for (const mirror of BOTH_SIDES)
    for (const [x, y, z] of [
      [18.8, 4.7, -1],
      [18.1, -5.1, -1],
      [11.6, 9.7, -1.2],
    ] as const)
      hull.loft(
        [
          [z, 0.05, 0.05],
          [z + 0.2, 0.26, 0.26],
          [z + 0.6, 0.05, 0.05],
        ],
        8,
        RED,
        { mirror, x, y, roundness: 1 },
      );
  return hull.build();
}

// ---- a mine

export function createMine(): Machine {
  const hull = new HullBuilder();
  const rings = 9;
  const ball = Array.from({ length: rings }, (_, i) => {
    const angle = (i / (rings - 1)) * Math.PI;
    const radius = Math.max(0.02, Math.sin(angle) * 3.4);
    return [-Math.cos(angle) * 3.4, radius, radius] as const;
  });
  hull.loft(ball, 20, (_, section) => (section === 4 ? RED : DARK), { roundness: 1 });
  hull.loft(
    [
      [3.1, 1.5, 1.5],
      [3.5, 1.3, 1.3],
      [3.55, 0.02, 0.02],
    ],
    14,
    RED,
    { roundness: 1 },
  );
  for (const [x, y] of [
    [0, 4.1],
    [0, -4.1],
    [4.1, 0],
    [-4.1, 0],
    [2.9, 2.9],
    [-2.9, 2.9],
    [2.9, -2.9],
    [-2.9, -2.9],
  ] as const)
    hull.loft(
      [
        [-0.7, 0.05, 0.05],
        [-0.3, 0.55, 0.55],
        [0.3, 0.55, 0.55],
        [0.7, 0.05, 0.05],
      ],
      8,
      PLATE,
      { x, y, roundness: 1 },
    );
  return machine(hull.build());
}
