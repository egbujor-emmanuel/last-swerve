/** Turns what happens in the rules into fire, rock, spray, shake and sound. */
import * as THREE from 'three';
import { archHeight, wallDistance, type Obstacle, type Point } from '../core/canyon';
import { clamp } from '../core/math';
import { SHIPS, forwardSpeed, type Run, type RunEvent } from '../core/run';
import { shared } from '../render/world';
import type { CameraRig } from './camera';
import type { Sound } from './sound';
import type { Stage } from './stage';

const around = (size: number) => (Math.random() - 0.5) * size;
const TRAIL_EVERY = 0.022;

export class Effects {
  flash = 0;
  /** Seconds of slow motion left, and how slow. */
  private slowFor = 0;
  private slowTo = 1;
  private untilFlak = 1.5;
  private sinceTrail = 0;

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
        return this.shipDown(event, run, heard);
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
    this.stage.shards.break({ at, size: [17, 4, 15], heading, push, metal: true });
    this.rig.bump(1.3);
    this.flash = 0.32;
    this.slowFor = 0.75;
    this.slowTo = 0.3;
    if (!heard) return;
    this.sound.explosion(1);
    this.sound.climb(Math.min(event.ships, SHIPS));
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
    this.stage.shards.break({
      at: pillar
        ? canyon.position(rock.s, rock.u, rock.height / 2)
        : canyon.position(rock.s, 0, archHeight(rock, 0)),
      size: pillar
        ? [rock.radius * 1.02, rock.height / 2, rock.radius * 1.02]
        : [92, rock.thickness * 1.15, rock.depth],
      heading: canyon.heading(rock.s),
      push: new THREE.Vector3(0, -6, 0),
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

  private jetCrash(event: Extract<RunEvent, { type: 'crash' }>, run: Run, heard: boolean): void {
    const at = run.canyon.position(event.s, event.u, Math.max(3, event.y));
    this.explode(at, 24, 1.8);
    const push = this.forward(run, event.s, forwardSpeed(run) * 0.3);
    push.y += 22;
    const heading = run.canyon.heading(event.s);
    this.stage.shards.break({ at, size: [6.5, 1.3, 8], heading, push, metal: true });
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
    this.untilFlak = (title ? 0.55 : 0.75) + Math.random() * (title ? 0.7 : 1.5 - 0.09 * run.ships);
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

  /** Spray under a low jet, and smoke behind the missile and the ship. */
  trails(run: Run, dt: number): void {
    this.sinceTrail += dt;
    if (this.sinceTrail <= TRAIL_EVERY) return;
    this.sinceTrail = 0;
    if (run.state === 'flying' && run.y < 44) this.spray(run);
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
    if (ship) {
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
