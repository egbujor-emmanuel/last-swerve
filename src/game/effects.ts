/** Turns what happens in the rules into fire, rock, spray, shake and sound. */
import * as THREE from 'three';
import { archHeight, wallDistance, type Obstacle, type Point } from '../core/canyon';
import { clamp } from '../core/math';
import { ARMOUR } from '../core/pack';
import { LIGHTS, forwardSpeed, taskOf, type Run, type RunEvent } from '../core/run';
import { ENGINES } from '../core/targets';
import { shared } from '../render/world';
import type { CameraRig } from './camera';
import type { Sound } from './sound';
import type { Stage } from './stage';

const around = (size: number) => (Math.random() - 0.5) * size;
const TRAIL_EVERY = 0.022;
const SMOKES_AT = ARMOUR / 2;

export class Effects {
  flash = 0;
  /** Seconds of slow motion left, and how slow. */
  private slowFor = 0;
  private slowTo = 1;
  private untilFlak = 1.5;
  private sinceTrail = 0;
  private evenTurn = false;

  constructor(
    private readonly stage: Stage,
    private readonly rig: CameraRig,
    private readonly sound: Sound,
  ) {}

  reset(): void {
    this.flash = 0;
    this.slowFor = 0;
    this.untilFlak = 1.5;
  }

  /** The speed time should run at because of a crash or a hit. */
  timeScale(dt: number): number {
    this.slowFor = Math.max(0, this.slowFor - dt);
    return this.slowFor > 0 ? this.slowTo : 1;
  }

  /** `heard` is false on the title, where the same things happen in silence. */
  show(event: RunEvent, run: Run, heard: boolean): void {
    switch (event.type) {
      case 'hit':
        if (event.task === 'ship') return this.shipDown(event, run, heard);
        if (event.task === 'pack') return this.banditDown(event, run, heard);
        if (event.task === 'flagship') return this.engineDown(event, run, heard);
        // the gate itself comes apart in 'open'
        if (heard) this.sound.climb(event.lights);
        return;
      case 'open':
        return this.gateOpens(event, run, heard);
      case 'armour':
        if (heard) this.sound.clang(0.8);
        return;
      case 'leg':
        if (heard) this.sound.nextLeg();
        return;
      case 'pack':
        this.rig.bump(0.7);
        if (heard) this.sound.flyover();
        return;
      case 'volley':
        return this.volleyLeaves(event, run, heard);
      case 'whizz':
        if (event.distance > 26) return;
        this.rig.bump(0.45);
        if (heard) this.sound.whoosh(0.4);
        return;
      case 'shot':
        if (heard) this.sound.shot();
        return;
      case 'spark':
        return this.shotLands(event, run, heard);
      case 'burst':
        return this.rocketBursts(event, run, heard);
      case 'stop':
        if (heard) this.sound.stopTime();
        return;
      case 'go':
        if (heard) this.sound.startTime();
        return;
      case 'ship':
        if (heard && taskOf(run) === 'flagship') this.sound.flyover();
        return;
      case 'blast':
        return this.missileBlast(event, run, heard);
      case 'fall':
        return this.rockFalls(event.obstacle, run, heard);
      case 'crash':
        return this.jetCrash(event, run, heard);
      case 'pass':
        this.rig.bump(0.55);
        if (heard) this.sound.whoosh(0.75);
        return;
      case 'launch':
        if (heard) this.sound.missileLaunch();
        return;
      case 'lock':
        if (heard) this.sound.beep(true);
        return;
      case 'won':
        if (heard) this.sound.win();
        return;
    }
  }

  private forward(run: Run, s: number, speed: number): THREE.Vector3 {
    const heading = run.canyon.heading(s);
    return new THREE.Vector3(Math.sin(heading) * speed, 0, -Math.cos(heading) * speed);
  }

  private distance(at: Point): number {
    return this.stage.camera.position.distanceTo(new THREE.Vector3(...at));
  }

  private explode(at: Point, size: number, light: number): void {
    const { fireballs, mist } = this.stage;
    fireballs.add(at, size, 1.25);
    for (let i = 0; i < 3; i++) {
      const angle = Math.random() * Math.PI * 2;
      fireballs.add(
        [
          at[0] + Math.cos(angle) * size * 0.45,
          at[1] + (Math.random() - 0.3) * size * 0.5,
          at[2] + Math.sin(angle) * size * 0.45,
        ],
        size * (0.4 + Math.random() * 0.3),
        0.8 + Math.random() * 0.6,
      );
    }
    shared.burst.value.set(...at, 1.35 * light);
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 90;
      mist.add({
        at,
        size: 0.7 + Math.random() * 1.1,
        opacity: 0.95,
        life: 0.5 + Math.random() * 0.6,
        velocity: [
          Math.cos(angle) * speed,
          (Math.random() * 1.4 - 0.3) * speed,
          Math.sin(angle) * speed,
        ],
        white: 0.2,
        heat: 1,
        grow: 0.2,
        gravity: 60,
      });
    }
  }

  private shipDown(event: Extract<RunEvent, { type: 'hit' }>, run: Run, heard: boolean): void {
    const at = run.canyon.position(event.s, event.u, event.y);
    this.explode(at, 46, 1.6);
    const push = this.forward(run, event.s, forwardSpeed(run) * 0.72);
    push.y += 18;
    const heading = run.canyon.heading(event.s);
    this.stage.shards.break({ at, size: [17, 4, 15], heading, push, made: 'metal' });
    this.rig.bump(1.3);
    this.flash = 0.32;
    this.slowFor = 0.75;
    this.slowTo = 0.3;
    if (!heard) return;
    this.sound.explosion(1);
    this.sound.climb(Math.min(event.lights, LIGHTS));
  }

  private banditDown(event: Extract<RunEvent, { type: 'hit' }>, run: Run, heard: boolean): void {
    const at = run.canyon.position(event.s, event.u, event.y);
    this.explode(at, 34, 1.4);
    const push = this.forward(run, event.s, forwardSpeed(run) * 0.75);
    push.y += 8;
    const heading = run.canyon.heading(event.s);
    this.stage.shards.break({ at, size: [12, 2.4, 11], heading, push, made: 'metal' });
    this.rig.bump(1.1);
    this.flash = 0.24;
    // short: the others are still firing
    this.slowFor = event.lights === LIGHTS ? 0.9 : 0.3;
    this.slowTo = 0.35;
    if (!heard) return;
    this.sound.explosion(0.9);
    this.sound.climb(event.lights);
  }

  private volleyLeaves(
    event: Extract<RunEvent, { type: 'volley' }>,
    run: Run,
    heard: boolean,
  ): void {
    const at = run.canyon.position(run.s + event.ahead, event.u, event.y);
    this.stage.fireballs.add(at, 9, 0.5);
    if (heard) this.sound.volley(event.count);
  }

  private shotLands(event: Extract<RunEvent, { type: 'spark' }>, run: Run, heard: boolean): void {
    const { x, z } = this.forward(run, event.s, forwardSpeed(run));
    for (let i = 0; i < 3; i++)
      this.stage.mist.add({
        at: run.canyon.position(event.s - 3, event.u, event.y),
        size: 0.9 + Math.random(),
        opacity: 0.95,
        life: 0.28,
        velocity: [x + around(70), around(70), z + around(70)],
        white: 0.3,
        heat: 1,
        grow: 0.6,
      });
    if (heard) this.sound.spark();
  }

  private rocketBursts(
    event: Extract<RunEvent, { type: 'burst' }>,
    run: Run,
    heard: boolean,
  ): void {
    const at = run.canyon.position(event.s, event.u, event.y);
    this.stage.fireballs.add(at, 11, 0.9);
    shared.burst.value.set(...at, 0.5);
    if (heard) this.sound.explosion(0.3);
  }

  /** An engine goes. The sixth takes the whole ship with it. */
  private engineDown(event: Extract<RunEvent, { type: 'hit' }>, run: Run, heard: boolean): void {
    const last = event.lights === LIGHTS;
    const { canyon } = run;
    const at = canyon.position(event.s, event.u, event.y);
    this.explode(at, last ? 80 : 40, last ? 2.6 : 1.7);
    const heading = canyon.heading(event.s);
    // the pieces go out to the side that the engine was on, and not into the player's view
    const aside = (event.u < (run.ship?.u ?? 0) ? -1 : 1) * 70;
    const push = this.forward(run, event.s, forwardSpeed(run) * (last ? 0.8 : 1));
    push.x += Math.cos(heading) * aside;
    push.z += Math.sin(heading) * aside;
    push.y += 14;
    this.stage.shards.break({ at, size: [9, 8, 8], heading, push, made: 'metal' });
    if (last)
      for (const [ahead, u, y] of [
        [18, -52, 2],
        [22, 50, -4],
        [58, -24, 12],
        [74, 26, 8],
      ] as const) {
        const piece = canyon.position(event.s + ahead, event.u + u, event.y - 8 + y);
        this.stage.fireballs.add(piece, 42 + Math.random() * 18, 1.1 + Math.random() * 0.8);
        this.stage.shards.break({ at: piece, size: [30, 9, 24], heading, push, made: 'metal' });
      }
    this.rig.bump(last ? 2 : 1.3);
    this.flash = last ? 0.7 : 0.32;
    this.slowFor = last ? 1.3 : 0.75;
    this.slowTo = 0.3;
    if (!heard) return;
    this.sound.explosion(1);
    this.sound.clang(1);
    this.sound.climb(event.lights);
  }

  /** The gate blows away from the river on both sides, so the way through is clear. */
  private gateOpens(event: Extract<RunEvent, { type: 'open' }>, run: Run, heard: boolean): void {
    const { canyon } = run;
    const { s, u, y, byJet } = event;
    this.explode(canyon.position(s, u, y), 44, 1.9);
    const heading = canyon.heading(s);
    for (const [side, middle, high] of [
      [-1, -100, 72],
      [1, 100, 72],
      [-1, -34, 104],
      [1, 34, 104],
      [0, 0, 40],
    ] as const) {
      const push = this.forward(run, s, forwardSpeed(run) * (byJet ? 0.5 : 1.15));
      push.x += Math.cos(heading) * side * 95;
      push.z += Math.sin(heading) * side * 95;
      push.y += 26;
      const at = canyon.position(s, middle, high);
      this.stage.shards.break({ at, size: [36, 42, 5], heading, push, made: 'plate' });
    }
    for (let i = 0; i < 5; i++)
      this.stage.fireballs.add(
        canyon.position(s, u + around(76), y + around(46)),
        10 + Math.random() * 24,
        0.8 + Math.random(),
      );
    for (let i = 0; i < 10; i++)
      this.stage.mist.add({
        at: canyon.position(s, around(170), 20 + Math.random() * 90),
        size: 16 + Math.random() * 14,
        opacity: 0.5,
        life: 1.2 + Math.random(),
        velocity: [around(40), 6, around(40)],
        white: 0.18,
        heat: 0.3,
        grow: 2,
      });
    this.rig.bump(1.5);
    this.flash = Math.max(this.flash, 0.36);
    if (!byJet) {
      this.slowFor = 0.55;
      this.slowTo = 0.4;
    }
    if (!heard) return;
    this.sound.explosion(1);
    this.sound.clang(1);
  }

  private missileBlast(
    event: Extract<RunEvent, { type: 'blast' }>,
    run: Run,
    heard: boolean,
  ): void {
    const at = run.canyon.position(event.s, event.u, event.y);
    this.explode(at, event.into && event.into !== 'water' ? 26 : 18, 0.9);
    const distance = this.distance(at);
    this.rig.bump(0.7 * clamp(1 - distance / 500, 0, 1));
    if (heard) this.sound.explosion(clamp(1 - distance / 700, 0.15, 0.8));
  }

  private rockFalls(rock: Obstacle, run: Run, heard: boolean): void {
    const { canyon } = run;
    this.stage.removeObstacle(rock.id);
    const pillar = rock.kind === 'pillar';
    if (taskOf(run) === 'flagship') return this.rockThrown(rock, run, heard);
    const push = new THREE.Vector3(0, -6, 0);
    this.stage.shards.break({
      at: pillar
        ? canyon.position(rock.s, rock.u, rock.height / 2)
        : canyon.position(rock.s, 0, archHeight(rock, 0)),
      size: pillar
        ? [rock.radius * 1.02, rock.height / 2, rock.radius * 1.02]
        : [92, rock.thickness * 1.15, rock.depth],
      heading: canyon.heading(rock.s),
      push,
    });
    for (let i = 0; i < 16; i++)
      this.stage.mist.add({
        at: pillar
          ? canyon.position(
              rock.s + around(rock.radius * 2),
              rock.u + around(rock.radius * 2),
              Math.random() * rock.height,
            )
          : canyon.position(rock.s, around(160), archHeight(rock, 0) + around(20)),
        size: 9 + Math.random() * 9,
        opacity: 0.6,
        life: 1.5 + Math.random(),
        velocity: [around(26), -8 - Math.random() * 20, around(26)],
        white: 0.55,
        grow: 2,
      });
    if (heard) this.sound.rockfall();
  }

  /** What the flagship breaks goes out to both sides, so that it never hides the engines. */
  private rockThrown(rock: Obstacle, run: Run, heard: boolean): void {
    const { canyon } = run;
    const heading = canyon.heading(rock.s);
    for (const side of [-1, 1]) {
      const push = this.forward(run, rock.s, forwardSpeed(run));
      push.x += Math.cos(heading) * side * 230;
      push.z += Math.sin(heading) * side * 230;
      push.y += 20;
      const pillar = rock.kind === 'pillar';
      const at = pillar
        ? canyon.position(rock.s, rock.u + side * 9, 78)
        : canyon.position(rock.s, side * 48, archHeight(rock, side * 48));
      this.stage.shards.break({ at, size: pillar ? [5, 20, 6] : [18, 9, 8], heading, push });
      for (let i = 0; i < 5; i++)
        this.stage.mist.add({
          at: canyon.position(rock.s, side * (30 + Math.random() * 60), 20 + Math.random() * 90),
          size: 10 + Math.random() * 9,
          opacity: 0.45,
          life: 1.1 + Math.random() * 0.6,
          velocity: [push.x * 0.7, 8, push.z * 0.7],
          white: 0.5,
          grow: 2,
        });
    }
    if (heard) this.sound.rockfall();
  }

  private jetCrash(event: Extract<RunEvent, { type: 'crash' }>, run: Run, heard: boolean): void {
    const at = run.canyon.position(event.s, event.u, Math.max(3, event.y));
    this.explode(at, 24, 1.8);
    const push = this.forward(run, event.s, forwardSpeed(run) * 0.3);
    push.y += 22;
    const heading = run.canyon.heading(event.s);
    this.stage.shards.break({ at, size: [6.5, 1.3, 8], heading, push, made: 'metal' });
    this.rig.bump(1.8);
    this.flash = 0.55;
    this.slowFor = 0.6;
    this.slowTo = 0.35;
    if (event.cause === 'water')
      for (let i = 0; i < 46; i++)
        this.stage.mist.add({
          at: [at[0] + around(14), 0.6, at[2] + around(14)],
          size: 4.5 * (0.5 + Math.random() * 0.7),
          opacity: 0.38,
          life: 0.7 + Math.random() * 0.8,
          velocity: [around(30), 62 * (0.45 + Math.random() * 0.8), around(30)],
          grow: 2.1,
          swirl: 1,
          gravity: 46,
        });
    if (heard) this.sound.explosion(1);
  }

  /** Shells keep bursting on the walls: the storm never goes quiet. */
  shellWalls(run: Run, dt: number, title: boolean): void {
    this.untilFlak -= dt;
    if (this.untilFlak > 0) return;
    this.untilFlak =
      (title ? 0.55 : 0.75) + Math.random() * (title ? 0.7 : 1.5 - 0.09 * run.lights);
    const side = Math.random() < 0.5 ? -1 : 1;
    const s = title ? run.s - 60 - Math.random() * 200 : run.s + 230 + Math.random() * 260;
    const y = 35 + Math.random() * 95;
    const u = side * (wallDistance(side, s, y, run.canyon.shape) - 3);
    const at = run.canyon.position(s, u, y);
    const { fireballs, mist, shards } = this.stage;
    fireballs.add(at, 15 + Math.random() * 13, 1.5);
    fireballs.add([at[0] + 6, at[1] + 9, at[2]], 11 + Math.random() * 8, 1.9);
    shared.burst.value.set(...at, 1.1);
    this.rig.bump(0.34);

    const heading = run.canyon.heading(s);
    const inwards = (speed: number): [number, number] => [
      -side * Math.cos(heading) * speed,
      -side * Math.sin(heading) * speed,
    ];
    const [x, z] = inwards(24);
    // the flagship throws enough about already
    if (title || taskOf(run) !== 'flagship')
      shards.break({
        at,
        size: [7 + Math.random() * 5, 9 + Math.random() * 8, 7 + Math.random() * 4],
        heading,
        push: new THREE.Vector3(x, 6, z),
      });
    for (let i = 0; i < 6; i++) {
      const [vx] = inwards(6 + Math.random() * 16);
      const [, vz] = inwards(6 + Math.random() * 16);
      mist.add({
        at,
        size: 7 + Math.random() * 7,
        opacity: 0.55,
        life: 2.6 + Math.random() * 1.6,
        velocity: [vx, 6 + Math.random() * 13, vz],
        white: 0.12 + Math.random() * 0.2,
        heat: 0.5,
        grow: 2.2,
        swirl: 0.4,
      });
    }
    if (!title) this.sound.explosion(0.22 + Math.random() * 0.16);
  }

  /** Spray under a low jet, and smoke behind everything that flies at it. */
  trails(run: Run, dt: number): void {
    this.sinceTrail += dt;
    if (this.sinceTrail <= TRAIL_EVERY) return;
    this.sinceTrail = 0;
    if (run.state === 'flying' && run.y < 44 && !run.canyon.open) this.spray(run);
    this.rocketTrails(run);
    const { mist } = this.stage;
    const { missile, ship } = run;
    if (missile) {
      const s = run.s + missile.ahead;
      const { x, z } = this.forward(run, s, 90);
      mist.add({
        at: run.canyon.position(s - 6, missile.u, missile.y),
        size: 1.1,
        opacity: 0.62,
        life: 1.1,
        velocity: [x, 3, z],
        white: 0.72,
        heat: 1,
        grow: 3.2,
      });
    }
    if (ship && taskOf(run) === 'flagship') this.burningEngines(run);
    else if (ship) {
      const s = run.s + ship.ahead;
      const { x, z } = this.forward(run, s, 120);
      mist.add({
        at: run.canyon.position(s - 17, ship.u + (Math.random() < 0.5 ? -10 : 10), ship.y),
        size: 2.2,
        opacity: 0.34,
        life: 0.8,
        velocity: [x, 2, z],
        white: 0.06,
        heat: 0.35,
        grow: 2.4,
      });
    }
  }

  /** Each rocket leaves smoke on every second turn, so a full net costs no more than one missile. */
  private rocketTrails(run: Run): void {
    this.evenTurn = !this.evenTurn;
    for (const { id, age, ahead, u, y } of run.rockets) {
      if (age <= 0 || ahead < -20 || (id % 2 === 0) !== this.evenTurn) continue;
      const s = run.s + ahead;
      const { x, z } = this.forward(run, s, 40);
      this.stage.mist.add({
        at: run.canyon.position(s + 7, u, y),
        size: 1.3,
        opacity: 0.5,
        life: 0.62,
        velocity: [x, 2, z],
        white: 0.66,
        heat: 0.9,
        grow: 2.6,
      });
    }
    for (const bandit of run.bandits) {
      // a jet that is nearly done for smokes
      if (bandit.armour > SMOKES_AT) continue;
      const s = run.s + bandit.ahead;
      const { x, z } = this.forward(run, s, 110);
      this.stage.mist.add({
        at: run.canyon.position(s - 9, bandit.u, bandit.y),
        size: 2.4,
        opacity: 0.5,
        life: 0.8,
        velocity: [x, 5, z],
        white: 0.05,
        heat: 0.6,
        grow: 2.4,
      });
    }
  }

  /** Broken engines pour out fire and black smoke for the rest of the fight. */
  private burningEngines(run: Run): void {
    const { ship } = run;
    if (!ship) return;
    const s = run.s + ship.ahead;
    const { x, z } = this.forward(run, s, 60);
    for (const { u, y } of ENGINES.slice(0, run.lights - run.legStart))
      this.stage.mist.add({
        at: run.canyon.position(s - 2, ship.u + u + around(6), ship.y + y + around(6)),
        size: 5 + Math.random() * 3,
        opacity: 0.7,
        life: 1.1,
        velocity: [x + around(12), 16, z + around(12)],
        white: 0.05,
        heat: 0.8,
        grow: 2.6,
        swirl: 0.6,
      });
  }

  private spray(run: Run): void {
    const heading = run.canyon.heading(run.s);
    const c = Math.cos(heading);
    const n = Math.sin(heading);
    const { x, z } = this.forward(run, run.s, 60);
    const low = 1 - (run.y - 3) / 41;
    for (const side of [-1, 1]) {
      if (Math.random() >= low + 0.25) continue;
      const [px, , pz] = run.canyon.position(run.s - 7, run.u + side * (4 + Math.random() * 5), 0);
      this.stage.mist.add({
        at: [px, 0.5, pz],
        size: 1.5 + low * 2.6 + Math.random() * 2,
        opacity: 0.12 + 0.2 * low,
        life: 0.8 + Math.random() * 0.7,
        velocity: [c * side * 26 + x, 18 + low * 34, n * side * 26 + z],
        grow: 2.4,
        swirl: 1,
        gravity: 44,
      });
    }
  }

  settle(dt: number, scaledDt: number): void {
    this.flash = Math.max(0, this.flash - dt * 2.6);
    shared.burst.value.w *= Math.exp(-scaledDt * 4.2);
  }
}
