/**
 * A stand-in player. It flies the attract screen, and it plays thousands of runs in the tests
 * with a chosen reaction time and an unsteady hand, to prove that every canyon can be won.
 */
import { archHeight } from './canyon';
import { clamp, type Random } from './math';
import { isInSights } from './pack';
import { ROCKET_HIT_RADIUS, ROCKET_SPEED, comingAtJet } from './rockets';
import { forwardSpeed, obstaclesNear, type Run } from './state';
import { aimPoint } from './targets';

/** How far from the middle of a mine it likes to pass. */
const MINE_ROOM = 15;
/** How far from a rocket's path it likes to be, and how far it looks for such a place. */
const ROCKET_ROOM = ROCKET_HIT_RADIUS + 4;
/** Seeing a net is quick. Choosing the way out of it takes this many seconds more. */
const THINKING = 0.16;
const SEARCH_RINGS = [0, 5, 10, 15, 20, 26, 32] as const;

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

  /** Is the one button down? Guns fire when something is in the sights; time stops in a tight spot. */
  press(run: Run): boolean {
    if (run.level.power === 'guns') return run.bandits.some((bandit) => isInSights(run, bandit));
    if (run.level.power !== 'stop' || run.stopped > 0) return false;
    const { delay } = this.skill;
    const net = this.understood(run);
    const soon = net.some(({ ahead }) => ahead / ROCKET_SPEED < 0.42 - delay * 0.3);
    return soon && !this.isSafe(net, run.u, run.y);
  }

  aim(run: Run): [u: number, y: number] {
    const [u, y] = this.avoidNets(run, this.avoidRocks(run, this.choose(run)));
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
    if (run.bandits.length) return this.chooseBandit(run);
    const point = aimPoint(run);
    return point ? [point.u, point.y] : [0, 54];
  }

  /** The enemy jet that is easiest to reach, and stays on it. */
  private chooseBandit(run: Run): [number, number] {
    const cost = (bandit: Run['bandits'][number]) =>
      Math.hypot(bandit.u - run.u, bandit.y - run.y) + bandit.armour * 2;
    const seen = run.bandits.filter(({ ahead }) => ahead > 40);
    const best = seen.sort((a, b) => cost(a) - cost(b))[0];
    return best ? [best.u, best.y] : [run.u, run.y];
  }

  /** The rockets it has seen lock, and has had time to think about. */
  private understood(run: Run): ReturnType<typeof comingAtJet> {
    return comingAtJet(run).filter(
      ({ ahead, from }) => (from!.ahead - ahead) / ROCKET_SPEED > THINKING,
    );
  }

  private isSafe(net: ReturnType<typeof comingAtJet>, u: number, y: number): boolean {
    return net.every(({ cross }) => Math.hypot(cross!.u - u, cross!.y - y) > ROCKET_ROOM);
  }

  /** The nearest gap in the net to where it would like to be. */
  private avoidNets(run: Run, [wantU, wantY]: [number, number]): [number, number] {
    const net = this.understood(run);
    if (!net.length || this.isSafe(net, wantU, wantY)) return [wantU, wantY];
    for (const ring of SEARCH_RINGS) {
      let best: [number, number] | null = null;
      let least = Infinity;
      for (let i = 0; i < 12; i++) {
        const u = run.u + Math.cos((i / 12) * Math.PI * 2) * ring;
        const y = run.y + Math.sin((i / 12) * Math.PI * 2) * ring;
        const cost = Math.hypot(u - wantU, y - wantY);
        if (y < 20 || y > 96 || cost >= least || !this.isSafe(net, u, y)) continue;
        least = cost;
        best = [u, y];
      }
      if (best) return best;
    }
    return [wantU, wantY];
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
