/** A sea of cloud under the jets. Cloud that has gone by is used again, so it never runs out. */
import type { Run } from '../core/run';
import type { Stage } from './stage';

const REACH = 2600;

export class CloudSea {
  /** `top` is how high the cloud reaches just under the jets. */
  constructor(
    private readonly stage: Stage,
    private readonly puffs: number,
    private readonly top: number,
  ) {}

  fill(run: Run): void {
    for (let i = 0; i < this.puffs; i++)
      this.add(run, run.s - 190 + Math.pow(Math.random(), 0.75) * REACH);
  }

  /** Moves what is behind the jets to far ahead of them. */
  roll(run: Run): void {
    const passed = this.stage.mist.dropBehind(run.s - 200);
    for (let i = 0; i < passed; i++) this.add(run, run.s + REACH - 500 + Math.random() * 400);
  }

  private add(run: Run, s: number): void {
    const ahead = Math.max(0, s - run.s);
    const tower = ahead > 500 && Math.random() < 0.1 ? 70 : 0;
    this.stage.mist.add({
      at: run.canyon.position(
        s,
        (Math.random() - 0.5) * (420 + ahead * 1.7),
        this.top - ahead * 0.035 - Math.random() * 22 + tower,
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
}
