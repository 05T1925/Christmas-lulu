import * as T from 'three';
import {createRandom} from '../utils/random.js';

const {clamp, smoothstep} = T.MathUtils;
const BASE_COUNT = 147;
const BOUGH_SLOTS = 13;
const PET_DUST_SLOTS = 8;

// Single Points batch (zero extra draw calls):
// - 0..146:   147 permanent depth-layered winter snow particles (never borrowed), with soft near-field bokeh
// - 147..159: 13 dedicated bough-shed slots projected from Copse.js real low-bough anchor (clipped when idle)
// - 160..167: 8 dedicated ultra-fine frost-dust slots released softly when petting brushes snow off the coat
export function createForestAir(e) {
  const rnd = createRandom(112057);
  const p = [];
  const slotId = [];
  for (let j = 0; j < BASE_COUNT; j++) {
    p.push(rnd(), rnd(), rnd());
    slotId.push(0);
  }
  for (let j = 0; j < BOUGH_SLOTS; j++) {
    p.push(rnd(), rnd(), rnd());
    slotId.push(1);
  }
  for (let j = 0; j < PET_DUST_SLOTS; j++) {
    p.push(rnd(), rnd(), rnd());
    slotId.push(2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('aSlot', new T.Float32BufferAttribute(slotId, 1));

  const u = {
    clock: {value: 0},
    amount: {value: 0},
    ratio: {value: 1},
    wind: {value: 0},
    face: {value: new T.Vector2()},
    muzzle: {value: new T.Vector4()},
    star: {value: new T.Vector2()},
    bough: {value: new T.Vector2(0.894, 0.688)},
    petOrigin: {value: new T.Vector2(0.66, 0.56)},
    fall: {value: -1},
    shedGain: {value: 1},
    dustAge: {value: -1},
    dustGain: {value: 0},
    layers: {value: e.params.get('depthsnow') === 'off' ? 0 : 1},
  };
  const shedEnabled = e.companion && e.params.get('boughs') !== 'off';

  const mat = new T.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `attribute float aSlot;
      uniform float clock, amount, ratio, wind, fall, shedGain, dustAge, dustGain, layers;
      uniform vec2 face, star, bough, petOrigin;
      uniform vec4 muzzle;
      float clearFace(vec2 q){
        float d = min(length(q - muzzle.xy),length(q - muzzle.zw));
        return smoothstep(.06,.13,d)*smoothstep(.09,.19,length(q-face))*smoothstep(.065,.17,length(q-star));
      }
      varying float alpha, nearBokeh, streak, windLane;
      varying vec2 vScreen;
      void main(){
        float depth = position.z;
        nearBokeh = 0.;
        streak = 0.;
        windLane = 0.;
        vScreen = vec2(.5);
        if (aSlot > 1.5) {
          // Dedicated ultra-fine frost dust brushed softly off the puppy's crown while petting
          if (dustAge < 0. || dustGain <= .01) {
            alpha = 0.;
            gl_PointSize = 1.;
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          float a = max(0., dustAge - .16 * position.y);
          float driftX = (position.x - .5) * .058 + .024 * a * (wind + .35);
          float driftY = .018 * sin(a * 3.1 + position.x * 6.2) - .055 * a * a + .012 * a;
          vec2 q = vec2(petOrigin.x + driftX * (.35 + a), petOrigin.y + driftY);
          alpha = .42 * dustGain * smoothstep(0., .09, a) * (1. - smoothstep(.38, 1.08, a)) * smoothstep(.19, .84, amount);
          gl_PointSize = ratio * (1.25 + 1.85 * depth);
          gl_Position = vec4(q * 2. - 1., 0., 1.);
          return;
        }
        if (aSlot > .5) {
          // Dedicated bough-shed slot: clipped cleanly when inactive (zero ambient snow loss)
          if (fall < 0. || shedGain <= .01) {
            alpha = 0.;
            gl_PointSize = 1.;
            gl_Position = vec4(2., 2., 2., 1.);
            return;
          }
          float a = max(0., fall - .12 * position.y);
          float spread = (position.x - .5) * .095;
          vec2 q = vec2(
            bough.x + spread * (.07 + a) + .022 * a * wind,
            bough.y - .155 * a * a - .040 * a * depth
          );
          float quiet = clearFace(q);
          alpha = .50 * shedGain * smoothstep(.0, .055, a) * (1. - smoothstep(.42, 1.05, a)) * smoothstep(.19, .84, amount) * quiet;
          gl_PointSize = ratio * (1.45 + 2.75 * depth);
          gl_Position = vec4(q * 2. - 1., 0., 1.);
          return;
        }
        // Permanent 147 depth-layered snow particles with near-field optical softness
        float speed = .021 + .053 * depth;
        float t = clock * speed;
        float near = smoothstep(.84, 1., depth);
        nearBokeh = near;
        float windStrength = abs(wind);
        float laneWave = .5 + .5 * sin(clock * (.72 + .22 * depth) + position.y * 19. + position.x * 13.);
        windLane = clamp(windStrength * (.18 + .70 * depth) * (.72 + .28 * laneWave), 0., 1.);
        float crossDrift = wind * (.013 + .018 * depth) + wind * (.010 + .022 * near) * (laneWave - .5);
        float fallDrift = wind * (.002 + .009 * depth) * (0.55 + .45 * laneWave);
        vec2 q = vec2(
          fract(position.x + crossDrift + .018 * sin(t * 6. + position.y * 37.) - .153 * amount * depth),
          fract(position.y - t + fallDrift)
        );
        streak = clamp(windStrength * (.36 + .24 * depth) + near * (.35 + .18 * windLane), 0., 1.);
        float diameter = 1.05 + 2.35 * depth * depth + near * (6.2 + 1.15 * windLane);
        alpha = (.086 + .25 * depth) * (1. - .68 * near) * layers;
        float quiet = clearFace(q);
        alpha *= smoothstep(.19, .84, amount) * quiet * smoothstep(.02, .22, q.y) * (1. - smoothstep(.71, .95, q.y));
        gl_PointSize = ratio * diameter;
        vScreen = q;
        gl_Position = vec4(q * 2. - 1., 0., 1.);
      }`,
    fragmentShader: `varying float alpha, nearBokeh, streak, windLane;
      varying vec2 vScreen;
      void main(){
        if (alpha <= .001) discard;
        vec2 p = gl_PointCoord - .5;
        vec2 stretched = vec2(p.x * (1. + .28 * streak * nearBokeh), p.y * (1. - .20 * nearBokeh));
        float r = length(stretched);
        float crisp = 1. - smoothstep(.05, .49, r);
        float bokeh = (1. - smoothstep(.08, .50, r)) * (.66 + .34 * smoothstep(.20, .38, r) * (1. - smoothstep(.38, .50, r)));
        float mask = mix(crisp, bokeh, nearBokeh);
        float hearthSide = (1. - smoothstep(.08, .48, vScreen.x)) * (1. - smoothstep(.18, .56, vScreen.y));
        float auroraTop = smoothstep(.42, .86, vScreen.y);
        vec3 tint = mix(vec3(.58, .72, .86), vec3(.66, .80, .94), nearBokeh * .45);
        tint = mix(tint, vec3(.86, .74, .60), hearthSide * .28);
        tint = mix(tint, vec3(.58, .84, .88), auroraTop * .22);
        tint = mix(tint, vec3(.54, .78, .84), windLane * .12);
        gl_FragColor = vec4(tint, alpha * mask * (1. + windLane * .06));
      }`,
  });

  const cloud = new T.Points(g, mat);
  cloud.frustumCulled = false;
  cloud.renderOrder = -875;
  e.scene.add(cloud);

  let shedStart = -10, shedLoad = 1.0, lastTriggerAt = -20, lastAge = 0;
  let dustStart = -10, lastDustAt = -20;
  const origin = new T.Vector2();

  return {
    snapshot: () => ({origin:origin.toArray(), age:u.fall.value, gain:u.shedGain.value}),
    update(p, eye, star, age, boughAnchor, boughImpulse, dustImpulse, crownPt, trail, sight) {
      cloud.visible = !e.reducedMotion && p > 0.19;
      u.clock.value = e.time;
      u.ratio.value = e.pixelRatio;
      u.amount.value = p;
      const wind = e.wind.state.air;
      u.wind.value = wind;
      u.face.value.set(eye ? eye.x / e.width : 0.66, eye ? 1 - eye.y / e.height : 0.5);
      u.star.value.set(star.x / e.width, 1 - star.y / e.height);

      if (sight) u.muzzle.value.set(sight.eyeR[0]/e.width,1-sight.eyeR[1]/e.height,
        sight.nose[0]/e.width,1-sight.nose[1]/e.height);

      const dt = Math.max(0, Math.min(0.2, age - lastAge));
      // The reduced-motion pose rewinds the lakeside clock, invalidating old bursts.
      if (e.reducedMotion || age < lastAge || age < 0.05) {
        shedStart = -10; shedLoad = 1.0; lastTriggerAt = -20;
        dustStart = -10; lastDustAt = -20;
        origin.set(0, 0);
        u.shedGain.value = 1;
        u.dustGain.value = 0;
      }
      lastAge = age;

      if (age - lastTriggerAt > 4.5) {
        shedLoad = Math.min(1.0, shedLoad + dt * 0.055);
      }

      // Bough shed on genuine puppy disturbance or wind gust (diminishing yield)
      const gust = Math.abs(wind) > 0.82 && (age % 19.5) > 9.4 && (age % 19.5) < 9.75;
      const disturbed = boughImpulse > 0.24 || (!trail && gust);
      if (shedEnabled && !e.reducedMotion && p > 0.85 && disturbed && age - lastTriggerAt > 2.8 && shedLoad > 0.18) {
        origin.set(boughAnchor.worldX,boughAnchor.worldY);
        shedStart = age;
        lastTriggerAt = age;
        u.shedGain.value = clamp(shedLoad, 0.2, 1.0);
        shedLoad = Math.max(0.16, shedLoad * 0.64);
      }
      const fallAge = age - shedStart;
      u.bough.value.set(origin.x-boughAnchor.cameraX,origin.y-boughAnchor.cameraY);
      u.fall.value = shedEnabled && shedStart >= 0 && fallAge >= 0 && fallAge < 1.24 ? fallAge : -1;

      // Soft crown frost-dust puff when petting brushes snow off the puppy's head
      if (!e.reducedMotion && p > 0.85 && dustImpulse > 0.12 && age - lastDustAt > 1.35 && crownPt) {
        dustStart = age;
        lastDustAt = age;
        u.petOrigin.value.set(crownPt[0] / e.width, 1 - crownPt[1] / e.height + 0.02);
        u.dustGain.value = clamp(dustImpulse, 0.25, 0.85);
      }
      const dAge = age - dustStart;
      u.dustAge.value = dustStart >= 0 && dAge >= 0 && dAge < 1.22 ? dAge : -1;

      if (!u.layers.value && u.fall.value < 0 && u.dustAge.value < 0) cloud.visible = false;
    },
    dispose() {
      cloud.removeFromParent();
      g.dispose();
      mat.dispose();
    },
  };
}
