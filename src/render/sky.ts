import * as THREE from 'three';
import { skyFragment, skyVertex } from './shaders';
import { worldMaterial } from './world';

/** Storm cloud that clears into evening as `mood` rises. It moves with the camera. */
export function createSky(): THREE.Mesh {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(5000, 32, 20),
    worldMaterial(skyVertex, skyFragment, { side: THREE.BackSide, depthWrite: false }),
  );
  sky.renderOrder = -5;
  sky.frustumCulled = false;
  return sky;
}
