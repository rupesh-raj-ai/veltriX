import * as THREE from 'three';

/**
 * Creates a lightweight additive volumetric light-cone ShaderMaterial
 * for bicycle torchlights and car headlights.
 * Update `uniforms.uIntensity.value` at runtime (zero shader recompiles).
 */
export function createLightBeamMaterial(
  colorHex = 0xfff3c4,
  initialIntensity = 0.28,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: initialIntensity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        // ConeGeometry uv.y is 1.0 at apex (lamp) and 0.0 at far base
        float along = smoothstep(0.0, 0.92, vUv.y);
        float tipSoft = smoothstep(1.0, 0.88, vUv.y);
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.15);
        float alpha = along * along * tipSoft * edge * uIntensity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
}

/**
 * Creates a soft additive ground illumination pool decal projected onto the road
 * ahead of bicycles and cars.
 */
export function createRoadLightPoolMaterial(
  colorHex = 0xfff2ba,
  initialIntensity = 0.22,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: initialIntensity },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - vec2(0.5, 0.5)) * 2.0;
        float d = length(p);
        float radial = 1.0 - smoothstep(0.05, 1.0, d);
        float alpha = radial * radial * uIntensity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
}
