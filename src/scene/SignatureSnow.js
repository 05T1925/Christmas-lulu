import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';

function drawFrost(context, random, start, end, count, spread) {
  for (let index = 0; index < count; index += 1) {
    const t = random();
    const x = start[0] + (end[0] - start[0]) * t;
    const y = start[1] + (end[1] - start[1]) * t + random.gaussian() * spread * (0.45 + t * 0.55);
    const radius = random.range(0.80, 1.80) * (1 - t * 0.24);
    context.fillStyle = `rgba(211,231,237,${random.range(0.34, 0.70)})`;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
}

function drawCrystalArm(context, random, angle, variant, armIndex) {
  context.save();
  context.translate(512, 512);
  context.rotate(angle);
  const armLength = 408 + random.range(-14, 10) - variant * 4;

  // 低亮结构层：中心脊线与薄板状晶面。
  const plate = context.createLinearGradient(30, 0, 420, 0);
  plate.addColorStop(0, 'rgba(160,197,211,.110)');
  plate.addColorStop(0.65, 'rgba(173,207,219,.074)');
  plate.addColorStop(1, 'rgba(173,207,219,0)');
  context.fillStyle = plate;
  context.beginPath();
  context.moveTo(28, -7);
  context.lineTo(360 + variant * 12, -3.4);
  context.lineTo(armLength + 4, 0);
  context.lineTo(352, 4.2);
  context.lineTo(28, 7);
  context.closePath();
  context.fill();
  context.strokeStyle = 'rgba(207,227,234,.48)';
  context.lineWidth = 2.0;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(28, 0);
  context.lineTo(armLength, 0);
  context.stroke();

  for (const plateRadius of [142, 270]) {
    const halfLength = plateRadius === 142 ? 43 : 50;
    const halfWidth = plateRadius === 142 ? 15 : 20;
    context.fillStyle = 'rgba(179,211,222,.155)';
    context.strokeStyle = 'rgba(200,224,232,.30)';
    context.lineWidth = 0.85;
    context.beginPath();
    context.moveTo(plateRadius - halfLength, 0);
    context.lineTo(plateRadius - 12, -halfWidth);
    context.lineTo(plateRadius + halfLength * 0.62, -halfWidth * 0.72);
    context.lineTo(plateRadius + halfLength, 0);
    context.lineTo(plateRadius + halfLength * 0.62, halfWidth * 0.72);
    context.lineTo(plateRadius - 12, halfWidth);
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(226,238,241,.075)';
    context.beginPath();
    context.moveTo(plateRadius - halfLength, 0);
    context.lineTo(plateRadius - 12, -halfWidth);
    context.lineTo(plateRadius + halfLength * 0.62, -halfWidth * 0.72);
    context.lineTo(plateRadius + halfLength, 0);
    context.closePath();
    context.fill();
    context.save();
    context.clip();
    context.strokeStyle = 'rgba(214,231,236,.18)';
    context.lineWidth = 0.65;
    for (const offset of [-0.48, 0, 0.48]) {
      context.beginPath();
      context.moveTo(plateRadius - halfLength * 0.72, offset * halfWidth);
      context.lineTo(plateRadius + halfLength * 0.72, offset * halfWidth * 0.35);
      context.stroke();
    }
    context.restore();
    context.stroke();
    context.strokeStyle = 'rgba(199,222,230,.12)';
    context.beginPath();
    context.moveTo(plateRadius - halfLength, 0);
    context.lineTo(plateRadius + halfLength, 0);
    context.moveTo(plateRadius - 12, -halfWidth);
    context.lineTo(plateRadius + halfLength * 0.62, halfWidth * 0.72);
    context.stroke();
  }

  const nodes = [104, 176, 248, 322];
  for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex += 1) {
    const radius = nodes[nodeIndex] + random.range(-8, 8);
    for (const direction of [-1, 1]) {
      const length = (58 + nodeIndex * 8) * random.range(0.88, 1.10);
      const end = [radius + length * random.range(0.50, 0.62), direction * length * random.range(0.54, 0.64)];
      context.fillStyle = 'rgba(173,207,219,.085)';
      context.beginPath();
      context.moveTo(radius - 13, 0);
      context.lineTo(end[0], end[1]);
      context.lineTo(radius + 18, direction * 4);
      context.closePath();
      context.fill();

      context.strokeStyle = `rgba(197,220,229,${0.40 + nodeIndex * 0.035})`;
      context.lineWidth = 1.25;
      context.beginPath();
      context.moveTo(radius, 0);
      context.lineTo(end[0], end[1]);
      context.stroke();

      // 三级枝杈只沿已有二级枝生长，局部成对密度形成蕨状差异。
      for (const t of [0.34, 0.56, 0.78]) {
        const bx = radius + (end[0] - radius) * t;
        const by = end[1] * t;
        for (const side of [-1, 1]) {
          const twig = (13 + nodeIndex * 3 + random.range(-2, 3)) * (side === direction ? 1 : 0.68);
          context.strokeStyle = 'rgba(190,215,225,.32)';
          context.lineWidth = 0.78;
          context.beginPath();
          context.moveTo(bx, by);
          context.lineTo(bx + twig * 0.55, by + side * twig * 0.48);
          context.stroke();
        }
      }
      drawFrost(context, random, [radius, 0], end, 22 + nodeIndex * 3, 2.8);
    }
  }
  drawFrost(context, random, [38, 0], [410, 0], 105, 5.4);

  // 稀疏定向锐闪层：每片母版仅两条枝出现，方向随主枝。
  if ((armIndex + variant) % 3 === 0) {
    const gx = 254 + variant * 18;
    const gy = armIndex % 2 === 0 ? 46 : -46;
    context.strokeStyle = armIndex === 0 ? 'rgba(245,217,160,.68)' : 'rgba(229,240,242,.62)';
    context.lineWidth = 0.85;
    context.beginPath();
    context.moveTo(gx - 11, gy);
    context.lineTo(gx + 11, gy);
    context.moveTo(gx, gy - 11);
    context.lineTo(gx, gy + 11);
    context.stroke();
    context.fillStyle = 'rgba(241,245,243,.82)';
    context.beginPath();
    context.arc(gx, gy, 1.65, 0, Math.PI * 2);
    context.fill();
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
  context.font = '500 72px Inter, Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowColor = 'rgba(202,226,233,.16)';
  context.shadowBlur = 1.2;
  for (let index = 0; index < 6; index += 1) {
    const angle = -Math.PI / 2 + index * Math.PI / 3;
    const radius = 324 + (variant ? (index % 2) * 12 : 0);
    context.fillStyle = 'rgba(238,244,244,.68)';
    context.fillText(letters[index], 512 + Math.cos(angle) * radius, 512 + Math.sin(angle) * radius);
  }
  context.shadowBlur = 0;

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

function createAtlas(quality) {
  const { variants } = CONFIG.snow.signature;
  const tileSize = quality.tier === 'mobile' ? CONFIG.snow.signature.mobileTileSize : CONFIG.snow.signature.tileSize;
  const canvas = document.createElement('canvas');
  canvas.width = tileSize * variants;
  canvas.height = tileSize;
  const context = canvas.getContext('2d');
  for (let variant = 0; variant < variants; variant += 1) drawSignatureTile(context, variant, tileSize);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function positionFor(flake, time, out) {
  const phase = flake.phase;
  out.set(
    flake.base[0] + Math.sin(time * 0.19 + phase) * flake.drift + Math.sin(time / 7.5) * 0.08,
    ((flake.base[1] - time * flake.speed) % CONFIG.snow.height + CONFIG.snow.height) % CONFIG.snow.height + CONFIG.snow.yMin,
    flake.base[2] + Math.cos(time * 0.16 + phase * 1.7) * flake.drift * 0.32,
  );
  return out;
}

export function createSignatureSnow(scene, quality) {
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

  const texture = createAtlas(quality);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: texture },
      uVariants: { value: signature.variants },
      uCameraRight: { value: new THREE.Vector3(1, 0, 0) },
      uCameraUp: { value: new THREE.Vector3(0, 1, 0) },
      uViewportHeight: { value: 900 },
      uFovScale: { value: 1 / (2 * Math.tan(THREE.MathUtils.degToRad(CONFIG.camera.fov * 0.5))) },
      uFocusWeight: { value: 0 },
      uLod: { value: new THREE.Vector4(...signature.lod) },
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
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uVariants;
      uniform vec4 uLod;
      varying vec2 vUv;
      varying float vVariant;
      varying float vPixelSize;
      varying float vVisible;
      void main() {
        if (vVisible < 0.5) discard;
        vec2 atlasUv = vec2((vUv.x + vVariant) / uVariants, vUv.y);
        vec4 crystal = texture2D(uAtlas, atlasUv);
        float d = length(vUv - 0.5);
        float soft = exp(-d * d * 38.0) * 0.44;
        float farMix = 1.0 - smoothstep(uLod.x, uLod.y, vPixelSize);
        float alpha = mix(crystal.a * 0.78, soft, farMix);
        vec3 color = mix(crystal.rgb, vec3(0.72, 0.84, 0.90), farMix);
        float detailFade = smoothstep(uLod.y, uLod.z, vPixelSize);
        alpha *= mix(0.76, 1.0, detailFade);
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

  function updateFocus(time) {
    positionFor(flakes[signature.focusIndex], time, focusPosition);
  }

  function updateFocusBounds(camera, focusWeight) {
    const focusScale = signature.worldSize * (1 + (signature.focusScale - 1) * focusWeight);
    const radius = focusScale * signature.crystalExtent * 0.5;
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
    const fullyOffscreen = rightPx < 0 || left > viewportWidth || bottom < 0 || top > viewportHeight;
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
      centerErrorNormalized,
    };
  }

  return {
    count,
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
    updateFocus,
    update(time, camera, focusWeight) {
      updateFocus(time);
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

      for (let index = 0; index < count; index += 1) {
        const flake = flakes[index];
        positionFor(flake, time, sphere.center);
        sphere.center.toArray(offsets, index * 3);
        const isFocus = index === signature.focusIndex;
        const scale = flake.scale * (isFocus ? 1 + (signature.focusScale - 1) * focusWeight : 1);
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
      }
      updateFocusBounds(camera, focusWeight);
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
