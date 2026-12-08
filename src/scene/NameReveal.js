import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';

function sampleName(random, maxParticles) {
  const { canvasWidth: width, canvasHeight: height, fontSize, sampleStep, jitter } = CONFIG.name;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#fff';
  context.font = `500 ${fontSize}px ${CONFIG.name.fontFamily}, Arial, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(CONFIG.name.text, width / 2, height / 2 + 10);
  const pixels = context.getImageData(0, 0, width, height).data;
  const alphaAt = (x, y) => {
    const px = Math.max(0, Math.min(width - 1, Math.round(x)));
    const py = Math.max(0, Math.min(height - 1, Math.round(y)));
    return pixels[(py * width + px) * 4 + 3];
  };
  const edges = [];
  const fills = [];
  for (let y = 8; y < height - 8; y += sampleStep) {
    for (let x = 8; x < width - 8; x += sampleStep) {
      const jx = x + random.signed() * jitter;
      const jy = y + random.signed() * jitter;
      if (alphaAt(jx, jy) < 90) continue;
      const edge = alphaAt(jx - 3, jy) < 60 || alphaAt(jx + 3, jy) < 60 || alphaAt(jx, jy - 3) < 60 || alphaAt(jx, jy + 3) < 60;
      const point = { x: jx / width, y: jy / height, edge: edge ? 1 : 0 };
      if (edge) {
        edges.push(point, { x: (jx + random.signed() * 0.65) / width, y: (jy + random.signed() * 0.65) / height, edge: 1 });
      } else {
        fills.push(point);
      }
    }
  }
  const edgeBudget = Math.min(edges.length, Math.round(maxParticles * 0.48));
  const fillBudget = Math.max(0, maxParticles - edgeBudget);
  const select = (items, budget) => {
    if (items.length <= budget) return items;
    const selected = [];
    for (let index = 0; index < budget; index += 1) selected.push(items[Math.floor(index * items.length / budget)]);
    return selected;
  };
  return [...select(edges, edgeBudget), ...select(fills, fillBudget)];
}

export function createNameReveal(scene, quality) {
  const random = createRandom(CONFIG.seed ^ 0x5be0cd19);
  const points = sampleName(random, quality.nameParticles);
  const glyph = [], scatter = [], sizes = [], alphas = [], phases = [], edges = [];
  for (const point of points) {
    glyph.push(point.x, point.y);
    scatter.push(random.range(-0.12, 1.12), random.range(0.08, 0.92));
    sizes.push(random.range(...CONFIG.name.pointSize) * (point.edge ? 1.05 : 1));
    alphas.push(random.range(...CONFIG.name.alpha) * (point.edge ? CONFIG.name.outlineBoost : 0.82));
    phases.push(random());
    edges.push(point.edge);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(points.length * 3), 3));
  geometry.setAttribute('aGlyph', new THREE.Float32BufferAttribute(glyph, 2));
  geometry.setAttribute('aScatter', new THREE.Float32BufferAttribute(scatter, 2));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
  geometry.setDrawRange(0, points.length);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uGather: { value: 0 },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uTargetRect: { value: new THREE.Vector4(540, 700, 360, 120) },
      uPixelRatio: { value: 1 },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aGlyph;
      attribute vec2 aScatter;
      attribute float aSize;
      attribute float aAlpha;
      attribute float aPhase;
      attribute float aEdge;
      uniform float uGather;
      uniform vec2 uResolution;
      uniform vec4 uTargetRect;
      uniform float uPixelRatio;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vEdge;
      varying float vWarm;
      void main() {
        float delay = aPhase * 0.24;
        float local = clamp((uGather - delay) / 0.76, 0.0, 1.0);
        local = local * local * local * (local * (local * 6.0 - 15.0) + 10.0);
        vec2 start = aScatter * uResolution;
        vec2 target = uTargetRect.xy + aGlyph * uTargetRect.zw;
        vec2 pixel = mix(start, target, local);
        float arc = sin(local * 3.14159265);
        pixel.x += arc * (aPhase - 0.5) * 90.0 + arc * 54.0;
        pixel.y += arc * sin(aPhase * 6.2831853) * 46.0;
        vec2 ndc = vec2(pixel.x / uResolution.x * 2.0 - 1.0, 1.0 - pixel.y / uResolution.y * 2.0);
        gl_Position = vec4(ndc, 0.85, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio, 0.35 * uPixelRatio, 1.25 * uPixelRatio);
        vAlpha = aAlpha * smoothstep(0.0, 0.12, uGather) * uOpacity;
        vEdge = aEdge;
        vWarm = step(0.994, aPhase) * aEdge;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vEdge;
      varying float vWarm;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float alpha = (1.0 - smoothstep(0.10, 0.5, d)) * vAlpha;
        if (alpha < 0.008) discard;
        vec3 color = mix(vec3(0.72, 0.82, 0.88), vec3(0.92, 0.95, 0.95), vEdge * 0.55);
        color = mix(color, vec3(0.95, 0.82, 0.58), vWarm * 0.50);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.NormalBlending,
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  cloud.renderOrder = 20;
  scene.add(cloud);
  const targetElement = document.getElementById('xsy-target');
  const lockup = document.getElementById('identity-lockup');
  let lastCssValue = -1;

  return {
    count: points.length,
    canvasSize: [CONFIG.name.canvasWidth, CONFIG.name.canvasHeight],
    get stable() { return material.uniforms.uGather.value > 0.995; },
    update(gather, detail = 0) {
      const visibility = Math.max(0, 1 - detail);
      material.uniforms.uGather.value = gather;
      material.uniforms.uOpacity.value = visibility;
      if (lockup && Math.abs(gather * visibility - lastCssValue) > 0.003) {
        lockup.style.setProperty('--name', (gather * visibility).toFixed(3));
        lockup.classList.toggle('is-stable', gather > 0.995);
        lastCssValue = gather;
      }
    },
    resize(width, height, pixelRatio) {
      material.uniforms.uResolution.value.set(width, height);
      material.uniforms.uPixelRatio.value = pixelRatio;
      const rect = targetElement?.getBoundingClientRect();
      if (rect) material.uniforms.uTargetRect.value.set(rect.left, rect.top, rect.width, rect.height);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      scene.remove(cloud);
    },
  };
}
