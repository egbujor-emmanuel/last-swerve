/**
 * The ending. The jet climbs out of the canyon into Cloud 9, and eight jets come up beside it,
 * one for each moment in Cloud9's history. The player flies at the front, as the ninth.
 */
import { MOMENTS } from '../core/moments';
import { clamp, smoothstep } from '../core/math';
import type { Run } from '../core/run';
import { openSky } from '../core/canyon';
import { setAboveClouds } from '../render/world';
import type { Placement, Stage } from './stage';

const WHITE_OUT = 3;
const FIRST_JET = 1.3;
const BETWEEN_JETS = 1.05;
const JOINING = 1.7;
const CRUISE = 90;
const PUFFS = 400;

/** When all eight are in place, counted from the moment the clouds open. */
export const ALL_JOINED = FIRST_JET + BETWEEN_JETS * (MOMENTS.length - 1) + JOINING;

export interface Wing {
  readonly u: number;
  readonly behind: number;
  readonly y: number;
}

/** 1 on a wide screen, down to 0.4 on a phone held upright, where the wedge is narrow and deep. */
export const wedgeWidth = (aspect: number): number => clamp(aspect / 1.5, 0.4, 1);

/** A wedge with the player at its point, filled from the front, one side then the other. */
export const wingPosition = (index: number, width: number): Wing => {
  const row = Math.floor(index / 2) + 1;
  const side = index % 2 === 0 ? -1 : 1;
  return { u: side * row * 15.5 * width, behind: row * (11.5 + (1 - width) * 9), y: -row * 0.6 };
};

export class Cloud9 {
  /** Seconds since the ninth ship. */
  seconds = 0;
  private joined = 0;

  constructor(
    private readonly stage: Stage,
    private readonly onJoin: (index: number) => void,
  ) {}

  get above(): boolean {
    return this.seconds > WHITE_OUT;
  }

  /** Seconds since the clouds opened. */
  get aboveFor(): number {
    return Math.max(0, this.seconds - WHITE_OUT);
  }

  get complete(): boolean {
    return this.aboveFor >= ALL_JOINED;
  }

  /** Seconds since this jet appeared; negative before it does. */
  arrival(index: number): number {
    return this.aboveFor - FIRST_JET - index * BETWEEN_JETS;
  }

  /** How white the screen is: into the cloud, then out of the top of it. */
  get white(): number {
    return this.above
      ? clamp(1 - (this.seconds - 3.1) / 1.4, 0, 1)
      : clamp((this.seconds - 1.7) / 1.1, 0, 1);
  }

  /** The latest moment to be shown in full, or null between them. */
  get arriving(): number | null {
    const index = Math.floor((this.aboveFor - FIRST_JET) / BETWEEN_JETS);
    return this.above && index >= 0 && !this.complete ? Math.min(index, MOMENTS.length - 1) : null;
  }

  update(run: Run, dt: number, speed: number): void {
    const wasAbove = this.above;
    this.seconds += dt;
    if (!this.above) {
      run.s += speed * 0.8 * dt;
      run.y += clamp(this.seconds * 70, 0, 190) * dt;
      return;
    }
    if (!wasAbove) this.open(run);
    run.s += CRUISE * dt;
    this.rollClouds(run);
    this.flyWing(run);
  }

  private open(run: Run): void {
    this.stage.clear();
    setAboveClouds(true);
    run.canyon = openSky(run.canyon);
    run.s = 0;
    run.u = 0;
    for (let i = 0; i < PUFFS; i++)
      this.addCloud(run, run.s - 190 + Math.pow(Math.random(), 0.75) * 2600);
  }

  private addCloud(run: Run, s: number): void {
    const ahead = Math.max(0, s - run.s);
    const tower = ahead > 500 && Math.random() < 0.1 ? 70 : 0;
    this.stage.mist.add({
      at: run.canyon.position(
        s,
        (Math.random() - 0.5) * (420 + ahead * 1.7),
        run.y - 78 - ahead * 0.035 - Math.random() * 22 + tower,
      ),
      size: 32 + Math.random() * 30 + ahead * 0.045,
      opacity: 0.62,
      life: 400,
      age: 40,
      white: 0.62,
      grow: 0,
      s,
    });
  }

  /** Cloud that has gone by is used again far ahead, so this can stay on screen all day. */
  private rollClouds(run: Run): void {
    const passed = this.stage.mist.dropBehind(run.s - 200);
    for (let i = 0; i < passed; i++) this.addCloud(run, run.s + 2100 + Math.random() * 400);
  }

  /** Puts each jet where it should be now. Also used to pose them for a picture of another shape. */
  flyWing(run: Run): void {
    this.stage.wingmen.forEach((craft, i) => {
      const since = this.arrival(i);
      craft.model.visible = since > 0;
      if (since <= 0) return;
      if (this.joined === i) {
        this.joined++;
        this.onJoin(i);
      }
      this.stage.place(craft, run, this.joining(run, i, since));
    });
  }

  /** Each one comes from behind the camera, passes close by, and settles into its place. */
  private joining(run: Run, index: number, since: number): Placement {
    const wing = wingPosition(index, wedgeWidth(this.stage.camera.aspect));
    const t = smoothstep(0, JOINING, since);
    const away = 1 - t;
    const side = Math.sign(wing.u);
    const bob = Math.sin(this.seconds * 0.8 + index * 1.7);
    return {
      s: run.s - wing.behind - away * 190,
      u: run.u + wing.u + side * away * 26 + bob * 0.5,
      y: run.y + wing.y + away * 26 + bob * 0.7,
      roll: -side * Math.sin(t * Math.PI) * 0.5 + bob * 0.03,
      pitch: -away * 0.12,
    };
  }

  /** Puts all nine in place at once, for people who skip and for the picture they keep. */
  finish(): void {
    this.seconds = Math.max(this.seconds, WHITE_OUT + ALL_JOINED + 0.01);
  }
}
