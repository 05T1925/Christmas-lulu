import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';
import { createSignatureSnow } from './SignatureSnow.js';

function createSnowLayer(random, count, layer, index, shapeEnabled, valley, evening) {
  const positions = [], sizes = [], speeds = [], phases = [], alphas = [], drifts = [], shapes = [], rolls = [];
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
    const shapeHash = ((Math.sin(phases[particle] * 127.1 + index * 31.7) * 43758.5453) % 1 + 1) % 1;
    const rollHash = ((Math.sin(phases[particle] * 311.7 + 4.7) * 24634.6345) % 1 + 1) % 1;
    shapes.push(index === 2 && shapeHash > 0.955 ? 1 + Math.floor(rollHash * 3) % 3 : 0);
    rolls.push(rollHash * Math.PI * 2);
    if (valley) {
      speeds[particle] *= [.68,1.13,1.24][index];
      drifts[particle] *= [.6,1.1,1.42][index];
      sizes[particle] *= [.78,1.26,1.54][index];
      alphas[particle] *= index===0 ? .43 : index===1 ? .81 : shapeHash>.48 ? .84 : .18;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aSpeed', new THREE.Float32BufferAttribute(speeds, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aDrift', new THREE.Float32BufferAttribute(drifts, 1));
  geometry.setAttribute('aShape', new THREE.Float32BufferAttribute(shapes, 1));
  geometry.setAttribute('aRoll', new THREE.Float32BufferAttribute(rolls, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...evening?.uniforms,
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uShelter: { value: 0 },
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
      uShapeEnabled: { value: shapeEnabled ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aSpeed;
      attribute float aPhase;
      attribute float aAlpha;
      attribute float aDrift;
      attribute float aShape;
      attribute float aRoll;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uSizeScale;
      uniform float uShelter;
      uniform float uHeight;
      uniform float uYMin;
      uniform float uGustA;
      uniform float uGustB;
      uniform float uPeriodA;
      uniform float uPeriodB;
      uniform vec2 uWindDir;
      uniform float uWindGust;
      uniform float uNear;
      uniform float uShapeEnabled;
      varying float vAlpha;
      varying float vNear;
      varying float vShapeType;
      varying float vShapeWeight;
      varying float vRoll;${evening ? '\n      uniform vec4 uDusk; uniform float uFarView; varying float vCrown;' : ''}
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
        vAlpha = aAlpha * horizonFade * subpixelCompensation * (0.88 + 0.12 * sin(uTime * 0.31 + phase * 3.0)) * (1.-uShelter);
        float viewNear = 1.0 - smoothstep(5.5, 16.5, depth);
        vNear = mix(step(2.5, position.z), viewNear, uShapeEnabled);
        vShapeType = aShape;
        vRoll = aRoll;${evening ? `
        vAlpha*=mix(1.,${['.52','1.17','.85'][index]},uDusk.y*uFarView);
        vCrown=(1.-smoothstep(.54,2.12,length(p.xz)))*smoothstep(-1.9,2.4,p.y)*uDusk.w*uFarView;` : ''}
        ${valley ? `
          vec2 ndc = gl_Position.xy/max(.001,gl_Position.w);
          vRoll += uTime*(.28+aPhase*.43);
          float margin = smoothstep(.27,.91,abs(ndc.x));
          vAlpha *= mix(1.,.14+.86*margin,uNear)*mix(.35,1.,smoothstep(-.82,-.39,ndc.y));
        ` : ''}
        vShapeWeight = uShapeEnabled * step(0.5, aShape) * smoothstep(2.4, 4.4, gl_PointSize / uPixelRatio);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNear;
      varying float vAlpha;
      varying float vNear;
      varying float vShapeType;
      varying float vShapeWeight;
      varying float vRoll;${evening ? '\n      uniform vec4 uDusk; uniform float uFarView; varying float vCrown;' : ''}
      float segmentStroke(vec2 p, vec2 a, vec2 b, float width) {
        vec2 pa = p - a, ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        float d = length(pa - ba * h);
        float aa = max(fwidth(d), 0.008);
        return 1.0 - smoothstep(width - aa, width + aa, d);
      }
      float simpleCrystal(vec2 q) {
        if (vShapeType < 1.5) {
          float d = abs(q.x) * 0.72 + abs(q.y) * 1.55 - 0.43;
          float aa = max(fwidth(d), 0.008);
          float fill = 1.0 - smoothstep(-aa, aa, d);
          float edge = 1.0 - smoothstep(0.035 - aa, 0.035 + aa, abs(d));
          return fill * 0.18 + edge * 0.74;
        }
        if (vShapeType < 2.5) {
          float vertical = segmentStroke(q, vec2(0.0, -0.66), vec2(0.0, 0.66), 0.033);
          float diagA = segmentStroke(q, vec2(-0.57, -0.33), vec2(0.57, 0.33), 0.031);
          float diagB = segmentStroke(q, vec2(-0.57, 0.33), vec2(0.57, -0.33), 0.031);
          return max(vertical, max(diagA, diagB)) * 0.90;
        }
        float column = segmentStroke(q, vec2(0.0, -0.48), vec2(0.0, 0.48), 0.040);
        float capA = segmentStroke(q, vec2(-0.23, -0.43), vec2(0.23, -0.43), 0.034);
        float capB = segmentStroke(q, vec2(-0.23, 0.43), vec2(0.23, 0.43), 0.034);
        return max(column * 0.70, max(capA, capB) * 0.88);
      }
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float disc = 1.0 - smoothstep(mix(0.16, 0.02, uNear), 0.5, d);
        float core = exp(-d * d * mix(22.0, 7.0, uNear));
        float bokehHalo = uNear * (1.0 - smoothstep(0.18, 0.49, d)) * smoothstep(0.05, 0.34, d) * 0.18;
        float softAlpha = (disc * mix(0.72, 0.80, uNear) + core * mix(0.28, 0.22, uNear) + bokehHalo) * vAlpha;
        float shapeAlpha = 0.0;
        if (vShapeWeight > 0.001) {
          float c = cos(vRoll), s = sin(vRoll);
          vec2 q = mat2(c, -s, s, c) * ((gl_PointCoord - 0.5) * 2.0);
          float shape = simpleCrystal(q) * (1.0 - smoothstep(0.78, 0.98, length(q)));
          shapeAlpha = shape * vAlpha * 0.90;
        }
        ${valley && index===1 ? `
        vec2 axis = vec2(cos(vRoll),sin(vRoll));
        vec2 delta = gl_PointCoord-.5;
        float spin = length(vec2(dot(axis,delta),1.52*dot(axis,vec2(-delta.y,delta.x))));
        softAlpha *= 1.1-.48*smoothstep(.20,.55,spin);` : ''}
        float alpha = mix(softAlpha, shapeAlpha, vShapeWeight);
        if (alpha < 0.0015) discard;
        ${evening ? `
        vec3 silver=mix(vec3(.78,.88,.94),vec3(.62,.82,1.),uDusk.y*uFarView);
        gl_FragColor=vec4(mix(silver,vec3(1.,.85,.68),vCrown),alpha);` : 'gl_FragColor = vec4(vec3(0.78, 0.88, 0.94), alpha);'}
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
  return { points, material, raw: { positions, sizes, speeds, phases, alphas, drifts, shapes, rolls }, index };
}

export function createSnow(scene, quality, { shapeEnabled = true, crystalStyle = 'baseline', entry, fullShader, filigree, valley = false, evening } = {}) {
  const random = createRandom(CONFIG.seed ^ 0xbb67ae85);
  const layers = CONFIG.snow.layers.map((layer, index) => {
    const result = createSnowLayer(random, quality.snow[index], layer, index, shapeEnabled, valley, evening);
    scene.add(result.points);
    return result;
  });
  const signatures = createSignatureSnow(scene, quality, { style: crystalStyle, entry, fullShader, filigree });
  let lastTime = 0;
  let lastCamera = null;
  const world = new THREE.Vector3();
  const view = new THREE.Vector3();
  const projected = new THREE.Vector3();
  function ordinaryDiagnostics() {
    const layerCounts = layers.map((layer) => layer.raw.shapes.length);
    const candidateCount = layers.reduce((sum, layer) => sum + layer.raw.shapes.filter((shape) => shape > 0).length, 0);
    const summary = {
      enabled: shapeEnabled,
      count: layerCounts.reduce((sum, count) => sum + count, 0),
      layerCounts,
      candidateCount,
      candidateFraction: Number((candidateCount / (layerCounts[2] || 1)).toFixed(4)),
      pointSizeCssRange: [0.65, 11],
      shapeFadeCssPixels: [2.4, 4.4],
      drawCalls: layers.length,
      geometryCount: layers.length,
      textureCount: 0,
      renderTargetCount: 0,
    };
    if (!lastCamera) return { ...summary, samples: [] };
    const samples = [];
    for (const layer of layers) {
      const { raw, material, index } = layer;
      const indices = [...new Set([0, 1, ...raw.shapes.map((shape, i) => shape > 0 ? i : -1).filter((i) => i >= 0)])].slice(0, 18);
      for (const particle of indices) {
        const offset = particle * 3;
        const phase = raw.phases[particle] * Math.PI * 2;
        const x = raw.positions[offset], y = raw.positions[offset + 1], z = raw.positions[offset + 2];
        const gust = Math.sin(lastTime / CONFIG.snow.gustPeriods[0] + phase * 0.12) * CONFIG.snow.gustStrength[0]
          + Math.sin(lastTime / CONFIG.snow.gustPeriods[1] + phase * 0.08) * CONFIG.snow.gustStrength[1];
        world.set(
          x + Math.sin(lastTime * (0.19 + raw.phases[particle] * 0.17) + phase) * raw.drifts[particle] + gust + material.uniforms.uWindDir.value.x * material.uniforms.uWindGust.value * 0.08,
          THREE.MathUtils.euclideanModulo(y - lastTime * raw.speeds[particle], CONFIG.snow.height) + CONFIG.snow.yMin,
          z + Math.cos(lastTime * 0.16 + phase * 1.7) * raw.drifts[particle] * 0.32 + material.uniforms.uWindDir.value.y * material.uniforms.uWindGust.value * 0.035,
        );
        view.copy(world).applyMatrix4(lastCamera.matrixWorldInverse);
        projected.copy(world).project(lastCamera);
        const depth = Math.max(-view.z, 1);
        const pixelRatio = material.uniforms.uPixelRatio.value;
        const rawSize = raw.sizes[particle] * pixelRatio * material.uniforms.uSizeScale.value * (12 / depth);
        const pointSize = THREE.MathUtils.clamp(rawSize, 0.65 * pixelRatio, 11 * pixelRatio);
        const projectedSize = pointSize / pixelRatio;
        const horizonFade = THREE.MathUtils.smoothstep(world.y, -4.1, -2.6) * (1 - THREE.MathUtils.smoothstep(world.y, 7.6, 10.2));
        const subpixel = THREE.MathUtils.lerp(1.16, 1, THREE.MathUtils.smoothstep(rawSize, 0.55 * pixelRatio, 1.2 * pixelRatio));
        const alpha = raw.alphas[particle] * horizonFade * subpixel * (0.88 + 0.12 * Math.sin(lastTime * 0.31 + phase * 3));
        const nearWeight = shapeEnabled ? 1 - THREE.MathUtils.smoothstep(depth, 5.5, 16.5) : (z >= 2.5 ? 1 : 0);
        const shapeWeight = shapeEnabled && raw.shapes[particle] > 0 ? THREE.MathUtils.smoothstep(projectedSize, 2.4, 4.4) : 0;
        const width = lastCamera ? window.innerWidth : 1, height = lastCamera ? window.innerHeight : 1;
        const screen = [(projected.x * 0.5 + 0.5) * width, (-projected.y * 0.5 + 0.5) * height];
        samples.push({ layer: index, particle, world: world.toArray(), worldZ: z, viewDepth: depth, projectedSize, nearWeight, shape: raw.shapes[particle], shapeWeight, alpha, screen, onScreen: projected.z >= -1 && projected.z <= 1 && screen[0] >= 0 && screen[0] <= width && screen[1] >= 0 && screen[1] <= height, finite: [...world.toArray(), depth, projectedSize, nearWeight, shapeWeight, alpha].every(Number.isFinite) });
      }
    }
    return { ...summary, visibleStructured: samples.filter((sample) => sample.onScreen && sample.shapeWeight > 0.01).length, samples };
  }
  return {
    count: quality.snow.reduce((sum, count) => sum + count, 0),
    signatureCount: signatures.count,
    signatureVisualStyle: signatures.visualStyle,
    focusPosition: signatures.focusPosition,
    get lodCounts() { return signatures.lodCounts; },
    get culledSignatures() { return signatures.culledCount; },
    textureSize: signatures.textureSize,
    textureMemory: signatures.textureMemory,
    focusIdentity: signatures.focusIdentity,
    getFocusAnchor: (...args) => signatures.getFocusAnchor(...args),
    get semanticDetail() { return signatures.semanticDetail; },
    get focusBounds() { return signatures.focusBounds; },
    setInk: signatures.setInk,
    shelter(progress){
      signatures.setAway(progress>.14);
      for(const {points,material} of layers){points.visible=progress<.43;material.uniforms.uShelter.value=THREE.MathUtils.smootherstep(progress,.12,.43);}
    },
    get inkFrame() { return signatures.inkFrame; },
    engravingAt: signatures.engravingAt,
    armOffset: signatures.armOffset,
    getDiagnostics: ordinaryDiagnostics,
    updateFocus(time, wind) { signatures.updateFocus(time, wind); },
    update(time, camera, focusWeight = 0, wind, reveal = 0) {
      lastTime = time;
      lastCamera = camera;
      for (const layer of layers) {
        layer.material.uniforms.uTime.value = time;
        if (wind) {
          layer.material.uniforms.uWindDir.value.copy(wind.direction);
          layer.material.uniforms.uWindGust.value = valley ? (layer.index===0 ? wind.distant : layer.index===1 ? wind.air : wind.foreground) : wind.air;
        }
      }
      signatures.update(time, camera, focusWeight, wind, reveal);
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
