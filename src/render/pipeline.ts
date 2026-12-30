/** Two shadow maps (sharp near the jet, wide further off), light shafts, and the final picture. */
import * as THREE from 'three';
import { finalFragment, raysFragment, screenVertex } from './shaders';
import { SUN, shared } from './world';

const SHADOW_SIZE = 1024;
const NEAR_REACH = 110;
const FAR_REACH = 520;
/** The far map barely changes, so it is redrawn every fourth frame. */
const FAR_EVERY = 4;

export interface PictureEffects {
  /** Blur towards the edges at speed. */
  readonly speed: number;
  readonly flash: number;
  readonly white: number;
  readonly grey: number;
  readonly rays: number;
}

function shadowTarget(): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE);
  const depth = new THREE.DepthTexture(SHADOW_SIZE, SHADOW_SIZE, THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.magFilter = depth.minFilter = THREE.LinearFilter;
  target.depthTexture = depth;
  return target;
}

const shadowCamera = (reach: number) =>
  new THREE.OrthographicCamera(-reach, reach, reach, -reach, 1, 1700);

export class Pipeline {
  private readonly maps = [shadowTarget(), shadowTarget()] as const;
  private readonly lights = [shadowCamera(NEAR_REACH), shadowCamera(FAR_REACH)] as const;
  private readonly depthOnly = new THREE.MeshBasicMaterial({
    colorWrite: false,
    side: THREE.DoubleSide,
  });
  private readonly picture = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  private readonly shafts = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  private readonly screen = new THREE.Scene();
  private readonly screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(
    new THREE.PlaneGeometry(2, 2),
  );
  private readonly rayUniforms;
  private readonly finalUniforms;
  private readonly rayMaterial: THREE.ShaderMaterial;
  private readonly finalMaterial: THREE.ShaderMaterial;
  private frame = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    shared.shadowNear.value = this.maps[0].depthTexture;
    shared.shadowFar.value = this.maps[1].depthTexture;
    this.picture.depthTexture = new THREE.DepthTexture(4, 4);
    this.quad.frustumCulled = false;
    this.screen.add(this.quad);
    this.rayUniforms = {
      c: { value: this.picture.texture },
      d: { value: this.picture.depthTexture },
      p: { value: new THREE.Vector3() },
    };
    this.finalUniforms = {
      c: { value: this.picture.texture },
      g: { value: this.shafts.texture },
      px: { value: new THREE.Vector2() },
      sp: { value: 0 },
      fl: { value: 0 },
      wh: { value: 0 },
      gray: { value: 0 },
      mood: shared.mood,
    };
    const base = { depthTest: false, depthWrite: false, vertexShader: screenVertex };
    this.rayMaterial = new THREE.ShaderMaterial({
      ...base,
      uniforms: this.rayUniforms,
      fragmentShader: raysFragment,
    });
    this.finalMaterial = new THREE.ShaderMaterial({
      ...base,
      uniforms: this.finalUniforms,
      fragmentShader: finalFragment,
    });
  }

  resize(width: number, height: number): void {
    this.picture.setSize(width, height);
    this.shafts.setSize(Math.max(1, width >> 2), Math.max(1, height >> 2));
    this.finalUniforms.px.value.set(1 / width, 1 / height);
  }

  /** `centres` are the places the near and far maps look at; `skip` casts no shadow. */
  drawShadows(
    scene: THREE.Scene,
    centres: readonly [THREE.Vector3, THREE.Vector3],
    skip: readonly THREE.Object3D[],
  ): void {
    const hidden = skip.filter((object) => object.visible);
    for (const object of hidden) object.visible = false;
    scene.overrideMaterial = this.depthOnly;
    this.drawShadow(scene, 0, centres[0], NEAR_REACH, shared.nearMatrix.value);
    if (this.frame++ % FAR_EVERY === 0)
      this.drawShadow(scene, 1, centres[1], FAR_REACH, shared.farMatrix.value);
    scene.overrideMaterial = null;
    for (const object of hidden) object.visible = true;
  }

  private drawShadow(
    scene: THREE.Scene,
    index: 0 | 1,
    centre: THREE.Vector3,
    reach: number,
    matrix: THREE.Matrix4,
  ): void {
    const light = this.lights[index];
    const texel = (2 * reach) / SHADOW_SIZE;
    light.position.copy(centre).addScaledVector(SUN, 850);
    light.lookAt(centre);
    light.updateMatrixWorld();
    // move in whole texels, or the edges of the shadows crawl as the jet flies
    light.matrixWorldInverse.copy(light.matrixWorld).invert();
    const origin = new THREE.Vector3().applyMatrix4(light.matrixWorldInverse);
    const dx = origin.x - Math.round(origin.x / texel) * texel;
    const dy = origin.y - Math.round(origin.y / texel) * texel;
    const shift = new THREE.Vector3(dx, dy, 0).transformDirection(light.matrixWorld);
    light.position.addScaledVector(shift, Math.hypot(dx, dy));
    light.updateMatrixWorld();
    light.matrixWorldInverse.copy(light.matrixWorld).invert();
    matrix.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
    this.renderer.setRenderTarget(this.maps[index]);
    this.renderer.clear();
    this.renderer.render(scene, light);
  }

  draw(scene: THREE.Scene, camera: THREE.PerspectiveCamera, effects: PictureEffects): void {
    const { renderer } = this;
    renderer.setRenderTarget(this.picture);
    renderer.clear();
    renderer.render(scene, camera);

    const sun = camera.position.clone().addScaledVector(SUN, 900).project(camera);
    const facing = camera.getWorldDirection(new THREE.Vector3()).dot(SUN);
    const outside = Math.max(0, Math.max(Math.abs(sun.x), Math.abs(sun.y)) - 1);
    const strength =
      facing > 0
        ? Math.max(0, 1 - outside * 0.9) * Math.min(1, facing * 2) * 1.05 * effects.rays
        : 0;
    this.rayUniforms.p.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5, strength);
    this.fill(this.rayMaterial, this.shafts);

    this.finalUniforms.sp.value = effects.speed;
    this.finalUniforms.fl.value = effects.flash;
    this.finalUniforms.wh.value = effects.white;
    this.finalUniforms.gray.value = effects.grey;
    this.fill(this.finalMaterial, null);
  }

  private fill(material: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.screen, this.screenCamera);
  }
}
