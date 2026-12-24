import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG } from '../config.js';

export function createPostProcessing(renderer, scene, camera, width, height, pixelRatio, { mobile = false } = {}) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = CONFIG.post.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    CONFIG.post.bloomStrength,
    CONFIG.post.bloomRadius,
    CONFIG.post.bloomThreshold,
  );
  composer.addPass(bloom);

  const grade = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uAspect: { value: width / height },
      uVignette: { value: CONFIG.post.vignette },
      uGrain: { value: mobile ? 0 : CONFIG.post.grain },
      uSaturation: { value: CONFIG.post.saturation },
      uResolution: { value: new THREE.Vector2(width * pixelRatio, height * pixelRatio) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uAspect;
      uniform float uVignette;
      uniform float uGrain;
      uniform float uSaturation;
      uniform vec2 uResolution;
      varying vec2 vUv;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
      }
      void main() {
        vec3 color = texture2D(tDiffuse, vUv).rgb;
        float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color = mix(vec3(luminance), color, uSaturation);
        vec2 p = vUv - 0.5;
        p.x *= uAspect;
        float edge = smoothstep(0.24, 0.88, length(p));
        color *= 1.0 - edge * uVignette;
        if (uGrain > 0.00001) {
          float frame = floor(uTime * 12.0);
          float grain = hash(vUv * uResolution + frame) - 0.5;
          color += grain * uGrain * sqrt(luminance + 0.015);
        }
        gl_FragColor = vec4(max(color, 0.0), 1.0);
      }
    `,
  });
  composer.addPass(grade);
  const output = new OutputPass();
  composer.addPass(output);

  return {
    // Compile only the new local materials, against the linear target they
    // actually render into. No extra scene render or allocation.
    prepareLocal(group) {
      const previous=renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(composer.readBuffer);
        renderer.compile(group,camera,scene);
      } finally {renderer.setRenderTarget(previous);}
    },
    get targetCount() {
      const targets = [composer.renderTarget1, composer.renderTarget2, bloom.renderTargetBright,
        ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical];
      return new Set(targets.filter(t => t?.isWebGLRenderTarget)).size;
    },
    render(time, delta, { detail = 0, nameStable = 0 } = {}) {
      grade.uniforms.uTime.value = time;
      const detailAttenuation = 1 - detail * (1 - CONFIG.post.detailBloomFactor);
      const nameAttenuation = 1 - nameStable * (1 - CONFIG.post.stableNameBloomFactor);
      bloom.strength = CONFIG.post.bloomStrength * detailAttenuation * nameAttenuation;
      grade.uniforms.uGrain.value = mobile ? 0 : CONFIG.post.grain * (1 - detail * 0.65);
      composer.render(delta);
    },
    resize(widthValue, heightValue, ratio) {
      composer.setPixelRatio(ratio);
      composer.setSize(widthValue, heightValue);
      grade.uniforms.uAspect.value = widthValue / heightValue;
      grade.uniforms.uResolution.value.set(widthValue * ratio, heightValue * ratio);
    },
    dispose() {
      for (const pass of composer.passes) pass.dispose?.();
      composer.dispose();
    },
  };
}
