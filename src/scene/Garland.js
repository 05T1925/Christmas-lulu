import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';

// The star flares first. The same wave travels down the wire and across nearby snow.
export const lightSweep = /* glsl */ `
  uniform float uArrival;
  uniform float uWarmth;
  uniform float uSweep;
  float twinkle(float seed) {
    float cycle = fract(uAir.x * (.106 + .093*fract(13.*seed)) + seed);
    return smoothstep(.0,.064,cycle) * (1. - smoothstep(.064,.353,cycle));
  }
  float silverWave(vec3 p, float h) {
    float band = 1. - smoothstep(0.,.27,abs(h - uSweep));
    float shoulder = 1. - smoothstep(.22,.52,abs(h - uSweep));
    float phase = atan(p.z,p.x) + h * 31.4159265 - uAir.x * .24;
    float helix = pow(smoothstep(.76,1.,.5+.5*sin(phase)),5.) * .62;
    return min(1.,max(band + shoulder*.18,helix));
  }
  float lampEnergy(float h, float heat) {
    float elapsed = uArrival - 1.28 * (1.0 - h);
    float wave = 1.0 - smoothstep(0.0, .46, abs(elapsed - .24));
    return .54 + .16 * uWarmth + .71 * heat + 1.27 * wave;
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
function bakeLamplight(geometry, lamps, bulbs) {
  const reach = .27;
  const slices = new Map();
  for (const [index, lamp] of lamps.entries()) {
    const center = Math.floor(lamp.y / reach);
    for (let i = center - 1; i <= center + 1; i++) {
      if (!slices.has(i)) slices.set(i, []);
      slices.get(i).push(index);
    }
  }
  const positions = geometry.getAttribute('position');
  // Two bytes per vertex bind the falloff and the nearest lamp's clock.
  const light = new Uint8Array(positions.count * 2);
  const vertex = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);
    const nearby = slices.get(Math.floor(vertex.y / reach));
    if (!nearby) continue;
    let nearest = reach * reach;
    for (const index of nearby) {
      const distance = vertex.distanceToSquared(lamps[index]);
      if (distance < nearest) {
        nearest = distance;
        light[2*i+1] = bulbs[3*index+1];
      }
    }
    light[2*i] = 255 * (1 - nearest / (reach * reach)) ** 3;
  }
  geometry.setAttribute('aLamplight', new THREE.BufferAttribute(light, 2, true));
}

function makeLights(lamps, bulbs, uniforms) {
  const geometry = new THREE.BufferGeometry().setFromPoints(lamps);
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
      varying float vSpark;
      void main() {
        vec4 view = modelViewMatrix * vec4(onBranch(position, 1.), 1.);
        gl_Position = projectionMatrix * view;
        float scale = .5 * projectionMatrix[1][1] * uViewport.y / max(.1, -view.z);
        gl_PointSize = clamp(.345 * scale * aBulb.x, 12., 74.) * uViewport.x;
        float h = clamp((position.y + 2.08) / 4.85, 0., 1.);
        float heat = twinkle(aBulb.y/255.);
        float silver = silverWave(position,h);
        vec3 bulb = mix(vec3(1.,.31,.048), vec3(1.,.76,.47), .52*aBulb.z + .48*heat);
        bulb = mix(bulb,vec3(.62,.87,1.),silver);
        vLight = bulb * (lampEnergy(h,heat) + .93*silver) * uFade;
        vSpark = max(heat*heat,silver);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vLight;
      varying float vSpark;
      void main() {
        vec2 p = abs(gl_PointCoord * 2. - 1.);
        float d = dot(p,p);
        float halo = .166*exp(-d*6.) + .75*exp(-d*49.);
        float filament = 4.6 * (1. - smoothstep(.002, .014, d));
        float flare = (.09 + 1.08*vSpark) * exp(-min(p.x,p.y)*68. - d*5.);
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
      ${lightSweep}
      attribute vec4 aAnchor;
      varying vec2 vLight;
      varying vec3 vNormal;
      varying vec3 vGlass;
      varying float vHeight;
      void main() {
        float radius = abs(aAnchor.w);
        vec3 p = onBranch(aAnchor.xyz, 1.) + (position - vec3(0.,2.,0.))*radius;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
        vNormal = normalMatrix * normal;
        vHeight = position.y;
        float h = clamp((aAnchor.y + 2.08) / 4.85, 0., 1.);
        vLight = vec2(lampEnergy(h,twinkle(fract(aAnchor.x + .37*aAnchor.z))),silverWave(aAnchor.xyz,h));
        vGlass = aAnchor.w > 0. ? vec3(.72,.012,.025) : vec3(1.,.44,.075);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFade;
      varying vec2 vLight;
      varying vec3 vNormal;
      varying vec3 vGlass;
      varying float vHeight;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 tint = vHeight > .95 ? vec3(1.,.63,.18) : vGlass;
        float glint = max(0.,dot(n, normalize(vec3(-.38,.51,.77))));
        // Snow below the horizon and a thin band of sky across the curved glass.
        vec3 ray = reflect(vec3(0.,0.,-1.), n);
        float fresnel = .04 + .96*pow(1.-clamp(n.z,0.,1.),5.);
        float snow = smoothstep(.13,.49,-ray.y);
        float sky = 1.-smoothstep(.05,.38,abs(ray.y-.31-.13*ray.x));
        vec3 glass = tint * (.052 + .56*glint + .44*snow + .46*fresnel);
        glass += vec3(.39,.65,.91) * (.65*fresnel + .12*snow + .23*sky);
        float spark = max(0.,dot(n, normalize(vec3(.72,.26,.64))));
        vec3 reflection = mix(vec3(1.45,.66,.19),vec3(.77,1.23,1.62),vLight.y);
        glass += reflection * (vLight.x + vLight.y) * (.41*pow(spark,17.) + pow(spark,85.));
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
  const bulbs = lamps.flatMap(() => [random.range(.77, 1.22), Math.floor(random()*256), random()]);
  bakeLamplight(geometry, lamps, bulbs);
  const uniforms = {
    uAir: { value: new THREE.Vector2() },
    uSweep: { value: -1 },
    uViewport: { value: new THREE.Vector2(1, 900) },
    uArrival: { value: -1 }, uFade: { value: 0 }, uWarmth: { value: 0 },
  };
  const lights = makeLights(lamps, bulbs, uniforms);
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
