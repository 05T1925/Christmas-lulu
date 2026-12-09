import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';
import { createSignatureSnow } from './SignatureSnow.js';

function createSnowLayer(random, count, layer, index) {
  const positions = [], sizes = [], speeds = [], phases = [], alphas = [], drifts = [];
  for (let particle = 0; particle < count; particle += 1) {
    positions.push(
      random.range(-layer.x, layer.x),
      random.range(0, CONFIG.snow.height),
      random.range(...layer.z),
    );
    sizes.push(random.range(...layer.size));
    speeds.push(random.range(...layer.speed));
    phases.push(random());
    alphas.push(random.range(...layer.alpha));
    drifts.push(random.range(...layer.drift));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aDrift', new THREE.Float32BufferAttribute(drifts, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uSizeScale: { value: 1 },
      uHeight: { value: CONFIG.snow.height },
      uYMin: { value: CONFIG.snow.yMin },
      uNear: { value: index === 2 ? 1 : 0 },
      uGustA: { value: CONFIG.snow.gustStrength[0] },
      uGustB: { value: CONFIG.snow.gustStrength[1] },
      uPeriodA: { value: CONFIG.snow.gustPeriods[0] },
      uPeriodB: { value: CONFIG.snow.gustPeriods[1] },
      uWindDir: { value: new THREE.Vector2(0.94, 0.342).normalize() },
      uWindGust: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aSpeed;
      attribute float aPhase;
      attribute float aAlpha;
      attribute float aDrift;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uSizeScale;
      uniform float uHeight;
      uniform float uYMin;
      uniform float uGustA;
      uniform float uGustB;
      uniform float uPeriodA;
      uniform float uPeriodB;
      uniform vec2 uWindDir;
      uniform float uWindGust;
      varying float vAlpha;
      varying float vNear;
      void main() {
        vec3 p = position;
        float phase = aPhase * 6.2831853;
        p.y = mod(position.y - uTime * aSpeed, uHeight) + uYMin;
        float gust = sin(uTime / uPeriodA + phase * 0.12) * uGustA
                   + sin(uTime / uPeriodB + phase * 0.08) * uGustB;
        p.x += sin(uTime * (0.19 + aPhase * 0.17) + phase) * aDrift + gust;
        p.x += uWindDir.x * uWindGust * 0.08;
        p.z += cos(uTime * 0.16 + phase * 1.7) * aDrift * 0.32 + uWindDir.y * uWindGust * 0.035;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float depth = max(-mv.z, 1.0);
        float rawSize = aSize * uPixelRatio * uSizeScale * (12.0 / depth);
        gl_PointSize = clamp(rawSize, 0.65 * uPixelRatio, 11.0 * uPixelRatio);
        gl_Position = projectionMatrix * mv;
        float horizonFade = smoothstep(-4.1, -2.6, p.y) * (1.0 - smoothstep(7.6, 10.2, p.y));
        float subpixelCompensation = mix(1.16, 1.0, smoothstep(0.55 * uPixelRatio, 1.2 * uPixelRatio, rawSize));
        vAlpha = aAlpha * horizonFade * subpixelCompensation * (0.88 + 0.12 * sin(uTime * 0.31 + phase * 3.0));
        vNear = step(2.5, position.z);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNear;
      varying float vAlpha;
      varying float vNear;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float disc = 1.0 - smoothstep(mix(0.16, 0.02, uNear), 0.5, d);
        float core = exp(-d * d * mix(22.0, 7.0, uNear));
        float alpha = (disc * mix(0.72, 0.85, uNear) + core * 0.28) * vAlpha;
        if (alpha < 0.0015) discard;
        gl_FragColor = vec4(vec3(0.78, 0.88, 0.94), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4 + index;
  return { points, material };
}

export function createSnow(scene, quality) {
  const random = createRandom(CONFIG.seed ^ 0xbb67ae85);
  const layers = CONFIG.snow.layers.map((layer, index) => {
    const result = createSnowLayer(random, quality.snow[index], layer, index);
    scene.add(result.points);
    return result;
  });
  const signatures = createSignatureSnow(scene, quality);
  return {
    count: quality.snow.reduce((sum, count) => sum + count, 0),
    signatureCount: signatures.count,
    focusPosition: signatures.focusPosition,
    get lodCounts() { return signatures.lodCounts; },
    get culledSignatures() { return signatures.culledCount; },
    textureSize: signatures.textureSize,
    textureMemory: signatures.textureMemory,
    focusIdentity: signatures.focusIdentity,
    getFocusAnchor: (...args) => signatures.getFocusAnchor(...args),
    get semanticDetail() { return signatures.semanticDetail; },
    get focusBounds() { return signatures.focusBounds; },
    updateFocus(time, wind) { signatures.updateFocus(time, wind); },
    update(time, camera, focusWeight = 0, wind) {
      for (const layer of layers) {
        layer.material.uniforms.uTime.value = time;
        if (wind) {
          layer.material.uniforms.uWindDir.value.copy(wind.direction);
          layer.material.uniforms.uWindGust.value = wind.air;
        }
      }
      signatures.update(time, camera, focusWeight, wind);
    },
    get windReceiver() {
      return {
        direction: layers[1].material.uniforms.uWindDir.value.toArray(),
        air: layers[1].material.uniforms.uWindGust.value,
        dualFrequencyGust: true,
      };
    },
    setPixelRatio(pixelRatio, viewportHeight) {
      const sizeScale = Math.pow(viewportHeight / 900, 0.16);
      for (const layer of layers) {
        layer.material.uniforms.uPixelRatio.value = pixelRatio;
        layer.material.uniforms.uSizeScale.value = sizeScale;
      }
      signatures.setPixelRatio(pixelRatio, viewportHeight);
    },
    dispose() {
      for (const layer of layers) {
        layer.points.geometry.dispose();
        layer.material.dispose();
        scene.remove(layer.points);
      }
      signatures.dispose();
    },
  };
}
