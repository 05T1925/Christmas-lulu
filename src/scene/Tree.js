import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp01, createRandom, smoothstep } from '../utils/random.js';
import { createRadialTexture } from '../utils/textures.js';
import { createTreeMicrodetail } from './TreeMicrodetail.js';
import { windGustAt } from './Wind.js';
import { makeSpruce } from './Spruce.js';
import { meshCenter, ribbonCenter, sculptVolumePositions, treeStyleDiagnostics } from './VisualVariants.js';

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
  uniform vec2 uFlow; // shared envelope, asymmetric path flag
#ifdef USE_SHED
  attribute float aShedSource;
  uniform vec4 uShedEvents;
  uniform vec2 uShedWind;
  uniform vec4 uAnswer; // branch tip in tree space + scene age, -1 while idle
#endif
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float local = clamp((uGather - aPhase * uGatherDelay) / uGatherWindow, 0.0, 1.0);
    local = local * local * (3.0 - 2.0 * local);
    float wave = uFlow.x;
    float band = 0.0;
    if (wave > 0.0) {
      band = floor(min(aPhase * 3.0, 2.999));
      local += wave * 0.348 * (1.0 - band) * local * (1.0 - local);
    }
    vec3 p = mix(aScatter, position, local);
    float arc = sin(local * 3.14159265);
    p.xz += vec2(-aScatter.z, aScatter.x) * arc * uScatterArc;
    float crest = 0.0;
    if (wave > 0.0) {
      float h = 0.64 * aScatter.y + 0.32 * position.y;
      float bank = smoothstep(-0.18, 0.18, h);
      float travel = wave * (1.0 - 0.18 * band);
      float crosswind = (1.0 - 2.0 * bank) * travel;
      p.x += crosswind * (0.58 + 0.28 * sin(p.z + h));
      float sweep = (uGather - 0.5) * 2.6;
      float x = 0.94*p.x + 0.30*p.z + sweep;
      float path, spread;
      if (uFlow.y < 0.5) {
        float bend = 0.72*sin(1.38*x) + 0.21*cos(0.81*x + 0.55*p.z);
        path = mix(-0.47 - bend*0.75, 0.54 + bend, bank);
        spread = 0.09*h + 0.17*sin(12.0*aPhase + 0.84*x);
        crest = travel * (0.4 + 0.6*smoothstep(0.26, 0.84, abs(bend)));
      } else {
        // A wide rising bow and a lower, delayed eddy. They pass at different depths.
        float trail = sin(11.7*aPhase + 0.73*x);
        p.z += crosswind * (0.53 + 0.21*trail);
        x = 0.88*p.x + 0.47*p.z + sweep;
        float low = -0.38 - 0.92*sin(1.32*x - 0.16 + 0.18*sweep) + 0.21*x;
        float high = 0.35 + 1.12*sin(1.04*x + 0.22) - 0.14*x + 0.11*p.z;
        path = mix(low,high,bank);
        spread = 0.074*h + trail*(0.13 + 0.048*abs(x)) + 0.063*sin(2.7*x + h);
        crest = travel * (0.24 + 0.46*smoothstep(0.24, 1.18, abs(path)));
      }
      // The slowest tail stays loose, so the mid-pose is powder rather than two tubes.
      float compression = 0.985 - 0.065*band - 0.32*step(0.82,aPhase);
      p.y = mix(p.y, path + spread, wave*compression);
    }

    float phase = aPhase * 6.2831853;
    vec3 drift = vec3(
      sin(uTime * 0.37 + phase * 1.7),
      cos(uTime * 0.29 + phase * 1.3),
      sin(uTime * 0.31 + phase * 2.1)
    );
    p += drift * uOrganic * local;
    p += uScatterWind * (1.0 - local) * (0.42 + 0.58 * sin(uTime * uScatterWindSpeed + phase));
    p.xz *= 1.0 + sin(uTime * 0.72) * 0.006 * local;

#ifdef USE_SHED
    float shedBirth = aShedSource < 1.5 ? uShedEvents.x : uShedEvents.y;
    float shedAge = (uTime - shedBirth) / uShedEvents.z;
    float shedWeight = 0.0;
    if (aShedSource > 0.5) {
      shedWeight = step(0.0, shedAge) * (1.0 - step(1.0, shedAge)) * smoothstep(0.0, 0.08, shedAge) * uShedEvents.w;
      vec2 powderSpread = vec2(sin(aPhase * 6.2831853), cos(aPhase * 6.2831853)) * shedAge * 0.10;
      vec3 powder = position;
      powder.xz += uShedWind * shedAge * 0.52 + powderSpread;
      powder.y -= shedAge * shedAge * 0.88;
      p = mix(p, powder, shedWeight);
    }
    // Borrow a small subset of the existing dust pool. Their departure lags
    // vary; the weight returns continuously to the settled canopy afterwards.
    float reply = 0.;
    if (uAnswer.w >= 0. && gl_VertexID < 44) {
      float a = clamp((uAnswer.w - .38*aPhase)/(1.22+.34*fract(phase*7.7)),0.,1.);
      reply = smoothstep(0.,.115,a)*(1.-smoothstep(.52,1.,a));
      vec2 spread = vec2(cos(phase),sin(phase*3.))* (.048+.118*a);
      vec3 slip = uAnswer.xyz + vec3(spread.x,.044+.043*sin(phase*7.),spread.y);
      slip.xz += uShedWind*(.044*a+.31*a*a)+.086*a*sin(vec2(10.,6.)*a+phase);
      slip.y -= (.74+.52*fract(phase*3.1))*a*a+.11*a;
      if(a>0. && a<1.) p=slip;
    }
#endif
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float depth = max(-mv.z, 1.0);
    float size = aSize * uPixelRatio * uSizeScale * (uPointScale / depth);
    gl_PointSize = clamp(size * mix(1.18, 1.0, local) * (1.0 + crest * 0.14), 0.65 * uPixelRatio, 5.2 * uPixelRatio);
    gl_Position = projectionMatrix * mv;

    float depthFade = 1.0 - smoothstep(12.0, 25.0, depth) * 0.42;
    float twinkle = 0.88 + 0.12 * sin(uTime * (0.42 + aPhase * 0.36) + phase * 3.0);
    float treeH = clamp((position.y + 2.15) / 4.85, 0.0, 1.0);
    float spiralWave = pow(max(0.0, sin(treeH * 6.4 - uTime * 0.68 + atan(position.z, position.x + 0.0001) * 0.85)), 4.0) * smoothstep(0.62, 0.98, local);
    vec2 ndc = gl_Position.xy / max(gl_Position.w, 0.001);
    float onScreen = step(abs(ndc.x), 1.08) * step(abs(ndc.y), 1.08);
    float micro = aMicro * uMicroDetail * onScreen * smoothstep(uMinPixel, uFullPixel, size);
    float storyRim = smoothstep(0.65, 1.85, length(position.xz)) * smoothstep(-2.1, 2.6, position.y);
    vAlpha = aAlpha * depthFade * twinkle * (1.0 + spiralWave * 0.16) * mix(1.06, 1.0, local) * (1.0 - micro * uParentFade) * uGlobalFade * (1.0 + uStoryResponse * storyRim * 0.18);
#ifdef USE_SHED
    vAlpha *= mix(1.0, 1.0 - smoothstep(0.28, 1.0, shedAge), shedWeight);
#endif
    vec3 flowTint = mix(vec3(0.26, 0.62, 0.72), vec3(0.76, 0.56, 0.30), smoothstep(0.32, 0.76, aPhase));
    vColor = aColor * (vec3(1.0) + flowTint * crest + vec3(0.11, 0.16, 0.20) * spiralWave);
#ifdef USE_SHED
    if(reply>0.) {
      gl_PointSize=uPixelRatio*(1.24+2.1*fract(phase*4.2));
      vAlpha=.72*reply; vColor=vec3(.72,.84,1.);
    }
#endif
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

function createPointLayer({ positions, sizes, phases, alphas, colors, micro, random, glint = false, shedding = false }) {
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
    defines: shedding ? { USE_SHED: 1 } : {},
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
      uFlow: { value: new THREE.Vector2() },
    },
    vertexShader: pointVertexShader,
    fragmentShader: glint ? glintFragmentShader : pointFragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  if (shedding) {
    material.uniforms.uShedEvents = { value: new THREE.Vector4(-1000, -1000, 2.2, 0) };
    material.uniforms.uShedWind = { value: new THREE.Vector2() };
    material.uniforms.uAnswer = { value: new THREE.Vector4(0,0,0,-1) };
  }
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = glint ? 3 : 1;
  return { points, material };
}

function createVolume(random, count, palette, style, form) {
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
  const baseColorHash = hashValues(colors);
  sculptVolumePositions(positions, style, form);
  const relayered = style === 'frost' && form !== 'frost';
  if (relayered) {
    // The ridge and its shadow are baked in branch space. They rotate with the tree.
    for (let j = 0; j < positions.length; j += 3) {
      const x = positions[j], z = positions[j + 2], r = Math.hypot(x, z);
      const low = 1 - smoothstep(((positions[j + 1] - CONFIG.tree.baseY) / CONFIG.tree.height - .28) / .31);
      const face = (z - x * .42) / Math.max(.25, r);
      const edge = smoothstep((r - .38) / .77);
      const gain = form === 'fan' ? .12 + .32 * face + .18 * edge * Math.max(0, face) : .18 + .27 * face;
      for (let c = 0; c < 3; c++) colors[j + c] *= 1 + low * edge * gain;
    }
  }
  if (style !== 'baseline') {
    microCandidates.length = 0;
    for (let index = 0; index < count; index += 1) {
      const offset = index * 3, x = positions[offset], y = positions[offset + 1], z = positions[offset + 2];
      const h = clamp01((y - CONFIG.tree.baseY) / CONFIG.tree.height);
      if (Math.hypot(x, z) / Math.max(treeRadius(h), 0.001) > 0.42) microCandidates.push(index);
    }
  }
  return { positions, sizes, phases, alphas, colors, microCandidates, baseColorHash, relayered };
}

function createRibbonPoints(random, count, palette, echo = false, branchSpec = null, style = 'baseline') {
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
    const styledCenter = branchPoint ? null : ribbonCenter(heightRatio, radiusScale, phaseOffset, index, style, center);
    const targetCenter = branchPoint?.position || styledCenter.position;
    const targetAngle = branchPoint?.angle ?? (styledCenter.usesFallback
      ? CONFIG.tree.phase + (heightRatio * CONFIG.tree.turns + Math.sin(heightRatio * TAU * 1.7) * 0.025) * TAU + phaseOffset
      : styledCenter.angle);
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

function createRibbonMesh(random, radiusScale, widthScale, opacity, palette, phaseOffset, branchSpec, style, relayered) {
  const segments = 680;
  const positions = [], scatter = [], delays = [], uvs = [], colors = [], indices = [];
  let selectedVertices = 0;
  const color = new THREE.Color();
  for (let index = 0; index <= segments; index += 1) {
    const heightRatio = index / segments;
    const center = helixPoint(heightRatio, radiusScale, phaseOffset);
    const branchPoint = branchSpec && inCrownSample(heightRatio, branchSpec) ? crownBranchPoint(heightRatio, branchSpec) : null;
    const targetCenter = branchPoint?.position || meshCenter(heightRatio, radiusScale, phaseOffset, style, center);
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
    const cells = CONFIG.tree.tierCount * CONFIG.tree.branchCount;
    const crossing = Math.floor(index * cells / segments) !== Math.min(cells - 1, Math.floor((index + 1) * cells / segments));
    if (index < segments && (!relayered || !crossing)) {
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
      uTreeStyle: { value: style === 'frost' ? 1 : style === 'sculpture' ? 2 : 0 },
      uTreeMeshScale: { value: style === 'frost' ? 0.28 : style === 'sculpture' ? 0.38 : 1 },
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
      uniform float uTreeStyle;
      uniform float uTreeMeshScale;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vLocal;
      void main() {
        float edge = pow(max(0.0, sin(vUv.y * 3.14159265)), 1.7);
        float ends = smoothstep(0.0, 0.025, vUv.x) * (1.0 - smoothstep(0.975, 1.0, vUv.x));
        float filament = 0.84 + 0.16 * sin(vUv.x * 220.0 + uTime * 0.32);
        float alpha = uOpacity * edge * ends * filament * vLocal * vLocal * uGlobalFade;
        if (uTreeStyle > 0.5) {
          float cells = uTreeStyle < 1.5 ? 56.0 : 30.0;
          float branchPart = fract(vUv.x * cells);
          float branchEnds = smoothstep(0.0, 0.10, branchPart) * (1.0 - smoothstep(0.90, 1.0, branchPart));
          float apex = smoothstep(0.80, 0.95, vUv.x);
          alpha *= mix(branchEnds, 1.0, apex) * mix(uTreeMeshScale, 1.0, apex);
        }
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

function createTopStar(starlight, form, mobile = false) {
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
  const rays = { value: new THREE.Vector3() };
  const starTime = { value: 0 };
  const starView = new THREE.Vector3();
  if (starlight) {
    // Keep the original sprite sample at its original world size. Only its newly
    // transparent margins carry the diffraction tails. No new sprite or pass.
    glintMaterial.customProgramCacheKey = () => 'winter-post-star-10e';
    glintMaterial.onBeforeCompile = shader => {
      shader.uniforms.uStarRays = rays;
      shader.uniforms.uStarTime = starTime;
      shader.vertexShader = `uniform vec3 uStarRays;\n` + shader.vertexShader.replace(
        'mvPosition.xy += rotatedPosition;',
        'mvPosition.xy += rotatedPosition * (uStarRays.x > 0. ? 1.82 : 1.);');
      shader.fragmentShader = `uniform vec3 uStarRays; uniform float uStarTime;\n` + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
        vec2 st = (vMapUv - .5) * (uStarRays.x > 0. ? 1.82 : 1.);
        vec2 q = abs(st * 2.);
        vec4 original = texture2D(map, clamp(st+.5,0.,1.));
        diffuseColor *= original * step(max(q.x,q.y),1.);
        if (uStarRays.x > 0.) {
          vec2 aa = max(fwidth(st)*1.74,vec2(.002));
          float r = length(q);
          float feather = smoothstep(.31,.48,r);
          vec2 reach = max(vec2(.51),uStarRays.yz);
          vec2 taper = (1.-smoothstep(vec2(.49),reach,q))*smoothstep(vec2(.52),vec2(.82),reach);
          vec2 beam = (1.-smoothstep(vec2(.0),aa.yx+vec2(.024,.018)*taper,q.yx))*taper;
          vec2 soft = exp(-q.yx*19.)*taper*taper;
          // Delicate 45-deg secondary frost diffraction spokes + subtle corona shimmer
          vec2 dq = abs(vec2(st.x + st.y, st.x - st.y) * 1.41421356);
          float diagReach = min(min(reach.x, reach.y) * .56, .88);
          vec2 dTaper = (1.-smoothstep(vec2(.16), vec2(max(.22, diagReach)), dq)) * smoothstep(.20, .55, diagReach);
          float dPulse = .84 + .16 * sin(uStarTime * 1.15 + r * 3.8);
          vec2 dBeam = (1.-smoothstep(vec2(.0), aa + vec2(.012,.012)*dTaper, dq.yx)) * dTaper * dPulse;
          float corona = exp(-pow((r - .30) * 5.6, 2.)) * (.048 + .018 * sin(uStarTime * .82));
          float glimmer = (dot(beam,vec2(.61,.43))+dot(soft,vec2(.125,.085))+dot(dBeam,vec2(.22,.22))+corona) * feather * uStarRays.x * opacity;
          vec3 metal = mix(vec3(1.,.764,.415),vec3(.78,.915,1.),smoothstep(.48,1.55,r));
          float sum = diffuseColor.a+glimmer;
          diffuseColor.rgb = mix(diffuseColor.rgb,metal,glimmer/max(sum,.00001));
          diffuseColor.a = min(1.,sum);
        }`);
    };
  }
  const minimal = form === 'C';
  if (form !== 'A') {
    // Keep the compact C crown readable at the opening distance while
    // retaining the restrained silhouette used by the other star forms.
    // Keep the compact crown legible on narrow screens without adding a pass.
    star.scale.setScalar((minimal ? .38 : .67) * (mobile ? 1.10 : 1));
    outline.scale.copy(star.scale); outline.visible = !minimal;
    fillMaterial.color.set('#fff7ee');
    glintMaterial.color.set('#fff2df');haloMaterial.color.set('#ffe8c9');
    for(let i=0;i<facetColors.length;i+=3){
      const f = minimal ? 2.2 : .44+facetLight[Math.floor(i/9)%10]*.78;
      starGeometry.attributes.color.setXYZ(i/3,f,f*.895,f*.74);
    }
    if (starlight) {
      const baseCompile = glintMaterial.onBeforeCompile;
      glintMaterial.customProgramCacheKey=()=>`silver-tip-${form}`;
      glintMaterial.onBeforeCompile=shader=>{
        baseCompile(shader);
        shader.fragmentShader=shader.fragmentShader.replace('smoothstep(.31,.48,r)','smoothstep(.06,.22,r)')
          .replace('vec2(.024,.018)','vec2(.008,.006)').replace('vec2(.61,.43)','vec2(.37,.32)')
          .replace('vec3(1.,.764,.415)','vec3(1.,.885,.706)')
          .replace('float sum = diffuseColor.a+glimmer;', 'glimmer+=opacity*(1.6*exp(-r*r*43.)+.092*exp(-r*r*5.)); float sum = diffuseColor.a+glimmer;');
      };
    }
  }
  const glint = new THREE.Sprite(glintMaterial);
  const glintBaseScale = glintScale * (form==='A'?1:(form==='C'?.94:.78)) * (mobile ? 1.08 : 1);
  glint.scale.setScalar(glintBaseScale);
  glint.renderOrder = 7;
  group.add(glint);

  return {
    group,
    instanceCount: 1,
    get rays() { return rays.value.toArray(); },
    update(time, gather, camera, fade = 1, story = null, light = 0, openingBurst = 0) {
      const storyActive = story && story.storyProgress < 0.9999;
      const gatheredAppear = smoothstep((gather - 0.56) / 0.44) * fade;
      const appear = storyActive ? Math.max(gatheredAppear, 1 - smoothstep(story.storyProgress)) : gatheredAppear;
      const breath = 0.96 + Math.sin(time * 0.8) * 0.04;
      const burst = THREE.MathUtils.clamp(openingBurst, 0, 1);
      group.scale.setScalar(Math.max(0.001, appear * breath * (storyActive ? story.scale : 1)));
      if (storyActive) group.position.copy(story.actorWorld);
      else {
        group.position.x = 0;
        group.position.z = 0;
        group.position.y = CONFIG.tree.baseY + CONFIG.tree.height + offsetY + Math.sin(time * 0.55) * CONFIG.tree.star.floatAmount;
      }
      group.lookAt(camera.position);
      const openingBoost = minimal && light < .001 ? 1.12 : 1;
      halo.scale.setScalar(haloScale * (1 + burst * .28));
      glint.scale.setScalar(glintBaseScale * (1 + burst * .12));
      fillMaterial.opacity = appear * 0.68 * openingBoost * (mobile ? 1.06 : 1);
      outlineMaterial.opacity = appear * 0.68;
      haloMaterial.opacity = appear * haloOpacity * (minimal && light < .001 ? 1.30 : 1) * (mobile ? 1.10 : 1) * (1 + burst * .34);
      glintMaterial.opacity = appear * CONFIG.tree.star.glintOpacity * (minimal && light < .001 ? 1.18 : 1) * (mobile ? 1.06 : 1) * (1 + burst * .16);
      if (starlight && light > 0 && appear > .01) {
        starTime.value = time;
        starView.copy(group.position).applyMatrix4(camera.matrixWorldInverse);
        const ry = glintScale * group.scale.y * .5 * camera.projectionMatrix.elements[5] / Math.max(.001,-starView.z);
        starView.applyMatrix4(camera.projectionMatrix);
        const xRoom = (1.-Math.abs(starView.x)) * camera.aspect;
        const yRoom = 1.-Math.abs(starView.y);
        const guard = smoothstep((Math.min(xRoom,yRoom)-.012)/.065);
        rays.value.set(light*guard, Math.min(1.76,(xRoom-.018)/ry), Math.min(1.28,(yRoom-.018)/ry));
      } else rays.value.set(0,0,0);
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
  const index = ribbon.mesh.geometry.index;
  const rows = attributes.position.count / 2 - 1;
  const linked = new Set();
  for (let i = 0; i < index.count; i += 3) {
    const ids = [index.getX(i), index.getX(i+1), index.getX(i+2)].map(v => Math.floor(v / 2));
    if (Math.max(...ids) > Math.min(...ids)) linked.add(Math.min(...ids));
  }
  const span = row => new THREE.Vector3().fromBufferAttribute(attributes.position, 2 * row);
  const cell = row => Math.min(55, Math.floor(row * 56 / rows));
  const topology = { connectedCrossings: 0, removedCrossings: 0, maxConnected: 0, maxRemoved: 0 };
  for (let row = 0; row < rows; row++) {
    const present = linked.has(row);
    if (cell(row) !== cell(row+1)) topology[present ? 'connectedCrossings' : 'removedCrossings']++;
    const key = present ? 'maxConnected' : 'maxRemoved';
    topology[key] = Math.max(topology[key], span(row).distanceTo(span(row+1)));
  }
  return { name, vertices: attributes.position.count, triangles: index.count / 3, topology,
    fingerprints: { index: hashValues(index.array), position: hashValues(attributes.position.array), scatter: hashValues(attributes.aScatter.array), delay: hashValues(attributes.aDelay.array), color: hashValues(attributes.aColor.array) } };
}

function buildSheddingEvents() {
  const events = [];
  let armed = true, lastBirth = -Infinity;
  for (let time = 0; time <= 3600; time += 0.05) {
    const gust = windGustAt(time);
    if (gust < 0.56) armed = true;
    if (armed && gust >= 0.72 && time >= 9 && time - lastBirth >= 8) {
      const index = events.length;
      events.push({ id: `gust-shed-${String(index + 1).padStart(3, '0')}`, birth: Number(time.toFixed(2)), lifetime: 2.2, sourceIndex: index % 2, sourceMask: 1 << (index % 2) });
      armed = false; lastBirth = time;
    }
  }
  return events;
}

function createBranchShedding(volume, layer, group, enabled) {
  const candidates = volume.microCandidates || [];
  const assignments = new Int8Array(volume.positions.length / 3);
  const sources = [];
  const used = new Set();
  for (const [sourceIndex, targetHeight, targetAngle] of [[0, 0.42, 1.25], [1, 0.62, 1.85]]) {
    let best = -1, bestScore = Infinity;
    for (const index of candidates) {
      const offset = index * 3, x = volume.positions[offset], y = volume.positions[offset + 1], z = volume.positions[offset + 2];
      const h = (y - CONFIG.tree.baseY) / CONFIG.tree.height, angle = Math.atan2(z, x);
      const angleDistance = Math.abs(Math.atan2(Math.sin(angle - targetAngle), Math.cos(angle - targetAngle)));
      const score = Math.abs(h - targetHeight) * 3 + angleDistance;
      if (score < bestScore) { best = index; bestScore = score; }
    }
    if (best < 0) continue;
    const center = new THREE.Vector3().fromArray(volume.positions, best * 3);
    const nearest = candidates.filter((index) => !used.has(index)).map((index) => {
      const offset = index * 3;
      const dx = volume.positions[offset] - center.x, dy = volume.positions[offset + 1] - center.y, dz = volume.positions[offset + 2] - center.z;
      return { index, distance: dx * dx + dy * dy + dz * dz };
    }).sort((a, b) => a.distance - b.distance).slice(0, 6);
    for (const item of nearest) { assignments[item.index] = sourceIndex + 1; used.add(item.index); }
    sources.push({ sourceIndex, parentPointIndex: best, position: center.toArray(), particleIndices: nearest.map((item) => item.index) });
  }
  layer.points.geometry.setAttribute('aShedSource', new THREE.BufferAttribute(assignments, 1));
  const material = layer.material;
  const events = buildSheddingEvents();
  const world = new THREE.Vector3();
  const projected = new THREE.Vector3();
  let diagnostics = { enabled, sources, fixedParticleCount: sources.reduce((sum, source) => sum + source.particleIndices.length, 0), attributeBytes: assignments.byteLength, resourceDelta: { geometries: 0, textures: 0, renderTargets: 0, drawCalls: 0 }, activeParticles: [], activeEvents: [], recentEvents: [], nextEvent: null, coolingSeconds: 8, hysteresis: [0.56, 0.72] };
  return {
    update(time, wind, allow, camera) {
      const births = [-1000, -1000];
      for (const event of events) {
        if (event.birth > time) break;
        births[event.sourceIndex] = event.birth;
      }
      material.uniforms.uShedEvents.value.set(births[0], births[1], 2.2, enabled && allow ? 1 : 0);
      const rotation = group.rotation.y, cos = Math.cos(rotation), sin = Math.sin(rotation);
      material.uniforms.uShedWind.value.set(wind.direction.x * cos - wind.direction.y * sin, wind.direction.x * sin + wind.direction.y * cos);
      const activeEvents = events.filter((event) => time >= event.birth && time <= event.birth + event.lifetime && (enabled && allow));
      const activeParticles = [];
      group.updateMatrixWorld(true);
      for (const source of sources) {
        const age = (time - births[source.sourceIndex]) / 2.2;
        if (!(enabled && allow) || age < 0 || age > 1) continue;
        const phaseEvent = events.find((event) => event.birth === births[source.sourceIndex] && event.sourceIndex === source.sourceIndex);
        for (const particleIndex of source.particleIndices) {
          const offset = particleIndex * 3, phase = volume.phases[particleIndex];
          world.set(
            volume.positions[offset] + material.uniforms.uShedWind.value.x * age * 0.52 + Math.sin(phase * TAU) * age * 0.10,
            volume.positions[offset + 1] - age * age * 0.88,
            volume.positions[offset + 2] + material.uniforms.uShedWind.value.y * age * 0.52 + Math.cos(phase * TAU) * age * 0.10,
          ).applyMatrix4(group.matrixWorld);
          projected.copy(world).project(camera);
          activeParticles.push({ particleIndex, eventId: phaseEvent?.id || null, sourceIndex: source.sourceIndex, age: Number(age.toFixed(4)), world: world.toArray(), screen: [(projected.x * 0.5 + 0.5) * window.innerWidth, (-projected.y * 0.5 + 0.5) * window.innerHeight], alphaScale: Number((1 - THREE.MathUtils.smoothstep(age, 0.28, 1)).toFixed(4)), size: volume.sizes[particleIndex], finite: [...world.toArray(), projected.x, projected.y, projected.z].every(Number.isFinite) });
        }
      }
      diagnostics = { ...diagnostics, activeEvents: activeEvents.map((event) => ({ ...event, age: Number(((time - event.birth) / event.lifetime).toFixed(4)) })), activeParticles, recentEvents: events.filter((event) => event.birth <= time).slice(-4), nextEvent: events.find((event) => event.birth > time) || null, time: Number(time.toFixed(4)), allowed: Boolean(allow), windDirection: wind.direction.toArray() };
    },
    getDiagnostics() { return diagnostics; },
  };
}

export function createTree(scene, quality, { spruce = false, evening, starForm = 'A', starlight = false, branchesEnabled = false, rimeEnabled = true, sheddingEnabled = false, style = 'baseline', form = 'frost' } = {}) {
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
  const styleInfo = treeStyleDiagnostics(style);

  const addLayer = (data, glint = false, name = 'unknown') => {
    const layer = createPointLayer({ ...data, random, glint });
    group.add(layer.points);
    materials.push(layer.material);
    layerEvidences.push(layerEvidence(name, layer));
    return layer;
  };

  const volume = createVolume(random, quality.tree.volume, palette, style, form);
  const canopy = spruce ? makeSpruce(group, quality, evening) : null;
  canopy?.fit(volume,0);
  volume.spruce = !!canopy;
  volume.shedding = true;
  const microdetail = createTreeMicrodetail(group, volume, random, quality, { rimeEnabled, style });
  const volumeLayer = addLayer(volume, false, 'volume');
  const answer = volumeLayer.material.uniforms.uAnswer.value;
  if(canopy)canopy.mat.uniforms.uDetach.value=answer;
  if (volume.relayered) volumeLayer.material.uniforms.uFullPixel.value = microdetail.semanticFullPixel;
  Object.assign(styleInfo, { form, baseColorHash: volume.baseColorHash,
    parentFullPixel: volumeLayer.material.uniforms.uFullPixel.value, childFullPixel: microdetail.semanticFullPixel });
  const ribbonData = createRibbonPoints(random, quality.tree.ribbon, ribbonPalette, false, branchesEnabled ? crownSpec : null, style);
  canopy?.fit(ribbonData,1);
  addLayer(ribbonData, false, 'ribbon');
  const echo = createRibbonPoints(random, quality.tree.echo, palette, true, null, style);
  canopy?.fit(echo,2);
  addLayer(echo, false, 'echo');

  const glintSource = createRibbonPoints(random, quality.tree.glints, ribbonPalette, false, null, style);
  glintSource.sizes = glintSource.sizes.map(() => random.range(...CONFIG.tree.pointSize.glints));
  glintSource.alphas = glintSource.alphas.map(() => random.range(...CONFIG.tree.alpha.glints));
  canopy?.fit(glintSource,3);
  addLayer(glintSource, true, 'glints');
  if (canopy) for (const mat of materials) mat.uniforms.uOrganic.value = .008;

  const ribbonSettings = [
    [1, 1, CONFIG.tree.ribbonOpacity[0], 0],
    [CONFIG.tree.echoRadius[0], 0.72, CONFIG.tree.ribbonOpacity[1], -0.065],
    [CONFIG.tree.echoRadius[1], 0.52, CONFIG.tree.ribbonOpacity[2], 0.075],
  ];
  let crownMesh = { selectedVertices: 0, opacityCompensation: 1 };
  for (const [index, [radius, width, opacity, phase]] of ribbonSettings.entries()) {
    const ribbon = createRibbonMesh(random, radius, width, opacity, ribbonPalette, phase, branchesEnabled && index === 0 ? crownSpec : null, style, volume.relayered);
    group.add(ribbon.mesh);
    ribbonMaterials.push(ribbon.material);
    if (index === 0) crownMesh = ribbon.crown;
    meshEvidences.push(meshEvidence(`mesh-${index}`, ribbon));
  }

  const shedding = createBranchShedding(volume, volumeLayer, group, sheddingEnabled);
  const star = createTopStar(starlight, starForm, quality.tier === 'mobile');
  if (canopy) for(const mat of ribbonMaterials) mat.visible = false;
  scene.add(star.group);
  const count = Object.values(quality.tree).reduce((sum, value) => sum + value, 0);

  return {
    group,
    topStar: star,
    setAway(away){group.visible=star.group.visible=!away;},
    answerAt(camera){
      if(!canopy)return null;
      group.updateMatrixWorld(true);
      const v=new THREE.Vector3(); let nearest=Infinity,best=null;
      for(const {p} of canopy.bases){
        v.copy(p).applyMatrix4(group.matrixWorld);
        const distance=v.distanceTo(camera.position);v.project(camera);
        if(Math.abs(v.x)>.84 || Math.abs(v.y)>.69 || v.z< -1 || v.z>1)continue;
        const score=distance+.92*Math.abs(v.y-.10)+1.4*Math.abs(v.x+.31);
        if(score<nearest){nearest=score;best=p;}
      }
      if(!best)return null;
      answer.set(best.x,best.y,best.z,0);return best.toArray();
    },
    setAnswerAge(age){answer.w=age;},
    count,
    microCapacity: microdetail.capacity,
    get activeMicroParticles() { return microdetail.activeChildren; },
    get effectiveMicroParticles() { return microdetail.effectiveChildren; },
    get visibleMicroClusters() { return microdetail.visibleClusters; },
    getDiagnostics() {
      return {
        visualStyle: styleInfo, starRays: star.rays, answer: answer.toArray(),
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
        flow: { envelope: materials[0].uniforms.uFlow.value.x,
          strips: ribbonMaterials.map(m => m.uniforms.uGlobalFade.value),
          parent: materials[0].uniforms.uMicroDetail.value },
        particleCount: count,
        layers: layerEvidences,
        meshes: meshEvidences,
        microdetail: microdetail.getDiagnostics(),
        shedding: shedding.getDiagnostics(),
      };
    },
    update(time, gather, camera, motionScale = 1, microDetail = 0, detailPost = 0, skyStory = null, semanticZoom = 0.38, sheddingOptions = null) {
      const remaining=1-(sheddingOptions?.away||0);
      const globalFade = (1 - detailPost * 0.997)*remaining;
      canopy?.update(time, gather, semanticZoom, motionScale, remaining, sheddingOptions);
      group.rotation.y = time * CONFIG.tree.spinSpeed * motionScale * (canopy ? .13 : 1);
      group.rotation.z = Math.sin(time * 0.31) * 0.004 * motionScale;
      const breath = 1 + Math.sin(time * CONFIG.tree.breathSpeed) * CONFIG.tree.breathAmount * motionScale;
      group.scale.setScalar(breath);
      const flow = sheddingOptions?.resonance;
      const arc = flow === 'arc';
      const enabled = (arc || flow === 'wave') && motionScale > 0;
      // Compute the shared envelope once, not for each point. Both end poses bypass the field.
      const wave = enabled ? smoothstep((gather - .035) / (arc ? .355 : .415))
        * (1 - smoothstep((gather - (arc ? .61 : .59)) / (arc ? .37 : .39))) : 0;
      const strips = enabled ? smoothstep((gather - .74) / .24) : 1;
      const parentMix = enabled ? smoothstep((gather - .96) / .04) : 1;
      for (const material of materials) {
        material.uniforms.uTime.value = time;
        material.uniforms.uGather.value = gather;
        material.uniforms.uMicroDetail.value = microDetail * parentMix;
        material.uniforms.uFlow.value.set(wave, arc ? 1 : 0);
        const dust = canopy && material !== materials[3] ? 1-.85*smoothstep((gather-.68)/.28) : 1;
        material.uniforms.uGlobalFade.value = globalFade*dust;
        material.uniforms.uStoryResponse.value = skyStory?.aftermathWeight || 0;
      }
      for (const material of ribbonMaterials) {
        material.uniforms.uTime.value = time;
        material.uniforms.uGather.value = gather;
        material.uniforms.uGlobalFade.value = globalFade * strips;
      }
      const rays = sheddingOptions?.starLight ?? 0;
      star.update(time, gather, camera, globalFade, skyStory, evening ? rays*(1+.22*evening.warmth) : rays, sheddingOptions?.openingBurst ?? 0);
      microdetail.update(time, gather, camera, microDetail * globalFade, semanticZoom);
      if (sheddingOptions?.wind) shedding.update(time, sheddingOptions.wind, Boolean(sheddingOptions.allow), camera);
    },
    setPixelRatio(pixelRatio, viewportHeight) {
      const sizeScale = Math.pow(viewportHeight / 900, 0.18);
      for (const material of materials) {
        material.uniforms.uPixelRatio.value = pixelRatio;
        material.uniforms.uSizeScale.value = sizeScale;
      }
      microdetail.setPixelRatio(pixelRatio, viewportHeight);
      canopy?.setResolution(pixelRatio, viewportHeight);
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
