import * as T from 'three';
import {J, HZ, HY, goldenGeometry} from './GoldenCoat.js';
import {travel, drift, restX, puppyScale, lowerBank} from './SnowBank.js';
import {createBreath} from './PuppyBreath.js';
import {noseSnow} from './NoseSnow.js';

const {smootherstep: ease, smoothstep, clamp} = T.MathUtils;
const JOINT_COUNT = 22;

const vs = `attribute float bone, kind;
  uniform mat4 joints[${JOINT_COUNT}];
  uniform vec4 frame;
  varying vec3 hair, N, P, worldPos;
  varying float tag, part, height;
  void main(){
    mat4 joint = joints[int(bone + .5)];
    vec3 v = (joint * vec4(position, 1.)).xyz;
    gl_Position = vec4((frame.xy + v.xy * frame.zw) * 2. - 1., -.38 - v.z * .33, 1.);
    hair = color;
    tag = kind;
    part = bone;
    P = position;
    worldPos = v;
    height = v.y;
    N = normalize(mat3(joint) * normal);
  }`;

const fs = `uniform float uSoftSmile, uWarmSide, uCoatSnow, uStarGlint;
  varying vec3 hair, N, P, worldPos;
  varying float tag, part, height;
  float hash(vec2 p){
    vec3 h = fract(p.xyx * vec3(.1031, .11369, .13787));
    h += dot(h, h.yzx + 19.19);
    return fract((h.x + h.y) * h.z);
  }
  float noise(vec2 p){
    vec2 i = floor(p), a = fract(p);
    a = a * a * (3. - 2. * a);
    return mix(
      mix(hash(i), hash(i + vec2(1., 0.)), a.x),
      mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), a.x),
      a.y
    );
  }
  void main(){
    vec3 n = normalize(N);
    vec3 moonDir = normalize(vec3(-.62, .58, .76));
    vec3 skyDir = normalize(vec3(.42, .84, -.14));
    vec3 cabinDir = normalize(vec3(-.85, .18, .22));
    float key = max(0., dot(n, moonDir));
    float top = max(0., dot(n, skyDir));
    float cabin = max(0., dot(n, cabinDir)) * uWarmSide;
    float rim = pow(1. - clamp(n.z, 0., 1.), 2.8) * (.18 + .82 * top);
    float bounce = max(0., -n.y);
    vec3 c;

    if (tag < 1.5) {
      vec2 uv = vec2(P.x + .18 * P.z, P.y + .06 * P.z);
      float freqX = 96., freqY = 22., clumpAmp = .16, strandAmp = .19;

      if (part < .5) { // pelvis / hindquarters
        uv = vec2(P.x * .95 + .14 * P.z, P.y * 1.05 - .08 * P.x);
        freqX = 88.; freqY = 20.; clumpAmp = .18; strandAmp = .17;
      } else if (part < 1.5) { // chest ruff
        uv = vec2((P.x + .03) * (1. + .52 * P.y) + .08 * P.z, P.y + .05 * P.z);
        uv.x += .014 * sin(P.y * 13. + P.x * 7.);
        freqX = 82.; freqY = 18.; clumpAmp = .21; strandAmp = .19;
      } else if (part < 2.5) { // neck
        uv = vec2(P.x * 1.1 + .12 * P.z, P.y);
        freqX = 92.; freqY = 22.; clumpAmp = .16; strandAmp = .18;
      } else if (part < 4.5) { // head & jaw
        float ly = P.y + .022;
        float cheek = smoothstep(.07, .22, abs(P.x)) * (1. - smoothstep(.0, .14, ly));
        float muzzle = smoothstep(.18, .38, P.z) * (1. - smoothstep(-.04, .06, ly));
        uv = mix(
          vec2(P.x * (1. - .72 * ly) + .08 * P.z, ly),
          vec2(ly + .30 * abs(P.x) + .05 * P.z, abs(P.x)),
          cheek
        );
        freqX = mix(118., 152., muzzle);
        freqY = mix(28., 44., muzzle);
        clumpAmp = mix(.13, .06, muzzle);
        strandAmp = mix(.17, .09, muzzle);
      } else if (part < 8.5) { // ears (root 5..6 + tip 7..8): silky wavy fur
        uv = vec2(P.x + .36 * P.z + .011 * sin(19. * P.y + P.x * 16.), P.y);
        freqX = 98.; freqY = 19.; clumpAmp = .17; strandAmp = .20;
      } else if (part > 10.5 && part < 14.5) { // eyelids (11..14)
        uv = vec2(P.x * 1.4, P.y * 1.4);
        freqX = 140.; freqY = 48.; clumpAmp = .05; strandAmp = .07;
      } else if (part > 16.5 && part < 18.5) { // paws (17..18)
        uv = vec2(P.x * 1.15, P.y + .18 * P.z);
        freqX = 124.; freqY = 34.; clumpAmp = .10; strandAmp = .13;
      } else if (part > 18.5) { // tail plume (19..21)
        uv = vec2(P.x + .25 * P.z, P.y * .9);
        freqX = 76.; freqY = 16.; clumpAmp = .20; strandAmp = .18;
      }

      float w1 = noise(uv * 17. + vec2(3.1, 7.4));
      float w2 = noise(uv * 37. + vec2(11.7, 2.3));
      vec2 flow = uv + vec2((w1 - .5) * .017 + (w2 - .5) * .007, (w1 - .5) * .006);
      vec2 strand = flow * vec2(freqX * 1.15, freqY * 1.05);
      vec2 clump = flow * vec2(freqX * .38, freqY * .46);
      float density = 1. - smoothstep(.85, 2.35, fwidth(strand.x));
      float coat = 1. + (strandAmp * 1.28) * (noise(strand) - .5) * density + (clumpAmp * 1.15) * (noise(clump) - .5);

      vec3 light = vec3(.090, .118, .188)
        + vec3(.295, .248, .198) * key
        + vec3(.142, .228, .425) * top
        + vec3(.082, .056, .034) * cabin
        + vec3(.052, .078, .125) * bounce;
      float contact = mix(.34, 1., smoothstep(-.018, .155, height));
      c = hair * light * coat * contact;
      // Soft moonlight silver-blue coat rim & snow under-reflection
      c += vec3(.082, .168, .305) * rim * (.72 + .28 * coat) + .014 * vec3(.44, .66, 1.) * bounce;

      // Subtle winter snowfall dusting on upward-facing crown/back/ear-top fur (brushed off by petting or shake!)
      if (uCoatSnow > .01 && n.y > .42 && !(part > 10.5 && part < 14.5)) {
        float faceKeepOut = (part > 2.5 && part < 3.5) ? smoothstep(.04, .18, P.y + .022) : 1.;
        float flakeCell = noise(P.xz * 78. + P.y * 42.);
        float frostDot = smoothstep(.78, .94, flakeCell) * smoothstep(.42, .82, n.y) * faceKeepOut * uCoatSnow;
        c = mix(c, vec3(.58, .72, .86) * (.55 + .45 * top), frostDot * .48);
      }

      if (part > 2.5 && part < 3.5) { // head
        float ly = P.y + .022;
        vec2 socket = vec2((abs(P.x) - .132) * 14.2, (ly - .020) * 18.8);
        c *= 1. - .20 * exp(-dot(socket, socket)) * smoothstep(.14, .26, P.z);
        float cornerSide = smoothstep(.075, .135, abs(P.x)) * (1. - smoothstep(.135, .175, abs(P.x)));
        float asym = P.x > 0. ? 1.0 : .78;
        float lipSoft = exp(-pow((ly + .180 - .007 * uSoftSmile * asym) / .013, 2.)) * cornerSide * smoothstep(.18, .32, P.z);
        c *= 1. + .08 * uSoftSmile * lipSoft;
        c *= .78 + .22 * smoothstep(-.23, -.09, ly);
      }
      if (part > 3.5 && part < 4.5) { // jaw under-shadow
        c *= .74 + .26 * smoothstep(-.048, .016, P.y);
      }
      if (part > .5 && part < 1.5) { // upper chest under-chin soft AO
        float underChin = 1. - smoothstep(.0, .34, length((P.xy - vec2(-.02, .24)) * vec2(.9, 1.3)));
        c *= .92 - .28 * underChin;
      }
      if (part > 10.5 && part < 14.5) { // recessed eyelids: blend smoothly into orbital coat without dome highlight
        float lidShade = .66 + .20 * smoothstep(-.016, .022, P.y);
        c *= lidShade;
        c -= vec3(.036, .072, .132) * rim * .65;
      }
      if (part > 4.5 && part < 8.5) c *= .79 + .18 * smoothstep(-.22, .06, P.y);
      if (part > 18.5) c *= .76;
    } else if (tag < 2.5) {
      vec3 V = vec3(0., 0., 1.);
      if (part > 8.5 && part < 10.5) { // eyeballs (9..10): dynamic moonlight cornea reflection, zero baked dots
        vec3 H1 = normalize(moonDir + V);
        vec3 H2 = normalize(skyDir + V);
        vec3 H3 = normalize(cabinDir + V);
        float cornealSpec = pow(max(0., dot(n, H1)), 92.) * .74;
        float skySheen = pow(max(0., dot(n, H2)), 20.) * .22;
        float warmGlint = pow(max(0., dot(n, H3)), 44.) * .11 * uWarmSide;
        vec3 Hstar = normalize(normalize(vec3(-.58, .66, .72)) + V);
        float aldebaranGlint = pow(max(0., dot(n, Hstar)), 120.) * .56 * uStarGlint;
        float fresnel = pow(1. - max(0., dot(n, V)), 3.0) * .13;
        c = hair * (.28 + .58 * key + .22 * top)
          + vec3(.72, .85, .98) * cornealSpec
          + vec3(.24, .36, .52) * skySheen
          + vec3(.72, .52, .32) * warmGlint
          + vec3(1.0, .58, .28) * aldebaranGlint
          + vec3(.14, .22, .34) * fresnel;
      } else { // wet nose leather
        vec3 H = normalize(normalize(vec3(-.36, .70, .82)) + V);
        float spec = pow(max(0., dot(n, H)), 34.);
        float softSpec = pow(max(0., dot(n, H)), 9.) * .16;
        float pores = .68 + .32 * noise(P.xy * 210. + P.z * 90.);
        c = hair * (.22 + .52 * key + .10 * top)
          + pores * (vec3(.078, .102, .135) * spec + vec3(.026, .036, .052) * softSpec + vec3(.016, .024, .040) * top);
      }
    } else {
      c = hair * (.20 + .34 * key);
    }
    gl_FragColor = vec4(c, 1.);
  }`;

const pulse = (t, at, w) => Math.exp(-(((t - at) / w) ** 2));
const envelope = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d));

function blinkPulse(t, at) {
  const dt = t - at;
  if (dt < -0.08 || dt > 0.22) return 0;
  return ease(dt, -0.075, -0.010) * (1 - ease(dt, 0.024, 0.172));
}

export function prepareCoat() {
  let worker, data = null, closed = false;
  function stop() { if (worker) { worker.terminate(); worker = null; } }
  try {
    worker = new Worker(new URL('./coat.worker.js', import.meta.url), {type: 'module'});
    worker.onmessage = ev => { if (!closed) data = ev.data; stop(); };
    worker.onerror = ev => { ev.preventDefault(); stop(); };
  } catch { stop(); }
  return {
    get ms() { return data?.ms; },
    take() {
      closed = true; stop();
      if (!data) return null;
      const g = new T.BufferGeometry();
      g.setIndex(new T.BufferAttribute(data.index, 1));
      for (const [name, a] of Object.entries(data.arrays)) {
        g.setAttribute(name, new T.BufferAttribute(a, ['kind', 'bone'].includes(name) ? 1 : 3));
      }
      data = null;
      return g;
    },
    dispose() { closed = true; stop(); data = null; },
  };
}

export function createPuppy(e, prepared) {
  const joints = Array.from({length: JOINT_COUNT}, () => new T.Matrix4());
  const frame = new T.Vector4();
  const mat = new T.ShaderMaterial({
    vertexColors: true,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    uniforms: {
      joints: {value: joints},
      frame: {value: frame},
      uSoftSmile: {value: 0},
      uWarmSide: {value: 1},
      uCoatSnow: {value: 0.16},
      uStarGlint: {value: 0},
    },
    vertexShader: vs,
    fragmentShader: fs,
  });
  const pup = new T.Mesh(prepared || goldenGeometry(), mat);
  pup.frustumCulled = false;
  pup.renderOrder = -884;
  e.scene.add(pup);

  const breath = e.params.get('breath') === 'off' ? null : createBreath(e);
  const xyz = new T.Vector3();
  const size = new T.Vector3();
  const rotation = new T.Euler();
  const q = new T.Quaternion();

  const eyeL = new T.Vector3(), eyeR = new T.Vector3();
  const nose = new T.Vector3(), aim = new T.Vector3(), face = new T.Vector3();
  const earLPt = new T.Vector3(), earRPt = new T.Vector3(), tail = new T.Vector3();

  let unit = 0, poseTime = 0, reactAt = -20;
  let lift = 0, attention = 0, tilt = 0, turn = 0, blink = 1, wag = 0;
  let headPitch = 0, neckPitch = 0, chestLean = 0, pawPress = 0;
  let coatSnow = 0.18, lastT = 0, dustBurst = 0;

  function bind(j, parent, x, y, z, pitch = 0, yaw = 0, roll = 0, sx = 1, sy = 1, sz = 1) {
    q.setFromEuler(rotation.set(pitch, yaw, roll, 'ZXY'));
    joints[j].compose(xyz.set(x, y, z), q, size.set(sx, sy, sz));
    if (parent >= 0) joints[j].premultiply(joints[parent]);
  }

  function project(out, j, x, y, z) {
    out.set(x, y, z).applyMatrix4(joints[j]);
    out.set((frame.x + out.x * frame.z) * e.width, (1 - frame.y - out.y * frame.w) * e.height, out.z);
  }

  const flakes = e.companion && e.params.get('snowcatch') !== 'off' ? noseSnow(e) : null;

  const regions = [
    ['nose', J.head, 0, -0.092 + HY, 0.435 + HZ, 0.095, 0.068],
    ['forehead', J.head, 0, 0.125 + HY, 0.215 + HZ, 0.225, 0.155],
    ['cheekL', J.head, -0.152, -0.060 + HY, 0.180 + HZ, 0.135, 0.145],
    ['cheekR', J.head, 0.152, -0.060 + HY, 0.180 + HZ, 0.135, 0.145],
    ['earL', J.leftEar, -0.065, -0.180, 0.065, 0.105, 0.195],
    ['earR', J.rightEar, 0.065, -0.180, 0.065, 0.105, 0.195],
    ['bridge', J.head, 0, -0.022 + HY, 0.265 + HZ, 0.092, 0.115],
  ].map(([name, j, x, y, z, rx, ry]) => ({
    name, j, x, y, z, rx, ry,
    pt: new T.Vector3(), a: new T.Vector3(), b: new T.Vector3(),
  }));

  const idlePose = {
    view: 0, look: 0, lead: 0, hello: 0,
    x: 0, y: 0, eyeX: 0, eyeY: 0,
    headX: 0, headY: 0, bodyX: 0, bodyY: 0,
    pet: 0, petEye: 0, petHead: 0, petBody: 0,
    earDropL: 0, earDropR: 0, earPerkL: 0, earPerkR: 0,
    earTipDropL: 0, earTipDropR: 0, earTipPerkL: 0, earTipPerkR: 0, earTipSwing: 0,
    notice: 0, softSmile: 0,
    joy: 0, shake: 0, reach: 0, snow: -1, ear: 0,
    tailDrive: 0, tailLag1: 0, tailLag2: 0,
    lookNeck: 0, lookChest: 0,
  };
  let up = 0, side = 0;

  function update(p, t, quiet, m = idlePose, star, meteor = null) {
    const w = e.width, h = e.height;
    const vert = 1 - smoothstep(w / h, 0.59, 1.2);
    unit = puppyScale(w, h, m.view);
    const base = drift(restX, vert);
    frame.set(restX - travel * p, base - m.view * lowerBank(w, h), unit / w, unit / h);

    const dx = (star?.x ?? 0) - (frame.x * w - 0.05 * unit);
    const dy = (1 - frame.y) * h - 0.635 * unit - (star?.y ?? 0);
    up = Math.atan2(dy, Math.hypot(dx, 0.44 * unit));
    side = Math.atan2(dx, 0.78 * unit);
    const dtStep = quiet ? 0 : clamp(t - lastT, 0, 0.12);
    lastT = t;
    poseTime = t;

    const dt = quiet ? -20 : t - reactAt;
    const cycle = t % 28.4;

    attention = Math.max(m.hello, envelope(dt, 0, 0.45, 1.22, 2.47));
    const pet = m.pet;
    const petEye = m.petEye ?? pet;
    const petHead = m.petHead ?? pet;
    const petBody = m.petBody ?? pet;
    const look = m.look;
    const lookNeck = m.lookNeck ?? look;
    const lookChest = m.lookChest ?? look;
    const reach = m.reach;
    const shake = m.shake;
    const notice = m.notice ?? 0;

    const active = Math.max(pet, look, reach, attention, notice * 0.65);
    const idle = ease(t, 1.88, 2.75) * (1 - Math.min(1, active));
    const sniff = (0.48 * pulse(t, 0.26, 0.115) + 0.58 * pulse(t, 0.65, 0.118)) * (1 - Math.min(1, active));
    const check = quiet ? 0 : idle * (pulse(cycle, 11.4, 1.25) + 0.52 * pulse(cycle, 21.6, 1.05));
    const sway = quiet ? 0 : idle * (0.58 * Math.sin(t * 0.52 + 0.7) + 0.42 * Math.sin(t * 0.31 + 2.1));
    const earTwitchL = quiet ? 0 : idle * (pulse(cycle, 6.2, 0.22) + 0.7 * pulse(cycle, 19.3, 0.20));
    const earTwitchR = quiet ? 0 : idle * (pulse(cycle, 15.8, 0.24) + 0.65 * pulse(cycle, 25.4, 0.18));

    lift = 1 - (1 - ease(t, 0.76, 2.06)) * (1 - Math.min(1, active));
    const low = 1 - lift;
    const inhale = quiet ? 0 : Math.sin(t * 1.94 - 0.85);
    const breathLift = 0.5 + 0.5 * inhale;
    pawPress = clamp(breathLift * 0.45 + petBody * 0.75, 0, 1);

    // Coat frost dusting accumulates slowly in the snow and brushes off cleanly when petted or shaken
    if (quiet) {
      coatSnow = 0.18;
      dustBurst = 0;
    } else {
      const brushRate = pet > 0.14 ? 0.55 * pet : 0;
      const shakeRate = Math.abs(shake) > 0.22 ? 1.8 * Math.abs(shake) : 0;
      const loss = (brushRate + shakeRate) * dtStep;
      const prevSnow = coatSnow;
      coatSnow = clamp(coatSnow + 0.018 * dtStep - loss, 0.04, 0.72);
      const shed = Math.max(0, prevSnow - coatSnow);
      dustBurst = clamp(dustBurst * Math.exp(-3.4 * dtStep) + shed * 5.2 + (pet > 0.22 ? 0.18 * dtStep : 0), 0, 1);
    }
    mat.uniforms.uCoatSnow.value = coatSnow;

    // Quiet meteor glance: if a high winter meteor streaks across the sky while idle, eyes & ears subtly notice it
    const meteorW = !quiet && active < 0.08 && meteor?.active ? clamp(meteor.weight, 0, 1) : 0;
    const mDx = meteorW > 0 ? (meteor.x - (frame.x * w - 0.05 * unit)) : 0;
    const mDy = meteorW > 0 ? ((1 - frame.y) * h - 0.635 * unit - meteor.y) : 0;
    const mSide = meteorW > 0 ? clamp(Math.atan2(mDx, 0.78 * unit), -0.9, 0.6) : 0;
    const mUp = meteorW > 0 ? clamp(Math.atan2(mDy, Math.hypot(mDx, 0.44 * unit)), 0, 0.8) : 0;

    const snowEyeFocus = m.snow >= 0 ? envelope(m.snow, 0.04, 0.38, 1.88, 2.22) : 0;
    const snowCrossEye = m.snow >= 0 ? envelope(m.snow, 1.65, 1.95, 2.28, 2.48) : 0;

    const targetSide = clamp(0.92 * side, -1.05, 0.55);
    const baseTurn = -0.34 + 0.13 * ease(t, 1.28, 2.55) + 0.048 * sway + 0.042 * sniff - 0.18 * check;

    const chestYaw = -0.10 * lookChest + 0.08 * (m.bodyX ?? 0) + 0.032 * sway - 0.06 * check;
    const chestPitch = 0.06 * low - 0.035 * lookChest + 0.042 * petBody + 0.018 * inhale;
    const chestRoll = -0.025 * (m.bodyX ?? 0) + 0.018 * sway;
    chestLean = petBody * 0.036 + attention * 0.015;

    neckPitch = 0.21 * low + 0.03 * sniff - 0.04 * attention - 0.095 * reach - lookNeck * (0.14 + 0.16 * Math.max(0.05, up)) + 0.035 * petBody;
    const neckYaw = baseTurn * 0.35 + (targetSide - baseTurn) * 0.34 * lookNeck + 0.11 * (m.bodyX ?? 0) + 0.12 * shake;
    const neckRoll = -0.04 * attention + 0.045 * (m.bodyX ?? 0) + 0.05 * shake;

    const headYawTotal = baseTurn + (-0.02 - baseTurn) * attention + 0.14 * petHead + 0.26 * (m.headX ?? m.x) + 0.34 * shake + 0.04 * reach + look * (targetSide - baseTurn);
    turn = headYawTotal;
    const headYawLocal = headYawTotal - chestYaw - neckYaw;

    headPitch = 0.04 + 0.24 * low + 0.035 * sniff + 0.085 * check + 0.010 * inhale
      - 0.055 * attention - 0.11 * (m.headY ?? m.y) - 0.155 * reach
      - look * (0.14 + 0.28 * Math.max(0.06, up));
    tilt = 0.015 + 0.020 * sway + 0.052 * envelope(t, 1.85, 2.55, 3.05, 4.10)
      - 0.15 * attention - 0.19 * (m.headX ?? m.x) + 0.12 * shake - 0.048 * look - 0.045 * petHead - 0.055 * (m.nuzzle ?? 0);

    mat.uniforms.uSoftSmile.value = clamp(m.softSmile ?? 0, 0, 1);
    mat.uniforms.uWarmSide.value = e.evening ? 0.55 + 0.45 * e.evening.uniforms.uDusk.value.w : 1;
    mat.uniforms.uStarGlint.value = clamp(look * 0.85 + (m.light ?? 0) * 0.55, 0, 1);
    const breeze = quiet ? 0 : (e.wind?.state?.air ?? 0);

    // 1. Pelvis
    const pelvisGround = (drift(restX + 0.22 * unit / w, vert) - base) * h / unit;
    bind(
      J.pelvis, -1,
      0.21 + 0.012 * sway + 0.010 * (m.bodyX ?? 0),
      pelvisGround + 0.175 - 0.008 * low,
      -0.18 + chestLean * 0.45,
      0.015 * low,
      0.02 * sway - 0.04 * lookChest,
      0.012 * sway
    );

    // 2. Chest
    bind(
      J.chest, J.pelvis,
      -0.21 + 0.010 * (m.bodyX ?? 0),
      0.135 + 0.009 * inhale + 0.016 * lookChest - 0.018 * low - 0.008 * petBody,
      0.18 + chestLean,
      chestPitch,
      chestYaw,
      chestRoll,
      1 + 0.010 * breathLift,
      1 + 0.015 * breathLift,
      1 + 0.012 * breathLift
    );

    // 3. Neck
    const neckExtend = 0.018 * lookNeck + 0.012 * reach - 0.015 * low;
    bind(
      J.neck, J.chest,
      -0.032 + 0.012 * (m.headX ?? m.x) - 0.016 * lookNeck,
      0.200 + neckExtend,
      0.064 + 0.020 * low + 0.024 * petBody + 0.012 * attention,
      neckPitch,
      neckYaw,
      neckRoll
    );

    // 4. Head (occiput pivot)
    bind(
      J.head, J.neck,
      -0.010 + 0.015 * (m.headX ?? m.x) - 0.012 * look,
      0.140 - 0.022 * low - 0.010 * sniff + 0.008 * attention + 0.012 * look + 0.009 * reach + 0.014 * (m.headY ?? m.y) - 0.012 * petHead,
      0.028 + 0.028 * low + 0.018 * petHead + 0.016 * attention,
      headPitch,
      headYawLocal,
      tilt
    );

    // 5. Lower jaw
    const jawTuck = -0.055 * look;
    const jawRelax = 0.020 * clamp((m.softSmile ?? 0) - 0.35, 0, 1);
    bind(J.jaw, J.head, 0, -0.156, 0.104, jawTuck + jawRelax, 0, 0);

    // 6. Eyelids & Eyeballs (expressive awake almond aperture; glides smoothly closed on blink/pet)
    const baseBlinkL = quiet ? 0 : Math.max(
      blinkPulse(cycle, 2.95),
      blinkPulse(cycle, 7.62),
      blinkPulse(cycle, 13.45),
      blinkPulse(cycle, 18.88),
      blinkPulse(cycle, 24.40),
      blinkPulse(m.snow, 2.08),
      0.68 * Math.abs(shake)
    );
    const baseBlinkR = quiet ? 0 : Math.max(
      blinkPulse(cycle - 0.014, 2.95),
      blinkPulse(cycle - 0.014, 7.62),
      blinkPulse(cycle - 0.014, 13.45),
      blinkPulse(cycle - 0.014, 18.88),
      blinkPulse(cycle - 0.014, 24.40),
      blinkPulse(m.snow - 0.012, 2.08),
      0.68 * Math.abs(shake)
    );
    const squint = clamp(petEye * 0.78 + notice * 0.08, 0, 0.85);
    const alertLift = -0.12 * clamp(snowEyeFocus + 0.45 * attention + 0.35 * (m.lead * (1 - look)), 0, 1);
    const closeL = Math.max(baseBlinkL, squint);
    const closeR = Math.max(baseBlinkR, squint);
    blink = 1 - Math.max(closeL, closeR);

    const gazeYaw = clamp(
      0.26 * m.eyeX + 0.32 * side * (m.lead - 0.55 * look) - 0.14 * snowEyeFocus + 0.26 * mSide * meteorW,
      -0.36, 0.36
    );
    const gazePitch = clamp(
      -0.22 * m.eyeY - 0.28 * up * (m.lead - 0.48 * look) - 0.24 * snowEyeFocus + 0.22 * snowCrossEye - 0.22 * mUp * meteorW,
      -0.32, 0.30
    );

    const follow = 0.085 * pulse(t, 1.67, 0.27) - 0.045 * pulse(t, 2.14, 0.21) + 0.048 * m.joy + 0.24 * m.ear + 0.075 * (m.lead - look) + 0.08 * meteorW;

    for (let i = 0; i < 2; i++) {
      const sign = i * 2 - 1;
      const close = i === 0 ? closeL : closeR;
      const earDrop = i === 0 ? (m.earDropL ?? pet) : (m.earDropR ?? pet);
      const earPerk = i === 0 ? (m.earPerkL ?? 0) : (m.earPerkR ?? 0);
      const earTipDrop = i === 0 ? (m.earTipDropL ?? earDrop) : (m.earTipDropR ?? earDrop);
      const earTipPerk = i === 0 ? (m.earTipPerkL ?? earPerk) : (m.earTipPerkR ?? earPerk);
      const earTwitch = i === 0 ? earTwitchL : earTwitchR;

      // Eyeball
      const ex = 0.132 * sign;
      const ey = 0.022 + HY;
      const ez = 0.210 + HZ;
      const converge = -sign * 0.16 * snowCrossEye;
      bind(J.leftEye + i, J.head, ex, ey, ez, gazePitch, gazeYaw + converge + 0.30 * sign, 0);

      // Upper lid: retracted high when awake (close=0), glides smoothly down over cornea when blinking/petted!
      const upperClosePitch = alertLift + close * 1.18 + gazePitch * 0.26;
      bind(J.leftUpperLid + i, J.head, ex, ey, ez, upperClosePitch, 0.30 * sign, -0.04 * sign);

      // Lower lid: gently cradles eye awake, rises softly into warm crescent when petted/blinking
      const lowerLiftPitch = -(close * 0.42 + squint * 0.26) + gazePitch * 0.12;
      bind(J.leftLowerLid + i, J.head, ex, ey, ez, lowerLiftPitch, 0.30 * sign, 0.03 * sign);

      // 2-Stage Ear: ear root responds first, ear tip follows with genuine soft secondary lag
      const earBasePitch = -0.46 * headPitch + follow * 0.36 + 0.16 * earDrop - 0.15 * earPerk - 0.12 * earTwitch;
      const earBaseYaw = -sign * (0.09 + 0.11 * earDrop - 0.08 * earPerk) - 0.18 * shake + 0.14 * m.ear;
      const earBaseRoll = -0.34 * tilt + sign * (follow * 0.28 - 0.18 * earDrop + 0.13 * earPerk + 0.08 * earTwitch + 0.010 * Math.sin(t * 1.42 + i * 1.3)) + 0.14 * m.ear;
      bind(
        J.leftEar + i, J.head,
        0.228 * sign,
        0.118 - 0.020 * earDrop + 0.010 * earPerk,
        0.032 - 0.010 * earDrop,
        earBasePitch,
        earBaseYaw,
        earBaseRoll
      );

      // Ear tip child: lags behind ear root + catches subtle forest breeze flutter
      const tipSwing = m.earTipSwing ?? m.ear;
      const windFlutter = breeze * (0.024 + 0.016 * Math.sin(t * 2.6 + i * 1.9));
      const tipPitch = -0.14 * headPitch + 0.12 * earTipDrop - 0.08 * earTipPerk + 0.10 * Math.abs(tipSwing) + windFlutter * 0.4;
      const tipRoll = -0.16 * tilt + sign * (-0.12 * earTipDrop + 0.10 * earTipPerk + 0.14 * earTwitch + 0.012 * Math.sin(t * 1.42 - 0.35 + i * 1.3)) + 0.28 * tipSwing + windFlutter;
      bind(
        J.leftEarTip + i, J.leftEar + i,
        0.078 * sign,
        -0.165,
        0.036,
        tipPitch,
        -0.14 * tipSwing,
        tipRoll
      );

      // Shoulders
      const shX = i ? 0.145 : -0.195;
      bind(
        J.leftShoulder + i, J.chest,
        shX,
        -0.085 - 0.008 * breathLift + 0.006 * petBody,
        0.135 + 0.018 * petBody,
        0.14 - 0.06 * chestPitch,
        0.08 * sign,
        -0.05 * sign
      );

      // Forepaws anchored to SnowBank drift() curve
      const pawX = i ? 0.129 : -0.225;
      const ground = (drift(restX + pawX * unit / w, vert) - base) * h / unit;
      const pressSink = 0.004 * breathLift + 0.007 * petBody;
      bind(
        J.leftPaw + i, -1,
        pawX + 0.004 * sway,
        ground - pressSink,
        0.225 + 0.012 * petBody,
        -0.03 * petBody,
        0.095 * sign,
        -0.035 * sign,
        1 + 0.018 * pressSink * 10,
        1 - 0.024 * pressSink * 10,
        1 + 0.015 * pressSink * 10
      );
    }

    // 7. 3-Segment Tail
    const happy = envelope(dt, 0.16, 0.48, 1.30, 2.15);
    const welcome = envelope(t, 1.55, 2.22, 3.45, 4.45);
    const idlePause = quiet ? 0 : smoothstep(-0.15, 0.45, Math.sin(t * 0.42 + 0.4));
    const wagAmp = Math.max(happy * 0.72, m.tailDrive ?? (m.joy * 0.65));
    const wagAmpMid = Math.max(happy * 0.72, m.tailLag1 ?? wagAmp);
    const wagAmpTip = Math.max(happy * 0.72, m.tailLag2 ?? wagAmpMid);

    const sweep = (u, amp) =>
      (quiet ? 0 : 0.075 * idlePause * Math.sin(1.75 * u)) +
      0.20 * welcome * (1 - clamp(amp, 0, 1)) * Math.sin(6.4 * (u - 1.66)) +
      0.34 * amp * Math.sin(6.8 * (u - 0.21));

    const wRoot = sweep(t, wagAmp);
    const wMid = sweep(t - 0.085, wagAmpMid);
    const wTip = sweep(t - 0.175, wagAmpTip) + breeze * 0.032 * Math.sin(t * 2.1 + 0.7);
    wag = wRoot;

    bind(J.tailRoot, J.pelvis, 0.22 - 0.045 * vert, -0.075, -0.22, -0.26 + wRoot * 0.75, 0.14 + wRoot * 0.35, -0.68 + 0.18 * vert - 0.34 * wRoot);
    bind(J.tailMid, J.tailRoot, 0.008, 0.138, 0, 0.14 + 0.28 * wMid, 0.12 * wMid, 0.18 - 0.30 * wMid);
    bind(J.tailTip, J.tailMid, -0.006, 0.148, 0, 0.18 + 0.34 * wTip, 0.14 * wTip, 0.22 - 0.34 * wTip);

    project(nose, J.head, 0, -0.092 + HY, 0.435 + HZ);
    project(aim, J.head, -0.08, -0.168 + HY, 0.685 + HZ);
    project(eyeL, J.leftEye, 0, 0, 0.036);
    project(eyeR, J.rightEye, 0, 0, 0.036);
    project(face, J.head, 0, 0.010 + HY, 0.14 + HZ);
    project(earLPt, J.leftEarTip, -0.04, -0.10, 0.04);
    project(earRPt, J.rightEarTip, 0.04, -0.10, 0.04);
    project(tail, J.tailTip, -0.05, 0.15, 0);

    breath?.update(nose, aim, unit, t, quiet || m.snow >= 0);
    flakes?.update(nose, unit, m.snow);

    for (const r of regions) {
      project(r.pt, r.j, r.x, r.y, r.z);
      project(r.a, r.j, r.x + r.rx, r.y, r.z);
      project(r.b, r.j, r.x, r.y + r.ry, r.z);
      r.a.sub(r.pt);
      r.b.sub(r.pt);
    }
  }

  function part(x, y, touch) {
    for (const r of regions) {
      const {a, b, pt} = r;
      const dx = x - pt.x, dy = y - pt.y;
      const det = a.x * b.y - a.y * b.x;
      if (Math.abs(det) < 0.5) continue;
      const rx = (dx * b.y - dy * b.x) / det;
      const ry = (dy * a.x - dx * a.y) / det;
      const pad = (touch ? 5 : 2) / Math.max(9, unit * r.rx);
      if (rx * rx + ry * ry < (1 + pad) ** 2) return r.name;
    }
    return null;
  }

  function sightPoints() {
    return {
      eyeL: eyeL.toArray(),
      eyeR: eyeR.toArray(),
      nose: nose.toArray(),
      earL: earLPt.toArray(),
      earR: earRPt.toArray(),
      face: face.toArray(),
      unit,
    };
  }

  return {
    update,
    eye: face,
    part,
    sightPoints,
    get unit() { return unit; },
    get pawPress() { return pawPress; },
    get dustBurst() { return dustBurst; },
    get coatSnow() { return coatSnow; },
    get crown() { return regions[1].pt; },
    hit(x, y) { return !!part(x, y, false); },
    attend() { if (poseTime - reactAt >= 2.6) reactAt = poseTime; },
    snapshot() {
      return {
        zones: Object.fromEntries(regions.map(r => [r.name, r.pt.toArray().slice(0, 2)])),
        up, side,
        eye: eyeL.toArray(),
        eyeR: eyeR.toArray(),
        nose: nose.toArray(),
        face: face.toArray(),
        tail: tail.toArray(),
        unit, lift, turn, tilt, blink, wag, attention, poseTime,
        headPitch, neckPitch, chestLean, coatSnow, pawPress,
        joints: JOINT_COUNT,
        breath: breath?.phase,
      };
    },
    dispose() {
      flakes?.dispose();
      breath?.dispose();
      pup.removeFromParent();
      pup.geometry.dispose();
      mat.dispose();
    },
  };
}
