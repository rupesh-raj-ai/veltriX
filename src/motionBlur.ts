import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const RadialMotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uStrength: { value: 0.0 },
    uBoost: { value: 0.0 },
    uStrength2: { value: 0.0 },
    uBoost2: { value: 0.0 },
    uSplitScreen: { value: 0.0 },
    uAspect: { value: 1.777 },
    uTime: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    uniform float uBoost;
    uniform float uStrength2;
    uniform float uBoost2;
    uniform float uSplitScreen;
    uniform float uAspect;
    uniform float uTime;

    varying vec2 vUv;

    float hash11(float p) {
      p = fract(p * 0.1031);
      p *= p + 33.33;
      p *= p + p;
      return fract(p);
    }

    void main() {
      // Determine active viewport slice (full-screen vs. top/bottom split-screen)
      float isTop = step(0.5, vUv.y);
      float strength = uSplitScreen > 0.5 ? mix(uStrength2, uStrength, isTop) : uStrength;
      float boost = uSplitScreen > 0.5 ? mix(uBoost2, uBoost, isTop) : uBoost;

      // Fast path when stationary, in menus, or crashed
      if (strength < 0.002) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      vec2 localUv = vUv;
      float uvMinY = 0.0;
      float uvMaxY = 1.0;
      float effAspect = uAspect;

      if (uSplitScreen > 0.5) {
        if (isTop > 0.5) {
          localUv.y = (vUv.y - 0.5) * 2.0;
          uvMinY = 0.502;
          uvMaxY = 1.0;
        } else {
          localUv.y = vUv.y * 2.0;
          uvMinY = 0.0;
          uvMaxY = 0.498;
        }
        effAspect = uAspect * 2.0;
      }

      // Focal center sits near the cyclist / road vanishing point
      vec2 center = vec2(0.5, 0.44);
      vec2 delta = localUv - center;
      vec2 scaledDelta = vec2(delta.x * min(effAspect, 1.75), delta.y * 1.12);
      float dist = length(scaledDelta);

      // Keep center crisp so cyclist, road, obstacles, and traffic stay easy to read
      float edgeMask = smoothstep(0.24, 0.84, dist);
      if (edgeMask < 0.001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      // Direction vector in full-texture UV space
      vec2 dirUv = delta;
      if (uSplitScreen > 0.5) {
        dirUv.y *= 0.5;
      }

      // Radial blur magnitude scales smoothly with speed & boost
      float blurScale = (strength * 0.042 + boost * 0.020) * edgeMask;

      // 8-tap weighted radial blur toward focal center (inward streaks mimic forward rush)
      vec4 acc = texture2D(tDiffuse, vUv) * 0.24;
      float weightSum = 0.24;

      const int SAMPLES = 7;
      for (int i = 1; i <= SAMPLES; i++) {
        float fi = float(i) / float(SAMPLES);
        float w = mix(0.18, 0.04, fi);
        vec2 sampleUv = vUv - dirUv * (fi * blurScale);
        sampleUv.x = clamp(sampleUv.x, 0.001, 0.999);
        sampleUv.y = clamp(sampleUv.y, uvMinY + 0.001, uvMaxY - 0.001);
        acc += texture2D(tDiffuse, sampleUv) * w;
        weightSum += w;
      }

      vec3 col = acc.rgb / weightSum;

      // Subtle peripheral chromatic split at very high speed / boost
      float chromaAmt = (max(0.0, strength - 0.45) * 0.006 + boost * 0.005) * edgeMask;
      if (chromaAmt > 0.0005) {
        vec2 uvR = vec2(
          clamp(vUv.x - dirUv.x * chromaAmt, 0.001, 0.999),
          clamp(vUv.y - dirUv.y * chromaAmt, uvMinY + 0.001, uvMaxY - 0.001)
        );
        vec2 uvB = vec2(
          clamp(vUv.x + dirUv.x * chromaAmt, 0.001, 0.999),
          clamp(vUv.y + dirUv.y * chromaAmt, uvMinY + 0.001, uvMaxY - 0.001)
        );
        col.r = mix(col.r, texture2D(tDiffuse, uvR).r, 0.45);
        col.b = mix(col.b, texture2D(tDiffuse, uvB).b, 0.45);
      }

      // Subtle animated radial wind/speed streaks around the outer viewport rim
      float streakMask = smoothstep(0.42, 0.96, dist);
      if (streakMask > 0.001) {
        float angle = atan(scaledDelta.y, scaledDelta.x);
        float sector = floor(angle * 22.0);
        float fracSector = fract(angle * 22.0);
        float blade = smoothstep(0.0, 0.16, fracSector) * smoothstep(1.0, 0.84, fracSector);
        float rnd = hash11(sector + 17.3);
        float pulse = sin(uTime * (14.0 + rnd * 10.0) + rnd * 62.83) * 0.5 + 0.5;
        float streak = blade * pow(pulse, 2.2) * step(0.38, rnd);
        vec3 streakCol = mix(vec3(0.95, 0.98, 1.0), vec3(1.0, 0.92, 0.65), boost * 0.7);
        float streakAlpha = streak * streakMask * (strength * 0.14 + boost * 0.12);
        col += streakCol * streakAlpha;
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface MotionBlurRenderParams {
  splitActive: boolean;
  width: number;
  height: number;
  camera: THREE.PerspectiveCamera;
  camera2: THREE.PerspectiveCamera;
  strength1: number;
  boost1: number;
  strength2: number;
  boost2: number;
  elapsed: number;
}

export class MotionBlurPipeline {
  public readonly composer: EffectComposer;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly renderPass: RenderPass;
  private readonly blurPass: ShaderPass;
  private readonly outputPass: OutputPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer;
    this.scene = scene;

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const isMobileGpu =
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const pr = Math.min(window.devicePixelRatio || 1, isMobileGpu ? 1 : 1.5);

    const rt = new THREE.WebGLRenderTarget(Math.round(w * pr), Math.round(h * pr), {
      type: THREE.HalfFloatType,
      samples: isMobileGpu ? 0 : 4,
    });

    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);

    this.renderPass = new RenderPass(scene, camera);
    this.blurPass = new ShaderPass(RadialMotionBlurShader);
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.blurPass);
    this.composer.addPass(this.outputPass);
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const isMobileGpu =
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const pr = Math.min(window.devicePixelRatio || 1, isMobileGpu ? 1 : 1.5);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.blurPass.uniforms.uAspect.value = w / h;
  }

  public render(params: MotionBlurRenderParams): void {
    const { splitActive, width, height, camera, camera2, strength1, boost1, strength2, boost2, elapsed } = params;
    const u = this.blurPass.uniforms;
    u.uStrength.value = strength1;
    u.uBoost.value = boost1;
    u.uStrength2.value = strength2;
    u.uBoost2.value = boost2;
    u.uSplitScreen.value = splitActive ? 1.0 : 0.0;
    u.uAspect.value = width / Math.max(1, height);
    u.uTime.value = elapsed;

    if (!splitActive) {
      if (Math.abs(camera.aspect - width / Math.max(1, height)) > 0.01) {
        camera.aspect = width / Math.max(1, height);
        camera.updateProjectionMatrix();
      }
      this.renderPass.camera = camera;
      this.renderPass.enabled = true;
      this.renderer.setScissorTest(false);
      this.composer.render();
      return;
    }

    // Split-screen: render P1 (top) and P2 (bottom) directly into composer's readBuffer,
    // then run the radial motion blur pass + OutputPass over the combined frame.
    const rt = this.composer.readBuffer;
    const rtW = rt.width;
    const rtH = rt.height;
    const halfH = Math.floor(rtH / 2);
    const topH = rtH - halfH;

    this.renderer.setRenderTarget(rt);
    this.renderer.setScissorTest(true);

    // Top viewport: Player 1
    camera.aspect = width / Math.max(1, height - Math.floor(height / 2));
    camera.updateProjectionMatrix();
    this.renderer.setViewport(0, halfH, rtW, topH);
    this.renderer.setScissor(0, halfH, rtW, topH);
    this.renderer.clear();
    this.renderer.render(this.scene, camera);

    // Bottom viewport: Player 2
    camera2.aspect = width / Math.max(1, Math.floor(height / 2));
    camera2.updateProjectionMatrix();
    this.renderer.setViewport(0, 0, rtW, halfH);
    this.renderer.setScissor(0, 0, rtW, halfH);
    this.renderer.clear();
    this.renderer.render(this.scene, camera2);

    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, rtW, rtH);
    this.renderer.setRenderTarget(null);

    // Run post-processing passes without re-running RenderPass
    this.renderPass.enabled = false;
    this.composer.render();
    this.renderPass.enabled = true;
  }
}
