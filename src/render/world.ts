/** The light, the time and the shadows that every material shares. Change one value, all follow. */
import * as THREE from 'three';
import { world } from './shaders';

const CANYON_SUN = new THREE.Vector3(0.5, 0.47, -0.73).normalize();
/** Low in the evening, a little to the right of straight ahead. */
const CLOUD9_SUN = new THREE.Vector3(0.2, 0.155, -1).normalize();
export const SUN = CANYON_SUN.clone();

/** The light of each level: late sun in a storm, then cold rain light, then fire. */
const LIGHTS = [
  { sun: new THREE.Vector3(4.6, 3.2, 2.15), air: new THREE.Vector3(1, 1, 1) },
  { sun: new THREE.Vector3(1.7, 3.1, 5), air: new THREE.Vector3(0.4, 0.85, 1.4) },
  { sun: new THREE.Vector3(6.6, 2.5, 1.1), air: new THREE.Vector3(1.75, 0.72, 0.5) },
] as const;

/** `share` is how much of the way to go now: 1 changes the light at once. */
export function setLevelLight(level: number, share: number): void {
  const { sun, air } = LIGHTS[Math.min(LIGHTS.length - 1, level)]!;
  shared.sunlight.value.lerp(sun, share);
  shared.air.value.lerp(air, share);
}

/** 0 is inside the canyon, 1 is above the clouds, where the sun is lower. */
export function setAboveClouds(above: boolean): void {
  SUN.copy(above ? CLOUD9_SUN : CANYON_SUN);
  shared.lift.value = above ? 1 : 0;
  setLevelLight(0, 1);
}

export const shared = {
  sun: { value: SUN },
  time: { value: 0 },
  sunlight: { value: LIGHTS[0].sun.clone() },
  air: { value: LIGHTS[0].air.clone() },
  rockMap: { value: null as THREE.Texture | null },
  softMap: { value: null as THREE.Texture | null },
  shadowNear: { value: null as THREE.Texture | null },
  shadowFar: { value: null as THREE.Texture | null },
  nearMatrix: { value: new THREE.Matrix4() },
  farMatrix: { value: new THREE.Matrix4() },
  /** The latest explosion lights the rock: position, and strength in w. */
  burst: { value: new THREE.Vector4(0, -999, 0, 0) },
  /** 1 above the clouds, 0 in the canyon. */
  lift: { value: 0 },
  /** 0 is the storm, 1 is the clear evening. It clears as lights fall. */
  mood: { value: 0 },
  /** Where the jet is, in canyon space, for its wake on the water. */
  jet: { value: new THREE.Vector4(0, 0, 99, 0) },
};

type MaterialOptions = Omit<
  THREE.ShaderMaterialParameters,
  'vertexShader' | 'fragmentShader' | 'uniforms'
> & { uniforms?: Record<string, THREE.IUniform> };

export const worldMaterial = (
  vertexShader: string,
  fragmentShader: string,
  { uniforms = {}, ...options }: MaterialOptions = {},
): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    ...options,
    uniforms: { ...shared, ...uniforms },
    vertexShader,
    fragmentShader: world + fragmentShader,
  });

/** Colours that already carry their own transparency. */
export const PREMULTIPLIED = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;
