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

export function createTreeMicrodetail(group, volume, random, quality, { rimeEnabled = true, windDirection = [0.94, 0.342], style = 'baseline' } = {}) {
  const clusterCount = Math.min(quality.microClusters, volume.positions.length / 3);
  const children = quality.microChildren;
  const fullPixel = quality.tier === 'desktop' ? CONFIG.tree.micro.fullPixelDesktop : CONFIG.tree.micro.fullPixel;
  const semanticFullPixel = style === 'frost' && (quality.tier === 'mobile' || volume.relayered) ? 3.45 : fullPixel;
  const positions = [], offsets = [], scatter = [], sizes = [], parentSizes = [], phases = [], alphas = [], colors = [];
  const rime = [], rimeDirections = [];
  const wind = new THREE.Vector2(...windDirection).normalize();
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
    const radialLength = Math.max(0.001, Math.hypot(center.x, center.z));
    const radialX = center.x / radialLength;
    const radialZ = center.z / radialLength;
    const heightRatio = (center.y - CONFIG.tree.baseY) / CONFIG.tree.height;
    const radialRatio = radialLength / Math.max(0.001, CONFIG.tree.radius * Math.pow(Math.max(0, 1 - heightRatio), 0.82));
    const windward = 0.5 + 0.5 * (radialX * wind.x + radialZ * wind.y);
    centers.push({ position: center, size: volume.sizes[parentIndex], radialX, radialZ, windward, tier: Math.floor(heightRatio * CONFIG.tree.tierCount), radialRatio });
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
      rime.push(0);
      rimeDirections.push(0, 1, 0);
    }
  }

  const geometry = new THREE.BufferGeometry();
  const fingerprints = { position: microHash(positions), offset: microHash(offsets), scatter: microHash(scatter), size: microHash(sizes), phase: microHash(phases), alpha: microHash(alphas), color: microHash(colors) };
  const eligible = centers.map((center, index) => ({ ...center, index })).filter((center) => center.tier === 3 && center.radialRatio > 0.62 && center.windward > 0.62);
  eligible.sort((a, b) => (b.windward - a.windward) || (Math.sin(a.index * 91.17) - Math.sin(b.index * 91.17)));
  const selectedClusters = rimeEnabled ? eligible.slice(0, Math.min(quality.tier === 'desktop' ? 6 : 4, eligible.length)) : [];
  let selectedChildren = 0;
  for (const cluster of selectedClusters) {
    const direction = new THREE.Vector3(wind.x * 0.72 + cluster.radialX * 0.28, 0.18, wind.y * 0.72 + cluster.radialZ * 0.28).normalize();
    for (const child of [1, 3]) {
      if (child >= children) continue;
      const index = cluster.index * children + child, offset = index * 3;
      const variation = 0.5 + 0.5 * Math.sin((cluster.index + 1) * 17.13 + child * 4.71);
      const length = (0.018 + variation * 0.014) * cluster.windward;
      const side = child === 1 ? -1 : 1;
      offsets[offset] += direction.x * length + -direction.z * side * 0.004;
      offsets[offset + 1] += direction.y * length;
      offsets[offset + 2] += direction.z * length + direction.x * side * 0.004;
      rime[index] = cluster.windward;
      rimeDirections[offset] = direction.x; rimeDirections[offset + 1] = direction.y; rimeDirections[offset + 2] = direction.z;
      selectedChildren += 1;
    }
  }
  const outputFingerprints = { ...fingerprints, offset: microHash(offsets) };
  const rimeBytes = (rime.length + rimeDirections.length) * 4;
  const rimeClusterIds = selectedClusters.map((cluster) => cluster.index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aOffset', new THREE.Float32BufferAttribute(offsets, 3));
  geometry.setAttribute('aScatter', new THREE.Float32BufferAttribute(scatter, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aParentSize', new THREE.Float32BufferAttribute(parentSizes, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aRime', new THREE.Float32BufferAttribute(rime, 1));
  geometry.setAttribute('aRimeDirection', new THREE.Float32BufferAttribute(rimeDirections, 3));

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
      uOrganic: { value: volume.spruce ? .009 : CONFIG.tree.organic },
      uMinPixel: { value: CONFIG.tree.micro.minPixel },
      uFullPixel: { value: semanticFullPixel },
      uRimeZoom: { value: 0.38 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aOffset;
      attribute vec3 aScatter;
      attribute float aSize;
      attribute float aParentSize;
      attribute float aPhase;
      attribute float aAlpha;
      attribute vec3 aColor;
      attribute float aRime;
      attribute vec3 aRimeDirection;
      uniform float uRimeZoom;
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
      varying float vRime;
      varying vec2 vRimeDir;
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
        float rimeSemantic = smoothstep(0.10, 0.17, uRimeZoom) * (1.0 - smoothstep(0.50, 0.66, uRimeZoom));
        float rimeActivation = aRime * rimeSemantic * smoothstep(uMinPixel, uFullPixel, parentPixels) * onScreen * smoothstep(0.96, 1.0, uGather);
        activation = max(activation, rimeActivation);
        vec3 viewRime = normalMatrix * aRimeDirection;
        vRimeDir = normalize(viewRime.xy + vec2(0.00001));
        vRime = aRime * activation;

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
      varying float vRime;
      varying vec2 vRimeDir;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        vec2 q = gl_PointCoord - 0.5;
        float along = dot(q, vRimeDir);
        float across = dot(q, vec2(-vRimeDir.y, vRimeDir.x));
        float needle = (1.0 - smoothstep(0.035, 0.14, abs(across))) * (1.0 - smoothstep(0.16, 0.5, abs(along)));
        float soft = 1.0 - smoothstep(0.08, 0.5, d);
        float alpha = mix(soft, max(soft * 0.70, needle * 0.72), vRime) * vAlpha;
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
  let effectiveRimeChildren = 0;

  return {
    capacity: clusterCount * children,
    get semanticFullPixel() { return material.uniforms.uFullPixel.value; },
    get activeChildren() { return activeChildren; },
    get effectiveChildren() { return activationWeight; },
    get visibleClusters() { return visibleClusters; },
    getDiagnostics() { return { clusterCount, children, capacity: clusterCount * children, activeChildren, activationWeight, visibleClusters, fullPixel, semanticFullPixel, style, fingerprints, rime: { enabled: rimeEnabled, tier: 3, selectedClusters: rimeClusterIds, selectedChildren, effectiveChildren: effectiveRimeChildren, windDirection: wind.toArray(), fixedWindward: true, attributeBytes: rimeBytes, baseFingerprints: fingerprints, outputFingerprints } }; },
    update(time, gather, camera, microDetail, semanticZoom = 0.38) {
      material.uniforms.uTime.value = time;
      material.uniforms.uGather.value = gather;
      material.uniforms.uMicroDetail.value = microDetail;
      material.uniforms.uRimeZoom.value = semanticZoom;
      activeChildren = 0;
      activationWeight = 0;
      visibleClusters = 0;
      effectiveRimeChildren = 0;
      if (microDetail < 0.005 && rimeClusterIds.length === 0) return;
      const handoff = THREE.MathUtils.smoothstep(gather, 0.96, 1);
      if (handoff === 0) return;
      const rimeSemantic = THREE.MathUtils.smoothstep(semanticZoom, 0.10, 0.17) * (1 - THREE.MathUtils.smoothstep(semanticZoom, 0.50, 0.66));
      group.updateMatrixWorld(true);
      for (const [clusterIndex, center] of centers.entries()) {
        world.copy(center.position).applyMatrix4(group.matrixWorld);
        projected.copy(world).project(camera);
        if (projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 1.08 || Math.abs(projected.y) > 1.08) continue;
        visibleClusters += 1;
        viewPoint.copy(world).applyMatrix4(camera.matrixWorldInverse);
        const depth = Math.max(0.5, -viewPoint.z);
        const pixel = center.size * material.uniforms.uPixelRatio.value * material.uniforms.uSizeScale.value * (CONFIG.tree.pointScale / depth);
        if (pixel > CONFIG.tree.micro.minPixel) activeChildren += children;
        const t = Math.min(1, Math.max(0, (pixel - CONFIG.tree.micro.minPixel) / (semanticFullPixel - CONFIG.tree.micro.minPixel)));
        activationWeight += handoff * microDetail * t * t * (3 - 2 * t) * children;
        if (rimeClusterIds.includes(clusterIndex)) effectiveRimeChildren += 2 * rimeSemantic * t * t * (3 - 2 * t);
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
