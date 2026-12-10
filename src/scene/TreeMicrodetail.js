import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';

function microHash(values) {
  let hash = 2166136261;
  for (const value of values) hash = Math.imul(hash ^ Math.round(value * 1000000), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function scatterPosition(random) {
  const [minRadius, maxRadius] = CONFIG.tree.scatterRadius;
  const radius = random.range(minRadius, maxRadius);
  const theta = random.range(0, Math.PI * 2);
  const y = random.signed();
  const horizontal = Math.sqrt(1 - y * y);
  return new THREE.Vector3(
    Math.cos(theta) * horizontal * radius,
    y * radius * CONFIG.tree.scatterYScale,
    Math.sin(theta) * horizontal * radius,
  );
}

export function createTreeMicrodetail(group, volume, random, quality) {
  const clusterCount = Math.min(quality.microClusters, volume.positions.length / 3);
  const children = quality.microChildren;
  const fullPixel = quality.tier === 'desktop' ? CONFIG.tree.micro.fullPixelDesktop : CONFIG.tree.micro.fullPixel;
  const positions = [], offsets = [], scatter = [], sizes = [], parentSizes = [], phases = [], alphas = [], colors = [];
  const centers = [];
  const candidates = volume.microCandidates?.length
    ? volume.microCandidates
    : Array.from({ length: volume.positions.length / 3 }, (_, index) => index);
  const color = new THREE.Color();
  volume.micro = new Array(volume.positions.length / 3).fill(0);

  for (let cluster = 0; cluster < clusterCount; cluster += 1) {
    const parentIndex = candidates[Math.min(
      candidates.length - 1,
      Math.floor((cluster + 0.5) * candidates.length / clusterCount),
    )];
    volume.micro[parentIndex] = 1;
    const center = new THREE.Vector3().fromArray(volume.positions, parentIndex * 3);
    centers.push({ position: center, size: volume.sizes[parentIndex] });
    const radialLength = Math.max(0.001, Math.hypot(center.x, center.z));
    const radialX = center.x / radialLength;
    const radialZ = center.z / radialLength;
    for (let child = 0; child < children; child += 1) {
      positions.push(center.x, center.y, center.z);
      const along = random.gaussian() * CONFIG.tree.micro.spread * 0.72;
      const across = random.gaussian() * CONFIG.tree.micro.spread * 0.46;
      offsets.push(
        radialX * along - radialZ * across,
        random.gaussian() * CONFIG.tree.micro.spread * 0.38,
        radialZ * along + radialX * across,
      );
      const scattered = scatterPosition(random);
      scatter.push(scattered.x, scattered.y, scattered.z);
      sizes.push(random.range(...CONFIG.tree.micro.childSize));
      parentSizes.push(volume.sizes[parentIndex]);
      phases.push(random());
      alphas.push(random.range(...CONFIG.tree.micro.childAlpha));
      color.fromArray(volume.colors, parentIndex * 3).multiplyScalar(random.range(0.94, 1.08));
      colors.push(color.r, color.g, color.b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  const fingerprints = { position: microHash(positions), offset: microHash(offsets), scatter: microHash(scatter), size: microHash(sizes), phase: microHash(phases), alpha: microHash(alphas), color: microHash(colors) };
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aOffset', new THREE.Float32BufferAttribute(offsets, 3));
  geometry.setAttribute('aScatter', new THREE.Float32BufferAttribute(scatter, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aParentSize', new THREE.Float32BufferAttribute(parentSizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGather: { value: 0 },
      uPixelRatio: { value: 1 },
      uSizeScale: { value: 1 },
      uMicroDetail: { value: 0 },
      uPointScale: { value: CONFIG.tree.pointScale },
      uGatherDelay: { value: CONFIG.tree.gatherDelay },
      uGatherWindow: { value: CONFIG.tree.gatherWindow },
      uScatterArc: { value: CONFIG.tree.scatterArc },
      uOrganic: { value: CONFIG.tree.organic },
      uMinPixel: { value: CONFIG.tree.micro.minPixel },
      uFullPixel: { value: fullPixel },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec3 aScatter;
      attribute float aSize;
      attribute float aParentSize;
      attribute float aPhase;
      attribute float aAlpha;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uGather;
      uniform float uPixelRatio;
      uniform float uSizeScale;
      uniform float uMicroDetail;
      uniform float uPointScale;
      uniform float uGatherDelay;
      uniform float uGatherWindow;
      uniform float uScatterArc;
      uniform float uOrganic;
      uniform float uMinPixel;
      uniform float uFullPixel;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float local = clamp((uGather - aPhase * uGatherDelay) / uGatherWindow, 0.0, 1.0);
        local = local * local * (3.0 - 2.0 * local);
        vec4 centerMv = modelViewMatrix * vec4(position, 1.0);
        vec4 centerClip = projectionMatrix * centerMv;
        vec2 ndc = centerClip.xy / max(centerClip.w, 0.001);
        float onScreen = step(abs(ndc.x), 1.08) * step(abs(ndc.y), 1.08) * step(0.0, -centerMv.z);
        float parentPixels = aParentSize * uPixelRatio * uSizeScale * (uPointScale / max(-centerMv.z, 0.5));
        float activation = uMicroDetail * smoothstep(uMinPixel, uFullPixel, parentPixels) * onScreen;
        activation *= smoothstep(0.96, 1.0, uGather);

        vec3 p = mix(aScatter, position + aOffset * activation, local);
        float arc = sin(local * 3.14159265);
        p.xz += vec2(-aScatter.z, aScatter.x) * arc * uScatterArc;
        float phase = aPhase * 6.2831853;
        p += vec3(sin(uTime * 0.37 + phase), cos(uTime * 0.29 + phase * 1.3), sin(uTime * 0.31 + phase * 2.1)) * uOrganic * local;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uPixelRatio * uSizeScale * (uPointScale / max(-mv.z, 0.5)), 0.5 * uPixelRatio, 3.0 * uPixelRatio);
        vAlpha = aAlpha * activation;
        vColor = aColor;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float alpha = (1.0 - smoothstep(0.08, 0.5, d)) * vAlpha;
        if (alpha < 0.0015) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  group.add(points);

  const world = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const viewPoint = new THREE.Vector3();
  let activeChildren = 0;
  let activationWeight = 0;
  let visibleClusters = 0;

  return {
    capacity: clusterCount * children,
    get activeChildren() { return activeChildren; },
    get effectiveChildren() { return activationWeight; },
    get visibleClusters() { return visibleClusters; },
    getDiagnostics() { return { clusterCount, children, capacity: clusterCount * children, activeChildren, activationWeight, visibleClusters, fingerprints }; },
    update(time, gather, camera, microDetail) {
      material.uniforms.uTime.value = time;
      material.uniforms.uGather.value = gather;
      material.uniforms.uMicroDetail.value = microDetail;
      activeChildren = 0;
      activationWeight = 0;
      visibleClusters = 0;
      if (microDetail < 0.005 || gather < 0.96) return;
      group.updateMatrixWorld(true);
      for (const center of centers) {
        world.copy(center.position).applyMatrix4(group.matrixWorld);
        projected.copy(world).project(camera);
        if (projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 1.08 || Math.abs(projected.y) > 1.08) continue;
        visibleClusters += 1;
        viewPoint.copy(world).applyMatrix4(camera.matrixWorldInverse);
        const depth = Math.max(0.5, -viewPoint.z);
        const pixel = center.size * material.uniforms.uPixelRatio.value * material.uniforms.uSizeScale.value * (CONFIG.tree.pointScale / depth);
        if (pixel > CONFIG.tree.micro.minPixel) activeChildren += children;
        const t = Math.min(1, Math.max(0, (pixel - CONFIG.tree.micro.minPixel) / (fullPixel - CONFIG.tree.micro.minPixel)));
        activationWeight += microDetail * t * t * (3 - 2 * t) * children;
      }
    },
    setPixelRatio(pixelRatio, viewportHeight) {
      material.uniforms.uPixelRatio.value = pixelRatio;
      material.uniforms.uSizeScale.value = Math.pow(viewportHeight / 900, 0.18);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      group.remove(points);
    },
  };
}
