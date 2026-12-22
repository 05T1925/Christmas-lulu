import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';

export function createGround(scene, quality, valley = false) {
  const random = createRandom(CONFIG.seed ^ 0x6a09e667);
  const positions = [], sizes = [], phases = [], alphas = [], colors = [];
  const palette = CONFIG.palette.silver.map((hex) => new THREE.Color(hex));
  const champagne = new THREE.Color(CONFIG.palette.champagne);
  const color = new THREE.Color();

  for (let index = 0; index < quality.ground; index += 1) {
    const angle = random.range(0, Math.PI * 2);
    const radius = CONFIG.ground.radius * Math.pow(random(), CONFIG.ground.densityBias + 0.5);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 1.04;
    const wave = Math.sin(x * 1.35) * 0.55 + Math.cos(z * 1.12 + x * 0.32) * 0.45;
    const y = CONFIG.ground.y + wave * CONFIG.ground.heightWave + random.gaussian() * 0.009;
    positions.push(x, y, z);
    sizes.push(random.range(...CONFIG.ground.pointSize));
    phases.push(random());
    const radialFade = Math.pow(Math.max(0, 1 - radius / CONFIG.ground.radius), CONFIG.ground.radialFalloff);
    const clustered = 0.72 + 0.28 * Math.sin(angle * 5 + radius * 2.4);
    const ridgeHighlight = Math.pow(Math.max(0, wave), 2) * (0.45 + 0.55 * radius / CONFIG.ground.radius);
    alphas.push(random.range(...CONFIG.ground.alpha) * radialFade * clustered * (1 + ridgeHighlight * 0.62));
    const isChampagne = random() < 0.018;
    color.copy(isChampagne ? champagne : random.pick(palette)).multiplyScalar(random.range(0.68, 1.02));
    if (isChampagne) {
      sizes[index] *= 1.38;
      alphas[index] *= 1.10;
    }
    if (valley) alphas[index] *= .16 + .20 * ridgeHighlight;
    colors.push(color.r, color.g, color.b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uSizeScale: { value: 1 },
      uDriftSpeed: { value: CONFIG.ground.driftSpeed },
      uShelter: { value: 0 },
      uWindDir: { value: new THREE.Vector2(0.94, 0.342).normalize() },
      uWindGust: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute float aAlpha;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uSizeScale;
      uniform float uDriftSpeed;
      uniform float uShelter;
      uniform vec2 uWindDir;
      uniform float uWindGust;
      varying float vAlpha;
      varying vec3 vColor;
      void main() {
        vec3 p = position;
        float phase = aPhase * 6.2831853;
        p.y += sin(uTime * uDriftSpeed + phase) * 0.014;
        p.x += sin(uTime * uDriftSpeed * 0.7 + phase * 2.0) * 0.009 + uWindDir.x * uWindGust * 0.022;
        p.z += uWindDir.y * uWindGust * 0.012;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float depth = max(-mv.z, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * uSizeScale * (11.0 / depth), 0.6 * uPixelRatio, 3.2 * uPixelRatio);
        gl_Position = projectionMatrix * mv;
        float distanceFade = 1.0 - smoothstep(13.0, 25.0, depth) * 0.52;
        vAlpha = aAlpha * distanceFade * (0.86 + 0.14 * sin(uTime * 0.38 + phase * 4.0));
        float cover = 1.0 - smoothstep(0.92, 3.36, length(p.xz * vec2(0.88, 1.0)));
        vAlpha *= 1.0 - 0.61 * cover * uShelter;
        vColor = aColor;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float alpha = (1.0 - smoothstep(0.08, 0.5, d)) * vAlpha;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(geometry, material);
  dust.frustumCulled = false;
  dust.renderOrder = 0;
  scene.add(dust);

  const glowMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#7f9fb1') },
      uOpacity: { value: CONFIG.ground.glowOpacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float radius = length(p);
        float breath = 0.94 + 0.06 * sin(uTime * 0.45);
        float radial = exp(-radius * radius * 3.6) * (1.0 - smoothstep(0.46, 1.0, radius));
        float texture = 0.86 + 0.14 * sin(p.x * 17.0 + p.y * 13.0 + uTime * 0.11);
        vec3 tint = mix(uColor, vec3(0.56, 0.78, 0.86), 0.18 * (0.5 + 0.5 * sin(uTime * 0.27 + p.x * 2.1)));
        gl_FragColor = vec4(tint, radial * texture * breath * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(CONFIG.ground.glowSize, CONFIG.ground.glowSize), glowMaterial);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = CONFIG.ground.y - 0.025;
  glow.renderOrder = -1;
  scene.add(glow);

  return {
    count: quality.ground,
    setAway(away){ dust.visible=glow.visible=!away; },
    update(time, wind, shelter = 0) {
      material.uniforms.uShelter.value = shelter;
      glowMaterial.uniforms.uOpacity.value = CONFIG.ground.glowOpacity * (1 - 0.53 * shelter);
      material.uniforms.uTime.value = time;
      if (wind) {
        material.uniforms.uWindDir.value.copy(wind.direction);
        material.uniforms.uWindGust.value = wind.near;
      }
      glowMaterial.uniforms.uTime.value = time;
    },
    setPixelRatio(pixelRatio, viewportHeight) {
      material.uniforms.uPixelRatio.value = pixelRatio;
      material.uniforms.uSizeScale.value = Math.pow(viewportHeight / 900, 0.18);
    },
    get windReceiver() {
      return {
        direction: material.uniforms.uWindDir.value.toArray(),
        near: material.uniforms.uWindGust.value,
      };
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      glow.geometry.dispose();
      glowMaterial.dispose();
      scene.remove(dust, glow);
    },
  };
}
