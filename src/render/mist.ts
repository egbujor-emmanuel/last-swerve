/** Spray, smoke, sparks and cloud. Spray rides on curl noise, so it swirls and never flies straight. */
import * as THREE from 'three';
import type { Point } from '../core/canyon';
import { noise } from '../core/math';
import { mistFragment, mistVertex } from './shaders';
import { PREMULTIPLIED, worldMaterial } from './world';

export interface Puff {
  readonly at: Point;
  readonly size: number;
  readonly opacity: number;
  readonly life: number;
  readonly velocity?: Point;
  /** 0 is black smoke, 1 is white spray. */
  readonly white?: number;
  /** 1 starts as a spark. */
  readonly heat?: number;
  readonly grow?: number;
  readonly swirl?: number;
  readonly gravity?: number;
  /** Start part of the way through its life. */
  readonly age?: number;
  /** Where it sits along the way, for cloud that is moved ahead once it is passed. */
  readonly s?: number;
}

interface LivePuff extends Required<Omit<Puff, 'at' | 'velocity'>> {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  readonly turn: number;
}

const swirl = new THREE.Vector3();
function curl(x: number, y: number, z: number, time: number): THREE.Vector3 {
  const e = 0.8;
  const p = (a: number, b: number, c: number) =>
    noise(a * 0.07 + time * 0.5, b * 0.07 + c * 0.05, 20);
  const q = (a: number, b: number, c: number) =>
    noise(a * 0.07 + 9, c * 0.07 + b * 0.05 - time * 0.4, 21);
  return swirl.set(
    ((p(x, y + e, z) - p(x, y - e, z)) / (2 * e)) * 260,
    ((q(x + e, y, z) - q(x - e, y, z) - (p(x + e, y, z) - p(x - e, y, z))) / (2 * e)) * 200,
    (-(q(x, y + e, z) - q(x, y - e, z)) / (2 * e)) * 260,
  );
}

const forward = new THREE.Vector3();

export class Mist {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly places: THREE.InstancedBufferAttribute;
  private readonly states: THREE.InstancedBufferAttribute;
  private live: LivePuff[] = [];

  constructor(private readonly most = 860) {
    const attribute = () =>
      new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(
        THREE.DynamicDrawUsage,
      );
    this.places = attribute();
    this.states = attribute();
    const plane = new THREE.PlaneGeometry(2, 2);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('pa', this.places);
    geometry.setAttribute('pb', this.states);
    geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(geometry, worldMaterial(mistVertex, mistFragment, PREMULTIPLIED));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  add({ at, velocity = [0, 0, 0], ...puff }: Puff): void {
    if (this.live.length >= this.most) this.live.shift();
    this.live.push({
      white: 1,
      heat: 0,
      grow: 1.8,
      swirl: 0,
      gravity: 0,
      age: 0,
      s: Infinity,
      ...puff,
      x: at[0],
      y: at[1],
      z: at[2],
      vx: velocity[0],
      vy: velocity[1],
      vz: velocity[2],
      turn: Math.random() * Math.PI * 2,
    });
  }

  /** Removes cloud that is behind `s`, and says how much was removed. */
  dropBehind(s: number): number {
    const before = this.live.length;
    this.live = this.live.filter((puff) => puff.s > s);
    return before - this.live.length;
  }

  clear(): void {
    this.live = [];
  }

  update(dt: number, camera: THREE.Camera, time: number): void {
    for (const puff of this.live) this.move(puff, dt, time);
    this.live = this.live.filter((puff) => puff.age < puff.life);

    // far ones are drawn first, so near ones cover them
    const eye = camera.position;
    camera.getWorldDirection(forward);
    const depth = (p: LivePuff) =>
      (p.x - eye.x) * forward.x + (p.y - eye.y) * forward.y + (p.z - eye.z) * forward.z;
    const visible = this.live
      .map((puff) => ({ puff, depth: depth(puff) }))
      .filter((entry) => entry.depth > 1)
      .sort((a, b) => b.depth - a.depth);
    visible.forEach(({ puff }, i) => {
      const t = puff.age / puff.life;
      this.places.setXYZW(i, puff.x, puff.y, puff.z, puff.size * (1 + t * puff.grow));
      this.states.setXYZW(
        i,
        puff.turn + time * 0.2,
        puff.white,
        puff.opacity * Math.min(1, t * 9) * (1 - t),
        puff.heat * Math.max(0, 1 - t * 2.2),
      );
    });
    this.mesh.geometry.instanceCount = visible.length;
    this.places.needsUpdate = this.states.needsUpdate = true;
  }

  private move(puff: LivePuff, dt: number, time: number): void {
    puff.age += dt;
    if (puff.swirl) {
      const push = curl(puff.x, puff.y, puff.z, time);
      puff.vx += push.x * dt * puff.swirl;
      puff.vy += push.y * dt * puff.swirl;
      puff.vz += push.z * dt * puff.swirl;
    }
    puff.vy -= puff.gravity * dt;
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
    puff.z += puff.vz * dt;
  }
}
