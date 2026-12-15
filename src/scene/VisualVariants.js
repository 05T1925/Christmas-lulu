import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp01 } from '../utils/random.js';

const TAU = Math.PI * 2;
const fract = (value) => value - Math.floor(value);
const hash01 = (value) => fract(Math.sin(value * 12.9898 + 78.233) * 43758.5453);

function radiusAt(heightRatio) {
  return CONFIG.tree.radius * Math.pow(Math.max(0, 1 - heightRatio), 0.82);
}

function frostBough(tier, branch) {
  return {
    height: (tier + 0.50 + Math.sin(branch * 1.81 + tier * 0.73) * 0.045) / CONFIG.tree.tierCount,
    angle: branch / CONFIG.tree.branchCount * TAU + tier * 0.61 + Math.sin(tier * 2.3 + branch) * 0.10,
    tilt: Math.sin(branch * 1.91 + tier * 0.77) * 0.20,
  };
}

function sculptureBough(tier, branch) {
  return {
    height: (tier + 0.48 + Math.sin(branch * 2.17 + tier) * 0.065) / 6,
    angle: branch / 5 * TAU + tier * 0.83 + Math.sin(tier + branch * 1.4) * 0.18,
    tilt: Math.sin(branch * 2.07 + tier * 0.83) * 0.26,
  };
}

export function sculptVolumePositions(positions, style, form = 'frost') {
  if (style === 'baseline') return;
  const count = positions.length / 3;
  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    const x = positions[offset], y = positions[offset + 1], z = positions[offset + 2];
    const sourceHeight = clamp01((y - CONFIG.tree.baseY) / CONFIG.tree.height);
    const sourceRadius = Math.hypot(x, z) / Math.max(radiusAt(sourceHeight), 0.001);
    const radial = clamp01(sourceRadius / 1.12) * 0.94 + 0.055;
    const tierCount = style === 'frost' ? CONFIG.tree.tierCount : 6;
    const branchCount = style === 'frost' ? CONFIG.tree.branchCount : 5;
    const tier = Math.min(tierCount - 1, Math.floor(sourceHeight * tierCount));
    const branch = Math.floor(hash01(index * 1.713 + 4.1) * branchCount);
    const bough = style === 'frost' ? frostBough(tier, branch) : sculptureBough(tier, branch);
    const subbranch = index % 3 - 1;
    const fan = style === 'frost'
      ? subbranch * 0.052 * (0.35 + radial) + (hash01(index + 9.2) - 0.5) * 0.095 * (0.3 + radial)
      : subbranch * 0.105 * radial + (hash01(index + 9.2) - 0.5) * 0.20 * (0.35 + radial);
    const angle = bough.angle + fan;
    const envelope = style === 'frost'
      ? 1 + Math.sin(branch * 2.1 + tier) * 0.075
      : 1 + Math.sin(branch * 1.7 - tier * 0.8) * 0.16;
    const radius = radiusAt(bough.height) * radial * envelope;
    const verticalJitter = (hash01(index * 2.37 + 1.7) - 0.5) * (style === 'frost' ? 0.115 : 0.17);
    const droop = style === 'frost'
      ? (0.055 + Math.pow(radial, 1.45) * 0.16) * (1 - bough.height * 0.44)
      : 0.035 + Math.pow(radial, 1.2) * 0.105;
    const candidateX = Math.cos(angle) * radius;
    const candidateY = CONFIG.tree.baseY + bough.height * CONFIG.tree.height - droop + verticalJitter
      + (radial - 0.35) * bough.tilt + subbranch * radial * 0.025;
    const candidateZ = Math.sin(angle) * radius;
    const layered = style === 'frost' && form !== 'frost';
    const layerFill = style === 'frost' ? (layered ? .32 : .28) : .34;
    let apex = clamp01((sourceHeight - 0.82) / 0.18);
    apex = apex * apex * (3 - 2 * apex) * 0.72;
    const sideFill = style === 'frost' ? 0.08 : 0.14;
    positions[offset] = THREE.MathUtils.lerp(candidateX * (1 - sideFill) + x * sideFill, x, apex);
    positions[offset + 1] = THREE.MathUtils.lerp(candidateY * (1 - layerFill) + y * layerFill, y, apex);
    positions[offset + 2] = THREE.MathUtils.lerp(candidateZ * (1 - sideFill) + z * sideFill, z, apex);
    if (!layered) continue;
    const shift = .095 * Math.sin(tier * 1.39 + branch * 2.27) * (1 - apex);
    positions[offset + 1] += shift * (tier === 0 ? .25 : 1);
    const upper = tier === CONFIG.tree.tierCount - 1;
    if (hash01(index + 921) < .32) {
      // Round 41: a second, staggered whorl between the main tiers.
      const u = hash01(index * 1.937 + 17);
      const k = (.19 + u * .73) * (.88 + .15 * Math.cos(branch * 5 + tier));
      const a = bough.angle + .32 + .18 * u + subbranch * .16 * u;
      const lift = .56 - .38 * u ** 1.6 + subbranch * .085 * u;
      const h = bough.height + (lift + shift + verticalJitter) * (upper ? .42 : 1) / CONFIG.tree.height;
      positions[offset] = Math.cos(a) * radiusAt(h) * k + x * .055;
      positions[offset + 2] = Math.sin(a) * radiusAt(h) * k + z * .055;
      positions[offset + 1] = CONFIG.tree.baseY + Math.min(1, h) * CONFIG.tree.height;
    } else if (form === 'fan') {
      // A high shoulder fans out into hanging pinnae. Lift the lowest whorl off the snow.
      const fork = Math.max(0, (radial - .28) / .72);
      const side = subbranch * (.12 + .10 * Math.sin(branch * 2 + tier));
      const sweep = fork * (side + .085 * Math.sin(tier * 2 - branch));
      const sag = .30 + .12 * Math.sin(branch * 2.4 + tier * 1.7);
      const spread = radius * (1 - .095 * Math.abs(subbranch) * fork);
      const blend = 1 - apex;
      positions[offset] += (Math.cos(angle + sweep) * spread - candidateX) * blend;
      positions[offset + 2] += (Math.sin(angle + sweep) * spread - candidateZ) * blend;
      positions[offset + 1] += blend * (.25 + (tier === 0 ? .16 : 0) - sag * fork ** 1.55
        - Math.abs(subbranch) * .10 * fork + .04 * Math.sin(8 * radial + branch));
    }
    if (upper && hash01(index + 766) < .19) {
      const u = hash01(index * 3.15 + 37);
      const tip = (.008 + .105 * (1 - u)) * radial;
      positions[offset] = Math.cos(angle) * tip;
      positions[offset + 1] = CONFIG.tree.baseY + CONFIG.tree.height - .34 + .51 * u;
      positions[offset + 2] = Math.sin(angle) * tip;
    }
  }
}

export function ribbonCenter(heightRatio, radiusScale, phaseOffset, index, style, fallback) {
  if (style === 'baseline') return { position: fallback, angle: 0, usesFallback: true };
  const cells = style === 'frost' ? 56 : 30;
  const branchCount = style === 'frost' ? CONFIG.tree.branchCount : 5;
  const scaled = clamp01(heightRatio, 0.00001, 0.99999) * cells;
  const cell = Math.min(cells - 1, Math.floor(scaled));
  const local = fract(scaled);
  const tier = Math.floor(cell / branchCount);
  const branch = cell % branchCount;
  const bough = style === 'frost' ? frostBough(tier, branch) : sculptureBough(tier, branch);
  const radial = style === 'frost' ? 0.32 + local * 0.70 : 0.23 + local * 0.80;
  const angle = bough.angle + phaseOffset * 0.36 + (local - 0.5) * (style === 'frost' ? 0.065 : 0.14);
  const envelope = style === 'frost' ? 1 + Math.sin(branch * 2.1 + tier) * 0.075 : 1 + Math.sin(branch * 1.7 - tier * 0.8) * 0.16;
  const radius = radiusAt(bough.height) * radial * envelope * radiusScale;
  const droop = style === 'frost'
    ? (0.055 + Math.pow(radial, 1.45) * 0.16) * (1 - bough.height * 0.44)
    : 0.035 + Math.pow(radial, 1.2) * 0.105;
  const lift = Math.sin(local * Math.PI) * (style === 'frost' ? 0.035 : 0.065) + (radial - 0.35) * bough.tilt;
  const position = new THREE.Vector3(
    Math.cos(angle) * radius,
    CONFIG.tree.baseY + bough.height * CONFIG.tree.height - droop + lift,
    Math.sin(angle) * radius,
  );
  position.y = THREE.MathUtils.lerp(position.y, fallback.y, 0.16);
  let apex = clamp01((heightRatio - 0.80) / 0.20);
  apex = apex * apex * (3 - 2 * apex) * 0.88;
  position.lerp(fallback, apex);
  return {
    position,
    angle,
    usesFallback: false,
    cell,
    local,
  };
}

export function meshCenter(heightRatio, radiusScale, phaseOffset, style, fallback) {
  return ribbonCenter(heightRatio, radiusScale, phaseOffset, Math.floor(heightRatio * 10000), style, fallback).position;
}

export function treeStyleDiagnostics(style) {
  return {
    style,
    tiers: style === 'frost' ? 8 : style === 'sculpture' ? 6 : 8,
    primaryBoughs: style === 'frost' ? 56 : style === 'sculpture' ? 30 : 0,
    meshContinuity: style === 'baseline' ? 'continuous' : 'segmented',
    meshOpacityScale: style === 'frost' ? 0.28 : style === 'sculpture' ? 0.38 : 1,
    particleDelta: 0,
    drawCallDelta: 0,
  };
}
