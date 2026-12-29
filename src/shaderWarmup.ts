import * as THREE from 'three';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';

export interface WarmupOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
  composer?: EffectComposer;
}

/**
 * Compiles all active WebGL2 shaders asynchronously before gameplay starts
 * to prevent first-frame or spawn hitches.
 */
export async function warmupShaders({ renderer, scene, camera, composer }: WarmupOptions): Promise<void> {
  const saved: Array<{ obj: THREE.Object3D; visible: boolean; frustumCulled: boolean }> = [];
  scene.traverse((obj) => {
    if (obj instanceof THREE.Light || obj instanceof THREE.Camera) return;
    if (!obj.visible || obj.frustumCulled) {
      saved.push({ obj, visible: obj.visible, frustumCulled: obj.frustumCulled });
      obj.visible = true;
      obj.frustumCulled = false;
    }
  });

  const prevTarget = renderer.getRenderTarget();
  const usesOffscreenPass =
    composer !== undefined &&
    composer.passes.filter((pass) => pass.enabled).length > 1;

  try {
    if (usesOffscreenPass && composer) {
      renderer.setRenderTarget(composer.readBuffer);
    }
    await renderer.compileAsync(scene, camera);
    if (usesOffscreenPass) renderer.setRenderTarget(prevTarget);

    if (composer) composer.render();
    else renderer.render(scene, camera);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  } finally {
    if (usesOffscreenPass) renderer.setRenderTarget(prevTarget);
    for (const entry of saved) {
      entry.obj.visible = entry.visible;
      entry.obj.frustumCulled = entry.frustumCulled;
    }
  }
}
