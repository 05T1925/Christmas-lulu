import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp01, createRandom, smoothstep } from '../utils/random.js';
import { createRadialTexture } from '../utils/textures.js';
import { createTreeMicrodetail } from './TreeMicrodetail.js';

const TAU = Math.PI * 2;

const pointVertexShader = /* glsl */ `
  attribute vec3 aScatter;
  attribute float aSize;
  attribute float aPhase;
  attribute float aAlpha;
  attribute vec3 aColor;
  attribute float aMicro;
  uniform float uTime;
  uniform float uGather;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform float uPointScale;
  uniform float uGatherDelay;
  uniform float uGatherWindow;
  uniform float uScatterArc;
  uniform float uOrganic;
  uniform float uMicroDetail;
  uniform float uParentFade;
  uniform float uMinPixel;
  uniform float uFullPixel;
  uniform vec3 uScatterWind;
  uniform float uScatterWindSpeed;
  uniform float uGlobalFade;
  uniform float uStoryResponse;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float local = clamp((uGather - aPhase * uGatherDelay) / uGatherWindow, 0.0, 1.0);
    local = local * local * (3.0 - 2.0 * local);
    vec3 p = mix(aScatter, position, local);
    float arc = sin(local * 3.14159265);
    p.xz += vec2(-aScatter.z, aScatter.x) * arc * uScatterArc;

    float phase = aPhase * 6.2831853;
    vec3 drift = vec3(
      sin(uTime * 0.37 + phase * 1.7),
      cos(uTime * 0.29 + phase * 1.3),
      sin(uTime * 0.31 + phase * 2.1)
    );
    p += drift * uOrganic * local;
    p += uScatterWind * (1.0 - local) * (0.42 + 0.58 * sin(uTime * uScatterWindSpeed + phase));
    p.xz *= 1.0 + sin(uTime * 0.72) * 0.006 * local;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float depth = max(-mv.z, 1.0);
    float size = aSize * uPixelRatio * uSizeScale * (uPointScale / depth);
    gl_PointSize = clamp(size * mix(1.18, 1.0, local), 0.65 * uPixelRatio, 5.0 * uPixelRatio);
    gl_Position = projectionMatrix * mv;

    float depthFade = 1.0 - smoothstep(12.0, 25.0, depth) * 0.42;
    float twinkle = 0.88 + 0.12 * sin(uTime * (0.42 + aPhase * 0.36) + phase * 3.0);
    vec2 ndc = gl_Position.xy / max(gl_Position.w, 0.001);
    float onScreen = step(abs(ndc.x), 1.08) * step(abs(ndc.y), 1.08);
    float micro = aMicro * uMicroDetail * onScreen * smoothstep(uMinPixel, uFullPixel, size);
    float storyRim = smoothstep(0.65, 1.85, length(position.xz)) * smoothstep(-2.1, 2.6, position.y);
    vAlpha = aAlpha * depthFade * twinkle * mix(1.06, 1.0, local) * (1.0 - micro * uParentFade) * uGlobalFade * (1.0 + uStoryResponse * storyRim * 0.18);
    vColor = aColor;
  }
`;

const pointFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float distanceToCenter = length(gl_PointCoord - 0.5);
    float disc = 1.0 - smoothstep(0.12, 0.5, distanceToCenter);
    float core = exp(-distanceToCenter * distanceToCenter * 24.0);
    float alpha = (disc * 0.68 + core * 0.32) * vAlpha;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

const glintFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p);
    float core = exp(-d * d * 38.0);
    float rays = (exp(-abs(p.x) * 65.0) + exp(-abs(p.y) * 65.0));
    rays *= 1.0 - smoothstep(0.05, 0.5, d);
    float alpha = (core + rays * 0.24) * vAlpha;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

function treeRadius(heightRatio) {
  const { radius } = CONFIG.tree;
  return radius * Math.pow(Math.max(0, 1 - heightRatio), 0.82);
}

function helixPoint(heightRatio, radiusScale = 1, phaseOffset = 0) {
  const { baseY, height, turns, phase, organic } = CONFIG.tree;
  const angle = phase + (heightRatio * turns + Math.sin(heightRatio * TAU * 1.7) * 0.025) * TAU + phaseOffset;
  const organicRadius = 1 + organic * (
    Math.sin(angle * 3.0 + heightRatio * 17.0) +
    Math.sin(angle * 7.0 - heightRatio * 23.0) * 0.45
  );
  const radius = treeRadius(heightRatio) * radiusScale * organicRadius;
  return new THREE.Vector3(
    Math.cos(angle) * radius,
    baseY + heightRatio * height + Math.sin(heightRatio * TAU * 2.15 + 0.4) * CONFIG.tree.spacingVariation * (1 - heightRatio),
    Math.sin(angle) * radius,
  );
}

function createCrownBranchSpec() {
  const tier = 3, branch = 0, halfHeight = 0.014;
  const branchAngle = branch / CONFIG.tree.branchCount * TAU + tier * 0.47;
  let centerHeight = 0.42;
  let bestDistance = Infinity;
  for (let index = 0; index <= 400; index += 1) {
    const heightRatio = (tier + 0.12 + index / 400 * 0.76) / CONFIG.tree.tierCount;
    const angle = CONFIG.tree.phase + (heightRatio * CONFIG.tree.turns + Math.sin(heightRatio * TAU * 1.7) * 0.025) * TAU;
    const distance = Math.abs(Math.atan2(Math.sin(angle - branchAngle), Math.cos(angle - branchAngle)));
    if (distance < bestDistance) { bestDistance = distance; centerHeight = heightRatio; }
  }
  return { tier, branch, branchAngle, centerHeight, minHeight: centerHeight - halfHeight, maxHeight: centerHeight + halfHeight, segmentCount: 3, meshOpacityCompensation: 1.0 };
}

function inCrownSample(heightRatio, spec) {
  return heightRatio >= spec.minHeight && heightRatio <= spec.maxHeight;
}

function crownBranchPoint(heightRatio, spec) {
  const t = clamp01((heightRatio - spec.minHeight) / (spec.maxHeight - spec.minHeight));
  const segment = Math.min(spec.segmentCount - 1, Math.floor(t * spec.segmentCount));
  const local = t * spec.segmentCount - segment;
  const branchHeight = spec.centerHeight + (segment - 1) * 0.018;
  const radialRatio = 0.54 + local * 0.43;
  const angle = spec.branchAngle + [-0.11, 0.035, 0.16][segment] + (local - 0.5) * 0.065;
  const radius = treeRadius(branchHeight) * radialRatio;
  const branchSag = 0.010 + 0.018 * (0.5 + 0.5 * Math.sin(spec.branch * 2.1 + spec.tier * 1.7));
  const droop = CONFIG.tree.tierDrop * Math.pow(radialRatio, 1.55) + branchSag * radialRatio;
  return {
    position: new THREE.Vector3(Math.cos(angle) * radius, CONFIG.tree.baseY + branchHeight * CONFIG.tree.height - droop + (local - 0.5) * 0.028, Math.sin(angle) * radius),
    angle, radialRatio, segment, local,
  };
}

function scatterPosition(random) {
  const [minRadius, maxRadius] = CONFIG.tree.scatterRadius;
  const radius = random.range(minRadius, maxRadius);
  const theta = random.range(0, TAU);
  if (random() < 0.18) {
    return new THREE.Vector3(
      Math.cos(theta) * radius,
      CONFIG.ground.y + random.range(0.06, 0.72),
      Math.sin(theta) * radius * 0.78,
    );
  }
  const y = random.signed();
  const horizontal = Math.sqrt(1 - y * y);
  return new THREE.Vector3(
    Math.cos(theta) * horizontal * radius,
    y * radius * CONFIG.tree.scatterYScale,
    Math.sin(theta) * horizontal * radius,
  );
}

function createPointLayer({ positions, sizes, phases, alphas, colors, micro, random, glint = false }) {
  const count = positions.length / 3;
  const scatter = new Float32Array(positions.length);
  for (let index = 0; index < count; index += 1) {
    const point = scatterPosition(random);
    point.toArray(scatter, index * 3);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aMicro', new THREE.Float32BufferAttribute(micro || new Float32Array(count), 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGather: { value: 0 },
      uPixelRatio: { value: 1 },
      uSizeScale: { value: 1 },
      uPointScale: { value: CONFIG.tree.pointScale },
      uGatherDelay: { value: CONFIG.tree.gatherDelay },
      uGatherWindow: { value: CONFIG.tree.gatherWindow },
      uScatterArc: { value: CONFIG.tree.scatterArc },
      uOrganic: { value: CONFIG.tree.organic },
      uMicroDetail: { value: 0 },
      uParentFade: { value: CONFIG.tree.micro.parentFade },
      uMinPixel: { value: CONFIG.tree.micro.minPixel },
      uFullPixel: { value: CONFIG.tree.micro.fullPixel },
      uScatterWind: { value: new THREE.Vector3(...CONFIG.tree.scatterWind) },
      uScatterWindSpeed: { value: CONFIG.tree.scatterWindSpeed },
      uGlobalFade: { value: 1 },
      uStoryResponse: { value: 0 },
    },
    vertexShader: pointVertexShader,
    fragmentShader: glint ? glintFragmentShader : pointFragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = glint ? 3 : 1;
  return { points, material };
}

function createVolume(random, count, palette) {
  const positions = [], sizes = [], phases = [], alphas = [], colors = [], microCandidates = [];
  const color = new THREE.Color();
  const champagne = new THREE.Color(CONFIG.palette.champagne);
  const snowLight = new THREE.Color('#e7eff1');
  for (let index = 0; index < count; index += 1) {
    const tiered = random() < CONFIG.tree.tierFraction;
    let heightRatio;
    let angle;
    let radialRatio;
    let outer = false;
    let branch = -1;
    let tier = -1;
    if (tiered) {
      tier = Math.floor(random() * CONFIG.tree.tierCount);
      heightRatio = clamp01((tier + 0.38 + random.gaussian() * 0.18) / CONFIG.tree.tierCount);
      if (random() < CONFIG.tree.branchCluster) {
        branch = Math.floor(random() * CONFIG.tree.branchCount);
        const branchAngle = branch / CONFIG.tree.branchCount * TAU + tier * 0.47;
        angle = branchAngle + random.gaussian() * (0.24 + (1 - heightRatio) * 0.12);
      } else {
        angle = random.range(0, TAU);
      }
      outer = random() < CONFIG.tree.outerFraction;
      radialRatio = outer ? random.range(0.76, 1.03) : Math.sqrt(random()) * 0.88;
    } else {
      heightRatio = 1 - Math.pow(1 - random(), 1 / 3);
      angle = random.range(0, TAU);
      radialRatio = Math.sqrt(random()) * 0.92;
    }
    const envelope = treeRadius(heightRatio);
    const radius = envelope * radialRatio * CONFIG.tree.volumeRadius;
    const bough = 1 + Math.sin(angle * 5 + heightRatio * 38) * CONFIG.tree.organic * 2.6
      + Math.sin(angle * 9 - heightRatio * 21) * CONFIG.tree.organic * 0.9;
    const branchSag = branch >= 0 ? 0.010 + 0.018 * (0.5 + 0.5 * Math.sin(branch * 2.1 + tier * 1.7)) : 0;
    const droop = tiered
      ? CONFIG.tree.tierDrop * Math.pow(radialRatio, 1.55) + (outer ? 0.025 * (1 - heightRatio) : 0) + branchSag * radialRatio
      : 0;
    positions.push(
      Math.cos(angle) * radius * bough,
      CONFIG.tree.baseY + heightRatio * CONFIG.tree.height - droop + random.gaussian() * CONFIG.tree.volumeHeightJitter,
      Math.sin(angle) * radius * bough,
    );
    if (tiered && radialRatio > 0.42) microCandidates.push(index);
    const rareHighlight = outer && random() < 0.036;
    const pointSize = random.range(...CONFIG.tree.pointSize.volume) * (outer ? 1.02 : 1.04) * (rareHighlight ? 1.34 : 1);
    sizes.push(pointSize);
    phases.push(random());
    const rimLight = outer ? Math.pow(0.5 + 0.5 * Math.cos(angle - 0.65), 2) : 0;
    const tipLight = outer ? Math.pow(clamp01((radialRatio - 0.68) / 0.35), 1.3) : 0;
    const upwardSnow = outer ? Math.pow(0.5 + 0.5 * Math.sin(angle + 0.35), 2) : 0;
    const layerAlpha = random.range(...CONFIG.tree.alpha.volume) * (tiered ? (outer ? 1.35 + rimLight * (0.85 + tipLight * 0.25) + upwardSnow * tipLight * 0.16 : 1.02) : 0.88) * (rareHighlight ? 1.30 : 1);
    alphas.push(layerAlpha);
    color.copy(random.pick(palette)).multiplyScalar(random.range(0.74, 1.02));
    if (rareHighlight) color.lerp(champagne, 0.12);
    if (outer) color.lerp(snowLight, upwardSnow * tipLight * 0.06);
    colors.push(color.r, color.g, color.b);
  }
  return { positions, sizes, phases, alphas, colors, microCandidates };
}

function createRibbonPoints(random, count, palette, echo = false, branchSpec = null) {
  const positions = [], sizes = [], phases = [], alphas = [], colors = [], selectedPoints = [];
  let alphaBefore = 0;
  const color = new THREE.Color();
  const ice = new THREE.Color('#ffffff');
  for (let index = 0; index < count; index += 1) {
    const heightRatio = Math.pow(random(), 1.10);
    const layer = echo ? index % 2 : 0;
    const radiusScale = echo ? CONFIG.tree.echoRadius[layer] : 1;
    const phaseOffset = echo ? (layer === 0 ? -0.065 : 0.075) : 0;
    const center = helixPoint(heightRatio, radiusScale, phaseOffset);
    const branchPoint = branchSpec && !echo && inCrownSample(heightRatio, branchSpec) ? crownBranchPoint(heightRatio, branchSpec) : null;
    const targetCenter = branchPoint?.position || center;
    const targetAngle = branchPoint?.angle ?? (CONFIG.tree.phase + (heightRatio * CONFIG.tree.turns + Math.sin(heightRatio * TAU * 1.7) * 0.025) * TAU + phaseOffset);
    const radialX = Math.cos(targetAngle);
    const radialZ = Math.sin(targetAngle);
    const widthVariation = 0.78 + 0.22 * Math.sin(heightRatio * 31.0 + layer * 1.7);
    const radialJitter = random.gaussian() * CONFIG.tree.ribbonRadialWidth * (echo ? 0.68 : 1) * widthVariation;
    const verticalJitter = random.gaussian() * CONFIG.tree.ribbonVerticalWidth * (0.62 + (1 - heightRatio) * 0.38) * widthVariation;
    positions.push(
      targetCenter.x + radialX * radialJitter,
      targetCenter.y + verticalJitter,
      targetCenter.z + radialZ * radialJitter,
    );
    sizes.push(random.range(...(echo ? CONFIG.tree.pointSize.echo : CONFIG.tree.pointSize.ribbon)));
    phases.push(random());
    const lightVariation = 0.76 + 0.24 * Math.sin(heightRatio * 27.0 + layer * 2.2);
    alphas.push(random.range(...(echo ? CONFIG.tree.alpha.echo : CONFIG.tree.alpha.ribbon)) * lightVariation);
    if (branchPoint) { selectedPoints.push({ index, local: branchPoint.local, segment: branchPoint.segment }); alphaBefore += alphas[index]; }
    color.copy(random.pick(palette)).lerp(ice, heightRatio * 0.16).multiplyScalar(random.range(0.88, 1.12));
    colors.push(color.r, color.g, color.b);
  }
  const alphaAfter = alphaBefore;
  return { positions, sizes, phases, alphas, colors, crown: { selectedPointCount: selectedPoints.length, alphaBefore, alphaAfter } };
}

function createRibbonMesh(random, radiusScale, widthScale, opacity, palette, phaseOffset = 0, branchSpec = null) {
  const segments = 680;
  const positions = [], scatter = [], delays = [], uvs = [], colors = [], indices = [];
  let selectedVertices = 0;
  const color = new THREE.Color();
  for (let index = 0; index <= segments; index += 1) {
    const heightRatio = index / segments;
    const center = helixPoint(heightRatio, radiusScale, phaseOffset);
    const branchPoint = branchSpec && inCrownSample(heightRatio, branchSpec) ? crownBranchPoint(heightRatio, branchSpec) : null;
    const targetCenter = branchPoint?.position || center;
    if (branchPoint) selectedVertices += 2;
    const halfWidth = CONFIG.tree.ribbonMeshWidth * widthScale * (0.60 + (1 - heightRatio) * 0.40) * 0.5;
    const scattered = scatterPosition(random);
    const delay = random();
    color.copy(palette[index % palette.length]);
    for (let side = 0; side < 2; side += 1) {
      positions.push(targetCenter.x, targetCenter.y + (side === 0 ? -halfWidth : halfWidth), targetCenter.z);
      scatter.push(scattered.x, scattered.y, scattered.z);
      delays.push(delay);
      uvs.push(heightRatio, side);
      colors.push(color.r, color.g, color.b);
    }
    if (index < segments) {
      const start = index * 2;
      indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aScatter', new THREE.Float32BufferAttribute(scatter, 3));
  geometry.setAttribute('aDelay', new THREE.Float32BufferAttribute(delays, 1));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGather: { value: 0 },
      uOpacity: { value: opacity },
      uGlobalFade: { value: 1 },
      uGatherDelay: { value: CONFIG.tree.gatherDelay },
      uGatherWindow: { value: CONFIG.tree.gatherWindow },
      uScatterArc: { value: CONFIG.tree.scatterArc },
      uCrownEnabled: { value: branchSpec ? 1 : 0 },
      uCrownRange: { value: new THREE.Vector2(branchSpec?.minHeight || 0, branchSpec?.maxHeight || 0) },
      uCrownOpacityCompensation: { value: branchSpec?.meshOpacityCompensation || 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aScatter;
      attribute float aDelay;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uGather;
      uniform float uGatherDelay;
      uniform float uGatherWindow;
      uniform float uScatterArc;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vLocal;
      void main() {
        float local = clamp((uGather - aDelay * uGatherDelay) / uGatherWindow, 0.0, 1.0);
        local = local * local * (3.0 - 2.0 * local);
        vec3 p = mix(aScatter, position, local);
        float arc = sin(local * 3.14159265);
        p.xz += vec2(-aScatter.z, aScatter.x) * arc * uScatterArc;
        p.x += sin(uTime * 0.37 + aDelay * 6.2831853) * 0.018 * local;
        vUv = uv;
        vColor = aColor;
        vLocal = local;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uGlobalFade;
      uniform float uCrownEnabled;
      uniform vec2 uCrownRange;
      uniform float uCrownOpacityCompensation;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vLocal;
      void main() {
        float edge = pow(max(0.0, sin(vUv.y * 3.14159265)), 1.7);
        float ends = smoothstep(0.0, 0.025, vUv.x) * (1.0 - smoothstep(0.975, 1.0, vUv.x));
        float filament = 0.84 + 0.16 * sin(vUv.x * 220.0 + uTime * 0.32);
        float alpha = uOpacity * edge * ends * filament * vLocal * vLocal * uGlobalFade;
        if (uCrownEnabled > 0.5 && vUv.x >= uCrownRange.x && vUv.x <= uCrownRange.y) {
          float branchPart = fract((vUv.x - uCrownRange.x) / (uCrownRange.y - uCrownRange.x) * 3.0);
          float branchEnds = smoothstep(0.0, 0.08, branchPart) * (1.0 - smoothstep(0.92, 1.0, branchPart));
          alpha *= branchEnds * uCrownOpacityCompensation;
        }
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  return { mesh, material, crown: { selectedVertices, opacityCompensation: branchSpec?.meshOpacityCompensation || 1 } };
}

function createTopStar() {
  const { outerRadius, innerRadius, offsetY, haloScale, glintScale, haloOpacity } = CONFIG.tree.star;
  const group = new THREE.Group();
  group.position.set(0, CONFIG.tree.baseY + CONFIG.tree.height + offsetY, 0);
  const shape = new THREE.Shape();
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const angle = Math.PI / 2 + index * Math.PI / 5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const gold = new THREE.Color(CONFIG.palette.champagne).multiplyScalar(0.85);
  const starPoints = shape.getPoints().slice(0, 10);
  const facetPositions = [];
  const facetColors = [];
  const facetLight = [1.08, 0.72, 0.92, 0.62, 1.16, 0.76, 1.02, 0.68, 1.12, 0.80];
  const facetColor = new THREE.Color();
  for (let index = 0; index < 10; index += 1) {
    const a = starPoints[index];
    const b = starPoints[(index + 1) % 10];
    facetPositions.push(0, 0, 0, a.x, a.y, 0, b.x, b.y, 0);
    facetColor.copy(gold).multiplyScalar(facetLight[index]);
    for (let vertex = 0; vertex < 3; vertex += 1) facetColors.push(facetColor.r, facetColor.g, facetColor.b);
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(facetPositions, 3));
  starGeometry.setAttribute('color', new THREE.Float32BufferAttribute(facetColors, 3));
  const fillMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const star = new THREE.Mesh(starGeometry, fillMaterial);
  star.renderOrder = 5;
  group.add(star);

  const outlineMaterial = new THREE.LineBasicMaterial({
    color: new THREE.Color('#fff2cf').multiplyScalar(1.35),
    transparent: true, opacity: 0, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(shape.getPoints()), outlineMaterial);
  outline.renderOrder = 6;
  group.add(outline);

  const haloTexture = createRadialTexture();
  const haloMaterial = new THREE.SpriteMaterial({
    map: haloTexture, color: CONFIG.palette.champagne, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Sprite(haloMaterial);
  halo.scale.setScalar(haloScale);
  halo.renderOrder = 4;
  group.add(halo);

  const glintTexture = createRadialTexture({ size: 256, rays: true });
  const glintMaterial = new THREE.SpriteMaterial({
    map: glintTexture, color: '#fff0c9', transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const glint = new THREE.Sprite(glintMaterial);
  glint.scale.setScalar(glintScale);
  glint.renderOrder = 7;
  group.add(glint);

  return {
    group,
    instanceCount: 1,
    update(time, gather, camera, fade = 1, story = null) {
      const storyActive = story && story.storyProgress < 0.9999;
      const gatheredAppear = smoothstep((gather - 0.56) / 0.44) * fade;
      const appear = storyActive ? Math.max(gatheredAppear, 1 - smoothstep(story.storyProgress)) : gatheredAppear;
      const breath = 0.96 + Math.sin(time * 0.8) * 0.04;
      group.scale.setScalar(Math.max(0.001, appear * breath * (storyActive ? story.scale : 1)));
      if (storyActive) group.position.copy(story.actorWorld);
      else {
        group.position.x = 0;
        group.position.z = 0;
        group.position.y = CONFIG.tree.baseY + CONFIG.tree.height + offsetY + Math.sin(time * 0.55) * CONFIG.tree.star.floatAmount;
      }
      group.lookAt(camera.position);
      fillMaterial.opacity = appear * 0.68;
      outlineMaterial.opacity = appear * 0.68;
      haloMaterial.opacity = appear * haloOpacity;
      glintMaterial.opacity = appear * CONFIG.tree.star.glintOpacity;
    },
    dispose() {
      star.geometry.dispose();
      outline.geometry.dispose();
      fillMaterial.dispose();
      outlineMaterial.dispose();
      haloMaterial.dispose();
      glintMaterial.dispose();
      haloTexture.dispose();
      glintTexture.dispose();
    },
  };
}

function hashValues(values) {
  let hash = 2166136261;
  for (const value of values) hash = Math.imul(hash ^ Math.round(value * 1000000), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function layerEvidence(name, layer) {
  const attributes = layer.points.geometry.attributes;
  const count = attributes.position.count;
  const heightProfile = Array.from({ length: CONFIG.tree.tierCount }, () => ({ count: 0, alpha: 0 }));
  const radialProfile = Array.from({ length: 4 }, () => ({ count: 0, alpha: 0 }));
  let alphaWeightedSum = 0;
  for (let index = 0; index < count; index += 1) {
    const x = attributes.position.getX(index), y = attributes.position.getY(index), z = attributes.position.getZ(index), alpha = attributes.aAlpha.getX(index);
    const h = clamp01((y - CONFIG.tree.baseY) / CONFIG.tree.height);
    const radius = Math.max(treeRadius(h), 0.001);
    const radial = Math.hypot(x, z) / radius;
    const heightBin = Math.min(CONFIG.tree.tierCount - 1, Math.floor(h * CONFIG.tree.tierCount));
    const radialBin = Math.min(3, Math.floor(radial * 2.5));
    heightProfile[heightBin].count += 1; heightProfile[heightBin].alpha += alpha;
    radialProfile[radialBin].count += 1; radialProfile[radialBin].alpha += alpha;
    alphaWeightedSum += alpha;
  }
  return {
    name, count, alphaWeightedSum, heightProfile, radialProfile,
    fingerprints: {
      position: hashValues(attributes.position.array), scatter: hashValues(attributes.aScatter.array), size: hashValues(attributes.aSize.array), phase: hashValues(attributes.aPhase.array), color: hashValues(attributes.aColor.array),
    },
  };
}

function meshEvidence(name, ribbon) {
  const attributes = ribbon.mesh.geometry.attributes;
  return { name, vertices: attributes.position.count, triangles: ribbon.mesh.geometry.index.count / 3, fingerprints: { position: hashValues(attributes.position.array), scatter: hashValues(attributes.aScatter.array), delay: hashValues(attributes.aDelay.array), color: hashValues(attributes.aColor.array) } };
}

export function createTree(scene, quality, { branchesEnabled = false } = {}) {
  const random = createRandom(CONFIG.seed);
  const group = new THREE.Group();
  scene.add(group);
  const palette = CONFIG.palette.silver.map((hex) => new THREE.Color(hex));
  const ribbonPalette = CONFIG.palette.ribbon.map((hex) => new THREE.Color(hex));
  const materials = [];
  const ribbonMaterials = [];
  const layerEvidences = [];
  const meshEvidences = [];
  const crownSpec = createCrownBranchSpec();

  const addLayer = (data, glint = false, name = 'unknown') => {
    const layer = createPointLayer({ ...data, random, glint });
    group.add(layer.points);
    materials.push(layer.material);
    layerEvidences.push(layerEvidence(name, layer));
    return layer;
  };

  const volume = createVolume(random, quality.tree.volume, palette);
  const microdetail = createTreeMicrodetail(group, volume, random, quality);
  addLayer(volume, false, 'volume');
  const ribbonData = createRibbonPoints(random, quality.tree.ribbon, ribbonPalette, false, branchesEnabled ? crownSpec : null);
  addLayer(ribbonData, false, 'ribbon');
  addLayer(createRibbonPoints(random, quality.tree.echo, palette, true), false, 'echo');

  const glintSource = createRibbonPoints(random, quality.tree.glints, ribbonPalette);
  glintSource.sizes = glintSource.sizes.map(() => random.range(...CONFIG.tree.pointSize.glints));
  glintSource.alphas = glintSource.alphas.map(() => random.range(...CONFIG.tree.alpha.glints));
  addLayer(glintSource, true, 'glints');

  const ribbonSettings = [
    [1, 1, CONFIG.tree.ribbonOpacity[0], 0],
    [CONFIG.tree.echoRadius[0], 0.72, CONFIG.tree.ribbonOpacity[1], -0.065],
    [CONFIG.tree.echoRadius[1], 0.52, CONFIG.tree.ribbonOpacity[2], 0.075],
  ];
  let crownMesh = { selectedVertices: 0, opacityCompensation: 1 };
  for (const [index, [radius, width, opacity, phase]] of ribbonSettings.entries()) {
    const ribbon = createRibbonMesh(random, radius, width, opacity, ribbonPalette, phase, branchesEnabled && index === 0 ? crownSpec : null);
    group.add(ribbon.mesh);
    ribbonMaterials.push(ribbon.material);
    if (index === 0) crownMesh = ribbon.crown;
    meshEvidences.push(meshEvidence(`mesh-${index}`, ribbon));
  }

  const star = createTopStar();
  scene.add(star.group);
  const count = Object.values(quality.tree).reduce((sum, value) => sum + value, 0);

  return {
    group,
    topStar: star,
    count,
    microCapacity: microdetail.capacity,
    get activeMicroParticles() { return microdetail.activeChildren; },
    get effectiveMicroParticles() { return microdetail.effectiveChildren; },
    get visibleMicroClusters() { return microdetail.visibleClusters; },
    getDiagnostics() {
      return {
        crown: {
          enabled: branchesEnabled,
          tier: crownSpec.tier,
          branch: crownSpec.branch,
          branchAngle: crownSpec.branchAngle,
          azimuthDegrees: crownSpec.branchAngle / TAU * 360,
          heightRange: [crownSpec.minHeight, crownSpec.maxHeight],
          segmentCount: crownSpec.segmentCount,
          selectedPointCount: ribbonData.crown.selectedPointCount,
          selectedAlphaBefore: ribbonData.crown.alphaBefore,
          selectedAlphaAfter: ribbonData.crown.alphaAfter,
          selectedMeshVertices: crownMesh.selectedVertices,
          meshOpacityCompensation: crownMesh.opacityCompensation,
          modifiedLayers: branchesEnabled ? ['ribbon', 'mesh-0'] : [],
          expandedToSecondLayer: false,
        },
        particleCount: count,
        layers: layerEvidences,
        meshes: meshEvidences,
        microdetail: microdetail.getDiagnostics(),
      };
    },
    update(time, gather, camera, motionScale = 1, microDetail = 0, detailPost = 0, skyStory = null) {
      const globalFade = 1 - detailPost * 0.997;
      group.rotation.y = time * CONFIG.tree.spinSpeed * motionScale;
      group.rotation.z = Math.sin(time * 0.31) * 0.004 * motionScale;
      const breath = 1 + Math.sin(time * CONFIG.tree.breathSpeed) * CONFIG.tree.breathAmount * motionScale;
      group.scale.setScalar(breath);
      for (const material of materials) {
        material.uniforms.uTime.value = time;
        material.uniforms.uGather.value = gather;
        material.uniforms.uMicroDetail.value = microDetail;
        material.uniforms.uGlobalFade.value = globalFade;
        material.uniforms.uStoryResponse.value = skyStory?.aftermathWeight || 0;
      }
      for (const material of ribbonMaterials) {
        material.uniforms.uTime.value = time;
        material.uniforms.uGather.value = gather;
        material.uniforms.uGlobalFade.value = globalFade;
      }
      star.update(time, gather, camera, globalFade, skyStory);
      microdetail.update(time, gather, camera, microDetail * globalFade);
    },
    setPixelRatio(pixelRatio, viewportHeight) {
      const sizeScale = Math.pow(viewportHeight / 900, 0.18);
      for (const material of materials) {
        material.uniforms.uPixelRatio.value = pixelRatio;
        material.uniforms.uSizeScale.value = sizeScale;
      }
      microdetail.setPixelRatio(pixelRatio, viewportHeight);
    },
    dispose() {
      group.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) object.material.dispose();
      });
      star.dispose();
      scene.remove(group, star.group);
    },
  };
}
