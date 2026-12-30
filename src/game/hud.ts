/** Signs over the picture during play: few, large, and never in the way of the ship. */
import { MOMENTS } from '../core/moments';
import { LEVELS, levelAt, type Task } from '../core/levels';
import { JETS, LIGHTS, SHIP_HIT_RADIUS, taskOf, type Missile, type Run } from '../core/run';
import { aimPoint, type AimPoint } from '../core/targets';
import { clamp } from '../core/math';
import { wedgeWidth, wingPosition, type Cloud9 } from './cloud9';
import type { Stage } from './stage';

const WHITE = '#fff';
const BLUE = '#7fd6ff';
const LIT = '#19b5fe';
const GOLD = '#ffb02e';
const RED = '#ff3a20';
const FONT = '"B612", "Segoe UI", sans-serif';
/** Half the width of the marks around each kind of target. */
const MARK: Record<Task, number> = { ship: 24, gate: 20, flagship: 15 };
const CARD_SECONDS = 3.4;
/** From this far away the target is worth pointing at. */
const SEEN_FROM = 900;
const JET_SHAPE = [
  [0, -1],
  [0.16, -0.3],
  [1, 0.45],
  [1, 0.65],
  [0.2, 0.45],
  [0.45, 1],
  [-0.45, 1],
  [-0.2, 0.45],
  [-1, 0.65],
  [-1, 0.45],
  [-0.16, -0.3],
] as const;

export class Hud {
  private readonly ink: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private scale = 1;
  private message = { text: '', left: 0 };
  private moment = { index: -1, left: 0 };
  private card = { level: 0, note: '', left: 0 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ink = canvas.getContext('2d')!;
  }

  resize(width: number, height: number): void {
    const ratio = Math.min(devicePixelRatio, 1.5);
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.width = width;
    this.height = height;
    this.scale = Math.max(0.62, Math.min(1.5, Math.min(height / 768, width / 900)));
  }

  reset(): void {
    this.message.left = 0;
    this.moment.left = 0;
    this.card.left = 0;
  }

  /** What this level is called and what it asks for. */
  showLevel(level: number, note: string): void {
    this.card = { level, note, left: CARD_SECONDS };
    this.message.left = 0;
  }

  say(text: string, seconds: number): void {
    this.message = { text, left: text ? seconds : 0 };
  }

  /** A target is down: show the moment it stands for. After the eighth, the last line is theirs. */
  showMoment(index: number): void {
    this.moment = { index, left: index === MOMENTS.length - 1 ? 7 : 4.2 };
  }

  clear(): void {
    this.ink.clearRect(0, 0, this.width, this.height);
  }

  private text(
    words: string,
    x: number,
    y: number,
    size: number,
    colour = WHITE,
    align: CanvasTextAlign = 'center',
  ): void {
    const { ink } = this;
    ink.font = `700 ${size}px ${FONT}`;
    // long lines shrink to fit a phone
    const wide = ink.measureText(words).width;
    const room = this.width * 0.94;
    if (align === 'center' && wide > room) ink.font = `700 ${(size * room) / wide}px ${FONT}`;
    ink.textAlign = align;
    ink.textBaseline = 'middle';
    ink.lineWidth = size * 0.16;
    ink.lineJoin = 'round';
    ink.strokeStyle = '#05070bb0';
    ink.strokeText(words, x, y);
    ink.fillStyle = colour;
    ink.fillText(words, x, y);
  }

  private faded(left: number, rate: number, draw: () => void): void {
    this.ink.globalAlpha = clamp(left * rate, 0, 1);
    draw();
    this.ink.globalAlpha = 1;
  }

  drawFlight(run: Run, stage: Stage, dt: number): void {
    this.clear();
    this.drawTop(run);
    this.drawTarget(run, stage);
    const swerving = this.drawWarning(run, stage);
    this.drawWords(dt, swerving);
  }

  private drawTop(run: Run): void {
    const { ink, scale } = this;
    const y = 34 * scale;
    for (let i = 0; i < LIGHTS; i++) {
      const on = i < run.lights;
      ink.beginPath();
      // a gap after every level
      const place = (i - (LIGHTS - 1) / 2) * 30 + (levelAt(i) - 1) * 16;
      ink.arc(this.width / 2 + place * scale, y, 9 * scale, 0, Math.PI * 2);
      ink.fillStyle = on ? LIT : '#0a0c1066';
      ink.fill();
      ink.lineWidth = 2.5 * scale;
      ink.strokeStyle = on ? '#8fdcff' : '#ffffffb0';
      ink.stroke();
    }
    for (let i = 0; i < JETS; i++) {
      ink.beginPath();
      JET_SHAPE.forEach(([px, py], n) => {
        const x = (36 + i * 34 + px * 13) * scale;
        if (n) ink.lineTo(x, y + py * 13 * scale);
        else ink.moveTo(x, y + py * 13 * scale);
      });
      ink.closePath();
      ink.fillStyle = i < run.jets ? WHITE : '#ffffff3a';
      ink.fill();
    }
    this.text(run.seconds.toFixed(1), this.width - 28 * scale, y, 27 * scale, WHITE, 'right');
  }

  private drawTarget(run: Run, stage: Stage): void {
    const { missile } = run;
    const target = aimPoint(run);
    if (!target || target.ahead >= SEEN_FROM || target.ahead < 40) return;
    const { ink, scale } = this;
    const lined = Math.hypot(run.u - target.u, (run.y - target.y) * 1.25) < SHIP_HIT_RADIUS - 4;
    const s = run.s + target.ahead;
    const at = stage.toScreen(run, s, target.u, target.y);
    if (at.visible) {
      const edge = stage.toScreen(run, s, target.u + MARK[taskOf(run)], target.y);
      const half = Math.max(26 * scale, Math.abs(edge.x - at.x) * 1.15);
      const arm = half * 0.42;
      const tall = half * 0.62;
      ink.strokeStyle = lined ? GOLD : WHITE;
      ink.lineWidth = (lined ? 5 : 3) * scale;
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        ink.beginPath();
        ink.moveTo(at.x + a * half, at.y + b * tall - b * arm * 0.7);
        ink.lineTo(at.x + a * half, at.y + b * tall);
        ink.lineTo(at.x + a * half - a * arm, at.y + b * tall);
        ink.stroke();
      }
      if (missile && !missile.locked && lined && run.lights - run.levelStart < 2)
        this.text('In line', at.x, at.y + tall + 20 * scale, 20 * scale, GOLD);
    }
    if (missile && missile.ahead < target.ahead) this.drawMissilePath(run, missile, target, stage);
  }

  /** The red line is the way the missile will go. */
  private drawMissilePath(run: Run, missile: Missile, target: AimPoint, stage: Stage): void {
    const { ink, scale } = this;
    const u = missile.locked ? missile.u : run.u;
    const y = missile.locked ? missile.y : run.y;
    const start = Math.max(12, missile.ahead);
    const strength = missile.locked ? 0.95 : 0.32 + 0.3 * (1 + missile.ahead / 330);
    ink.strokeStyle = `rgba(255,58,32,${strength})`;
    let from: { x: number; y: number } | null = null;
    for (let i = 0; i < 16; i++) {
      const to = stage.toScreen(run, run.s + start + ((target.ahead - start) * i) / 15, u, y);
      if (from && to.visible) {
        ink.beginPath();
        ink.moveTo(from.x, from.y);
        ink.lineTo(to.x, to.y);
        ink.lineWidth = Math.max(1.5, (7 - i * 0.36) * scale);
        ink.stroke();
      }
      from = to;
    }
  }

  /** A ring closes on the jet as the missile comes. Returns true while SWERVE is up. */
  private drawWarning(run: Run, stage: Stage): boolean {
    const { missile } = run;
    if (!missile || missile.ahead >= 6 || run.state !== 'flying') return false;
    const { ink, scale } = this;
    const { x, y } = stage.toScreen(run, run.s, run.u, run.y);
    const radius = (missile.locked ? 64 : 92 + (-missile.ahead - 90) * 0.42) * scale;
    ink.strokeStyle = RED;
    ink.lineWidth = (missile.locked ? 7 : 4) * scale;
    for (const side of [0, Math.PI]) {
      ink.beginPath();
      ink.arc(x, y, Math.max(56 * scale, radius), side - 0.62, side + 0.62);
      ink.stroke();
    }
    if (missile.locked) this.text('SWERVE', this.width / 2, this.height * 0.17, 66 * scale);
    return missile.locked;
  }

  private drawWords(dt: number, swerving: boolean): void {
    const { scale, width, height } = this;
    this.message.left -= dt;
    this.moment.left -= dt;
    this.card.left -= dt;
    if (swerving) return;
    if (this.card.left > 0) this.drawCard();
    const { text, left } = this.message;
    if (left > 0 && this.card.left <= 0)
      this.faded(left, 3, () => this.text(text, width / 2, height * 0.27, 32 * scale));

    if (this.moment.left <= 0) return;
    const { index } = this.moment;
    const last = index === MOMENTS.length - 1;
    if (last && this.moment.left < 2.8) {
      this.faded(this.moment.left, 2, () =>
        this.text('The ninth is yours', width / 2, height * 0.14, 46 * scale, BLUE),
      );
      return;
    }
    this.faded(last ? 1 : this.moment.left, 2, () => this.drawMoment(index, height * 0.125));
  }

  private drawCard(): void {
    const { scale, width, height } = this;
    const { level, note, left } = this.card;
    const { name, goal } = LEVELS[level]!;
    this.faded(Math.min(left, CARD_SECONDS - left), 4, () => {
      this.text(`Level ${level + 1}`, width / 2, height * 0.245, 24 * scale, BLUE);
      this.text(name, width / 2, height * 0.245 + 46 * scale, 58 * scale);
      this.text(goal, width / 2, height * 0.245 + 96 * scale, 31 * scale, GOLD);
      if (note) this.text(note, width / 2, height * 0.245 + 136 * scale, 24 * scale);
    });
  }

  private drawMoment(index: number, y: number): void {
    const moment = MOMENTS[index];
    if (!moment) return;
    this.text(moment.when, this.width / 2, y, 50 * this.scale, BLUE);
    this.text(moment.text, this.width / 2, y + 42 * this.scale, 27 * this.scale);
  }

  /** Above the clouds: the moment that is arriving, a year by each jet, and the player's name. */
  drawCloud9(run: Run, stage: Stage, ending: Cloud9, name: string): void {
    this.clear();
    if (ending.white > 0.4) return;
    const { arriving } = ending;
    if (arriving !== null) this.drawMoment(arriving, this.height * 0.12);
    this.drawYears(run, stage, ending, name, this.scale);
  }

  drawYears(run: Run, stage: Stage, ending: Cloud9, name: string, scale: number): void {
    const width = wedgeWidth(stage.camera.aspect);
    MOMENTS.forEach((moment, i) => {
      if (ending.arrival(i) < 1.4) return;
      const wing = wingPosition(i, width);
      const at = stage.toScreen(run, run.s - wing.behind, run.u + wing.u, run.y + wing.y - 5);
      const year = moment.when.slice(-4);
      if (at.visible) this.text(year, at.x, at.y, 17 * scale, WHITE);
    });
    if (!name) return;
    const front = stage.toScreen(run, run.s, run.u, run.y + 8);
    this.text(name, front.x, front.y, 30 * scale, WHITE);
  }
}
