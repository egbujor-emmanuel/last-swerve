/**
 * Explosions. A fireball is ray-marched through 3D noise once, into a sheet of 64 moments,
 * while the title is on screen. In play each explosion only shows pictures from that sheet.
 */
import * as THREE from 'three';
import type { Point } from '../core/canyon';
import { blastFragment, blastVertex, fireballFragment, fireballVertex } from './shaders';
import { PREMULTIPLIED } from './world';

const GRID = 8;
const FRAME = 176;
const FRAMES = GRID * GRID;
const MOST = 16;

interface Fireball {
  readonly at: Point;
  readonly size: number;
  readonly life: number;
  readonly turn: number;
  age: number;
}

export class Fireballs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly sheet = new THREE.WebGLRenderTarget(GRID * FRAME, GRID * FRAME, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  private readonly painter: THREE.ShaderMaterial;
  private readonly paintScene = new THREE.Scene();
  private readonly paintCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly places = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly states = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private painted = 0;
  private live: Fireball[] = [];

  constructor(smoke: THREE.Data3DTexture) {
    this.painter = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        vol: { value: smoke },
        t: { value: 0 },
        sun: { value: new THREE.Vector3(0.5, 0.62, 0.6).normalize() },
      },
      vertexShader: fireballVertex,
      fragmentShader: fireballFragment,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.painter);
    quad.frustumCulled = false;
    this.paintScene.add(quad);

    const plane = new THREE.PlaneGeometry(2, 2);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    geometry.setAttribute('pa', this.places);
    geometry.setAttribute('pb', this.states);
    geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        ...PREMULTIPLIED,
        uniforms: { tx: { value: this.sheet.texture } },
        vertexShader: blastVertex,
        fragmentShader: blastFragment,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  /** Paints a few more frames of the sheet. Does nothing once all 64 are done. */
  paint(renderer: THREE.WebGLRenderer, frames = 2): void {
    if (this.painted >= FRAMES) return;
    const target = renderer.getRenderTarget();
    this.sheet.scissorTest = true;
    for (let n = 0; n < frames && this.painted < FRAMES; n++, this.painted++) {
      const x = (this.painted % GRID) * FRAME;
      const y = Math.floor(this.painted / GRID) * FRAME;
      this.painter.uniforms.t!.value = this.painted / (FRAMES - 1);
      this.sheet.viewport.set(x, y, FRAME, FRAME);
      this.sheet.scissor.set(x, y, FRAME, FRAME);
      renderer.setRenderTarget(this.sheet);
      renderer.render(this.paintScene, this.paintCamera);
    }
    renderer.setRenderTarget(target);
  }

  add(at: Point, size: number, life = 1.15): void {
    this.live.push({ at, size, life, age: 0, turn: Math.random() * Math.PI * 2 });
    if (this.live.length > MOST) this.live.shift();
  }

  update(dt: number, camera: THREE.Camera): void {
    for (const ball of this.live) ball.age += dt;
    this.live = this.live.filter((ball) => ball.age < ball.life);
    const { x, y, z } = camera.position;
    const distance = ({ at }: Fireball) => (at[0] - x) ** 2 + (at[1] - y) ** 2 + (at[2] - z) ** 2;
    [...this.live]
      .sort((a, b) => distance(b) - distance(a))
      .forEach((ball, i) => {
        this.places.setXYZW(i, ball.at[0], ball.at[1], ball.at[2], ball.size);
        this.states.setXYZW(i, Math.pow(ball.age / ball.life, 0.8), ball.turn, 0, 0);
      });
    this.places.needsUpdate = this.states.needsUpdate = true;
    this.mesh.geometry.instanceCount = this.live.length;
  }

  clear(): void {
    this.live = [];
  }
}
