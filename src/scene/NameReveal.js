import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom, smootherstep } from '../utils/random.js';

function sampleName(random, maxParticles, fontFamily) {
  const { canvasWidth: width, canvasHeight: height, fontSize, sampleStep, jitter } = CONFIG.name;
  const fontWeight = fontFamily === 'Cinzel' ? 450 : 500;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#fff';
  context.font = `${fontWeight} ${fontSize}px "${fontFamily}", Arial, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  const letters = [...CONFIG.name.text];
  const tracking = fontFamily === 'Cinzel' ? CONFIG.name.cinzelTracking : 0;
  const widths = letters.map((letter) => context.measureText(letter).width);
  const totalWidth = widths.reduce((sum, value) => sum + value, 0) + tracking * (letters.length - 1);
  let cursor = (width - totalWidth) / 2;
  const letterBounds = [];
  letters.forEach((letter, index) => {
    context.fillText(letter, cursor + widths[index] / 2, height / 2 + 10);
    letterBounds.push({ min: cursor - 3, max: cursor + widths[index] + 3 });
    cursor += widths[index] + tracking;
  });

  const pixels = context.getImageData(0, 0, width, height).data;
  const alphaAt = (x, y) => {
    const px = Math.max(0, Math.min(width - 1, Math.round(x)));
    const py = Math.max(0, Math.min(height - 1, Math.round(y)));
    return pixels[(py * width + px) * 4 + 3];
  };
  const letterAt = (x) => {
    const index = letterBounds.findIndex((bounds) => x >= bounds.min && x <= bounds.max);
    return index < 0 ? (x < width / 3 ? 0 : x < width * 2 / 3 ? 1 : 2) : index;
  };
  const makePoint = (x, y, edge) => {
    const left = alphaAt(x - 2.6, y) - alphaAt(x + 2.6, y);
    const up = alphaAt(x, y - 2.6) - alphaAt(x, y + 2.6);
    const directional = edge ? THREE.MathUtils.clamp(0.5 + (left * -0.72 + up * -0.69) / 180, 0, 1) : 0.5;
    return { x: x / width, y: y / height, edge: edge ? 1 : 0, letter: letterAt(x), light: directional };
  };

  const edges = [];
  const fills = [];
  for (let y = 8; y < height - 8; y += sampleStep) {
    for (let x = 8; x < width - 8; x += sampleStep) {
      const jx = x + random.signed() * jitter;
      const jy = y + random.signed() * jitter;
      if (alphaAt(jx, jy) < 90) continue;
      const edge = alphaAt(jx - 2.6, jy) < 60 || alphaAt(jx + 2.6, jy) < 60 || alphaAt(jx, jy - 2.6) < 60 || alphaAt(jx, jy + 2.6) < 60;
      if (edge) {
        edges.push(makePoint(jx, jy, true), makePoint(jx + random.signed() * 0.58, jy + random.signed() * 0.58, true));
      } else {
        fills.push(makePoint(jx, jy, false));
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
  return {
    points: [...select(edges, edgeBudget), ...select(fills, fillBudget)],
    font: { family: fontFamily, weight: fontWeight, size: fontSize, tracking },
  };
}

function createActorBindings(points) {
  const specs = [];
  const letterForArm = [1, 2, 2, 1, 0, 0];
  const add = (sourceRegion, local, targetLetter) => specs.push({
    actorId: `actor-${String(specs.length).padStart(2, '0')}`,
    sourceRegion,
    sourceLocal: local,
    targetLetter,
  });
  for (const [region, radius] of [['arm-tip', 0.398], ['inner-plate', 0.131], ['outer-plate', 0.252]]) {
    for (let arm = 0; arm < 6; arm += 1) {
      const angle = Math.PI / 2 - arm * Math.PI / 3;
      add(region, [Math.cos(angle) * radius, Math.sin(angle) * radius], letterForArm[arm]);
    }
  }
  const frost = [
    [0, 0.185, 0.018, 0], [1, 0.205, -0.016, 2], [2, 0.178, 0.016, 1],
    [4, 0.212, -0.018, 0], [5, 0.190, 0.017, 2],
  ];
  for (const [arm, radius, offset, targetLetter] of frost) {
    const angle = Math.PI / 2 - arm * Math.PI / 3;
    add('frost-anchor', [
      Math.cos(angle) * radius + Math.sin(angle) * offset,
      Math.sin(angle) * radius - Math.cos(angle) * offset,
    ], targetLetter);
  }
  add('center', [0, 0], 1);

  const used = new Set();
  const selectedSpecs = specs.slice(0, CONFIG.name.actorCount);
  if (selectedSpecs.length !== CONFIG.name.actorCount) throw new Error('主演锚点数量与配置不一致');
  return selectedSpecs.map((spec) => {
    const sourceU = THREE.MathUtils.clamp(0.5 + spec.sourceLocal[0] * 1.6, 0, 1);
    const sourceV = THREE.MathUtils.clamp(0.5 - spec.sourceLocal[1] * 1.6, 0, 1);
    let targetPointIndex = -1;
    let bestScore = Infinity;
    for (let index = 0; index < points.length; index += 1) {
      const point = points[index];
      if (point.letter !== spec.targetLetter || used.has(index)) continue;
      const score = (point.x - sourceU) ** 2 + (point.y - sourceV) ** 2 * 1.35 + (point.edge ? 0 : 0.002);
      if (score < bestScore) {
        bestScore = score;
        targetPointIndex = index;
      }
    }
    if (targetPointIndex < 0) throw new Error(`主演 ${spec.actorId} 没有有效目标字形点`);
    used.add(targetPointIndex);
    return { ...spec, targetPointIndex };
  });
}

export function createNameReveal(scene, quality, { fontOverride = null } = {}) {
  const random = createRandom(CONFIG.seed ^ 0x5be0cd19);
  const cinzelReady = document.fonts.check(`450 ${CONFIG.name.fontSize}px Cinzel`);
  const requested = fontOverride === 'inter' ? 'Inter' : 'Cinzel';
  const fontFamily = requested === 'Cinzel' && cinzelReady ? 'Cinzel' : 'Inter';
  const sampled = sampleName(random, quality.nameParticles, fontFamily);
  const points = sampled.points;
  const actorBindings = createActorBindings(points);
  const actorByPoint = new Map(actorBindings.map((actor) => [actor.targetPointIndex, actor]));
  const glyph = [], scatter = [], sizes = [], alphas = [], phases = [], edges = [], letters = [], lights = [], actorFlags = [];
  const letterDelays = [[], [], []];
  for (let pointIndex = 0; pointIndex < points.length; pointIndex += 1) {
    const point = points[pointIndex];
    glyph.push(point.x, point.y);
    if (random() < 0.42) {
      const arm = Math.floor(random() * 6);
      const angle = -Math.PI / 2 + arm * Math.PI / 3;
      const radius = random.range(0.025, 0.25);
      scatter.push(
        0.5 + Math.cos(angle) * radius * 0.68 + random.gaussian() * 0.007,
        0.34 + Math.sin(angle) * radius + random.gaussian() * 0.007,
      );
    } else {
      scatter.push(random.range(-0.08, 1.08), random.range(0.04, 0.68));
    }
    sizes.push(random.range(...CONFIG.name.pointSize) * (point.edge ? 1.05 : 1));
    alphas.push(random.range(...CONFIG.name.alpha) * (point.edge ? CONFIG.name.outlineBoost : 0.84));
    const phase = random();
    phases.push(phase);
    edges.push(point.edge);
    letters.push(point.letter);
    lights.push(point.light);
    actorFlags.push(actorByPoint.has(pointIndex) ? 1 : 0);
    letterDelays[point.letter].push(point.letter * 0.12 + phase * 0.045);
  }
  const averageDelays = letterDelays.map((values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(points.length * 3), 3));
  geometry.setAttribute('aGlyph', new THREE.Float32BufferAttribute(glyph, 2));
  geometry.setAttribute('aScatter', new THREE.Float32BufferAttribute(scatter, 2));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
  geometry.setAttribute('aLetter', new THREE.Float32BufferAttribute(letters, 1));
  geometry.setAttribute('aLight', new THREE.Float32BufferAttribute(lights, 1));
  geometry.setAttribute('aActor', new THREE.Float32BufferAttribute(actorFlags, 1));
  geometry.setDrawRange(0, points.length);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uGather: { value: 0 },
      uSweep: { value: 0 },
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
      attribute float aLetter;
      attribute float aLight;
      attribute float aActor;
      uniform float uGather;
      uniform float uSweep;
      uniform vec2 uResolution;
      uniform vec4 uTargetRect;
      uniform float uPixelRatio;
      uniform float uOpacity;
      varying float vAlpha;
      varying float vEdge;
      varying float vWarm;
      varying float vLight;
      varying float vSweep;
      void main() {
        float delay = aLetter * 0.12 + aPhase * 0.045;
        float local = clamp((uGather - delay) / 0.715, 0.0, 1.0);
        local = local * local * local * (local * (local * 6.0 - 15.0) + 10.0);
        vec2 start = aScatter * uResolution;
        vec2 target = uTargetRect.xy + aGlyph * uTargetRect.zw;
        vec2 pixel = mix(start, target, local);
        float arc = sin(local * 3.14159265) * (1.0 - local) * mix(1.0, 0.28, aActor);
        pixel.x += arc * (aPhase - 0.5) * 128.0 + arc * 68.0;
        pixel.y += arc * sin(aPhase * 6.2831853) * 62.0;
        vec2 ndc = vec2(pixel.x / uResolution.x * 2.0 - 1.0, 1.0 - pixel.y / uResolution.y * 2.0);
        gl_Position = vec4(ndc, 0.85, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio, 0.35 * uPixelRatio, 1.25 * uPixelRatio);
        float sourcePresence = mix(0.12, 0.68, aActor);
        float actorVisibility = mix(uOpacity, mix(1.0, uOpacity, smoothstep(0.02, 0.18, uGather)), aActor);
        vAlpha = aAlpha * mix(sourcePresence, 1.0, smoothstep(0.0, 0.16, local)) * actorVisibility;
        vEdge = aEdge;
        vWarm = step(0.994, aPhase) * aEdge;
        vLight = aLight;
        float sweepCenter = mix(-0.18, 1.18, uSweep);
        float sweepDistance = (aGlyph.x - sweepCenter) / 0.042;
        vSweep = exp(-sweepDistance * sweepDistance) * sin(uSweep * 3.14159265) * (0.20 + aEdge * 0.80);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vEdge;
      varying float vWarm;
      varying float vLight;
      varying float vSweep;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float alpha = (1.0 - smoothstep(0.10, 0.5, d)) * vAlpha * (1.0 + vSweep * 0.86);
        if (alpha < 0.008) discard;
        float bevel = mix(0.76, 1.24, vLight) * vEdge;
        vec3 color = mix(vec3(0.70, 0.80, 0.87), vec3(0.91, 0.95, 0.96), bevel * 0.58);
        color = mix(color, vec3(0.95, 0.82, 0.58), vWarm * 0.46);
        color = mix(color, vec3(0.98, 0.97, 0.91), vSweep * 0.64);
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
  let letterProgress = [0, 0, 0];
  let sweepPlayed = false;
  let actorSourceId = null;
  const sourceWorld = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const scatterAttribute = geometry.getAttribute('aScatter');
  const glyphAttribute = geometry.getAttribute('aGlyph');
  const actors = actorBindings.map((binding) => ({
    ...binding,
    sourceFlakeId: null,
    sourceWorld: [0, 0, 0],
    sourceScreen: [0, 0],
    currentScreen: [0, 0],
    targetScreen: [0, 0],
    local: 0,
    fullyOffscreen: false,
    sourceOffscreen: false,
    targetOffscreen: false,
    finite: true,
    identityConsistent: false,
    sourceVisibility: 1,
    targetVisibility: 0,
  }));

  function updateActors(gather, source) {
    if (!source) return;
    actorSourceId = source.focusIdentity.sourceFlakeId;
    const resolution = material.uniforms.uResolution.value;
    const targetRect = material.uniforms.uTargetRect.value;
    for (const actor of actors) {
      const pointIndex = actor.targetPointIndex;
      source.getFocusAnchor(actor.sourceLocal, source.camera, source.focusWeight, sourceWorld);
      sourceWorld.toArray(actor.sourceWorld);
      projected.copy(sourceWorld).project(source.camera);
      const sx = (projected.x * 0.5 + 0.5) * resolution.x;
      const sy = (-projected.y * 0.5 + 0.5) * resolution.y;
      actor.sourceScreen[0] = sx;
      actor.sourceScreen[1] = sy;
      scatterAttribute.array[pointIndex * 2] = sx / resolution.x;
      scatterAttribute.array[pointIndex * 2 + 1] = sy / resolution.y;

      const glyphX = glyphAttribute.array[pointIndex * 2];
      const glyphY = glyphAttribute.array[pointIndex * 2 + 1];
      const tx = targetRect.x + glyphX * targetRect.z;
      const ty = targetRect.y + glyphY * targetRect.w;
      const phase = phases[pointIndex];
      const delay = letters[pointIndex] * 0.12 + phase * 0.045;
      const raw = THREE.MathUtils.clamp((gather - delay) / 0.715, 0, 1);
      const local = raw * raw * raw * (raw * (raw * 6 - 15) + 10);
      const arc = Math.sin(local * Math.PI) * (1 - local) * 0.28;
      const cx = THREE.MathUtils.lerp(sx, tx, local) + arc * (phase - 0.5) * 128 + arc * 68;
      const cy = THREE.MathUtils.lerp(sy, ty, local) + arc * Math.sin(phase * Math.PI * 2) * 62;
      actor.targetScreen[0] = tx;
      actor.targetScreen[1] = ty;
      actor.currentScreen[0] = cx;
      actor.currentScreen[1] = cy;
      actor.local = local;
      actor.sourceFlakeId = actorSourceId;
      actor.sourceOffscreen = sx < 0 || sx > resolution.x || sy < 0 || sy > resolution.y || projected.z > 1;
      actor.targetOffscreen = tx < 0 || tx > resolution.x || ty < 0 || ty > resolution.y;
      actor.fullyOffscreen = cx < 0 || cx > resolution.x || cy < 0 || cy > resolution.y;
      actor.sourceVisibility = 1 - local;
      actor.targetVisibility = local;
      actor.identityConsistent = actor.sourceFlakeId === source.focusIdentity.focusFlakeId
        && source.focusIdentity.consistent;
      actor.finite = [...actor.sourceWorld, sx, sy, cx, cy, tx, ty, local].every(Number.isFinite);
    }
    scatterAttribute.needsUpdate = true;
  }

  return {
    count: points.length,
    canvasSize: [CONFIG.name.canvasWidth, CONFIG.name.canvasHeight],
    font: sampled.font,
    letterCounts: letterDelays.map((values) => values.length),
    get letterProgress() { return [...letterProgress]; },
    get sweepPlayed() { return sweepPlayed; },
    get stable() { return material.uniforms.uGather.value > 0.995; },
    get opacity() { return material.uniforms.uOpacity.value; },
    get actorDiagnostics() {
      return {
        contract: {
          count: actors.length,
          sourceFlakeId: actorSourceId,
          sharedPointLayer: true,
          extraDrawCalls: 0,
          uniqueTargetCount: new Set(actors.map((actor) => actor.targetPointIndex)).size,
          sourceRegions: [...new Set(actors.map((actor) => actor.sourceRegion))],
        },
        actors: actors.map((actor) => ({
          actorId: actor.actorId,
          sourceFlakeId: actor.sourceFlakeId,
          sourceRegion: actor.sourceRegion,
          targetLetter: CONFIG.name.text[actor.targetLetter],
          targetPointIndex: actor.targetPointIndex,
          sourceLocal: [...actor.sourceLocal],
          sourceWorld: actor.sourceWorld.map((value) => Number(value.toFixed(4))),
          sourceScreen: actor.sourceScreen.map((value) => Number(value.toFixed(4))),
          currentScreen: actor.currentScreen.map((value) => Number(value.toFixed(4))),
          targetScreen: actor.targetScreen.map((value) => Number(value.toFixed(4))),
          local: Number(actor.local.toFixed(4)),
          fullyOffscreen: actor.fullyOffscreen,
          sourceOffscreen: actor.sourceOffscreen,
          targetOffscreen: actor.targetOffscreen,
          finite: actor.finite,
          identityConsistent: actor.identityConsistent,
          sourceVisibility: Number(actor.sourceVisibility.toFixed(4)),
          targetVisibility: Number(actor.targetVisibility.toFixed(4)),
        })),
      };
    },
    update(gather, detail = 0, sweep = 0, actorSource = null) {
      const visibility = Math.max(0, 1 - detail);
      material.uniforms.uGather.value = gather;
      material.uniforms.uSweep.value = sweep;
      material.uniforms.uOpacity.value = visibility;
      updateActors(gather, actorSource);
      letterProgress = averageDelays.map((delay) => smootherstep((gather - delay) / 0.715));
      if (sweep >= 1) sweepPlayed = true;
      // Cache the serialized opacity, not gather: zoom can hide the DOM after gather ends.
      const cssValue = (gather * visibility).toFixed(3);
      if (lockup && cssValue !== lastCssValue) {
        lockup.style.setProperty('--name', cssValue);
        lastCssValue = cssValue;
      }
      lockup?.classList.toggle('is-stable', gather > 0.995);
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
