/** Owns everything that is drawn: the scene, the canyon around the jet, and the aircraft. */
import * as THREE from 'three';
import type { Point } from '../core/canyon';
import type { Run } from '../core/run';
import {
  copyAircraft,
  createBandit,
  createJet,
  createMissile,
  createShip,
} from '../render/aircraft';
import { Fireballs } from '../render/fireballs';
import type { Aircraft } from '../render/hull';
import {
  createFlagship,
  createGate,
  createLock,
  createMine,
  createRail,
  type Machine,
} from '../render/machines';
import { Mist } from '../render/mist';
import { Pipeline, type PictureEffects } from '../render/pipeline';
import { Shards } from '../render/shatter';
import { createSky } from '../render/sky';
import {
  CHUNK_LENGTH,
  createChunk,
  createObstacle,
  createRockMaterial,
  createWaterMaterial,
} from '../render/terrain';
import { createTextures } from '../render/textures';
import { shared } from '../render/world';

export interface Placement {
  readonly s: number;
  readonly u: number;
  readonly y: number;
  readonly roll?: number;
  readonly pitch?: number;
  readonly yaw?: number;
}

/** How much canyon to keep behind and in front of the jet. */
export interface Reach {
  readonly behind: number;
  readonly chunks: number;
  readonly obstacles: number;
}
export const FLYING_REACH: Reach = { behind: 70, chunks: 13, obstacles: 1950 };
/** The title looks back at the jet, so the canyon has to be behind it. */
export const TITLE_REACH: Reach = { behind: 1500, chunks: 10, obstacles: 200 };

/** More mines than this are never in the air at once. */
const MINES_SEEN = 4;
/** The largest pack, two full nets, and every shot that can be on its way at once. */
const BANDITS_SEEN = 4;
const ROCKETS_SEEN = 14;
const SHOTS_SEEN = 40;
const SHOT_LENGTH = 24;
/** The guns are in the wings, and their two lines meet this far ahead. */
const GUN_ASIDE = 3.6;
const GUNS_MEET = 225;

const projected = new THREE.Vector3();
const placed = new THREE.Object3D();

const copies = (craft: Aircraft, count: number): Aircraft[] =>
  Array.from({ length: count }, () => copyAircraft(craft));

/** Streaks of light, brighter than white so that they glow. */
function createShots(): THREE.InstancedMesh {
  const streak = new THREE.CylinderGeometry(0.3, 0.62, SHOT_LENGTH, 6).rotateX(-Math.PI / 2);
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 6.5, 9) });
  const shots = new THREE.InstancedMesh(streak, light, SHOTS_SEEN);
  shots.frustumCulled = false;
  shots.count = 0;
  return shots;
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(64, 1, 1, 6000);
  readonly jet: Aircraft = createJet();
  readonly ship: Aircraft = createShip();
  readonly missile: Aircraft = createMissile();
  readonly gate: Machine = createGate();
  readonly rail: Machine = createRail();
  readonly lock: Machine = createLock();
  readonly flagship = createFlagship();
  readonly mines: Machine[] = Array.from({ length: MINES_SEEN }, createMine);
  readonly bandits: Aircraft[];
  readonly rockets: Aircraft[];
  readonly shots = createShots();
  /** One for each moment of the level. */
  readonly wingmen: Aircraft[] = Array.from({ length: 8 }, () => copyAircraft(this.jet));
  readonly shards = new Shards();
  readonly mist = new Mist();
  readonly fireballs: Fireballs;
  private readonly pipeline: Pipeline;
  private readonly sky = createSky();
  private readonly rock = createRockMaterial();
  private readonly water = createWaterMaterial();
  private readonly chunks = new Map<number, THREE.Group>();
  private readonly obstacles = new Map<number, THREE.Mesh>();
  private size = { width: 1, height: 1 };

  constructor(readonly canvas: HTMLCanvasElement) {
    const bandit = createBandit();
    this.bandits = [bandit, ...copies(bandit, BANDITS_SEEN - 1)];
    this.rockets = copies(this.missile, ROCKETS_SEEN);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const textures = createTextures();
    shared.rockMap.value = textures.rock;
    shared.softMap.value = textures.soft;
    this.fireballs = new Fireballs(textures.smoke);
    this.pipeline = new Pipeline(this.renderer);
    this.scene.add(this.sky, this.jet.model, this.ship.model, this.missile.model);
    this.scene.add(...this.machines.map(({ model }) => model));
    for (const { model } of [...this.wingmen, ...this.bandits, ...this.rockets]) {
      model.visible = false;
      this.scene.add(model);
    }
    this.scene.add(this.shots, this.fireballs.mesh, this.mist.mesh, ...this.shards.meshes);
  }

  private get machines(): Machine[] {
    return [this.gate, this.rail, this.lock, this.flagship, ...this.mines];
  }

  resize(width: number, height: number, ratio: number): void {
    this.size = { width, height };
    const w = Math.max(320, Math.round(width * ratio));
    const h = Math.max(180, Math.round(height * ratio));
    this.renderer.setSize(w, h, false);
    this.pipeline.resize(w, h);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  // ---- the canyon is built just ahead of the jet and thrown away behind it

  stream(run: Run, reach: Reach, budget = 1): void {
    const { canyon } = run;
    if (canyon.open) return;
    const first = Math.max(0, Math.floor((run.s - reach.behind) / CHUNK_LENGTH));
    const last = first + reach.chunks;
    for (const [index, chunk] of this.chunks)
      if (index < first || index > last) {
        this.discard(chunk);
        this.chunks.delete(index);
      }
    let chunksLeft = budget;
    for (let index = first; index <= last && chunksLeft > 0; index++) {
      if (this.chunks.has(index)) continue;
      const chunk = createChunk(canyon, index, this.rock, this.water);
      this.scene.add(chunk);
      this.chunks.set(index, chunk);
      chunksLeft--;
    }

    let obstaclesLeft = budget;
    for (const rock of canyon.obstacles) {
      if (rock.s < run.s - reach.behind - 20) {
        this.removeObstacle(rock.id);
        continue;
      }
      if (rock.s > run.s + reach.obstacles || obstaclesLeft <= 0) break;
      if (this.obstacles.has(rock.id) || run.fallen.has(rock.id)) continue;
      const mesh = createObstacle(canyon, rock, this.rock);
      this.scene.add(mesh);
      this.obstacles.set(rock.id, mesh);
      obstaclesLeft--;
    }
  }

  removeObstacle(id: number): boolean {
    const mesh = this.obstacles.get(id);
    if (!mesh) return false;
    this.discard(mesh);
    this.obstacles.delete(id);
    return true;
  }

  /** Empty the stage before a new run. */
  clear(): void {
    for (const chunk of this.chunks.values()) this.discard(chunk);
    for (const mesh of this.obstacles.values()) this.discard(mesh);
    this.chunks.clear();
    this.obstacles.clear();
    this.mist.clear();
    this.fireballs.clear();
    this.shards.clear();
    for (const { model } of this.extras) model.visible = false;
    this.shots.count = 0;
  }

  /** Everything that is only there some of the time. */
  private get extras(): Machine[] {
    return [...this.wingmen, ...this.bandits, ...this.rockets, ...this.machines];
  }

  /** The graphics memory of a mesh is not freed by itself: a booth would run out in an afternoon. */
  private discard(object: THREE.Object3D): void {
    this.scene.remove(object);
    object.traverse((part) => {
      if (part instanceof THREE.Mesh) (part.geometry as THREE.BufferGeometry).dispose();
    });
  }

  // ---- placing things

  place(craft: Machine, run: Run, at: Placement): Point {
    const { s, u, y, roll = 0, pitch = 0, yaw = 0 } = at;
    const position = run.canyon.position(s, u, y);
    craft.model.position.set(...position);
    craft.model.rotation.set(pitch, -run.canyon.heading(s) - yaw, roll, 'YXZ');
    craft.model.updateMatrixWorld();
    return position;
  }

  placeShots(run: Run): void {
    const streaks = run.shots
      .flatMap(({ ahead, u, y }) => {
        const aside = GUN_ASIDE * Math.max(0, 1 - ahead / GUNS_MEET);
        return [-aside, aside].map((offset) => ({ s: run.s + ahead, u: u + offset, y }));
      })
      .slice(0, SHOTS_SEEN);
    streaks.forEach(({ s, u, y }, i) => {
      placed.position.set(...run.canyon.position(s, u, y - 0.6));
      placed.rotation.set(0, -run.canyon.heading(s), 0);
      placed.updateMatrix();
      this.shots.setMatrixAt(i, placed.matrix);
    });
    this.shots.count = streaks.length;
    this.shots.instanceMatrix.needsUpdate = true;
  }

  /** Where a place in the canyon is on the screen, in CSS pixels. */
  toScreen(run: Run, s: number, u: number, y: number): { x: number; y: number; visible: boolean } {
    projected.set(...run.canyon.position(s, u, y)).project(this.camera);
    return {
      x: (projected.x * 0.5 + 0.5) * this.size.width,
      y: (0.5 - projected.y * 0.5) * this.size.height,
      visible: projected.z < 1,
    };
  }

  // ---- drawing

  render(effects: PictureEffects, shadowCentres: readonly [Point, Point] | null): void {
    this.sky.position.copy(this.camera.position);
    if (shadowCentres) {
      const [near, far] = shadowCentres;
      this.pipeline.drawShadows(
        this.scene,
        [new THREE.Vector3(...near), new THREE.Vector3(...far)],
        [
          this.sky,
          this.fireballs.mesh,
          this.mist.mesh,
          this.shots,
          ...this.shards.meshes,
          this.jet.flame,
          this.ship.flame,
          this.missile.flame,
          ...this.flagship.engines.map(({ flame }) => flame),
        ],
      );
    }
    this.pipeline.draw(this.scene, this.camera, effects);
  }

  /** Draws one frame at a fixed size and copies it, for the picture a player keeps. */
  photograph(width: number, height: number, effects: PictureEffects): HTMLCanvasElement {
    const { size } = this;
    const ratio = this.canvas.width / size.width;
    this.resize(width, height, 1);
    this.pipeline.draw(this.scene, this.camera, effects);
    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    copy.getContext('2d')!.drawImage(this.canvas, 0, 0);
    this.resize(size.width, size.height, ratio);
    return copy;
  }

  /** Compiles every shader and paints the explosions now, so nothing stalls in the first run. */
  warmUp(run: Run): void {
    const inFront = this.camera
      .getWorldDirection(new THREE.Vector3())
      .multiplyScalar(80)
      .add(this.camera.position);
    const at = inFront.toArray() as unknown as Point;
    const things = [this.jet, this.ship, this.missile, ...this.extras];
    for (const { model } of things) {
      model.position.copy(inFront);
      model.updateMatrixWorld();
      model.visible = true;
    }
    this.mist.add({ at, size: 3, opacity: 0.5, life: 1 });
    this.fireballs.add(at, 6);
    this.mist.update(0.05, this.camera, 0);
    this.fireballs.update(0.01, this.camera);
    this.shards.break({ at, size: [1, 1, 1], heading: 0, push: new THREE.Vector3() });
    this.fireballs.paint(this.renderer, 64);
    this.shots.count = 1;
    this.renderer.compile(this.scene, this.camera);
    this.render({ speed: 0, flash: 0, white: 0, grey: 0, rays: 1 }, [
      run.canyon.position(run.s, 0, 0),
      run.canyon.position(run.s, 0, 0),
    ]);
    for (const { model } of this.extras) model.visible = false;
    this.shots.count = 0;
    this.mist.clear();
    this.fireballs.clear();
    this.shards.clear();
  }

  /** Counts what is held on the graphics card. The long-run test watches that this stays level. */
  get held(): { geometries: number; textures: number } {
    const { geometries, textures } = this.renderer.info.memory;
    return { geometries, textures };
  }
}
