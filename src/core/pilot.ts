/**
 * A stand-in player. It flies the attract screen, and it plays thousands of runs in the tests
 * with a chosen reaction time and an unsteady hand, to prove that every canyon can be won.
 */
import { archHeight } from './canyon';
import { clamp, type Random } from './math';
import { forwardSpeed, obstaclesNear, type Run } from './state';
import { aimPoint } from './targets';

/** How far from the middle of a mine it likes to pass. */
const MINE_ROOM = 15;

export interface PilotSkill {
  /** Seconds between seeing something and acting on it. */
  readonly delay: number;
  /** How far the hand wanders from where it meant to point. */
  readonly shake: number;
}

export class Pilot {
  private readonly queue: { at: number; u: number; y: number }[] = [];
  private escapeSide = 0;
  private wander = { until: -1, u: 0, y: 0 };

  constructor(
    private readonly skill: PilotSkill,
    private readonly random: Random = Math.random,
  ) {}

  aim(run: Run): [u: number, y: number] {
    const [u, y] = this.avoidRocks(run, this.choose(run));
    const { delay, shake } = this.skill;
    if (this.wander.until < 0 || run.seconds > this.wander.until) {
      this.wander = {
        until: run.seconds + 0.35,
        u: (this.random() * 2 - 1) * shake,
        y: (this.random() * 2 - 1) * shake,
      };
    }
    this.queue.push({
      at: run.seconds + delay,
      u: clamp(u, -56, 56) + this.wander.u,
      y: clamp(y, 20, 96) + this.wander.y,
    });
    while (this.queue.length > 1 && this.queue[1]!.at <= run.seconds) this.queue.shift();
    const now = this.queue[0]!;
    return now.at <= run.seconds ? [now.u, now.y] : [run.u, run.y];
  }

  /** Line up with the target; once the missile commits, get out of its way. */
  private choose(run: Run): [number, number] {
    const { missile } = run;
    if (missile?.locked && missile.ahead < 6) {
      if (!this.escapeSide) this.escapeSide = missile.u > 0 ? -1 : 1;
      return [missile.u + this.escapeSide * 34, missile.y + (missile.y > 60 ? -10 : 12)];
    }
    this.escapeSide = 0;
    const point = aimPoint(run);
    return point ? [point.u, point.y] : [0, 54];
  }

  private avoidRocks(run: Run, [wantU, wantY]: [number, number]): [number, number] {
    let u = wantU;
    let y = wantY;
    const look = forwardSpeed(run) * 0.95;
    for (const rock of obstaclesNear(run, run.s + look * 0.5, look * 0.62)) {
      if (run.fallen.has(rock.id) || rock.s < run.s - 12) continue;
      if (rock.kind === 'arch') {
        y = Math.min(y, archHeight(rock, run.u) - rock.thickness - 17);
        continue;
      }
      const clear = rock.radius * 1.15 + 15;
      if (Math.abs(u - rock.u) >= clear) continue;
      const right = rock.u + clear * 1.05;
      const left = rock.u - clear * 1.05;
      const cost = (to: number) => Math.abs(to - run.u) + Math.max(0, Math.abs(to) - 48) * 3;
      u = cost(right) < cost(left) ? right : left;
    }
    for (const mine of run.mines) {
      if (mine.s < run.s - 6 || mine.s > run.s + look) continue;
      if (Math.abs(u - mine.u) < MINE_ROOM && Math.abs(y - mine.y) < MINE_ROOM)
        y = mine.y + (y > mine.y || mine.y < 40 ? 1 : -1) * MINE_ROOM;
    }
    return [u, y];
  }
}
