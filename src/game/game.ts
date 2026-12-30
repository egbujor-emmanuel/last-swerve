/** The loop: reads the player, moves the run on, and draws it. Screens are told what changed. */
import { clamp, ease } from '../core/math';
import { LEVELS, type Level, type Power, type Task } from '../core/levels';
import { Pilot } from '../core/pilot';
import { archHeight, pillarRadius } from '../core/canyon';
import {
  STEP,
  createRun,
  forwardSpeed,
  obstaclesNear,
  stepRun,
  takeEvents,
  taskOf,
  type EnemyShip,
  type Run,
  type RunEvent,
} from '../core/run';
import { comingAtJet } from '../core/rockets';
import { SkillMeter, type SkillReport } from '../core/skill';
import { engineIndex } from '../core/targets';
import { setPlace, shared } from '../render/world';
import { CameraRig } from './camera';
import { Cloud9 } from './cloud9';
import { Effects } from './effects';
import { Hud } from './hud';
import { CloudSea } from './clouds';
import type { Device, Input } from './input';
import { Quality } from './quality';
import type { Sound } from './sound';
import { FLYING_REACH, Stage, TITLE_REACH } from './stage';

/** title: the jet flies itself. flying: the player. ending: Cloud 9. ended: the run is over. */
export type Mode = 'title' | 'flying' | 'ending' | 'ended';

export interface GameEvents {
  onMode(mode: Mode): void;
  /** The run is over: it was lost, or all nine jets are at Cloud 9. */
  onFinish(result: RunResult): void;
  /** Something the big screen shows has changed. */
  onProgress(run: Run): void;
}

export interface RunResult {
  readonly won: boolean;
  readonly lights: number;
  readonly seconds: number;
  readonly skill: SkillReport;
}

const TITLE_SEED = 4;
const SKY_PUFFS = 330;
/** Low enough to fly over, high enough to feel fast. */
const SKY_TOP = -20;
/** The first swerves are shown in slow motion, so nobody needs a tutorial. */
const TAUGHT_SHIPS = 2;
const TAUGHT_SPEED = 0.42;
/** The same for the first nets of a level. */
const TAUGHT_NETS = 2;
/** While time stands still, smoke and fire almost do too. */
const STILL = 0.05;
/** What to do, the first time a target of this kind appears. */
const FIRST_WORDS: Record<Task, string> = {
  ship: 'Get in line behind the enemy ship',
  gate: 'Get in line with the lock',
  flagship: 'Get in line with the marked engine',
  pack: '',
};
/** What the one button does, for whatever the player holds. */
const BUTTON_WORDS: Record<Exclude<Power, 'none'>, Record<Device, string>> = {
  guns: {
    pointer: 'Hold the mouse button to shoot',
    touch: 'Your guns fire by themselves',
    keys: 'Hold Enter to shoot',
    pad: 'Hold any button to shoot',
  },
  stop: {
    pointer: 'Click to stop time',
    touch: 'Press the red dot to stop time',
    keys: 'Press Enter to stop time',
    pad: 'Press any button to stop time',
  },
};
const MISSED_WORDS: Partial<Record<Task, string>> = {
  gate: 'It missed the lock',
  flagship: 'Only the marked engine breaks',
};
const CRASH_WORDS: Partial<Record<string, string>> = {
  water: 'You hit the water',
  missile: 'The missile got you',
  gate: 'The gate was shut',
  mine: 'You hit a mine',
};

export class Game {
  mode: Mode = 'title';
  run: Run;
  name = '';
  readonly rig: CameraRig;
  readonly hud: Hud;
  readonly quality: Quality;
  /** Flies the run in place of the player, for tests and for filming. */
  autopilot: Pilot | null = null;
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly effects: Effects;
  /** 0, 1 or 2: the level being flown, or the one chosen on the start screen. */
  level = 0;
  private ending: Cloud9;
  private sea: CloudSea | null = null;
  private skill = new SkillMeter();
  private titlePilot = new Pilot({ delay: 0.05, shake: 0 });
  private titleSeed = TITLE_SEED;
  private time = 0;
  private last = 0;
  /** Milliseconds of play, which stop while the game stands still. */
  private clock = 0;
  private paused = false;
  private owed = 0;
  private slow = 1;
  private teaching = false;
  private teachingNet = false;
  private nets = 0;
  private grey = 0;
  private untilBeep = 0;
  private readonly passed = new Set<number>();

  constructor(
    readonly stage: Stage,
    hudCanvas: HTMLCanvasElement,
    private readonly input: Input,
    private readonly sound: Sound,
    private readonly events: GameEvents,
    storage: Storage,
  ) {
    this.rig = new CameraRig(stage.camera, () => this.calm.matches);
    this.effects = new Effects(stage, this.rig, sound);
    this.hud = new Hud(hudCanvas);
    this.quality = new Quality(storage, devicePixelRatio);
    this.ending = this.newEnding();
    this.run = createRun(TITLE_SEED);
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Prepares everything heavy behind the first frame, then starts the loop. */
  start(): void {
    this.run.s = 300;
    this.stage.stream(this.run, TITLE_REACH, 99);
    this.rig.title(this.run, 0, 0.016);
    this.stage.warmUp(this.run);
    this.showTitle();
    requestAnimationFrame((now) => this.frame(now));
  }

  showTitle(level = 0): void {
    this.level = level;
    this.titlePilot = new Pilot({ delay: 0.05, shake: 0 });
    this.load(this.titleSeed);
    this.stage.stream(this.run, TITLE_REACH, 99);
    this.setMode('title');
  }

  play(seed: number, level = 0): void {
    this.sound.wake();
    this.level = level;
    this.load(seed);
    this.stage.stream(this.run, FLYING_REACH, 99);
    this.input.centre();
    this.quality.rest(1.2);
    this.sayHow();
    this.setMode('flying');
    this.events.onProgress(this.run);
  }

  /** Level one needs only the pointer. The others open with what their button does. */
  private sayHow(): void {
    const { hud, input, level } = this;
    const { name, goal, power } = this.rules;
    if (power === 'none')
      hud.say(
        input.device === 'touch'
          ? 'The jet flies above your finger'
          : 'The jet goes where you point',
        3.2,
      );
    else
      hud.showCard({
        title: `Level ${level + 1}`,
        name,
        goal,
        note: BUTTON_WORDS[power][input.device],
      });
  }

  private get rules(): Level {
    return LEVELS[this.level] ?? LEVELS[0];
  }

  private load(seed: number): void {
    this.stage.clear();
    this.run = createRun(seed, this.rules);
    this.skill = new SkillMeter();
    this.ending = this.newEnding();
    this.effects.reset();
    this.rig.reset();
    this.hud.reset();
    this.passed.clear();
    this.name = '';
    this.slow = 1;
    this.owed = 0;
    this.grey = 0;
    this.teaching = this.teachingNet = false;
    this.nets = 0;
    setPlace(this.rules, 'flying');
    this.sea = this.run.canyon.open ? new CloudSea(this.stage, SKY_PUFFS, SKY_TOP) : null;
    this.sea?.fill(this.run);
  }

  private newEnding(): Cloud9 {
    return new Cloud9(this.stage, (index) => {
      if (this.mode !== 'ending') return;
      this.sound.whoosh(0.5);
      this.sound.climb(index + 1);
    });
  }

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.events.onMode(mode);
  }

  private resize(): void {
    this.quality.rest(0.7);
    this.stage.resize(innerWidth, innerHeight, this.quality.ratio);
    this.hud.resize(innerWidth, innerHeight);
  }

  /** Go straight to all nine jets. */
  skipEnding(): void {
    if (this.paused) return;
    if (this.mode === 'ending' && this.ending.above) this.ending.finish();
  }

  get isPaused(): boolean {
    return this.paused;
  }

  /** Paused, or behind the booth controls, the run stands still, silent, and nothing is lost. */
  pause(paused: boolean): void {
    if (paused === this.paused) return;
    this.paused = paused;
    // time to think is not a reaction, so a swerve that was waited for is never measured
    if (paused) this.skill.forget();
    // whatever was held down is not held any more
    this.input.letGo();
    this.sound.hold(paused);
  }

  // ---- one frame

  private frame(now: number): void {
    requestAnimationFrame((next) => this.frame(next));
    const elapsed = now - this.last;
    const dt = Math.min(0.05, elapsed / 1000 || 0.016);
    this.last = now;
    // a gamepad still moves around the booth controls, but the run does not move on
    this.input.update(dt);
    if (this.paused) return this.draw(0);
    this.time += dt;
    this.clock += elapsed;
    if (!document.hidden && this.quality.update(now, this.mode !== 'flying')) this.resize();

    const flown = dt * this.updateTimeScale(dt);
    this.advance(dt, flown, this.clock);
    // time that the player has stopped is stopped for smoke, fire and falling rock as well
    const scaled = this.run.stopped > 0 ? flown * STILL : flown;
    for (const event of takeEvents(this.run)) this.handle(event, this.clock);
    this.dressCanyon(scaled);
    this.placeAircraft();
    this.updateEffects(dt, scaled);
    this.pointCamera(dt);
    this.updateSound(dt);
    this.draw(dt);
  }

  private updateTimeScale(dt: number): number {
    const { missile } = this.run;
    if (this.teaching && !missile?.locked) this.teaching = false;
    if (this.teachingNet && !comingAtJet(this.run).length) this.teachingNet = false;
    const taught =
      this.mode === 'flying' &&
      this.run.stopped <= 0 &&
      ((this.teaching && missile && missile.ahead < 8) || this.teachingNet);
    const effect = this.effects.timeScale(dt);
    const wanted = effect < 1 ? effect : taught ? TAUGHT_SPEED : 1;
    this.slow += (wanted - this.slow) * ease(wanted < this.slow ? 24 : 5, dt);
    return this.slow;
  }

  private advance(dt: number, scaled: number, now: number): void {
    const { run } = this;
    if (run.state === 'won') {
      this.ending.update(run, dt, forwardSpeed(run));
      if (this.mode === 'ending' && this.ending.complete) this.finish(true);
      return;
    }
    const [u, y] = this.target();
    if (this.mode === 'flying') this.skill.point(now, u, y);
    this.owed += scaled;
    // after a long stall, drop the time that was missed: never make the player pay for it
    for (let steps = 0; this.owed > STEP; steps++) {
      if (steps >= 8) {
        this.owed = 0;
        break;
      }
      this.owed -= STEP;
      stepRun(run, u, y, STEP, this.pressing());
    }
    if (this.mode === 'title' && (run.state === 'over' || run.s > 9000)) {
      this.titleSeed++;
      this.load(this.titleSeed);
      this.stage.stream(this.run, TITLE_REACH, 99);
    }
  }

  /** Is the one button down? A finger on the glass steers, so for it the guns fire by themselves. */
  private pressing(): boolean {
    const { run, input } = this;
    if (this.mode !== 'flying') return false;
    if (this.autopilot) return this.autopilot.press(run);
    return input.pressing || (input.touching && run.level.power === 'guns');
  }

  private target(): [number, number] {
    const { run } = this;
    if (this.mode === 'title' || this.mode === 'ended') {
      if (run.level.power !== 'none') return this.showOff();
      const [u] = this.titlePilot.aim(run);
      run.missile = null;
      run.untilMissile = 9;
      run.shield = 9;
      return [u, 13 + Math.sin(this.time * 0.6) * 5];
    }
    if (this.autopilot) return this.autopilot.aim(run);
    return this.rig.aim(this.input.x, this.input.y);
  }

  /** Behind the start screen the enemies of the chosen level follow the jet, and never fire. */
  private showOff(): [number, number] {
    const { run } = this;
    run.untilShip = 9;
    run.shield = 9;
    if (run.canyon.open)
      return [Math.sin(this.time * 0.5) * 14, 46 + Math.sin(this.time * 0.7) * 5];
    // the flagship behind the jet has already broken every rock in its way
    for (const rock of obstaclesNear(run, run.s + 250, 120)) run.fallen.add(rock.id);
    return [Math.sin(this.time * 0.5) * 10, 14 + Math.sin(this.time * 0.6) * 5];
  }

  private handle(event: RunEvent, now: number): void {
    const { run, hud } = this;
    const playing = this.mode === 'flying';
    this.effects.show(event, run, playing);
    if (!playing) return;
    const task = taskOf(run);
    // every new kind of target teaches its own first swerve
    const learning = run.lights < TAUGHT_SHIPS || run.lights === run.legStart;
    switch (event.type) {
      case 'ship':
      case 'gate':
        hud.say(learning ? FIRST_WORDS[task] : '', 2.6);
        break;
      case 'armour':
        hud.say(MISSED_WORDS[task] ?? '', 1.4);
        break;
      case 'leg':
        this.startLeg(event.jet);
        break;
      case 'net':
        this.netComes();
        break;
      case 'whizz':
        this.skill.near(event.distance);
        break;
      case 'shot':
        this.skill.shot();
        break;
      case 'spark':
      case 'burst':
        this.skill.onTarget();
        break;
      case 'stop':
        this.skill.forget();
        break;
      case 'launch':
        this.untilBeep = 0;
        if (learning) hud.say('Missile behind you. Stay in line', 3);
        break;
      case 'lock':
        this.teaching = learning;
        this.skill.lock(now, ...this.target());
        break;
      case 'pass':
        this.skill.pass(event.distance);
        break;
      case 'hit':
        if (event.task === 'pack') this.skill.onTarget();
        hud.say('', 0);
        if (event.lights <= run.level.moments.length) hud.showMoment(event.lights - 1);
        this.events.onProgress(run);
        break;
      case 'crash':
        this.skill.forget();
        hud.say(run.jets ? (CRASH_WORDS[event.cause] ?? 'You hit the rock') : '', 1.35);
        this.events.onProgress(run);
        break;
      case 'respawn':
        hud.say(run.jets === 1 ? 'Last jet' : 'New jet', 1.4);
        break;
      case 'won':
        this.setMode('ending');
        break;
      case 'over':
        this.finish(false);
        break;
    }
  }

  private startLeg(jet: boolean): void {
    const { run, hud } = this;
    if (taskOf(run) === 'flagship')
      hud.showCard({
        title: 'Here it comes',
        name: 'Six engines',
        goal: 'Hit the one that is marked',
        note: jet ? 'You get one jet back' : '',
      });
    else hud.say(`${run.level.legs[run.leg]!.lights} more behind you`, 2.4);
    this.events.onProgress(run);
  }

  private netComes(): void {
    const { run, hud, input } = this;
    this.teachingNet = this.nets++ < TAUGHT_NETS;
    const { power } = run.level;
    if (power === 'stop' && run.stops > 0 && this.teachingNet)
      hud.say(BUTTON_WORDS.stop[input.device], 1.6);
    else if (this.teachingNet) hud.say('Fly between the circles', 1.6);
  }

  private finish(won: boolean): void {
    const { run } = this;
    this.hud.clear();
    this.setMode('ended');
    this.events.onFinish({
      won,
      lights: run.lights,
      seconds: run.lastHitAt,
      skill: this.skill.report(),
    });
  }

  private dressCanyon(scaled: number): void {
    const { run, stage } = this;
    const title = this.mode === 'title';
    if (run.state !== 'won') {
      if (this.sea) this.sea.roll(run);
      else if (run.state !== 'over') this.effects.shellWalls(run, scaled, title);
      stage.stream(run, title ? TITLE_REACH : FLYING_REACH);
    }
    if (this.mode === 'flying' && run.state === 'flying') this.hearRocksPass();
    const start = this.sea ? 0.72 : title ? 0.12 : 0;
    const clearing = this.ending.above
      ? 1
      : Math.max(start, title ? 0 : Math.pow(run.lights / 9, 1.5) * 0.9);
    shared.mood.value += (clearing - shared.mood.value) * ease(1.1, scaled || 0.016);
    const wet = run.state === 'flying' ? 1 : 0;
    shared.jet.value.set(run.s, run.u, run.y, wet);
    shared.time.value = this.time;
  }

  private hearRocksPass(): void {
    const { run } = this;
    for (const rock of obstaclesNear(run, run.s, 14)) {
      if (run.fallen.has(rock.id) || this.passed.has(rock.id)) continue;
      const gap =
        rock.kind === 'pillar'
          ? Math.hypot(run.s - rock.s, run.u - rock.u) - pillarRadius(rock, run.y)
          : Math.abs(run.s - rock.s) < 9
            ? Math.abs(run.y - archHeight(rock, run.u)) - rock.thickness
            : Infinity;
      if (gap >= 17) continue;
      this.passed.add(rock.id);
      this.sound.whoosh(0.65);
      this.rig.bump(0.5);
    }
  }

  private placeAircraft(): void {
    const { stage, run, ending } = this;
    const climbing = run.state === 'won';
    const alive = run.state === 'flying' || climbing;
    const blinking =
      this.mode === 'flying' && run.shield > 0 && run.seconds > 3 && (this.time * 9) % 1 < 0.35;
    stage.jet.model.visible = alive && !blinking;
    stage.place(stage.jet, run, {
      s: run.s,
      u: run.u,
      y: run.y,
      roll: climbing ? 0 : clamp(-run.speedU * 0.0092, -1.25, 1.25),
      pitch: climbing
        ? clamp(ending.seconds * 0.5, 0, 0.5) * (ending.above ? 0.1 : 1)
        : clamp(run.speedY * 0.0042, -0.5, 0.5),
      yaw: climbing ? 0 : clamp(run.speedU * 0.0021, -0.35, 0.35),
    });

    this.placeSwarm();
    const { missile } = run;
    const chasing = this.mode === 'title' && run.level.power === 'stop';
    // on the start screen the flagship is behind the jet
    const ship = chasing ? { ahead: -215, u: 0, y: 62, phase: this.time, index: 0 } : run.ship;
    const flagship = chasing || taskOf(run) === 'flagship';
    stage.ship.model.visible = ship !== null && !flagship;
    this.placeMachines(flagship ? ship : null);
    if (ship && !flagship)
      stage.place(stage.ship, run, {
        s: run.s + ship.ahead,
        u: ship.u,
        y: ship.y + Math.sin(this.time * 1.7) * 0.8,
        roll: Math.sin(ship.phase * 0.62 + ship.index) * -0.14,
      });
    stage.missile.model.visible = missile !== null;
    if (missile)
      stage.place(stage.missile, run, {
        s: run.s + missile.ahead,
        u: missile.u,
        y: missile.y,
        roll: this.time * 5,
      });
  }

  private placeSwarm(): void {
    const { stage, run } = this;
    const bandits =
      this.mode === 'title' && run.level.power === 'guns' ? this.chasers() : run.bandits;
    stage.bandits.forEach((craft, i) => {
      const bandit = bandits[i];
      craft.model.visible = bandit !== undefined;
      if (!bandit) return;
      const { ahead, u, y, phase } = bandit;
      stage.place(craft, run, {
        s: run.s + ahead,
        u,
        y,
        roll: -Math.cos(phase * 1.25) * 0.55,
        pitch: Math.sin(phase * 1.05) * 0.06,
      });
      if (this.mode === 'flying' && Math.abs(ahead) < 60) this.rig.bump(0.4);
    });
    stage.rockets.forEach((craft, i) => {
      const rocket = run.rockets[i];
      craft.model.visible = rocket !== undefined && rocket.age > 0;
      if (rocket)
        stage.place(craft, run, {
          s: run.s + rocket.ahead,
          u: rocket.u,
          y: rocket.y,
          // they come at the jet, so they fly nose first towards it
          yaw: Math.PI,
          roll: this.time * 4 + i,
        });
    });
    stage.placeShots(run);
  }

  /** The jets that follow the player behind the start screen. */
  private chasers(): Pick<Run['bandits'][number], 'ahead' | 'u' | 'y' | 'phase'>[] {
    const { run, time } = this;
    return [0, 1, 2, 3].map((i) => {
      const phase = time * 0.9 + i * 1.7;
      return {
        ahead: -58 - i * 26,
        u: run.u + (i % 2 ? 1 : -1) * (13 + i * 9) + Math.sin(phase * 1.25) * 5,
        y: run.y + 7 + (i % 3) * 7 + Math.cos(phase) * 3,
        phase,
      };
    });
  }

  private placeMachines(flagship: EnemyShip | null): void {
    const { stage, run } = this;
    const { gate } = run;
    for (const { model } of [stage.gate, stage.rail, stage.lock])
      model.visible = gate !== null && run.state !== 'won';
    if (gate) {
      stage.place(stage.gate, run, { s: gate.s, u: 0, y: 0 });
      stage.place(stage.rail, run, { s: gate.s - 9, u: gate.middle, y: gate.y });
      stage.place(stage.lock, run, { s: gate.s - 12, u: gate.u, y: gate.y });
    }

    stage.flagship.model.visible = flagship !== null;
    if (flagship) {
      const { ahead, u, y, phase } = flagship;
      stage.place(stage.flagship, run, {
        s: run.s + ahead,
        u,
        y,
        roll: Math.sin(phase * 0.5) * 0.05,
      });
      stage.flagship.engines.forEach(({ ember, glow, flame }, i) => {
        const open = engineIndex(run);
        ember.visible = i > open;
        glow.visible = flame.visible = i === open;
      });
      if (this.mode === 'flying' && Math.abs(ahead) < 130) this.rig.bump(0.75);
    }

    stage.mines.forEach((machine, i) => {
      const mine = run.mines[i];
      machine.model.visible = mine !== undefined;
      if (mine) stage.place(machine, run, { ...mine, roll: this.time * 0.8 + mine.id });
    });
  }

  private updateEffects(dt: number, scaled: number): void {
    const { stage, run } = this;
    if (!this.ending.above) this.effects.trails(run, scaled);
    stage.mist.update(scaled, stage.camera, this.time);
    stage.fireballs.update(scaled, stage.camera);
    stage.shards.update(scaled);
    this.effects.settle(dt, scaled);
    this.rig.settle(dt);
    const wanted =
      run.state === 'crashed' ? 0.55 : run.state === 'over' ? 0.35 : run.stopped > 0 ? 0.8 : 0;
    this.grey += (wanted - this.grey) * ease(run.stopped > 0 ? 16 : 6, dt);
  }

  private pointCamera(dt: number): void {
    const { rig, run, ending } = this;
    if (run.state === 'won') {
      if (ending.above) rig.cloud9(run, ending.aboveFor);
      else rig.climb(run, ending.seconds, dt);
    } else if (this.mode === 'title') rig.title(run, this.time, dt);
    else rig.chase(run, dt);
  }

  private updateSound(dt: number): void {
    const { run, sound } = this;
    const { missile } = run;
    const flying = this.mode === 'flying' && run.state === 'flying';
    sound.engine(forwardSpeed(run), run.speedU / 190, flying || this.mode === 'ending');
    if (!flying || !missile || missile.ahead >= 0 || run.stopped > 0) return;
    this.untilBeep -= dt;
    if (this.untilBeep > 0) return;
    sound.beep(missile.locked);
    this.untilBeep = missile.locked ? 0.06 : clamp((-missile.ahead / 330) * 0.42, 0.09, 0.42);
  }

  private get picture() {
    const { ending, effects } = this;
    const calm = this.calm.matches;
    const moving = this.run.state === 'flying' || this.run.state === 'won';
    const speed = this.mode === 'title' ? 0.5 : ending.above ? 0.25 : 0.75;
    return {
      speed: calm || !moving || this.run.stopped > 0 ? 0 : speed,
      rays: ending.above ? 0.35 : 1,
      flash: calm ? effects.flash * 0.3 : effects.flash,
      white: this.run.state === 'won' ? ending.white : 0,
      grey: this.grey,
    };
  }

  private draw(dt: number): void {
    const { stage, run, hud, ending } = this;
    const { canyon, s, u } = run;
    const shadows = canyon.open
      ? null
      : this.mode === 'title'
        ? ([canyon.position(s - 30, u * 0.4, 30), canyon.position(s - 420, 0, 40)] as const)
        : ([canyon.position(s + 42, u * 0.4, 30), canyon.position(s + 420, 0, 40)] as const);
    stage.render(this.picture, shadows);
    if (this.mode === 'flying') hud.drawFlight(run, stage, dt);
    else if (ending.above) hud.drawCloud9(run, stage, ending, this.name);
    else hud.clear();
  }

  /** The picture a winner keeps: nine jets above the clouds, without any signs. */
  photograph(width: number, height: number): HTMLCanvasElement {
    const { stage, ending, run } = this;
    const { camera } = stage;
    const { aspect } = camera;
    // a phone held upright flies a narrow formation, but the picture is always wide
    camera.aspect = width / height;
    if (ending.above) {
      ending.flyWing(run);
      this.rig.cloud9(run, ending.aboveFor);
    }
    const picture = stage.photograph(width, height, { ...this.picture, white: 0, speed: 0 });
    camera.aspect = aspect;
    return picture;
  }
}
