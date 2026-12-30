/** The light, the time and the shadows that every material shares. Change one value, all follow. */
import * as THREE from 'three';
import { LEVELS, type Level } from '../core/levels';
import { world } from './shaders';

const CANYON_SUN = new THREE.Vector3(0.5, 0.47, -0.73).normalize();
/** Low in the evening, a little to the right of straight ahead. */
const CLOUD9_SUN = new THREE.Vector3(0.2, 0.155, -1).normalize();
/** High on the right, so that nothing the player has to see is in front of it. */
const MOON = new THREE.Vector3(0.74, 0.62, -0.9).normalize();
export const SUN = CANYON_SUN.clone();

interface Hour {
  /** The colour of the sun or moon, and what it does to the air. */
  readonly sun: THREE.Vector3;
  readonly air: THREE.Vector3;
  readonly stars: number;
}
const hour = (sun: [number, number, number], air: [number, number, number], stars = 0): Hour => ({
  sun: new THREE.Vector3(...sun),
  air: new THREE.Vector3(...air),
  stars,
});

const LATE_SUN = hour([4.6, 3.2, 2.15], [1, 1, 1]);
const MOONLIGHT = hour([1.5, 2.3, 4.1], [0.1, 0.27, 0.86], 1);
const DAWN = hour([5.2, 2.7, 2.5], [1.1, 0.86, 1.25], 0.25);
const FIRE = hour([6.6, 2.5, 1.1], [1.75, 0.72, 0.5]);
const MORNING = hour([4.4, 4.3, 4.6], [0.72, 1.35, 2.9]);

/** The light each level is flown in, and the light it ends in. */
const HOURS: Record<'flying' | 'ending', readonly Hour[]> = {
  flying: [LATE_SUN, MOONLIGHT, FIRE],
  ending: [LATE_SUN, DAWN, MORNING],
};

/** Sets the light: inside the canyon, or above the clouds, where the sun is lower. */
export function setPlace(level: Level, when: 'flying' | 'ending'): void {
  const above = when === 'ending' || level.place === 'sky';
  const { sun, air, stars } = HOURS[when][LEVELS.indexOf(level)] ?? LATE_SUN;
  SUN.copy(when === 'ending' ? CLOUD9_SUN : above ? MOON : CANYON_SUN);
  shared.lift.value = above ? 1 : 0;
  // nothing above the clouds casts a shadow, and the last ones from below must not stay on the jets
  if (above)
    for (const { value } of [shared.nearMatrix, shared.farMatrix])
      value.makeScale(0, 0, 0).setPosition(9, 9, 9);
  shared.sunlight.value.copy(sun);
  shared.air.value.copy(air);
  shared.stars.value = stars;
}

export const shared = {
  sun: { value: SUN },
  time: { value: 0 },
  sunlight: { value: LATE_SUN.sun.clone() },
  air: { value: LATE_SUN.air.clone() },
  stars: { value: 0 },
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
