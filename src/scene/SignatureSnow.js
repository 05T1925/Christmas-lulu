import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';

function drawBranch(context, angle, variant) {
  const center = CONFIG.snow.signature.tileSize / 2;
  const length = 410;
  context.save();
  context.translate(center, center);
  context.rotate(angle);
  context.strokeStyle = 'rgba(214,232,238,.82)';
  context.lineWidth = 3.2;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(28, 0);
  context.lineTo(length, 0);
  context.stroke();

  const nodes = variant === 0 ? [135, 225, 315] : [155, 255, 340];
  for (let index = 0; index < nodes.length; index += 1) {
    const radius = nodes[index];
    const branchLength = 58 + index * 9;
    for (const direction of [-1, 1]) {
      context.strokeStyle = `rgba(200,222,232,${0.54 + index * 0.08})`;
      context.lineWidth = 2.1;
      context.beginPath();
      context.moveTo(radius, 0);
      context.lineTo(radius + branchLength * 0.58, direction * branchLength * 0.56);
      context.stroke();
      context.fillStyle = 'rgba(232,241,243,.72)';
      context.beginPath();
      context.arc(radius + branchLength * 0.58, direction * branchLength * 0.56, 3.2, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}

function drawSignatureTile(context, variant) {
  const size = CONFIG.snow.signature.tileSize;
  const center = size / 2;
  context.clearRect(0, 0, size, size);
  const glow = context.createRadialGradient(center, center, 0, center, center, size * 0.46);
  glow.addColorStop(0, 'rgba(150,190,205,.07)');
  glow.addColorStop(1, 'rgba(150,190,205,0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);

  for (let branch = 0; branch < 6; branch += 1) {
    drawBranch(context, -Math.PI / 2 + branch * Math.PI / 3, variant);
  }

  const letters = ['X', 'S', 'Y', 'X', 'S', 'Y'];
  context.font = '500 76px Inter, Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (let index = 0; index < 6; index += 1) {
    const angle = -Math.PI / 2 + index * Math.PI / 3;
    const radius = 318 + (variant ? (index % 2) * 20 : 0);
    const x = center + Math.cos(angle) * radius;
    const y = center + Math.sin(angle) * radius;
    context.fillStyle = 'rgba(238,244,244,.96)';
    context.fillText(letters[index], x, y);
  }

  context.strokeStyle = 'rgba(240,216,165,.82)';
  context.lineWidth = 2.6;
  context.beginPath();
  for (let side = 0; side < 6; side += 1) {
    const angle = -Math.PI / 2 + side * Math.PI / 3;
    const x = center + Math.cos(angle) * 22;
    const y = center + Math.sin(angle) * 22;
    if (side === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.stroke();
  context.fillStyle = 'rgba(245,217,160,.88)';
  context.beginPath();
  context.arc(center, center, 4.2, 0, Math.PI * 2);
  context.fill();
}

function createAtlas() {
  const { tileSize, variants } = CONFIG.snow.signature;
  const canvas = document.createElement('canvas');
  canvas.width = tileSize * variants;
  canvas.height = tileSize;
  const context = canvas.getContext('2d');
  for (let variant = 0; variant < variants; variant += 1) {
    context.save();
    context.translate(variant * tileSize, 0);
    drawSignatureTile(context, variant);
    context.restore();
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
    const base = isFocus
      ? [...signature.focusBase]
      : [random.range(-6.5, 6.5), random.range(0, CONFIG.snow.height), random.range(-5, 5.5)];
    flakes.push({
      base,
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

  const texture = createAtlas();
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
  let viewportHeight = 900;
  let lodCounts = [0, 0, 0, 0];
  let culled = 0;

  return {
    count,
    focusPosition,
    textureSize: [texture.image.width, texture.image.height],
    get lodCounts() { return [...lodCounts]; },
    get culledCount() { return culled; },
    update(time, camera, focusWeight) {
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
        const phase = flake.phase;
        const x = flake.base[0] + Math.sin(time * 0.19 + phase) * flake.drift + Math.sin(time / 7.5) * 0.08;
        const y = ((flake.base[1] - time * flake.speed) % CONFIG.snow.height + CONFIG.snow.height) % CONFIG.snow.height + CONFIG.snow.yMin;
        const z = flake.base[2] + Math.cos(time * 0.16 + phase * 1.7) * flake.drift * 0.32;
        offsets[index * 3] = x;
        offsets[index * 3 + 1] = y;
        offsets[index * 3 + 2] = z;
        const isFocus = index === signature.focusIndex;
        const scale = flake.scale * (isFocus ? 1 + (signature.focusScale - 1) * focusWeight : 1);
        scales[index] = scale;
        if (isFocus) focusPosition.set(x, y, z);

        sphere.center.set(x, y, z);
        sphere.radius = scale * 0.75;
        const isVisible = frustum.intersectsSphere(sphere);
        visible[index] = isVisible ? 1 : 0;
        if (!isVisible) {
          culled += 1;
          continue;
        }
        const depth = Math.max(0.03, camera.position.distanceTo(sphere.center));
        const pixels = scale * viewportHeight * material.uniforms.uFovScale.value / depth;
        const lod = pixels < signature.lod[0] ? 0 : pixels < signature.lod[1] ? 1 : pixels < signature.lod[3] ? 2 : 3;
        lodCounts[lod] += 1;
      }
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
