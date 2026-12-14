import * as THREE from 'three';
import { CONFIG } from '../config.js';

export function createWinterEnvironment(scene, { enabled = true, worldSnow = false, vista = false } = {}) {
  const settings = CONFIG.environment;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uAspect: { value: 1 },
      uYaw: { value: 0 },
      uPitch: { value: CONFIG.camera.defaultPitch },
      uWeight: { value: 1 },
      uContact: { value: new THREE.Vector2(0.5, 0.28) },
      uGather: { value: 1 },
      uHorizon: { value: settings.horizonY },
      uHorizonGlow: { value: settings.horizonGlow },
      uSnowOpacity: { value: settings.snowOpacity * (worldSnow ? 0.58 : 1) },
      uMountainOpacity: { value: settings.mountainOpacity },
      uForestOpacity: { value: settings.forestOpacity },
      uHorizonColor: { value: new THREE.Color(settings.colors.horizon) },
      uSnowNear: { value: new THREE.Color(settings.colors.snowNear) },
      uMountainFar: { value: new THREE.Color(settings.colors.mountainFar) },
      uMountainNear: { value: new THREE.Color(settings.colors.mountainNear) },
      uForest: { value: new THREE.Color(settings.colors.forest) },
      uVista: { value: vista ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAspect;
      uniform float uYaw;
      uniform float uPitch;
      uniform float uWeight;
      uniform vec2 uContact;
      uniform float uGather;
      uniform float uHorizon;
      uniform float uHorizonGlow;
      uniform float uSnowOpacity;
      uniform float uMountainOpacity;
      uniform float uForestOpacity;
      uniform vec3 uHorizonColor;
      uniform vec3 uSnowNear;
      uniform vec3 uMountainFar;
      uniform vec3 uMountainNear;
      uniform vec3 uForest;
      uniform float uVista;
      varying vec2 vUv;

      float hash(float p) {
        return fract(sin(p * 127.1) * 43758.5453123);
      }
      float noise(float p) {
        float i = floor(p);
        float f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(hash(i), hash(i + 1.0), f);
      }
      float ridge(float x, float seed) {
        return noise(x * 1.35 + seed) * 0.56
          + noise(x * 3.1 + seed * 2.7) * 0.28
          + noise(x * 7.3 + seed * 4.1) * 0.12
          + sin(x * 1.7 + seed) * 0.04;
      }
      float softBelow(float value, float edge, float softness) {
        return 1.0 - smoothstep(edge - softness, edge + softness, value);
      }
      vec3 composite(vec3 under, float underAlpha, vec3 layer, float alpha, out float outAlpha) {
        outAlpha = alpha + underAlpha * (1.0 - alpha);
        return (layer * alpha + under * underAlpha * (1.0 - alpha)) / max(outAlpha, 0.0001);
      }
      float firTree(vec2 p, float height, float seed) {
        float y = p.y / height;
        if (y <= 0.0 || y >= 1.0) return 0.0;
        float x = abs(p.x - 0.5);
        float lower = softBelow(x, (1.0 - y) * 0.34, 0.022) * softBelow(y, 0.76, 0.025);
        float middle = softBelow(x, (1.0 - y) * 0.25, 0.018) * smoothstep(0.20, 0.27, y) * softBelow(y, 0.90, 0.022);
        float upper = softBelow(x, (1.0 - y) * 0.15, 0.014) * smoothstep(0.45, 0.52, y);
        float trunk = softBelow(x, 0.022, 0.012) * softBelow(y, 0.30, 0.02);
        return max(max(lower, middle), max(upper, trunk)) * (0.88 + hash(seed) * 0.12);
      }
      void main() {
        float horizon = uHorizon + uPitch * 0.022 + uVista * 0.018;
        vec2 uv = vUv;
        float x = (uv.x - 0.5) * uAspect;

        // L0：地平线光。所有远景最终回到同一个低饱和冷色。
        float horizonBand = exp(-pow((uv.y - horizon) * 7.2, 2.0));
        float alpha = horizonBand * uHorizonGlow;
        vec3 color = uHorizonColor;

        // L1：三条山脊。越远越淡、越软，视差也越小。
        float farX = x + uYaw * 0.18;
        float farHeight = horizon + 0.032 + ridge(farX, 2.1) * 0.092;
        float farMask = softBelow(uv.y, farHeight, 0.007) * smoothstep(horizon - 0.14, horizon - 0.012, uv.y);
        color = composite(color, alpha, mix(uHorizonColor, uMountainFar, 0.64), farMask * uMountainOpacity * 0.46, alpha);

        float midX = x + uYaw * 0.34;
        float midHeight = horizon + 0.012 + ridge(midX, 7.4) * 0.070;
        float midMask = softBelow(uv.y, midHeight, 0.005) * smoothstep(horizon - 0.10, horizon - 0.006, uv.y);
        color = composite(color, alpha, mix(uHorizonColor, uMountainFar, 0.82), midMask * uMountainOpacity * 0.64, alpha);

        float nearX = x + uYaw * 0.53;
        float nearHeight = horizon - 0.006 + ridge(nearX, 12.8) * 0.046;
        float nearMask = softBelow(uv.y, nearHeight, 0.0035) * smoothstep(horizon - 0.072, horizon - 0.002, uv.y);
        color = composite(color, alpha, uMountainNear, nearMask * uMountainOpacity * 0.62, alpha);

        // 中景薄雾只在地平线下方断续出现，近景和阅读区保持清晰。
        float mistNoise = noise(x * 3.4 + uv.y * 18.0 + uYaw * 0.15);
        float mistBand = exp(-pow((uv.y - horizon + 0.035) / 0.030, 2.0));
        float mist = mistBand * smoothstep(0.34, 0.76, mistNoise) * 0.14;
        color = composite(color, alpha, uHorizonColor * 1.04, mist, alpha);

        // L3：连续雪面位于山脊之后、林线之前；风向纹理保持静态，避免爬行。
        float ground = softBelow(uv.y, horizon + 0.003, 0.016);
        float depth = clamp((horizon - uv.y) / max(horizon, 0.001), 0.0, 1.0);
        float groundOpacity = ground * smoothstep(0.0, 0.150, depth) * mix(uSnowOpacity, 0.94, uVista);
        float drift = noise((x + uYaw * 0.06) * 5.0 + uv.y * 10.0) - 0.5;
        float wind = pow(max(0.0, sin(x * 19.0 + uv.y * 73.0 + drift * 2.4)), 10.0);
        float undulation = noise(x * 3.2 + uv.y * 7.5) - 0.5;
        float broadDrift = noise(x * 1.7 + uv.y * 3.6 + 8.0);
        vec3 snow = mix(uHorizonColor, uSnowNear, pow(depth, 0.74));
        snow *= 0.84 + broadDrift * 0.28;
        float ridgeAHeight = horizon - 0.115 + sin(x * 1.65 + 0.4) * 0.017;
        float ridgeBHeight = horizon - 0.265 + sin(x * 1.18 - 0.7) * 0.024;
        float ridgeA = exp(-pow((uv.y - ridgeAHeight) / 0.007, 2.0));
        float ridgeB = exp(-pow((uv.y - ridgeBHeight) / 0.010, 2.0));
        float shadowA = exp(-pow((uv.y - ridgeAHeight + 0.009) / 0.012, 2.0));
        float shadowB = exp(-pow((uv.y - ridgeBHeight + 0.012) / 0.016, 2.0));
        snow += vec3(0.0032, 0.0038, 0.0044) * (ridgeA * 0.68 + ridgeB * 0.52);
        snow -= vec3(0.0022, 0.0026, 0.0030) * (shadowA * 0.42 + shadowB * 0.34);
        snow += (drift * 0.0022 + wind * 0.0022 + undulation * 0.0024) * smoothstep(0.02, 0.48, depth);
        snow += vec3(0.0050, 0.0065, 0.0080) * uVista * smoothstep(0.20, 0.72, depth) * (0.35 + broadDrift * 0.65);
        snow *= 1.0 + uVista * (ridgeA * 0.11 + ridgeB * 0.08 - shadowA * 0.08 - shadowB * 0.06);

        // 树底接触：宽而淡的动机光配合柔和暗部，聚合时收拢、散开时变宽变淡。
        vec2 contactDelta = (uv - uContact) * vec2(uAspect, 1.0);
        float contactSpread = mix(1.35, 1.0, uGather);
        vec2 contactP = contactDelta * vec2(3.0 / contactSpread, 7.5);
        contactP.x += (noise(uv.x * 17.0 + uv.y * 8.0) - 0.5) * 0.30;
        float contactShadow = exp(-dot(contactP, contactP) * 1.35) * ground;
        float contactHalo = exp(-dot(contactP * vec2(0.62, 0.68), contactP * vec2(0.62, 0.68)) * 1.15) * ground;
        float contactTexture = 0.68 + noise(uv.x * 24.0 + uv.y * 13.0) * 0.32;
        snow *= 1.0 - contactShadow * (0.055 + uGather * 0.065);
        snow += vec3(0.0060, 0.0080, 0.0095) * contactHalo * (1.0 - contactShadow * 0.72)
          * (0.25 + uGather * 0.75) * contactTexture;

        vec2 grainGrid = vec2((uv.x + uYaw * 0.008) * 220.0, uv.y * 150.0);
        vec2 grainId = floor(grainGrid);
        vec2 grainPoint = vec2(hash(grainId.x + grainId.y * 31.0), hash(grainId.x * 2.0 + grainId.y * 17.0));
        vec2 grainDelta = fract(grainGrid) - grainPoint;
        float grain = (1.0 - smoothstep(0.0008, 0.0050, dot(grainDelta, grainDelta)))
          * step(0.994, hash(grainId.x + grainId.y * 73.7)) * ground * smoothstep(0.08, 0.35, depth);
        float grainDirection = 0.68 + 0.32 * cos((grainId.x + grainId.y) * 0.7 + uYaw);
        snow += vec3(0.15, 0.19, 0.21) * grain * 0.16 * grainDirection;
        color = composite(color, alpha, snow, groundOpacity, alpha);

        // L2：稀疏远林只在天际线附近出现，大小和对比度服从主树。
        float forestX = (uv.x + uYaw * 0.042) * 19.0;
        float cell = floor(forestX);
        float present = step(0.38, hash(cell + 18.0));
        float treeHeight = mix(0.026, 0.058, hash(cell + 4.0));
        float tree = firTree(vec2(fract(forestX), uv.y - horizon + 0.004), treeHeight, cell);
        float forest = tree * present * softBelow(uv.y, horizon + treeHeight, 0.004) * smoothstep(horizon - 0.014, horizon - 0.002, uv.y);
        color = composite(color, alpha, mix(uHorizonColor, uForest, 0.78), forest * uForestOpacity * mix(1.0, 0.68, uVista), alpha);

        vec2 backdropP = (uv - vec2(0.5, uContact.y + 0.24)) * vec2(uAspect * 2.0, 2.25);
        float subjectBackdrop = exp(-dot(backdropP, backdropP) * 1.35);
        color *= 1.0 - subjectBackdrop * uVista * 0.22;

        // 纹理与轮廓不随时间重排；缩放只改变统一环境权重。
        float edgeFade = smoothstep(0.0, 0.055, uv.x) * (1.0 - smoothstep(0.945, 1.0, uv.x));
        gl_FragColor = vec4(color, clamp(alpha * uWeight * edgeFade, 0.0, 0.96));
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -900;
  mesh.visible = enabled;
  scene.add(mesh);
  let weight = 1;
  const contactPoint = new THREE.Vector3();

  return {
    get enabled() { return enabled; },
    get weight() { return weight; },
    getDiagnostics() {
      return {
        enabled,
        vista,
        worldSnow,
        visible: mesh.visible,
        weight: Number(weight.toFixed(4)),
        layers: ['horizon-light', 'three-mountain-ridges', 'sparse-fir-line', 'continuous-snowfield', 'contact-light-and-shadow', 'broken-depth-mist', 'sparse-snow-glints', 'existing-near-dust-and-snow'],
        sharedDrawCalls: mesh.visible ? 1 : 0,
        contact: {
          x: Number(material.uniforms.uContact.value.x.toFixed(4)),
          y: Number(material.uniforms.uContact.value.y.toFixed(4)),
          gather: Number(material.uniforms.uGather.value.toFixed(4)),
        },
        horizonY: Number(material.uniforms.uHorizon.value.toFixed(4)),
        parallaxYaw: Number(material.uniforms.uYaw.value.toFixed(4)),
        parallaxPitch: Number(material.uniforms.uPitch.value.toFixed(4)),
        rendering: 'screen-space analytic depth with layered yaw parallax; no volumetric fog or terrain mesh',
      };
    },
    update(zoom, camera, gather = 1) {
      weight = zoom.environmentWeight;
      mesh.visible = enabled && weight > 0.002;
      material.uniforms.uWeight.value = weight;
      material.uniforms.uYaw.value = zoom.yaw;
      material.uniforms.uPitch.value = zoom.pitch;
      material.uniforms.uGather.value = gather;
      contactPoint.set(0, CONFIG.ground.y, 0).project(camera);
      material.uniforms.uContact.value.set(contactPoint.x * 0.5 + 0.5, contactPoint.y * 0.5 + 0.5);
    },
    resize(width, height) {
      material.uniforms.uAspect.value = width / height;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      scene.remove(mesh);
    },
  };
}
