import * as THREE from 'three';
import { CONFIG } from '../config.js';

export function createSnowfield(scene, { enabled = false, wind } = {}) {
  const geometry = new THREE.PlaneGeometry(36, 36, 48, 48);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    const broad = Math.sin(x * 0.42 + z * 0.18) * 0.070 + Math.cos(z * 0.54 - x * 0.16) * 0.045;
    const ridge = Math.pow(0.5 + 0.5 * Math.sin(x * 0.82 + z * 1.95), 5) * 0.035;
    positions.setY(index, CONFIG.ground.y - 0.055 + broad + ridge);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWeight: { value: 1 },
      uWindDir: { value: new THREE.Vector2(0.94, 0.342).normalize() },
      uWindGust: { value: 0 },
      uStoryResponse: { value: 0 },
      uHorizonColor: { value: new THREE.Color(CONFIG.environment.colors.horizon) },
      uSnowColor: { value: new THREE.Color('#263e4b') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWeight;
      uniform vec2 uWindDir;
      uniform float uWindGust;
      uniform float uStoryResponse;
      uniform vec3 uHorizonColor;
      uniform vec3 uSnowColor;
      varying vec3 vWorld;

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec2 p = vWorld.xz;
        float distanceFromTree = length(p);
        float farFade = 1.0 - smoothstep(10.0, 18.0, distanceFromTree);
        float ridgeWave = 0.5 + 0.5 * sin(dot(p, uWindDir) * 2.35 + noise(p * 0.28) * 1.4);
        float ridge = pow(ridgeWave, 9.0);
        float fine = noise(vec2(dot(p, uWindDir) * 8.0, dot(p, vec2(-uWindDir.y, uWindDir.x)) * 1.8));
        float albedo = 0.88 + ridge * 0.22 + (fine - 0.5) * 0.070;
        float contact = exp(-dot(p * vec2(0.55, 0.90), p * vec2(0.55, 0.90)));
        float contactHalo = exp(-dot(p * vec2(0.30, 0.52), p * vec2(0.30, 0.52)));
        vec3 color = mix(uHorizonColor, uSnowColor, 1.0 - smoothstep(2.0, 16.0, distanceFromTree));
        color *= albedo * (1.0 - contact * 0.075);
        color += vec3(0.0035, 0.0048, 0.0058) * contactHalo * (1.0 + uStoryResponse * 0.32);
        color += vec3(0.0020, 0.0026, 0.0030) * contact * uStoryResponse * (0.35 + ridge * 0.25);
        float looseSnow = pow(max(0.0, sin(dot(p, uWindDir) * 10.0 - uTime * 0.18)), 18.0)
          * noise(p * 1.7 + 8.0) * uWindGust * smoothstep(2.0, 8.0, distanceFromTree);
        color += vec3(0.008, 0.010, 0.012) * looseSnow;
        float alpha = farFade * uWeight * 0.42;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -0.5;
  mesh.visible = enabled;
  scene.add(mesh);
  let weight = 1;

  return {
    get enabled() { return enabled; },
    update(time, environmentWeight, storyResponse = 0) {
      weight = environmentWeight;
      mesh.visible = enabled && environmentWeight > 0.02;
      material.uniforms.uTime.value = time;
      material.uniforms.uWeight.value = environmentWeight;
      material.uniforms.uStoryResponse.value = storyResponse;
      if (wind) {
        material.uniforms.uWindDir.value.copy(wind.direction);
        material.uniforms.uWindGust.value = wind.near;
      }
    },
    getDiagnostics() {
      return {
        enabled,
        visible: mesh.visible,
        weight: Number(weight.toFixed(4)),
        drawCalls: mesh.visible ? 1 : 0,
        vertices: positions.count,
        triangles: geometry.index ? geometry.index.count / 3 : positions.count / 3,
        worldSpace: true,
        windDirection: material.uniforms.uWindDir.value.toArray(),
        windGust: material.uniforms.uWindGust.value,
        ridgeTimeRate: 0,
        looseSnowTimeRate: 0.18,
        storyResponse: Number(material.uniforms.uStoryResponse.value.toFixed(4)),
      };
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      scene.remove(mesh);
    },
  };
}
