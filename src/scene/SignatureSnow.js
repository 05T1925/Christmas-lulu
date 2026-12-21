import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom, smoothstep } from '../utils/random.js';
import { drawCrystalVariantTile, engraving, signatureLetters } from './CrystalVariants.js';

function drawCrystalArm(context, random, angle, variant, armIndex) {
  context.save();
  context.translate(512, 512);
  context.rotate(angle);
  const armLength = 408 + random.range(-14, 10) - variant * 4;

  // 细主骨架与极薄透光大面，不再用连续实心片覆盖整条枝臂。
  const plate = context.createLinearGradient(30, 0, 420, 0);
  plate.addColorStop(0, 'rgba(160,197,211,.085)');
  plate.addColorStop(0.65, 'rgba(173,207,219,.055)');
  plate.addColorStop(1, 'rgba(173,207,219,0)');
  context.fillStyle = plate;
  context.beginPath();
  context.moveTo(28, -6);
  context.lineTo(360 + variant * 12, -3.2);
  context.lineTo(armLength + 4, 0);
  context.lineTo(352, 3.8);
  context.lineTo(28, 6);
  context.closePath();
  context.fill();
  context.fillStyle = 'rgba(215,232,237,.035)';
  context.beginPath();
  context.moveTo(28, -11);
  context.lineTo(360 + variant * 12, -5.5);
  context.lineTo(armLength + 4, 0);
  context.lineTo(28, 0);
  context.closePath();
  context.fill();
  context.strokeStyle = 'rgba(207,227,234,.56)';
  context.lineWidth = 1.45;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(28, 0);
  context.lineTo(armLength, 0);
  context.stroke();

  for (const plateRadius of [134, 258]) {
    const halfLength = plateRadius === 134 ? 43 : 51;
    const halfWidth = plateRadius === 134 ? 22 : 27;
    context.fillStyle = 'rgba(174,205,217,.20)';
    context.strokeStyle = 'rgba(211,230,236,.38)';
    context.lineWidth = 0.85;
    context.beginPath();
    context.moveTo(plateRadius - halfLength, 0);
    context.lineTo(plateRadius - 10, -halfWidth);
    context.lineTo(plateRadius + halfLength * 0.62, -halfWidth * 0.72);
    context.lineTo(plateRadius + halfLength, 0);
    context.lineTo(plateRadius + halfLength * 0.62, halfWidth * 0.72);
    context.lineTo(plateRadius - 10, halfWidth);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = 'rgba(226,238,241,.10)';
    context.beginPath();
    context.moveTo(plateRadius - halfLength, 0);
    context.lineTo(plateRadius - 10, -halfWidth);
    context.lineTo(plateRadius + halfLength * 0.62, -halfWidth * 0.72);
    context.lineTo(plateRadius + halfLength, 0);
    context.closePath();
    context.fill();

    // 镂空窗口贯穿既有底层，留下细边与局部扇区。
    context.save();
    context.globalCompositeOperation = 'destination-out';
    for (const side of [-1, 1]) {
      const wx = plateRadius + halfLength * 0.06;
      const wy = side * halfWidth * 0.47;
      context.fillStyle = 'rgba(0,0,0,.76)';
      context.beginPath();
      context.moveTo(wx - halfLength * 0.34, wy);
      context.lineTo(wx, wy - side * halfWidth * 0.23);
      context.lineTo(wx + halfLength * 0.40, wy);
      context.lineTo(wx, wy + side * halfWidth * 0.23);
      context.closePath();
      context.fill();
    }
    context.restore();
    context.strokeStyle = 'rgba(214,231,236,.19)';
    context.lineWidth = 0.60;
    for (const offset of [-0.58, 0.58]) {
      context.beginPath();
      context.moveTo(plateRadius - halfLength * 0.68, offset * halfWidth);
      context.lineTo(plateRadius + halfLength * 0.68, offset * halfWidth * 0.34);
      context.stroke();
    }
    context.strokeStyle = 'rgba(199,222,230,.20)';
    context.beginPath();
    context.moveTo(plateRadius - halfLength, 0);
    context.lineTo(plateRadius + halfLength, 0);
    context.moveTo(plateRadius - 10, -halfWidth);
    context.lineTo(plateRadius + halfLength * 0.62, halfWidth * 0.72);
    context.stroke();
  }

  const nodes = [96, 171, 253, 327];
  for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex += 1) {
    const radius = nodes[nodeIndex] + random.range(-11, 11);
    for (const direction of [-1, 1]) {
      const length = (56 + nodeIndex * 9) * random.range(0.84, 1.12);
      const end = [radius + length * random.range(0.50, 0.62), direction * length * random.range(0.54, 0.64)];
      context.fillStyle = 'rgba(173,207,219,.10)';
      context.beginPath();
      context.moveTo(radius - 13, 0);
      context.lineTo(end[0], end[1]);
      context.lineTo(radius + 18, direction * 5);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(218,233,238,.045)';
      context.beginPath();
      context.moveTo(radius - 13, 0);
      context.lineTo(end[0], end[1]);
      context.lineTo(radius + 7, direction * 2);
      context.closePath();
      context.fill();
      context.strokeStyle = `rgba(197,220,229,${0.40 + nodeIndex * 0.035})`;
      context.lineWidth = 1.05;
      context.beginPath();
      context.moveTo(radius, 0);
      context.lineTo(end[0], end[1]);
      context.stroke();
    }
  }

  // 端部是晶面的一部分；字母随后从这片晶面刻成负形，而非独立标签。
  const terminal = 330 + (variant ? (armIndex % 2) * 8 : 0);
  context.fillStyle = 'rgba(174,207,219,.20)';
  context.strokeStyle = 'rgba(218,234,239,.48)';
  context.lineWidth = 1.0;
  context.beginPath();
  context.moveTo(terminal - 43, 0);
  context.lineTo(terminal - 19, -27);
  context.lineTo(terminal + 22, -23);
  context.lineTo(terminal + 44, 0);
  context.lineTo(terminal + 22, 23);
  context.lineTo(terminal - 19, 27);
  context.closePath();
  context.fill();
  context.stroke();
  context.fillStyle = 'rgba(226,238,241,.075)';
  context.beginPath();
  context.moveTo(terminal - 43, 0);
  context.lineTo(terminal - 19, -27);
  context.lineTo(terminal + 22, -23);
  context.lineTo(terminal + 44, 0);
  context.closePath();
  context.fill();

  if ((armIndex + variant) % 3 === 0) {
    const gx = 254 + variant * 18;
    const gy = armIndex % 2 === 0 ? 46 : -46;
    context.strokeStyle = armIndex === 0 ? 'rgba(245,217,160,.62)' : 'rgba(229,240,242,.56)';
    context.lineWidth = 0.8;
    context.beginPath();
    context.moveTo(gx - 10, gy);
    context.lineTo(gx + 10, gy);
    context.moveTo(gx, gy - 10);
    context.lineTo(gx, gy + 10);
    context.stroke();
  }
  context.restore();
}

function drawSignatureTile(context, variant, tileSize) {
  const size = tileSize;
  const random = createRandom((CONFIG.seed ^ 0x9e3779b9 ^ variant * 0x51ed) >>> 0);
  context.save();
  context.translate(variant * size, 0);
  context.scale(size / 1024, size / 1024);
  context.clearRect(0, 0, 1024, 1024);
  const glow = context.createRadialGradient(512, 512, 0, 512, 512, 450);
  glow.addColorStop(0, 'rgba(150,190,205,.035)');
  glow.addColorStop(1, 'rgba(150,190,205,0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 1024, 1024);

  for (let branch = 0; branch < 6; branch += 1) {
    drawCrystalArm(context, random, -Math.PI / 2 + branch * Math.PI / 3, variant, branch);
  }

  const letters = ['X', 'S', 'Y', 'X', 'S', 'Y'];
  context.font = '500 60px Inter, Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (let index = 0; index < 6; index += 1) {
    const angle = -Math.PI / 2 + index * Math.PI / 3;
    const radius = 330 + (variant ? (index % 2) * 8 : 0);
    const x = 512 + Math.cos(angle) * radius;
    const y = 512 + Math.sin(angle) * radius;
    context.save();
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = 'rgba(0,0,0,.60)';
    context.fillText(letters[index], x, y);
    context.restore();
    context.strokeStyle = 'rgba(222,237,241,.72)';
    context.lineWidth = 1.05;
    context.strokeText(letters[index], x, y);
    context.fillStyle = 'rgba(207,228,234,.28)';
    context.fillText(letters[index], x, y);
  }

  context.strokeStyle = 'rgba(240,216,165,.58)';
  context.lineWidth = 1.8;
  context.beginPath();
  for (let side = 0; side < 6; side += 1) {
    const angle = -Math.PI / 2 + side * Math.PI / 3;
    const x = 512 + Math.cos(angle) * 20;
    const y = 512 + Math.sin(angle) * 20;
    if (side === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.stroke();
  context.font = '450 22px Cinzel, Inter, sans-serif';
  context.fillStyle = 'rgba(226,237,239,.56)';
  context.fillText('XSY', 512, 550);
  context.fillStyle = 'rgba(245,217,160,.82)';
  context.beginPath();
  context.arc(512, 512, 3.2, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function createAtlas(quality, style = 'baseline') {
  const { variants } = CONFIG.snow.signature;
  const tileSize = quality.tier === 'mobile' ? CONFIG.snow.signature.mobileTileSize : CONFIG.snow.signature.tileSize;
  const canvas = document.createElement('canvas');
  canvas.width = tileSize * variants;
  canvas.height = tileSize;
  const context = canvas.getContext('2d');
  for (let variant = 0; variant < variants; variant += 1) {
    if (style === 'baseline') drawSignatureTile(context, variant, tileSize);
    else drawCrystalVariantTile(context, variant, tileSize, style);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function positionFor(flake, time, out, wind) {
  const phase = flake.phase;
  out.set(
    flake.base[0] + Math.sin(time * 0.19 + phase) * flake.drift + Math.sin(time / 7.5) * 0.08,
    // Match both position and vertical velocity at the hand-off. The hero never wraps.
    flake.hero && time > 7.5
      ? flake.base[1] - 7.5 * flake.speed + CONFIG.snow.yMin - 0.56 * Math.sin((time - 7.5) * flake.speed / 0.56)
      : ((flake.base[1] - time * flake.speed) % CONFIG.snow.height + CONFIG.snow.height) % CONFIG.snow.height + CONFIG.snow.yMin,
    flake.base[2] + Math.cos(time * 0.16 + phase * 1.7) * flake.drift * 0.32,
  );
  if (wind) {
    out.x += wind.direction.x * wind.air * 0.035;
    out.z += wind.direction.y * wind.air * 0.018;
  }
  return out;
}

export function createSignatureSnow(scene, quality, { style = 'baseline', entry = true, fullShader = false, filigree = true } = {}) {
  const random = createRandom(CONFIG.seed ^ 0x1f83d9ab);
  const count = quality.signatures;
  const signature = CONFIG.snow.signature;
  const offsets = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const variants = new Float32Array(count);
  const rolls = new Float32Array(count);
  const focusFlags = new Float32Array(count);
  const visible = new Float32Array(count);
  const flakes = [];
  for (let index = 0; index < count; index += 1) {
    const isFocus = index === signature.focusIndex;
    flakes.push({
      hero: isFocus && entry,
      base: isFocus ? [...(quality.tier === 'mobile' ? signature.focusBaseMobile : signature.focusBase)] : [random.range(-6.5, 6.5), random.range(0, CONFIG.snow.height), random.range(-5, 5.5)],
      speed: isFocus ? signature.focusSpeed : random.range(0.14, 0.40),
      drift: isFocus ? signature.focusDrift : random.range(0.12, 0.46),
      phase: random.range(0, Math.PI * 2),
      scale: signature.worldSize * (isFocus ? 1 : random.range(0.76, 1.22)),
    });
    variants[index] = index % signature.variants;
    rolls[index] = random.range(-Math.PI, Math.PI);
    focusFlags[index] = isFocus ? 1 : 0;
    visible[index] = 1;
  }

  const plane = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.setAttribute('uv', plane.getAttribute('uv'));
  geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aVariant', new THREE.InstancedBufferAttribute(variants, 1));
  geometry.setAttribute('aRoll', new THREE.InstancedBufferAttribute(rolls, 1));
  geometry.setAttribute('aFocus', new THREE.InstancedBufferAttribute(focusFlags, 1));
  geometry.setAttribute('aVisible', new THREE.InstancedBufferAttribute(visible, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.instanceCount = count;
  plane.dispose();

  const texture = createAtlas(quality, style);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: texture },
      uBeacon: { value: 0 },
      uInk: { value: 0 },
      uEngraving: { value: Array.from(signatureLetters, (_, i) => {
        const { x, y } = engraving(i, variants[signature.focusIndex]);
        return new THREE.Vector4(x, -y, 0, -1);
      }) },
      uFiligree: { value: filigree && style === 'window' ? 1 : 0 },
      uVariants: { value: signature.variants },
      uCameraRight: { value: new THREE.Vector3(1, 0, 0) },
      uCameraUp: { value: new THREE.Vector3(0, 1, 0) },
      uViewportHeight: { value: 900 },
      uFovScale: { value: 1 / (2 * Math.tan(THREE.MathUtils.degToRad(CONFIG.camera.fov * 0.5))) },
      uFocusWeight: { value: 0 },
      uLod: { value: new THREE.Vector4(...signature.lod) },
      uSemantic: { value: new THREE.Vector4(500, 600, 700, 740) },
      uCrystalStyle: { value: style === 'window' ? 1 : style === 'dendrite' ? 2 : 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute float aScale;
      attribute float aVariant;
      attribute float aRoll;
      attribute float aFocus;
      attribute float aVisible;
      uniform vec3 uCameraRight;
      uniform vec3 uCameraUp;
      uniform float uViewportHeight;
      uniform float uFovScale;
      uniform float uFocusWeight;
      varying vec2 vUv;
      varying float vVariant;
      varying float vPixelSize;
      varying float vVisible;
      varying float vHero;
      void main() {
        float roll = aRoll * (1.0 - aFocus * uFocusWeight);
        float c = cos(roll);
        float s = sin(roll);
        vec2 local = mat2(c, -s, s, c) * position.xy * aScale;
        vec3 world = aOffset + uCameraRight * local.x + uCameraUp * local.y;
        vec4 mv = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        if (aVisible < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vUv = uv;
        vVariant = aVariant;
        vPixelSize = aScale * uViewportHeight * uFovScale / max(-mv.z, 0.03);
        vVisible = aVisible;
        vHero = aFocus;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uVariants;
      uniform vec4 uLod;
      uniform vec4 uSemantic;
      uniform float uCrystalStyle;
      uniform float uBeacon;
      uniform float uInk;
      uniform vec4 uEngraving[6]; // xy = atlas offset, z = light, w = active sweep age
      uniform float uFiligree;
      varying vec2 vUv;
      varying float vVariant;
      varying float vPixelSize;
      varying float vVisible;
      varying float vHero;

      float segmentDistance(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a;
        vec2 ba = b - a;
        float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.00001), 0.0, 1.0);
        return length(pa - ba * h);
      }
      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      void main() {
        if (vVisible < 0.5) discard;
        vec2 atlasUv = vec2((vUv.x + vVariant) / uVariants, vUv.y);
        vec4 crystal = texture2D(uAtlas, atlasUv);
        vec2 p = (vUv - 0.5) * 2.0;
        float glyphDetail = smoothstep(uSemantic.x, uSemantic.y, vPixelSize);
        float microDetail = smoothstep(uSemantic.z, uSemantic.w, vPixelSize);
        float tertiary = 0.0;
        float spineMask = 0.0;
        // microDetail also vanishes below glyphDetail. Keep the unpruned path for paired captures.
        ${fullShader ? '' : 'if (glyphDetail > 0.0)'} for (int arm = 0; arm < 6; arm++) {
          float angle = -1.5707963 + float(arm) * 1.0471976;
          float c = cos(-angle);
          float s = sin(-angle);
          vec2 q = mat2(c, -s, s, c) * p;
          float spine = (1.0 - smoothstep(0.018, 0.040, abs(q.y)))
            * smoothstep(0.035, 0.09, q.x) * (1.0 - smoothstep(0.74, 0.84, q.x));
          spineMask = max(spineMask, spine);
          for (int node = 0; node < 3; node++) {
            float radius = 0.24 + float(node) * 0.17;
            for (int sideIndex = 0; sideIndex < 2; sideIndex++) {
              float side = sideIndex == 0 ? -1.0 : 1.0;
              float variation = 0.84 + 0.16 * sin(float(arm) * 12.7 + float(node) * 4.3 + side * 1.9);
              vec2 a = vec2(radius, 0.0);
              vec2 b = vec2(radius + (0.085 + float(node) * 0.008) * variation, side * (0.060 + float(node) * 0.012) * variation);
              float twig = 1.0 - smoothstep(0.0025, 0.0075, segmentDistance(q, a, b));
              tertiary = max(tertiary, twig);
            }
          }
        }
        vec2 frostGrid = vUv * 128.0;
        vec2 frostId = floor(frostGrid);
        vec2 frostPoint = vec2(hash21(frostId), hash21(frostId + 17.3));
        float frostDistance = length(fract(frostGrid) - frostPoint);
        float frost = (1.0 - smoothstep(0.045, 0.125, frostDistance))
          * step(0.965, hash21(frostId + 41.7)) * max(spineMask, tertiary) * microDetail;
        float fineRidge = pow(0.5 + 0.5 * sin(p.x * 155.0 + p.y * 47.0), 8.0)
          * spineMask * microDetail * 0.12;

        float d = length(vUv - 0.5);
        float soft = exp(-d * d * 38.0) * 0.44;
        float farMix = 1.0 - smoothstep(uLod.x, uLod.y, vPixelSize);
        float baseAlpha = crystal.a * (uCrystalStyle > 0.5 && uCrystalStyle < 1.5 ? 0.94 : 0.82);
        float facetRidge = pow(0.5 + 0.5 * sin((p.x * 0.82 + p.y * 0.38) * 118.0), 10.0)
          * crystal.a * microDetail * step(0.5, uCrystalStyle) * (1.0 - step(1.5, uCrystalStyle)) * 0.16;
        float semanticAlpha = tertiary * glyphDetail * (uCrystalStyle > 1.5 ? 0.23 : 0.16) + frost * 0.42 + fineRidge * 0.18 + facetRidge;
        float alpha = mix(baseAlpha + semanticAlpha, soft, farMix);
        float directional = smoothstep(-0.65, 0.75, p.x * 0.78 + p.y * 0.32);
        vec3 plateColor = crystal.rgb * mix(0.82, 1.08, directional);
        vec3 color = mix(plateColor, vec3(0.72, 0.84, 0.90), farMix);
        color = mix(color, vec3(0.80, 0.89, 0.92), clamp(semanticAlpha * 1.8, 0.0, 0.42));
        float detailFade = smoothstep(uLod.y, uLod.z, vPixelSize);
        alpha *= mix(0.76, 1.0, detailFade);
        // Only the focused instance contributes. Work in the nearest half-arm;
        // distances are in plate space so the ridges follow the actual roll.
        if (uFiligree * vHero * glyphDetail > 0.0 && d > 0.09 && d < 0.36) {
          vec2 uv = abs(p);
          bool vertical = uv.y > 1.7320508 * uv.x;
          vec2 axis = vertical ? uv.yx : vec2(dot(uv,vec2(0.8660254,0.5)),dot(uv,vec2(-0.5,0.8660254)));
          float flank = sign(p.x*p.y) * (vertical ? -1.0 : sign(axis.y));
          vec2 q = vec2(axis.x,abs(axis.y));
          float aa = 1.85 / max(vPixelSize,1.0);
          float silver = 0.0, film = 0.0;
          for (int i=0; i<3; ++i) {
            float variation = sin(float(i)*3.9 + flank*1.7 + (vertical ? 1.2 : sign(p.x*p.y)*0.72));
            float r = (i==0 ? 0.220 : (i==1 ? 0.335 : 0.474)) + 0.013*variation;
            // Match the two slopes of drawWindowArm. Root underlaps the solid
            // outer bevel only; the transparent cuts end inside this boundary.
            float rim = min(0.052734 + 0.30952*(r-0.17969), 0.103516 - 0.104167*(r-0.34375));
            vec2 base = vec2(r,rim-0.009);
            vec2 rel = q-base;
            float along = dot(rel,vec2(0.5,0.8660254));
            float side = dot(rel,vec2(0.8660254,-0.5));
            float reach = (i==0 ? 0.065 : (i==1 ? 0.138 : 0.180)) * (1.0 + 0.17*variation);
            float u = along/reach;
            float breadth = i==1 ? 0.021 : 0.014;
            float width = breadth * max(0.0,min(0.30+1.8*u,1.52*(1.0-u)));
            float taper = smoothstep(-aa,aa,along) * (1.0-smoothstep(reach-aa,reach+aa,along));
            float edge = 1.0-smoothstep(0.001,0.002+aa,abs(abs(side)-width));
            float rib = 1.0-smoothstep(0.001,0.002+aa,abs(side));
            float nodeLight = smoothstep(0.08,0.85,glyphDetail + variation*0.06 - 0.05*float(i));
            film = max(film,taper*nodeLight*(1.0-smoothstep(width,width+aa,abs(side))));
            silver = max(silver,taper*nodeLight*(edge*0.36 + rib*(0.10+0.27*microDetail)));
            if (i>0 && microDetail>0.0 && variation > -0.52) {
              vec2 root = vec2(reach*(0.46+0.12*variation),0.0);
              vec2 tip = root + vec2(0.5,0.8660254)*(0.037+0.017*variation);
              float spur = segmentDistance(vec2(along,side),root,tip);
              silver = max(silver, microDetail*0.43*(1.0-smoothstep(0.001,0.002+aa,spur)));
            }
          }
          float iceLayer = min(0.68,0.15*film + silver) * (1.0-smoothstep(0.1,0.48,crystal.a));
          color = mix(color,mix(vec3(0.34,0.54,0.66),vec3(0.84,0.96,1.0),silver),min(1.0,iceLayer*3.0));
          alpha = max(alpha,iceLayer);
        }
        if (vHero * uInk > 0.0 && d < 0.421) {
          // Decode a single existing engraving. The arm axis and its terminus
          // come from the same tile definition as pointer picking, not a new glyph.
          int i = abs(p.y) > 1.732051 * abs(p.x) ? (p.y > 0.0 ? 0 : 3)
            : (p.x > 0.0 ? (p.y > 0.0 ? 1 : 2) : (p.y > 0.0 ? 5 : 4));
          vec4 mark = uEngraving[i];
          float tip = uInk * mark.z;
          float sweep = 0.0;
          if (mark.w >= 0.0) {
            vec2 axis = normalize(mark.xy);
            float front = smoothstep(0.0,0.45,mark.w) * 0.74;
            float side = abs(dot(p,vec2(-axis.y,axis.x)));
            sweep = (1.0-smoothstep(0.025,0.18,abs(dot(p,axis)-front)))
              * (1.0-smoothstep(0.006,0.059,side)) * smoothstep(0.04,0.35,crystal.a)
              * smoothstep(0.0,0.10,mark.w) * (1.0-smoothstep(0.36,0.61,mark.w)) * uInk;
          }
          float plate = 1.0 - smoothstep(0.031,0.048,length(vUv-0.5-mark.xy));
          float small = 1.0 - smoothstep(205.0,310.0,vPixelSize);
          float cut = (1.0-smoothstep(0.175+0.115*small,0.345+0.075*small,crystal.a))
            * smoothstep(0.053,0.10,crystal.a);
          float engraving = min(1.0,plate*cut*(1.0+0.46*small));
          float reflection = plate*smoothstep(0.34,0.58,crystal.a)*tip;
          float core = (1.0-smoothstep(0.003,0.021,d))*uInk;
          float heat = max(core*0.94,max(sweep*0.88,engraving*tip));
          color = mix(color,vec3(0.12,0.155,0.195),min(0.9,reflection*1.4));
          color = mix(color,vec3(1.34,0.71,0.20),min(1.0,1.5*heat));
          alpha = max(alpha,heat*0.96);
        }
        float cue = vHero * uBeacon;
        float ice = smoothstep(0.065, 0.36, crystal.a);
        float heart = 1.0 - smoothstep(0.035, 0.16, d);
        alpha = mix(alpha, max(alpha, max(ice * 0.93, heart * 0.94)), cue);
        color = mix(color, mix(vec3(0.71, 0.88, 0.98), vec3(1.16, 0.85, 0.42), heart), cue);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  scene.add(mesh);

  const focusPosition = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1);
  const frustum = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  const viewPoint = new THREE.Vector3();
  const corner = new THREE.Vector3();
  let viewportHeight = 900;
  let lodCounts = [0, 0, 0, 0];
  let culled = 0;
  let focusBounds = null;
  const semanticDetail = {
    pixelSize: 0,
    glyph: 0,
    micro: 0,
    thresholds: { flake: 0, glyph: 0, max: 0, full: 0 },
  };

  function updateFocus(time, wind) {
    positionFor(flakes[signature.focusIndex], time, focusPosition, wind);
  }

  // GLSL mat2(c,-s,s,c) is column-major: the displayed roll is clockwise.
  const focusRoll = () => -rolls[signature.focusIndex] * (1 - material.uniforms.uFocusWeight.value);
  function updateFocusBounds(camera) {
    const index = signature.focusIndex;
    const radius = scales[index] * signature.crystalExtent * 0.5;
    const viewZ = -viewPoint.copy(focusPosition).applyMatrix4(camera.matrixWorldInverse).z;
    let left = Infinity, top = Infinity, rightPx = -Infinity, bottom = -Infinity;
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        corner.copy(focusPosition).addScaledVector(right, x * radius).addScaledVector(up, y * radius).project(camera);
        const px = (corner.x * 0.5 + 0.5) * viewportHeight * camera.aspect;
        const py = (-corner.y * 0.5 + 0.5) * viewportHeight;
        left = Math.min(left, px);
        rightPx = Math.max(rightPx, px);
        top = Math.min(top, py);
        bottom = Math.max(bottom, py);
      }
    }
    const width = rightPx - left;
    const height = bottom - top;
    const viewportWidth = viewportHeight * camera.aspect;
    const centerX = (left + rightPx) / 2;
    const centerY = (top + bottom) / 2;
    const fullyOffscreen = !visible[index] || viewZ <= camera.near || viewZ >= camera.far
      || rightPx < 0 || left > viewportWidth || bottom < 0 || top > viewportHeight;
    const hitRadius = Math.max(22, Math.max(width, height) / 2 + 4);
    const cue = material.uniforms.uBeacon.value;
    const discoverable = !fullyOffscreen && cue > 0 && centerX >= hitRadius && centerX <= viewportWidth - hitRadius
      && centerY >= hitRadius && centerY <= viewportHeight - hitRadius;
    const centerErrorNormalized = Math.hypot(centerX - viewportWidth / 2, centerY - viewportHeight / 2)
      / Math.hypot(viewportWidth / 2, viewportHeight / 2);
    focusBounds = {
      left, top, right: rightPx, bottom, width, height,
      diameter: Math.max(width, height),
      centerX,
      centerY,
      viewportWidth,
      viewportHeight,
      fullyOffscreen,
      id: `signature-${index}`, discoverable, cue, hitRadius, viewZ,
      world: focusPosition.toArray(), scale: scales[index], roll: focusRoll(),
      instanceRoll: rolls[index], fullShader, entry,
      centerErrorNormalized,
    };
  }

  return {
    count,
    visualStyle: { style, atlasRedrawn: style !== 'baseline', tileSize: texture.image.height, instanceDelta: 0, textureDelta: 0 },
    focusPosition,
    textureSize: [texture.image.width, texture.image.height],
    focusIdentity: {
      sourceFlakeId: `signature-${signature.focusIndex}`,
      focusFlakeId: `signature-${signature.focusIndex}`,
      sourceVariant: signature.focusIndex % signature.variants,
      focusVariant: signature.focusIndex % signature.variants,
      consistent: true,
    },
    textureMemory: {
      tileSize: texture.image.height,
      variants: signature.variants,
      baseRGBABytes: texture.image.width * texture.image.height * 4,
      estimatedMipmappedBytes: Math.round(texture.image.width * texture.image.height * 4 * 4 / 3),
    },
    get lodCounts() { return [...lodCounts]; },
    get culledCount() { return culled; },
    get focusBounds() { return focusBounds; },
    setAway(away){ mesh.visible=!away; },
    setInk({ strength, levels, stages }) {
      material.uniforms.uInk.value = strength;
      const marks = material.uniforms.uEngraving.value;
      for (let i = 0; i < marks.length; i++) {
        marks[i].z = levels[i];
        marks[i].w = stages[i];
      }
    },
    get inkFrame() {
      const { uInk, uEngraving } = material.uniforms;
      return uInk.value ? [uInk.value, ...uEngraving.value.flatMap(v => [v.z, v.w])] : [0];
    },
    // The same plate coordinates and roll as engravingAt, expressed in camera-plane units.
    armOffset(arm, out) {
      const v = material.uniforms.uEngraving.value[arm];
      if (!v || !focusBounds || material.uniforms.uInk.value < .6) return false;
      const { roll, scale } = focusBounds;
      const c = Math.cos(roll), s = Math.sin(roll);
      out.set(v.x*c - v.y*s, v.x*s + v.y*c).multiplyScalar(scale);
      return true;
    },
    engravingAt(x, y) {
      const b = focusBounds;
      if (!b || b.fullyOffscreen || material.uniforms.uInk.value < .6) return null;
      const plane = b.diameter / signature.crystalExtent;
      const c = Math.cos(b.roll), s = Math.sin(b.roll);
      const marks = material.uniforms.uEngraving.value;
      let nearest = null, distance = Math.max(22, plane * .058);
      for (let arm = -1; arm < marks.length; ++arm) {
        const v = marks[arm];
        const cx = b.centerX + (v ? plane * (v.x*c - v.y*s) : 0);
        const cy = b.centerY - (v ? plane * (v.x*s + v.y*c) : 0);
        if (cx < 0 || cy < 0 || cx >= b.viewportWidth || cy >= b.viewportHeight) continue;
        const error = Math.hypot(x-cx, y-cy);
        if (error <= distance) { nearest = { arm, x: cx, y: cy }; distance = error; }
      }
      return nearest;
    },
    get semanticDetail() {
      return {
        pixelSize: Number(semanticDetail.pixelSize.toFixed(3)),
        glyph: Number(semanticDetail.glyph.toFixed(4)),
        micro: Number(semanticDetail.micro.toFixed(4)),
        thresholds: { ...semanticDetail.thresholds },
      };
    },
    updateFocus,
    getFocusAnchor(local, camera, focusWeight, out) {
      const scale = scales[signature.focusIndex];
      const roll = focusRoll();
      const c = Math.cos(roll);
      const s = Math.sin(roll);
      const x = (local[0] * c - local[1] * s) * scale;
      const y = (local[0] * s + local[1] * c) * scale;
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      return out.copy(focusPosition).addScaledVector(right, x).addScaledVector(up, y);
    },
    update(time, camera, focusWeight, wind, reveal = 0) {
      updateFocus(time, wind);
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      material.uniforms.uCameraRight.value.copy(right);
      material.uniforms.uCameraUp.value.copy(up);
      material.uniforms.uFocusWeight.value = focusWeight;
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(matrix);
      lodCounts = [0, 0, 0, 0];
      culled = 0;
      const narrow = camera.aspect < 0.8;
      const viewportWidth = viewportHeight * camera.aspect;
      const framing = narrow ? CONFIG.camera.framing.mobileWidth : CONFIG.camera.framing.desktopHeight;
      const flakePlanePixels = (narrow ? viewportWidth : viewportHeight) * framing.flake / signature.crystalExtent;
      const semanticScale = narrow ? signature.semanticScale.mobile : signature.semanticScale.desktop;
      const semantic = material.uniforms.uSemantic.value;
      semantic.set(
        semanticScale[0] * flakePlanePixels,
        semanticScale[1] * flakePlanePixels,
        semanticScale[2] * flakePlanePixels,
        semanticScale[3] * flakePlanePixels,
      );
      semanticDetail.thresholds.flake = Number(semantic.x.toFixed(3));
      semanticDetail.thresholds.glyph = Number(semantic.y.toFixed(3));
      semanticDetail.thresholds.max = Number(semantic.z.toFixed(3));
      semanticDetail.thresholds.full = Number(semantic.w.toFixed(3));

      for (let index = 0; index < count; index += 1) {
        const flake = flakes[index];
        positionFor(flake, time, sphere.center, wind);
        sphere.center.toArray(offsets, index * 3);
        const isFocus = index === signature.focusIndex;
        let scale = flake.scale * (isFocus ? 1 + (signature.focusScale - 1) * focusWeight : 1);
        if (isFocus) {
          const depth = -viewPoint.copy(sphere.center).applyMatrix4(camera.matrixWorldInverse).z;
          const px = viewportHeight * material.uniforms.uFovScale.value * signature.crystalExtent / Math.max(camera.near, depth);
          const native = scale * px;
          // Do not pin an off-screen source to the glass. Fade the cue as the touch disc exits.
          const edge = Math.min(viewportWidth / 2 - Math.abs(viewPoint.x) * px / signature.crystalExtent,
            viewportHeight / 2 - Math.abs(viewPoint.y) * px / signature.crystalExtent);
          const cue = flake.hero && depth > camera.near ? reveal * smoothstep((edge - 22) / 10)
            * (1 - smoothstep((native - 30) / 36)) : 0;
          // One cutoff for the drawn highlight, projected scale and hit testing.
          const beacon = cue >= 0.01 ? cue : 0;
          material.uniforms.uBeacon.value = beacon;
          scale += beacon * Math.max(0, 26 - native) / px;
        }
        scales[index] = scale;
        sphere.radius = scale * 0.75;
        const isVisible = frustum.intersectsSphere(sphere);
        visible[index] = isVisible ? 1 : 0;
        if (!isVisible) {
          culled += 1;
          continue;
        }
        viewPoint.copy(sphere.center).applyMatrix4(camera.matrixWorldInverse);
        const depth = Math.max(0.03, -viewPoint.z);
        const pixels = scale * viewportHeight * material.uniforms.uFovScale.value / depth;
        const lod = pixels < signature.lod[0] ? 0 : pixels < signature.lod[1] ? 1 : pixels < signature.lod[3] ? 2 : 3;
        lodCounts[lod] += 1;
        if (isFocus) {
          semanticDetail.pixelSize = pixels;
          semanticDetail.glyph = smoothstep((pixels - semantic.x) / (semantic.y - semantic.x));
          semanticDetail.micro = smoothstep((pixels - semantic.z) / (semantic.w - semantic.z));
        }
      }
      updateFocusBounds(camera);
      geometry.getAttribute('aOffset').needsUpdate = true;
      geometry.getAttribute('aScale').needsUpdate = true;
      geometry.getAttribute('aVisible').needsUpdate = true;
    },
    setPixelRatio(_pixelRatio, height) {
      viewportHeight = height;
      material.uniforms.uViewportHeight.value = height;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
      scene.remove(mesh);
    },
  };
}
