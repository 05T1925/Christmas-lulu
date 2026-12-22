import * as T from 'three';
import {createRandom} from '../utils/random.js';

// Local axes: muzzle points +Z, up is +Y, viewer-right is +X.
// 22-joint anatomical rig: eyes, upper/lower eyelids, ear root + ear tip (2-stage lag),
// occiput-pivoted head, independent jaw, neck, chest, shoulders, snow-anchored paws,
// pelvis & 3-segment flexible tail.
export const J = {
  pelvis: 0,
  chest: 1,
  neck: 2,
  head: 3,
  jaw: 4,
  leftEar: 5,
  rightEar: 6,
  leftEarTip: 7,
  rightEarTip: 8,
  leftEye: 9,
  rightEye: 10,
  leftUpperLid: 11,
  rightUpperLid: 12,
  leftLowerLid: 13,
  rightLowerLid: 14,
  leftShoulder: 15,
  rightShoulder: 16,
  leftPaw: 17,
  rightPaw: 18,
  tailRoot: 19,
  tailMid: 20,
  tailTip: 21,
};

const {smoothstep: s} = T.MathUtils;
const mix = (a, b, t) => a + (b - a) * t;
const spot = (x, y) => Math.exp(-x * x - y * y);

// Cohesive 8–12 week golden retriever puppy coat palette.
const honey = 0xe3ad68;
const cream = 0xffe5b8;
const flax = 0xf4cb8b;
const earMid = 0xc27b40;
const earDeep = 0x9c5a29;

// Skull sections in J.head space (origin sits near occiput / back-top pivot so looking up
// keeps the lower jaw light and sleek instead of jutting forward).
export const HZ = 0.068;
export const HY = -0.022;
const skull = [
  [-0.228 + HY, 0, 0.140 + HZ, 0.014, 0.020, 0.000],
  [-0.210 + HY, 0, 0.108 + HZ, 0.098, 0.145, 0.050],
  [-0.184 + HY, 0, 0.064 + HZ, 0.156, 0.194, 0.118],
  [-0.150 + HY, 0, 0.036 + HZ, 0.204, 0.222, 0.168],
  [-0.112 + HY, 0, 0.018 + HZ, 0.238, 0.236, 0.190],
  [-0.068 + HY, 0, 0.004 + HZ, 0.268, 0.242, 0.168],
  [-0.020 + HY, 0, -0.006 + HZ, 0.285, 0.246, 0.104],
  [0.030 + HY, 0, -0.012 + HZ, 0.292, 0.256, 0.038],
  [0.086 + HY, 0, -0.018 + HZ, 0.294, 0.264, 0.010],
  [0.152 + HY, 0, -0.026 + HZ, 0.276, 0.256, 0.000],
  [0.214 + HY, 0, -0.036 + HZ, 0.232, 0.216, 0.000],
  [0.258 + HY, 0, -0.046 + HZ, 0.164, 0.154, 0.000],
  [0.282 + HY, 0, -0.052 + HZ, 0.090, 0.086, 0.000],
  [0.292 + HY, 0, -0.055 + HZ, 0.005, 0.005, 0.000],
];

// Soft puppy facial sculpting: sculpted almond orbital socket, gentle brow (AU101),
// smooth stop, plump upper flews, neutral relaxed mouth (no fixed upward smile).
function front(x, y, z, f, extra) {
  if (f <= 0) return z;
  const side = Math.abs(x);
  const ly = y - HY;
  const bridge = 0.086 + 0.066 * (1 - s(ly, -0.15, 0.024));
  const muzzle = extra * Math.exp(-((side / bridge) ** 3.15)) * Math.pow(f, 0.46);
  // Sculpted orbital pocket matching the almond eyeball & brow arch
  const socket = spot((side - 0.132) / 0.064, (ly - 0.020) / 0.044);
  const brow = spot((side - 0.114) / 0.060, (ly - 0.076 + 0.10 * (side - 0.114)) / 0.038);
  const furrow = spot(x / 0.040, (ly - 0.095) / 0.072);
  const stopDip = spot(x / 0.058, (ly - 0.015) / 0.032);
  const flew = spot((side - 0.068) / 0.064, (ly + 0.138) / 0.048);
  const philtrum = spot(x / 0.014, (ly + 0.148) / 0.042);
  const cheek = spot((side - 0.210) / 0.068, (ly + 0.056) / 0.082);
  return (
    z +
    muzzle -
    0.044 * socket +
    0.021 * brow -
    0.008 * furrow -
    0.010 * stopDip +
    0.021 * flew -
    0.007 * philtrum +
    0.022 * cheek
  );
}

function sample(rows, t) {
  const i = Math.min(rows.length - 2, Math.floor(t));
  const v = t - i;
  return rows[i].map((b, k) => {
    const a = rows[Math.max(0, i - 1)][k];
    const c = rows[i + 1][k];
    const d = rows[Math.min(rows.length - 1, i + 2)][k];
    return b + 0.5 * v * (c - a + v * (2 * a - 5 * b + 4 * c - d + v * (3 * (b - c) + d - a)));
  });
}

function faceColor(x, y, z) {
  const a = Math.abs(x);
  const ly = y - HY;
  const lz = z - HZ;
  const face = s(lz, 0.05, 0.19);
  const light = face * (0.58 * s(-ly, 0.055, 0.16) + 0.26 * spot(x / 0.072, (ly - 0.025) / 0.15));
  const orbitShade = face * (
    0.44 * spot((a - 0.132) / 0.066, (ly - 0.018) / 0.048) +
    0.18 * spot((a - 0.092) / 0.036, (ly - 0.002) / 0.030)
  );
  // Neutral relaxed mouth closure shadow (gently slopes down at corners, never cartoon upward smile)
  const neutralRim = -0.184 - 0.010 * s(a, 0.045, 0.145) + 0.007 * spot(x / 0.024, 0);
  const cleft = 0.29 * spot((ly - neutralRim) / 0.009, 0) * (1 - s(a, 0.105, 0.155)) +
    0.26 * spot(x / 0.0065, (ly + 0.152) / 0.036);
  const brow = 0.22 * spot((a - 0.114) / 0.060, (ly - 0.084) / 0.040);
  const crownGold = 0.16 * s(ly, 0.12, 0.26);
  return new T.Color(flax)
    .lerp(new T.Color(cream), Math.min(1, light + brow))
    .lerp(new T.Color(honey), crownGold)
    .multiplyScalar((1 - orbitShade) * (1 - Math.min(0.54, cleft) * face));
}

export function goldenGeometry() {
  const pos = [];
  const norm = [];
  const col = [];
  const bone = [];
  const kind = [];
  const indices = [];
  const rng = createRandom(0x70bd22);
  const tint = new T.Color();

  function vertex(x, y, z, nx, ny, nz, color, j, k) {
    pos.push(x, y, z);
    norm.push(nx, ny, nz);
    col.push(color.r, color.g, color.b);
    bone.push(j);
    kind.push(k);
  }

  function append(g, j, paint, k, down = 0) {
    const {position: p, normal: n} = g.attributes;
    const offset = bone.length;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      tint.set(typeof paint === 'function' ? paint(x, y, z) : paint);
      vertex(x, y, z, nx, ny, nz, tint, j, k);
    }
    for (const i of g.index.array) indices.push(i + offset);

    if (down > 0) {
      const isHead = j === J.head;
      const isChest = j === J.chest || j === J.neck || j === J.leftShoulder || j === J.rightShoulder;
      const isEar = j === J.leftEar || j === J.rightEar || j === J.leftEarTip || j === J.rightEarTip;
      const isPelvis = j === J.pelvis;
      const isTail = j === J.tailRoot || j === J.tailMid || j === J.tailTip;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
        const keepProb = isChest ? 0.72 : isEar ? 0.74 : isTail ? 0.66 : 0.56;
        if (nz < -0.34 || rng() > keepProb) continue;
        if (isHead && z > 0.11 + HZ && y < 0.11 + HY && Math.abs(x) < 0.215) continue;
        const backSlope = (isPelvis || isChest) && ny > 0.30 && nz < 0.38 ? 0.30 : 1.0;
        const isTip = j === J.leftEarTip || j === J.rightEarTip;
        const m = down * (0.42 + 0.58 * rng()) * backSlope * (isTip ? 1.46 : isChest && z > 0.02 ? 1.32 : 1.0);
        const w = 0.0038 + rng() * 0.0044;

        let fx = nx * 0.24 + rng.signed() * 0.15;
        let fy = ny * 0.16 - 0.92 + rng.signed() * 0.10;
        let fz = nz * 0.32;
        if (isHead) {
          fx = Math.sign(x || 1) * 0.32 + nx * 0.22 + rng.signed() * 0.11;
          fy = ny > 0.58 ? 0.12 : -0.82;
          fz = nz * 0.22 - 0.14;
        } else if (isEar) {
          fx = nx * 0.18 + 0.19 * Math.sin(y * 24 + x * 12);
          fy = -0.96;
          fz = nz * 0.26;
        } else if (isChest) {
          fx = nx * 0.26 + 0.24 * Math.sin(15 * y + 7 * x);
          fy = -0.92;
          fz = nz * 0.38;
        } else if (isTail) {
          fx = nx * 0.35 + 0.26;
          fy = ny * 0.28 - 0.65;
          fz = nz * 0.30;
        }
        const flen = Math.hypot(fx, fy, fz) || 1;
        const dx = (fx / flen) * m;
        const dy = (fy / flen) * m;
        const dz = (fz / flen) * m;
        const xyLen = Math.hypot(dx, dy) || 1;
        const tx = (-dy / xyLen) * w;
        const ty = (dx / xyLen) * w;
        const a = bone.length;
        const b = offset + i;
        tint.fromArray(col, 3 * b).multiplyScalar(rng.range(0.88, 1.13));
        vertex(x - tx, y - ty, z - 0.001, nx, ny, nz, tint, j, k);
        vertex(x + tx, y + ty, z - 0.001, nx, ny, nz, tint, j, k);
        vertex(x + dx, y + dy, z + dz, nx, ny, nz, tint, j, k);
        indices.push(a, a + 2, a + 1);
      }
    }
    g.dispose();
  }

  function section(j, rows, paint, {sides = 36, steps = 4, warp, down = 0.013, k = 0} = {}) {
    const p = [], ix = [];
    for (let i = 0; i <= (rows.length - 1) * steps; i++) {
      const [y, cx, cz, w, d, e = 0] = sample(rows, i / steps);
      for (let a = 0; a < sides; a++) {
        const theta = (2 * Math.PI * a) / sides;
        const f = Math.cos(theta);
        const x = cx + Math.sin(theta) * w;
        const z = cz + f * d;
        p.push(x, y, warp ? warp(x, y, z, f, e) : z);
        if (!i) continue;
        const b = (i - 1) * sides + a;
        const c = (i - 1) * sides + ((a + 1) % sides);
        ix.push(b, c, b + sides, c, c + sides, b + sides);
      }
    }
    const g = new T.BufferGeometry();
    g.setIndex(ix);
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    append(g, j, paint, k, down);
  }

  function oval(j, x, y, z, rx, ry, rz, c, k = 0, roll = 0, yaw = 0, pitch = 0) {
    const fine = rx > 0.018 || ry > 0.025;
    const g = new T.SphereGeometry(1, fine ? 20 : 12, fine ? 14 : 8);
    g.scale(rx, ry, rz);
    if (pitch) g.rotateX(pitch);
    if (roll) g.rotateZ(roll);
    if (yaw) g.rotateY(yaw);
    g.translate(x, y, z);
    append(g, j, c, k, 0);
  }

  // Seamless socket-recessed almond eyelid:
  // When awake (default), the lid retracts high under the brow arch leaving ONLY a refined dark
  // canine lash frame and clear, expressive dark-chestnut almond eye (ZERO droopy/sleepy cap!).
  // When blinking or slowly petted, the upper lid glides cleanly down over the cornea into a soft crescent.
  function eyelid(j, side, upper) {
    const Rx = 0.0455, Ry = 0.0365, Rz = 0.0295;
    const uSeg = 22, vSeg = 8;
    const p = [], ix = [];
    for (let iv = 0; iv <= vSeg; iv++) {
      const vf = iv / vSeg; // 0 = fine dark lash rim, 1 = tucked deep under skull orbital brow
      for (let iu = 0; iu <= uSeg; iu++) {
        const uf = (iu / uSeg) * 2 - 1; // -1 = inner medial canthus, +1 = outer lateral canthus
        // Clear, awake almond arch: high open apex (~39 deg) with crisp tapered inner & outer canthi!
        const almondUpper = 0.72 - 0.68 * uf * uf + 0.06 * uf;
        const almondLower = -0.66 + 0.58 * uf * uf + 0.02 * uf;
        const lat = upper
          ? mix(almondUpper, 1.48, Math.pow(vf, 0.80))
          : mix(almondLower, -1.42, Math.pow(vf, 0.80));
        const lon = uf * 1.08;
        // Tuck rapidly inward behind orbital skin so only the crisp lash margin shows while awake
        const tuck = 1.0 - 0.28 * vf * vf;
        const sx = Math.sin(lon) * Math.cos(lat) * Rx * tuck * side;
        const sy = Math.sin(lat) * Ry * tuck;
        const sz = Math.cos(lon) * Math.cos(lat) * Rz * tuck;
        p.push(sx, sy, sz);
        if (iv > 0 && iu > 0) {
          const row = uSeg + 1;
          const a = (iv - 1) * row + (iu - 1);
          const b = a + 1;
          const c = a + row;
          const d = c + 1;
          const flip = (side < 0) !== (!upper);
          if (!flip) {
            ix.push(a, b, c, b, d, c);
          } else {
            ix.push(a, c, b, b, c, d);
          }
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setIndex(ix);
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    // Crisp dark pigmented lash edge smoothly blending into orbital golden coat when lid lowers during blink/pet
    const paint = (x, y, z) => {
      const marginDist = upper ? s(y, 0.005, 0.017) : s(-y, 0.005, 0.017);
      const orbitalCoat = new T.Color(0xc29359).lerp(new T.Color(flax), s(marginDist, 0.3, 1.0) * 0.78);
      return new T.Color(0x160e0b).lerp(orbitalCoat, marginDist * 0.94);
    };
    append(g, j, paint, 0, 0);
  }

  // 1. PELVIS & HINDQUARTERS (seated stably on snow shelf with integrated tucked haunch)
  section(
    J.pelvis,
    [
      [-0.25, 0.03, -0.02, 0.22, 0.22],
      [-0.17, 0.05, -0.04, 0.39, 0.36],
      [-0.04, 0.04, -0.03, 0.45, 0.43],
      [0.09, -0.01, -0.01, 0.42, 0.40],
      [0.21, -0.08, 0.03, 0.35, 0.35],
      [0.31, -0.14, 0.07, 0.25, 0.26],
      [0.37, -0.17, 0.10, 0.05, 0.05],
    ],
    (x, y, z) =>
      new T.Color(honey)
        .lerp(new T.Color(flax), 0.45 * s(z, -0.08, 0.22))
        .lerp(new T.Color(cream), 0.38 * s(z, 0.08, 0.32))
        .multiplyScalar(0.84 + 0.16 * s(-x, -0.35, 0.25)),
    {
      sides: 48,
      steps: 4,
      down: 0.020,
      warp: (x, y, z, f) => z + 0.065 * spot((x - 0.22) / 0.18, (y + 0.09) / 0.14) * Math.max(0, f + 0.3),
    }
  );

  // 2. CHEST / RIB CAGE
  section(
    J.chest,
    [
      [-0.31, 0.07, -0.05, 0.18, 0.18],
      [-0.22, 0.06, -0.02, 0.32, 0.31],
      [-0.08, 0.03, 0.02, 0.37, 0.36],
      [0.05, 0.00, 0.04, 0.36, 0.35],
      [0.17, -0.02, 0.04, 0.31, 0.31],
      [0.27, -0.03, 0.03, 0.24, 0.24],
      [0.34, -0.03, 0.02, 0.09, 0.09],
    ],
    (x, y, z) =>
      new T.Color(honey)
        .lerp(new T.Color(flax), 0.48 * s(z, -0.12, 0.14))
        .lerp(new T.Color(cream), 0.62 * s(z, 0.04, 0.28))
        .multiplyScalar(1 - 0.14 * s(y, 0.06, 0.30)),
    {sides: 50, steps: 4, down: 0.024}
  );

  // 3. NECK
  section(
    J.neck,
    [
      [-0.17, 0.015, -0.02, 0.255, 0.250],
      [-0.08, 0.008, 0.00, 0.238, 0.232],
      [0.02, 0.000, 0.012, 0.218, 0.214],
      [0.12, 0.000, 0.020, 0.200, 0.198],
      [0.21, 0.000, 0.022, 0.158, 0.156],
    ],
    (x, y, z) =>
      new T.Color(honey)
        .lerp(new T.Color(flax), 0.52 * s(z, -0.08, 0.14))
        .lerp(new T.Color(cream), 0.50 * s(z, 0.04, 0.20))
        .multiplyScalar(0.88 + 0.12 * s(y, -0.12, 0.16)),
    {sides: 38, steps: 4, down: 0.018}
  );

  // 4. HEAD
  section(J.head, skull, faceColor, {sides: 84, steps: 6, warp: front, down: 0.012});

  // 5. INDEPENDENT LOWER JAW
  section(
    J.jaw,
    [
      [-0.046, 0, 0.072, 0.018, 0.024],
      [-0.038, 0, 0.112, 0.068, 0.088],
      [-0.022, 0, 0.118, 0.102, 0.120],
      [-0.004, 0, 0.106, 0.112, 0.126],
      [0.012, 0, 0.084, 0.098, 0.108],
      [0.024, 0, 0.058, 0.054, 0.062],
    ],
    (x, y, z) =>
      new T.Color(cream)
        .lerp(new T.Color(flax), 0.44 * s(-y, 0.008, 0.042))
        .multiplyScalar(0.78 + 0.22 * s(z, 0.03, 0.16)),
    {sides: 36, steps: 3, down: 0.008}
  );

  // 6. BLACK NOSE
  section(
    J.head,
    [
      [-0.132 + HY, 0, 0.398 + HZ, 0.016, 0.016],
      [-0.124 + HY, 0, 0.400 + HZ, 0.044, 0.036],
      [-0.108 + HY, 0, 0.400 + HZ, 0.066, 0.048],
      [-0.082 + HY, 0, 0.396 + HZ, 0.083, 0.056],
      [-0.056 + HY, 0, 0.388 + HZ, 0.075, 0.052],
      [-0.042 + HY, 0, 0.382 + HZ, 0.048, 0.036],
      [-0.037 + HY, 0, 0.378 + HZ, 0.006, 0.006],
    ],
    0x271c18,
    {
      sides: 36,
      steps: 3,
      k: 2,
      down: 0,
      warp: (x, y, z, f) => {
        const ly = y - HY;
        return z - (
          0.018 * spot((Math.abs(x) - 0.046) / 0.018, (ly + 0.086) / 0.014) +
          0.005 * spot(x / 0.0065, (ly + 0.114) / 0.018)
        ) * Math.max(0, f);
      },
    }
  );

  // Bilateral features: nostrils, almond eyeballs, recessed eyelids, 2-stage ears (root + tip), shoulders, paws
  for (const side of [-1, 1]) {
    const eye = side < 0 ? J.leftEye : J.rightEye;
    const uLid = side < 0 ? J.leftUpperLid : J.rightUpperLid;
    const lLid = side < 0 ? J.leftLowerLid : J.rightLowerLid;
    const ear = side < 0 ? J.leftEar : J.rightEar;
    const earTip = side < 0 ? J.leftEarTip : J.rightEarTip;
    const shoulder = side < 0 ? J.leftShoulder : J.rightShoulder;
    const paw = side < 0 ? J.leftPaw : J.rightPaw;

    oval(J.head, 0.046 * side, -0.086 + HY, 0.436 + HZ, 0.017, 0.0095, 0.006, 0x090607, 4, 0.32 * side, 0.38 * side);

    // Expressive dark-chestnut almond eyeball (no baked catchlight dots; no white sclera exposure)
    const eyeSphere = new T.SphereGeometry(1, 22, 16);
    eyeSphere.scale(0.043, 0.034, 0.028);
    append(
      eyeSphere,
      eye,
      (x, y, z) => {
        const r = Math.hypot(x / 1.14, y);
        const frontFace = s(z, 0.007, 0.024);
        const pupil = 1 - s(r, 0.011, 0.0175);
        const iris = (1 - s(r, 0.024, 0.032)) * (1 - pupil);
        const base = new T.Color(0x180f0b); // dark pigmented canine limbus
        const irisCol = new T.Color(0x693f24).lerp(new T.Color(0x3a2012), s(y, -0.008, 0.018));
        return base.lerp(irisCol, iris * frontFace).lerp(new T.Color(0x090504), pupil * frontFace);
      },
      2,
      0
    );

    // Seamless awake almond eyelids
    eyelid(uLid, side, true);
    eyelid(lLid, side, false);

    // Subtle medial tear-corner anchor
    oval(J.head, side * 0.096, 0.009 + HY, 0.214 + HZ, 0.0105, 0.008, 0.0075, 0x22150f, 4, 0, 0.34 * side);

    // 2-STAGE VELVETY FLOPPY EAR:
    // Upper ear root (attaches smoothly to skull, drives fold angle)
    section(
      ear,
      [
        [-0.195, 0.082 * side, 0.045, 0.095, 0.082],
        [-0.130, 0.086 * side, 0.028, 0.102, 0.098],
        [-0.044, 0.068 * side, 0.006, 0.110, 0.116],
        [0.034, 0.030 * side, -0.012, 0.098, 0.104],
        [0.062, 0.010 * side, -0.030, 0.058, 0.060],
        [0.070, 0, -0.036, 0.006, 0.005],
      ],
      (x, y) =>
        new T.Color(earMid)
          .lerp(new T.Color(0xe3b06d), s(y, -0.19, 0.06) * 0.78)
          .multiplyScalar(0.74 + 0.26 * s(side * x, -0.02, 0.09)),
      {
        sides: 38,
        steps: 4,
        k: 1,
        down: 0.018,
        warp: (x, y, z, f) =>
          z + (0.010 * Math.sin(x * 40 + side * y * 6) + 0.024 * spot((x * side - 0.044) / 0.034, (y + 0.14) / 0.16)) * Math.max(0, f),
      }
    );

    // Lower ear flap / feathery tip (child of ear root at (0.078*side, -0.165, 0.036) -> secondary lag!)
    section(
      earTip,
      [
        [-0.205, -0.036 * side, 0.074, 0.014, 0.014],
        [-0.190, -0.028 * side, 0.070, 0.058, 0.035],
        [-0.148, -0.014 * side, 0.056, 0.084, 0.060],
        [-0.072, -0.004 * side, 0.026, 0.096, 0.076],
        [0.020, 0.004 * side, -0.006, 0.094, 0.084],
        [0.055, 0.004 * side, -0.016, 0.072, 0.066],
      ],
      (x, y) =>
        new T.Color(earDeep)
          .lerp(new T.Color(earMid), s(y, -0.20, 0.04))
          .multiplyScalar(0.72 + 0.28 * s(side * x, -0.04, 0.07)),
      {
        sides: 36,
        steps: 4,
        k: 1,
        down: 0.022,
        warp: (x, y, z, f) =>
          z + (0.011 * Math.sin(x * 42 + side * y * 6) + 0.018 * spot((x * side) / 0.042, (y + 0.05) / 0.12)) * Math.max(0, f),
      }
    );

    // Shoulder / upper foreleg
    section(
      shoulder,
      [
        [-0.21, 0.01 * side, 0.04, 0.094, 0.102],
        [-0.12, 0.015 * side, 0.02, 0.116, 0.122],
        [-0.02, 0.012 * side, -0.01, 0.130, 0.136],
        [0.09, 0.005 * side, -0.03, 0.124, 0.128],
        [0.17, -0.005 * side, -0.04, 0.088, 0.092],
      ],
      (x, y, z) =>
        new T.Color(flax)
          .lerp(new T.Color(cream), 0.56 * s(z, -0.02, 0.11))
          .lerp(new T.Color(honey), 0.34 * s(y, -0.02, 0.15)),
      {sides: 30, steps: 3, down: 0.016}
    );

    // Soft resting forepaw
    section(
      paw,
      [
        [-0.045, 0, 0.018, 0.025, 0.032],
        [-0.015, 0, 0.024, 0.104, 0.118],
        [0.040, 0, 0.012, 0.110, 0.124],
        [0.102, 0.004 * side, -0.024, 0.102, 0.110],
        [0.175, 0.010 * side, -0.070, 0.098, 0.106],
        [0.228, 0.014 * side, -0.096, 0.072, 0.078],
      ],
      (x, y) => new T.Color(cream).lerp(new T.Color(flax), s(y, 0.04, 0.21)),
      {sides: 30, steps: 3, down: 0.011}
    );
    for (const [tx, ty, tz, rx, ry, rz] of [
      [-0.064, 0.022, 0.084, 0.034, 0.036, 0.048],
      [-0.022, 0.026, 0.106, 0.037, 0.039, 0.052],
      [0.022, 0.026, 0.106, 0.037, 0.039, 0.052],
      [0.064, 0.022, 0.084, 0.034, 0.036, 0.048],
    ]) {
      oval(paw, tx, ty, tz, rx, ry, rz, 0xfbe0ad, 0, -0.08 * Math.sign(tx));
    }

    for (let i = 0; i < 6; i++) {
      const r = sample(skull, 3.8 + rng() * 0.85);
      const wx = side * rng.range(0.052, 0.130);
      const f = Math.sqrt(Math.max(0.01, 1 - (wx / r[3]) ** 2));
      oval(J.head, wx, r[0], front(wx, r[0], r[2] + r[4] * f, f, r[5]), 0.0022, 0.0017, 0.0022, 0xb08a64);
    }
  }

  // 7. 3-SEGMENT FLEXIBLE TAIL
  section(
    J.tailRoot,
    [
      [-0.055, 0, 0, 0.060, 0.060],
      [0.015, 0.008, 0, 0.086, 0.078],
      [0.090, 0.015, 0, 0.080, 0.072],
      [0.145, 0.014, 0, 0.066, 0.060],
    ],
    honey,
    {sides: 24, steps: 3, down: 0.018}
  );
  section(
    J.tailMid,
    [
      [-0.030, 0, 0, 0.068, 0.062],
      [0.045, 0.004, 0, 0.070, 0.062],
      [0.125, -0.008, 0, 0.058, 0.049],
      [0.165, -0.018, 0, 0.046, 0.040],
    ],
    (x, y) => new T.Color(honey).lerp(new T.Color(flax), s(y, 0.02, 0.15)),
    {sides: 24, steps: 3, down: 0.018}
  );
  section(
    J.tailTip,
    [
      [-0.025, 0, 0, 0.050, 0.044],
      [0.045, -0.010, 0, 0.046, 0.038],
      [0.115, -0.032, 0, 0.028, 0.024],
      [0.155, -0.050, 0, 0.003, 0.003],
    ],
    (x, y) => new T.Color(flax).lerp(new T.Color(cream), mix(0.15, 0.80, s(y, 0.02, 0.14))),
    {sides: 22, steps: 3, down: 0.017}
  );

  const g = new T.BufferGeometry();
  g.setIndex(indices);
  for (const [key, arr, n] of [
    ['position', pos, 3],
    ['normal', norm, 3],
    ['color', col, 3],
    ['bone', bone, 1],
    ['kind', kind, 1],
  ]) {
    g.setAttribute(key, new T.Float32BufferAttribute(arr, n));
  }
  return g;
}
