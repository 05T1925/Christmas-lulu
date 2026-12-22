import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';

// The star flares first. The same wave travels down the wire and across nearby snow.
export const lightSweep = /* glsl */ `
  uniform float uArrival;
  uniform float uWarmth;
  float lampEnergy(float h) {
    float elapsed = uArrival - 1.28 * (1.0 - h);
    float wave = 1.0 - smoothstep(0.0, .46, abs(elapsed - .24));
    return .86 + .26 * uWarmth + 1.58 * wave;
  }
`;

export const sway = /* glsl */ `
  uniform vec2 uAir;
  vec3 onBranch(vec3 p, float weight) {
    float flex = weight * min(1., length(p.xz) * 1.65);
    p.x += flex * (.009 * sin(uAir.x*.72 + p.z*1.4 + p.x*.69 + p.y*1.2) + .018*uAir.y);
    p.y += flex * .009 * cos(p.x*2.1 + uAir.x*.64 + .64*p.y);
    return p;
  }
`;

// Bin the lamps by height once so each vertex only tests its own slice of the tree.
function bakeLamplight(geometry, lamps) {
  const reach = .23;
  const slices = new Map();
  for (const lamp of lamps) {
    const center = Math.floor(lamp.y / reach);
    for (let i = center - 1; i <= center + 1; i++) {
      if (!slices.has(i)) slices.set(i, []);
      slices.get(i).push(lamp);
    }
  }
  const positions = geometry.getAttribute('position');
  const light = new Uint8Array(positions.count);
  const vertex = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);
    const nearby = slices.get(Math.floor(vertex.y / reach));
    if (!nearby) continue;
    let nearest = reach * reach;
    for (const lamp of nearby) nearest = Math.min(nearest, vertex.distanceToSquared(lamp));
    light[i] = 255 * (1 - nearest / (reach * reach)) ** 3;
  }
  geometry.setAttribute('aLamplight', new THREE.BufferAttribute(light, 1, true));
}

function makeLights(lamps, random, uniforms) {
  const geometry = new THREE.BufferGeometry().setFromPoints(lamps);
  const bulbs = lamps.flatMap(() => [random.range(.77, 1.22), random() * 6.28, random()]);
  geometry.setAttribute('aBulb', new THREE.Float32BufferAttribute(bulbs, 3));
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      ${sway}
      ${lightSweep}
      attribute vec3 aBulb;
      uniform float uFade;
      uniform vec2 uViewport;
      varying vec3 vLight;
      void main() {
        vec4 view = modelViewMatrix * vec4(onBranch(position, 1.), 1.);
        gl_Position = projectionMatrix * view;
        float scale = .5 * projectionMatrix[1][1] * uViewport.y / max(.1, -view.z);
        gl_PointSize = clamp(.345 * scale * aBulb.x, 12., 74.) * uViewport.x;
        float h = clamp((position.y + 2.08) / 4.85, 0., 1.);
        float pulse = sin(uAir.x * (1.25 + aBulb.z) + aBulb.y);
        float light = lampEnergy(h) * (.73 + .27*pulse) * uFade;
        vLight = mix(vec3(1.,.28,.038), vec3(1.,.64,.24), aBulb.z) * light;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vLight;
      void main() {
        vec2 p = abs(gl_PointCoord * 2. - 1.);
        float d = dot(p,p);
        float halo = .20*exp(-d*6.) + .83*exp(-d*49.);
        float filament = 4.6 * (1. - smoothstep(.002, .016, d));
        float flare = .32 * exp(-min(p.x,p.y)*85. - d*9.);
        gl_FragColor = vec4(vLight * (halo + flare + filament), 1.);
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.renderOrder = .1;
  return points;
}

function makeBaubles(anchors, uniforms) {
  // A single lathed profile includes the brass cap and hanging thread.
  const profile = [];
  for (let i = 0; i <= 10; i++) {
    const angle = 2.88 * i / 10;
    profile.push(new THREE.Vector2(Math.sin(angle), -Math.cos(angle)));
  }
  profile.push(new THREE.Vector2(.24, 1.19), new THREE.Vector2(.055, 1.23), new THREE.Vector2(.055, 2));
  const shape = new THREE.LatheGeometry(profile, 16);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(shape.index);
  geometry.setAttribute('position', shape.attributes.position);
  geometry.setAttribute('normal', shape.attributes.normal);
  geometry.setAttribute('aAnchor', new THREE.InstancedBufferAttribute(new Float32Array(anchors), 4));
  geometry.instanceCount = anchors.length / 4;
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: /* glsl */ `
      ${sway}
      attribute vec4 aAnchor;
      varying vec3 vNormal;
      varying vec3 vGlass;
      varying float vHeight;
      void main() {
        float radius = abs(aAnchor.w);
        vec3 p = onBranch(aAnchor.xyz, 1.) + (position - vec3(0.,2.,0.))*radius;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
        vNormal = normalMatrix * normal;
        vHeight = position.y;
        vGlass = aAnchor.w > 0. ? vec3(.72,.012,.025) : vec3(1.,.44,.075);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      varying vec3 vNormal;
      varying vec3 vGlass;
      varying float vHeight;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 tint = vHeight > .95 ? vec3(1.,.63,.18) : vGlass;
        float glint = max(0.,dot(n, normalize(vec3(-.38,.51,.77))));
        float rim = pow(1.-max(0.,n.z), 3.);
        float snow = smoothstep(.12,.44,-n.y) * (1. - smoothstep(.5,1.,-n.y));
        vec3 glass = tint * (.045 + .53*glint + .54*snow + rim);
        glass += vec3(.18,.24,.31) * (rim + snow*.22);
        float spark = max(0.,dot(n, normalize(vec3(.72,.26,.64))));
        glass += vec3(1.45,.66,.19)*pow(spark, 85.);
        glass += vec3(2.,1.76,1.34)*pow(glint, 68.);
        gl_FragColor = vec4(glass, uFade);
      }
    `,
  });
  const baubles = new THREE.Mesh(geometry, material);
  baubles.frustumCulled = false;
  return baubles;
}

export function decorateSpruce(group, whorls, geometry, evening) {
  const random = createRandom(CONFIG.seed ^ 0x52ac);
  const lamps = [];
  const anchors = [];
  for (let tier = 1; tier <= 12; tier++) {
    const tips = whorls[tier];
    for (const [index, tip] of tips.entries()) {
      if (tier % 2 === 0) {
        if (index % 2 === 0) {
          const radius = random.range(.066, .095) * (1 - tier * .025);
          anchors.push(tip.x, tip.y, tip.z, random() < .55 ? radius : -radius);
        }
        continue;
      }
      const next = tips[(index + 1) % tips.length];
      const span = tip.distanceTo(next);
      const count = Math.max(2, Math.round(span / .135));
      const sag = Math.min(.22, span * .24);
      for (let i = 0; i < count; i++) {
        const u = i / count;
        const p = tip.clone().lerp(next, u);
        const arc = 4 * u * (1 - u);
        p.x *= 1 + .075 * arc;
        p.z *= 1 + .075 * arc;
        p.y += .022 - sag * arc;
        lamps.push(p);
      }
    }
  }
  bakeLamplight(geometry, lamps);
  const uniforms = {
    uAir: { value: new THREE.Vector2() },
    uViewport: { value: new THREE.Vector2(1, 900) },
    uArrival: { value: -1 }, uFade: { value: 0 }, uWarmth: { value: 0 },
  };
  const lights = makeLights(lamps, random, uniforms);
  const baubles = makeBaubles(anchors, uniforms);
  group.add(lights, baubles);
  return {
    uniforms,
    setResolution(ratio, height) { uniforms.uViewport.value.set(ratio, height); },
    update(opacity, time, gatheredAt) {
      const fade = THREE.MathUtils.smootherstep(opacity, .34, 1);
      lights.visible = baubles.visible = fade > .001;
      uniforms.uFade.value = fade;
      uniforms.uArrival.value = gatheredAt == null ? -1 : time - gatheredAt;
      uniforms.uWarmth.value = evening?.warmth ?? 0;
    },
  };
}
