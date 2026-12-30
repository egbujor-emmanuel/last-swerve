/** Where the player looks from: behind the jet, in front of it on the title, or above the clouds. */
import * as THREE from 'three';
import { archHeight, pillarRadius } from '../core/canyon';
import { clamp, ease, smoothstep } from '../core/math';
import { wedgeWidth } from './cloud9';
import { forwardSpeed, obstaclesNear, type Run } from '../core/run';

const CHASE_DISTANCE = 27;
const TITLE_FOV = 60;
const CHASE_FOV = 64;
/** With guns the camera sits higher, so that the jet is not in front of what it shoots at. */
const RAISED = 4.6;

export class CameraRig {
  fov = CHASE_FOV;
  shake = 0;
  private u = 0;
  private y = 55;
  private raised = 0;
  private readonly look = new THREE.Vector3();
  private readonly want = new THREE.Vector3();
  private readonly wantLook = new THREE.Vector3();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly calm: () => boolean,
  ) {}

  reset(): void {
    this.u = 0;
    this.y = 55;
    this.shake = 0;
  }

  bump(amount: number): void {
    this.shake = Math.max(this.shake, amount);
  }

  // ---- the jet sits exactly under the pointer; these two are the same sum, both ways round

  private scale() {
    const half = Math.tan((this.fov * Math.PI) / 360) * CHASE_DISTANCE;
    return {
      u: (half * this.camera.aspect) / 0.417,
      y: half / 0.28,
      lift: (2.3 + this.raised) / 0.28,
    };
  }

  /** The place in the canyon that a point on the screen means. */
  aim(x: number, y: number): [u: number, y: number] {
    const scale = this.scale();
    return [clamp(x * scale.u, -125, 125), 55 + y * scale.y + scale.lift];
  }

  /** The point on the screen where the jet is when it is at this place. */
  unaim(u: number, y: number): [x: number, y: number] {
    const scale = this.scale();
    return [u / scale.u, (y - 55 - scale.lift) / scale.y];
  }

  // ---- shots

  title(run: Run, time: number, dt: number): void {
    const { canyon } = run;
    const sway = time * 0.21;
    this.camera.position.set(
      ...canyon.position(
        run.s + 25 + Math.sin(sway * 1.7) * 3,
        run.u - 2 + Math.sin(sway) * 8,
        Math.max(5, run.y + 3.4 + Math.sin(sway * 1.3) * 3),
      ),
    );
    // the words are on the left of a wide screen and at the foot of a tall one
    const wide = this.camera.aspect > 1.1;
    this.look.set(
      ...canyon.position(run.s - 10, run.u + (wide ? 16.5 : 0), run.y + (wide ? 1 : -9)),
    );
    this.bank(canyon.heading(run.s), Math.sin(sway * 0.9) * 0.12);
    this.zoom(TITLE_FOV, 4, dt);
    this.apply();
  }

  chase(run: Run, dt: number): void {
    const { canyon } = run;
    const crashed = run.state === 'crashed';
    const follow = ease(crashed ? 1 : 9, dt);
    this.u += (run.u * 0.5 - this.u) * follow;
    this.raised = canyon.open ? RAISED : 0;
    this.y += (55 + (run.y - 55) * 0.72 + 3 + this.raised - this.y) * follow;
    const s = run.s - CHASE_DISTANCE - (crashed ? run.crashedFor * 9 : 0);
    const [u, y] = this.keepOutOfRock(run, s, this.u, this.y);
    this.camera.position.set(...canyon.position(s, u, Math.max(3.5, y)));
    this.look.set(...canyon.position(s + 125, u * 0.9 + run.u * 0.08, y - 3.5));
    this.bank(canyon.heading(run.s), run.speedU * 0.0011 * 0.9);
    this.zoom(CHASE_FOV + (forwardSpeed(run) - 205) * 0.1, 4, dt);
    this.apply();
  }

  /** The camera flies too, and it must not end up inside a pillar. */
  private keepOutOfRock(run: Run, s: number, fromU: number, fromY: number): [number, number] {
    let u = fromU;
    let y = fromY;
    for (const rock of obstaclesNear(run, s, 40)) {
      if (run.fallen.has(rock.id)) continue;
      if (rock.kind === 'pillar') {
        const radius = pillarRadius(rock, y);
        const clear = radius + 5;
        if (radius > 0 && Math.hypot(s - rock.s, u - rock.u) < clear) {
          const aside = Math.sqrt(Math.max(0, clear * clear - (s - rock.s) ** 2));
          u = rock.u + (u > rock.u ? aside : -aside);
        }
      } else if (Math.abs(s - rock.s) < rock.depth + 4) {
        const middle = archHeight(rock, u);
        if (Math.abs(y - middle) < rock.thickness + 3)
          y = middle + (y > middle && run.y > middle ? 1 : -1) * (rock.thickness + 3);
      }
    }
    return [u, y];
  }

  /** The jet pulls up out of the canyon and into the cloud. */
  climb(run: Run, seconds: number, dt: number): void {
    const { canyon } = run;
    const k = clamp(seconds / 2.2, 0, 1);
    this.want.set(...canyon.position(run.s - 34 - k * 8, run.u * 0.75, run.y - 6 - k * 12));
    this.wantLook.set(...canyon.position(run.s + 30, run.u, run.y + 14 + k * 46));
    this.camera.position.lerp(this.want, ease(5, dt));
    this.look.lerp(this.wantLook, ease(5, dt));
    this.camera.up.set(0, 1, 0);
    this.zoom(70, 3, dt);
    this.apply();
  }

  /** Above the clouds: close to the first jets that join, then back until all nine fit. */
  cloud9(run: Run, seconds: number): void {
    const { canyon } = run;
    const wide = smoothstep(1.5, 10, seconds);
    const drift = Math.sin(seconds * 0.23);
    const width = wedgeWidth(this.camera.aspect);
    const tall = 1 - width;
    const back = (74 + wide * (60 + tall * 26)) * Math.max(1, (1.5 * width) / this.camera.aspect);
    this.camera.position.set(
      ...canyon.position(
        run.s - back,
        run.u + drift * 16,
        run.y + 10 + wide * 10 + tall * 62 + Math.sin(seconds * 0.17) * 3,
      ),
    );
    this.look.set(
      ...canyon.position(run.s + 60, run.u + drift * 4, run.y - 3 - wide * 15 - tall * 66),
    );
    this.camera.up.set(0, 1, 0);
    this.fov = 52;
    this.apply();
  }

  private bank(heading: number, amount: number): void {
    this.camera.up.set(Math.cos(heading) * amount, 1, Math.sin(heading) * amount).normalize();
  }

  private zoom(fov: number, rate: number, dt: number): void {
    this.fov += (fov - this.fov) * ease(rate, dt);
  }

  private apply(): void {
    const { camera } = this;
    const target = this.want.copy(this.look);
    if (this.shake > 0 && !this.calm()) {
      const size = this.shake * this.shake * 1.5;
      const jolt = () => (Math.random() - 0.5) * size;
      camera.position.x += jolt();
      camera.position.y += jolt();
      target.x += jolt() * 5;
      target.y += jolt() * 5;
    }
    camera.fov = this.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  settle(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 2.1);
  }
}
