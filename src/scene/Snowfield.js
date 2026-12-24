import * as THREE from 'three';
import { CONFIG } from '../config.js';

const creekCenterX = (z) => -0.20 - 0.22 * z - 0.055 * z * z;
const creekWidth = (z) => 0.34 + 0.045 * Math.sin(z * 1.17) + 0.025 * Math.sin(z * 2.31 + 0.8);
const creekHash = (x, y) => { const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123; return value - Math.floor(value); };
function creekNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = THREE.MathUtils.lerp(creekHash(ix, iy), creekHash(ix + 1, iy), fx);
  const b = THREE.MathUtils.lerp(creekHash(ix, iy + 1), creekHash(ix + 1, iy + 1), fx);
  return THREE.MathUtils.lerp(a, b, fy);
}
function creekMaskAt(x, z, weight, enabled) {
  if (!enabled) return 0;
  const center = creekCenterX(z), width = creekWidth(z), side = x - center, distance = Math.abs(side);
  const smooth = (a, b, value) => THREE.MathUtils.smoothstep(value, a, b);
  const body = (1 - smooth(width * 0.38, width, distance)) * smooth(0.12, 1.10, z) * (1 - smooth(7, 9, z));
  const broken = THREE.MathUtils.lerp(0.16, 1, smooth(0.28, 0.70, creekNoise(z * 1.15 + 4.2, side * 2.4 + 4.2)));
  const edge = Math.exp(-Math.pow((side + width) * 15, 2)) * smooth(0.42, 0.70, creekNoise(z * 1.65, 2.7));
  return Math.min(1, body * broken + edge * 0.55) * smooth(0.04, 0.14, weight);
}

export function createSnowfield(scene, { enabled = false, wind, creekEnabled = true, reflectionEnabled = true, afterglowEnabled = true, vista = false, relief = 0, valley = false, treeGlow = valley, evening, groundLight = false } = {}) {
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
      uCreekEnabled: { value: creekEnabled ? 1 : 0 },
      uCreekReflection: { value: reflectionEnabled ? 1 : 0 },
      uCreekAfterglow: { value: afterglowEnabled ? 1 : 0 },
      uHorizonColor: { value: new THREE.Color(CONFIG.environment.colors.horizon) },
      uSnowColor: { value: new THREE.Color('#263e4b') },
      uTreeGlow: { value: treeGlow ? 1 : 0 },
      uOpeningSweep: { value: -1 },
      uVista: { value: vista ? 1 : 0 },
      uShelter: { value: 0 },
      uDrifts: { value: relief === 2 ? 1 : 0 },
      ...evening?.uniforms,
      uBounce: { value: new THREE.Vector4() }, // amplitude, first line, CSS width/height
      uCrystalGuard: { value: new THREE.Vector3() },
      uFoot: { value: new THREE.Vector2() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vWorldNormal;
      varying vec4 vClip;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vClip = gl_Position;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWeight;
      uniform vec2 uWindDir;
      uniform float uWindGust;
      uniform float uStoryResponse;
      uniform float uCreekEnabled;
      uniform float uCreekReflection;
      uniform float uCreekAfterglow;
      uniform vec3 uHorizonColor;
      uniform vec3 uSnowColor;
      uniform float uTreeGlow;
      uniform float uOpeningSweep;
      uniform float uVista;
      uniform float uShelter;
      uniform float uDrifts;
      ${evening ? 'uniform vec4 uDusk; uniform float uFarView;\n      ' : ''}uniform vec4 uBounce;
      uniform vec3 uCrystalGuard;
      uniform vec2 uFoot;
      varying vec4 vClip;
      varying vec3 vWorld;
      varying vec3 vWorldNormal;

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
        // The tree is grounded by a cool shadow and a restrained lamp reflection.
        // Both are world-space fields, so they keep their scale during the opening push-in.
        float treeShadow = exp(-dot(p * vec2(0.43, 0.72), p * vec2(0.43, 0.72)));
        float lightRadius = length(p * vec2(0.64, 0.92));
        float lightPool = exp(-pow(lightRadius / 2.35, 2.25));
        float lightRim = exp(-pow((lightRadius - 1.78) / 0.34, 2.0));
        float lampNoise = 0.72 + 0.28 * sin(dot(p, uWindDir) * 1.7 + uTime * 0.76 + noise(p * 1.5) * 2.1);
        vec3 color = mix(uHorizonColor, uSnowColor, 1.0 - smoothstep(2.0, 16.0, distanceFromTree));
        color *= albedo * (1.0 - contact * 0.075 - treeShadow * 0.050 * uTreeGlow * uWeight);
        color += vec3(0.0035, 0.0048, 0.0058) * contactHalo * (1.0 + uStoryResponse * 0.32);
        color += vec3(0.0020, 0.0026, 0.0030) * contact * uStoryResponse * (0.35 + ridge * 0.25);
        color += vec3(0.0105, 0.0064, 0.0027) * lightPool * lampNoise * uTreeGlow * uWeight;
        color += vec3(0.0060, 0.0100, 0.0145) * lightRim * (0.62 + 0.38 * ridge) * uTreeGlow * uWeight;
        // Let the silver pass touch the snow once at the tree's root.
        float silverFoot = 1.0 - smoothstep(0.0, 0.22, abs(uOpeningSweep - 0.04));
        color += vec3(0.0022, 0.0040, 0.0060) * lightRim * silverFoot * uTreeGlow * uWeight;
        color *= 1.0 + uVista * (ridge * 0.11 - contact * 0.09);
        color += vec3(0.0040, 0.0055, 0.0070) * uVista * ridge * smoothstep(1.5, 7.0, distanceFromTree);

        if (uCreekEnabled > 0.5) {
        float creekZ = p.y;
        float creekX = -0.20 - 0.22 * creekZ - 0.055 * creekZ * creekZ;
        float creekWidth = 0.34 + 0.045 * sin(creekZ * 1.17) + 0.025 * sin(creekZ * 2.31 + 0.8);
        float creekSide = p.x - creekX;
        float creekDistance = abs(creekSide);
        float creekBody = (1.0 - smoothstep(creekWidth * 0.38, creekWidth, creekDistance))
          * smoothstep(0.12, 1.10, creekZ) * (1.0 - smoothstep(7.0, 9.0, creekZ));
        float brokenSnow = mix(0.16, 1.0, smoothstep(0.28, 0.70, noise(vec2(creekZ * 1.15, creekSide * 2.4) + 4.2)));
        float singleEdge = exp(-pow((creekSide + creekWidth) * 15.0, 2.0))
          * smoothstep(0.42, 0.70, noise(vec2(creekZ * 1.65, 2.7)));
        float creekScale = smoothstep(0.04, 0.14, uWeight) * uCreekEnabled;
        float creekMask = clamp(creekBody * brokenSnow + singleEdge * 0.55, 0.0, 1.0) * creekScale;
        vec3 iceColor = color * vec3(0.55, 0.72, 0.82) + vec3(0.0008, 0.0018, 0.0026);
        color = mix(color, iceColor, creekMask * 0.75);
        color += vec3(0.0080, 0.0100, 0.0120) * singleEdge * creekScale * 0.65;
        float crackField = noise(vec2(creekZ * 2.4, creekSide * 8.0));
        float crackAA = max(fwidth(crackField) * 1.5, 0.006);
        float crack = 1.0 - smoothstep(0.012, 0.012 + crackAA, abs(crackField - 0.5));
        float footprint = max(fwidth(p.x), fwidth(p.y));
        float detailFade = (1.0 - smoothstep(0.035, 0.09, footprint)) * smoothstep(0.08, 0.18, uWeight);
        color += vec3(0.0015, 0.0020, 0.0024) * crack * detailFade * creekBody * uCreekEnabled;
        if (uCreekReflection > 0.5) {
        vec3 viewDirection = normalize(cameraPosition - vWorld);
        float roughFresnel = pow(1.0 - max(dot(normalize(vWorldNormal), viewDirection), 0.0), 3.0);
        float reflection = roughFresnel * creekMask * (0.35 + 0.65 * noise(vec2(creekZ * 0.8, creekSide * 3.0)));
        float creekBreath = 0.78 + 0.22 * sin(creekZ * 1.45 - uTime * 0.32 + creekSide * 2.1);
        color += vec3(0.0040, 0.0060, 0.0070) * reflection;
        color += vec3(0.0095, 0.0225, 0.0265) * reflection * creekBreath * (0.45 + 0.55 * uVista);
        }
        float localAfterglow = exp(-pow((creekZ - 2.1) * 0.48, 2.0));
        color += vec3(0.0040, 0.0050, 0.0060) * creekMask * localAfterglow * uStoryResponse * uCreekAfterglow;
        }
        float looseSnow = pow(max(0.0, sin(dot(p, uWindDir) * 10.0 - uTime * 0.18)), 18.0)
          * noise(p * 1.7 + 8.0) * uWindGust * smoothstep(2.0, 8.0, distanceFromTree);
        color += vec3(0.008, 0.010, 0.012) * looseSnow;
        float shade = 0.0, lip = 0.0;
        if (uShelter > 0.0 && distanceFromTree < 7.0) {
          vec2 w = vec2(dot(p,uWindDir),dot(p,vec2(-uWindDir.y,uWindDir.x)));
          float radius = length((w-vec2(0.23,-0.07))*vec2(0.84,1.0))
            + 0.23*sin(2.9*w.y+w.x) + 0.11*sin(4.0*w.x);
          shade = (1.0-smoothstep(0.08,2.34,radius)) * uShelter * (0.82+0.30*fine);
          color *= 1.0 - 0.43*shade;
          if (uDrifts > 0.0) {
            float breaks = smoothstep(0.35,0.77,noise(w*1.28+7.7));
            lip = (1.0-smoothstep(0.05,0.49,abs(radius-2.14))) * breaks * uShelter;
            float crest = w.y+0.36*w.x-2.96+0.35*sin(w.x*1.3);
            float drift = (1.0-smoothstep(0.0,0.62,abs(crest))) * (1.0-smoothstep(0.8,4.9,abs(w.x+1.3)))
              * (1.0-smoothstep(5.0,6.9,distanceFromTree)) * uShelter;
            color += vec3(0.013,0.021,0.029)*(lip + 0.61*drift)*(0.76+0.44*fine);
          }
        }
        ${groundLight ? /* glsl */ `
        if (uBounce.x > 0. && distanceFromTree < 5.2) {
          vec2 screen = (.5 + .5*vClip.xy/ max(.0001,vClip.w)*vec2(1.,-1.))*uBounce.zw;
          float above = smoothstep(12.,24.,uBounce.y-screen.y);
          float clearCrystal = smoothstep(uCrystalGuard.z,uCrystalGuard.z+12.,length(screen-uCrystalGuard.xy));
          float sideClear = smoothstep(.16,.67,abs(screen.x-uFoot.x)/max(1.,uFoot.y));
          vec2 driftAxis = vec2(dot(p,uWindDir),dot(p,vec2(-uWindDir.y,uWindDir.x)));
          float driftBreak = noise(driftAxis*vec2(1.36,2.51)+7.7);
          float relief = (vWorld.y - ${CONFIG.ground.y.toFixed(3)})*.38 + dot(vWorldNormal.xz,vec2(.82,-.22));
          float hollow = length((p-vec2(.12,.03))*vec2(.77,1.08)) + .28*(driftBreak-.5) + relief;
          // Inner wind-scoured shelves just below the boughs stay in frame on tall phones.
          float terrace = 1.-smoothstep(.06,.88,abs(hollow-2.15));
          vec2 banks = vec2(abs(p.x)-1.63,p.y-.13+.28*sin(p.x*2.26)+.22*(driftBreak-.5));
          float pocket = 1.-smoothstep(.12,1.04,length(banks*vec2(.92,1.31)));
          float flakes = noise(p*vec2(3.1,6.)+ridgeWave*.58);
          float scattered = smoothstep(.16,.76,driftBreak*.8+flakes*.2);
          float glancing = .24 + .7*scattered + .42*ridge + .23*lip;
          float shelf = (.60*terrace*smoothstep(-.84,.38,p.y)+.92*pocket)*smoothstep(.56,1.42,abs(p.x));
          float iceX = -.20-.22*p.y-.055*p.y*p.y;
          float keepCreek = mix(1.,smoothstep(.40,.74,abs(p.x-iceX)),uCreekEnabled*smoothstep(.0,.7,p.y));
          float bounce = shelf*glancing*(.64+.40*fine+.27*flakes)*(1.-clamp(shade,0.,1.));
          color += vec3(.051,.115,.175)*bounce*above*sideClear*clearCrystal*keepCreek*uBounce.x;
        }` : ''}
        ${valley ? `
        float fogDistance = smoothstep(2.,14.,distanceFromTree);
        vec2 bias = p - vec2(.29,-.24);
        float umbra = exp(-dot(bias*vec2(.53,1.06),bias*vec2(.53,1.06)));
        float imprint = exp(-dot(p,p)*2.8);
        float banks = noise(p*vec2(.42,.76)+3.4);
        vec3 ambient = mix(vec3(.053,.080,.138),vec3(.122,.158,.229),fogDistance);
        float sparkle = .76+.24*banks+.064*fine+.18*ridge+.26*lip;
        float underBranches = exp(-dot((p-vec2(.07,1.06))*vec2(.68,1.64),(p-vec2(.07,1.06))*vec2(.68,1.64)));
        color = (color*.88 + ambient*sparkle)*(1.-clamp(.62*umbra+.19*imprint+.46*underBranches,0.,.91)*uShelter);
        ` : ''}${evening ? `
        vec3 shadowSnow=color*vec3(.215,.304,.46);
        float glancingMoon=smoothstep(.33,.89,banks+.27*ridge+.23*lip);
        shadowSnow+=vec3(.009,.021,.038)*glancingMoon*(1.-umbra)*(.7+.3*fine);
        float auroraDrift = 0.5 + 0.5 * sin(p.x * 0.38 + p.y * 0.24 - uTime * 0.16);
        float outerValley = smoothstep(1.3, 4.8, distanceFromTree) * (1.0 - smoothstep(9.5, 16.0, distanceFromTree));
        shadowSnow += vec3(0.0085, 0.0220, 0.0270) * outerValley * (0.38 + 0.62 * ridge + 0.45 * lip) * (0.55 + 0.45 * auroraDrift) * (1.0 - umbra * 0.8);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        vec2 glintCell = floor(p * 16.0);
        float cellSeed = hash21(glintCell);
        vec2 cellF = fract(p * 16.0) - (0.22 + 0.56 * vec2(cellSeed, hash21(glintCell + 17.3)));
        float glintAA = 1.0 - smoothstep(0.036, 0.105, max(fwidth(p.x), fwidth(p.y)));
        float anglePhase = 0.5 + 0.5 * sin(cellSeed * 43.0 + dot(viewDir.xz, vec2(11.3, 7.9)) + uTime * 0.22);
        float diamond = step(0.935, cellSeed) * (1.0 - smoothstep(0.018, 0.135, length(cellF))) * pow(anglePhase, 4.0) * glintAA;
        vec2 gScreen = (.5 + .5*vClip.xy/max(.0001, vClip.w)*vec2(1.,-1.))*uBounce.zw;
        float gCrystal = uBounce.z > 1.0 ? smoothstep(uCrystalGuard.z, uCrystalGuard.z + 14.0, length(gScreen - uCrystalGuard.xy)) : 1.0;
        shadowSnow += vec3(0.18, 0.27, 0.35) * diamond * (0.50 + 0.50 * ridge + 0.42 * lip) * (1.0 - umbra * 0.82) * gCrystal * smoothstep(1.1, 3.8, distanceFromTree);
        color=mix(color,shadowSnow,uDusk.y*uFarView);` : ''}
        float alpha = farFade * uWeight * (0.42 + 0.26*shade + 0.10*lip);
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
  let lastCamera = null;
  const sampleWorld = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const center = new THREE.Vector3().fromBufferAttribute(positions,(positions.count-1)/2);
  const foot = new THREE.Vector3();
  let room = 0, gap = null, intensity = 0;
  function setRoom(top) {
    const vec = material.uniforms.uBounce.value;
    gap = Number.isFinite(top) && top > 0 && top < vec.w && foot.z >= -1 && foot.z <= 1
      && Math.abs(foot.x) < 1 && Math.abs(foot.y) < 1 ? top - (.5-.5*foot.y)*vec.w : null;
    room = gap === null ? 0 : THREE.MathUtils.smoothstep(gap,12,32);
    vec.y = gap === null ? 0 : top;
    vec.x = room * intensity;
  }
  function setLight(value,layout,bounds) {
    const vec = material.uniforms.uBounce.value;
    intensity = 0;
    if (!enabled || !groundLight || !lastCamera || !layout || !bounds || !Number.isFinite(bounds.diameter)) {
      setRoom(null); return;
    }
    const {top,width,height} = layout;
    vec.set(0,0,width,height);
    foot.copy(center).project(lastCamera);
    const radius = .5*height*CONFIG.tree.radius*lastCamera.projectionMatrix.elements[5] / Math.max(.001,center.distanceTo(lastCamera.position));
    material.uniforms.uFoot.value.set((.5+.5*foot.x)*width,radius);
    material.uniforms.uCrystalGuard.value.set(bounds.centerX,bounds.centerY,Math.max(22,bounds.diameter*.9));
    intensity = value;
    setRoom(top);
  }
  function creekDiagnostics() {
    const samples = [];
    for (const z of [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5]) {
      const x = creekCenterX(z), width = creekWidth(z);
      const broad = Math.sin(x * 0.42 + z * 0.18) * 0.070 + Math.cos(z * 0.54 - x * 0.16) * 0.045;
      const ridge = Math.pow(0.5 + 0.5 * Math.sin(x * 0.82 + z * 1.95), 5) * 0.035;
      const y = CONFIG.ground.y - 0.055 + broad + ridge;
      const mask = creekMaskAt(x, z, weight, creekEnabled);
      let screen = null, viewDepth = null, viewResponse = 0, onScreen = false;
      if (lastCamera) {
        sampleWorld.set(x, y, z);
        projected.copy(sampleWorld).project(lastCamera);
        screen = [(projected.x * 0.5 + 0.5) * window.innerWidth, (-projected.y * 0.5 + 0.5) * window.innerHeight];
        onScreen = projected.z >= -1 && projected.z <= 1 && screen[0] >= 0 && screen[0] <= window.innerWidth && screen[1] >= 0 && screen[1] <= window.innerHeight;
        viewDepth = -sampleWorld.clone().applyMatrix4(lastCamera.matrixWorldInverse).z;
        const direction = lastCamera.position.clone().sub(sampleWorld).normalize();
        const fresnel = Math.pow(1 - Math.max(direction.y, 0), 3);
        viewResponse = fresnel * mask * (reflectionEnabled ? 1 : 0);
      }
      const afterglow = mask * Math.exp(-Math.pow((z - 2.1) * 0.48, 2)) * material.uniforms.uStoryResponse.value * (afterglowEnabled ? 1 : 0);
      samples.push({ world: [x, y, z], centerX: x, width, mask, screen, viewDepth, onScreen, viewResponse, afterglow, finite: [x, y, z, width, mask, viewResponse, afterglow].every(Number.isFinite) });
    }
    const visible = samples.filter((sample) => sample.onScreen);
    return {
      enabled: creekEnabled, reflectionEnabled, afterglowEnabled,
      curve: 'x=-0.20-0.22z-0.055z²；世界空间，非屏幕贴片',
      samples,
      visibleSampleCount: visible.length,
      estimatedMaskCoverage: visible.length ? visible.reduce((sum, sample) => sum + sample.mask, 0) / visible.length : 0,
      resourceDelta: { geometries: 0, textures: 0, renderTargets: 0, drawCalls: 0 },
      normalModel: '现有雪面世界法线；诊断为向上法线近似',
      reflectionModel: '低强度粗糙 Fresnel 色板响应，不是 SSR 或真实平面反射',
    };
  }

  return {
    get enabled() { return enabled; },
    setLight,
    setRoom,
    get bounce() { return material.uniforms.uBounce.value.x; },
    update(time, environmentWeight, storyResponse = 0, camera = null, shelter = 0, openingSweep = -1) {
      material.uniforms.uShelter.value = relief ? shelter : 0;
      weight = environmentWeight;
      lastCamera = camera || lastCamera;
      mesh.visible = enabled && environmentWeight > 0.02;
      material.uniforms.uTime.value = time;
      material.uniforms.uWeight.value = environmentWeight;
      material.uniforms.uStoryResponse.value = storyResponse;
      material.uniforms.uOpeningSweep.value = Number.isFinite(openingSweep) ? openingSweep : -1;
      if (wind) {
        material.uniforms.uWindDir.value.copy(wind.direction);
        material.uniforms.uWindGust.value = wind.near;
      }
    },
    getDiagnostics() {
      return {
        enabled,
        vista,
        treeGlow: Boolean(treeGlow),
        visible: mesh.visible,
        relief, shelter: material.uniforms.uShelter.value,
        groundLight: { enabled: groundLight && enabled, gap, room, amount: material.uniforms.uBounce.value.x, top: material.uniforms.uBounce.value.y },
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
        openingSweep: Number(material.uniforms.uOpeningSweep.value.toFixed(4)),
        creek: creekDiagnostics(),
      };
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      scene.remove(mesh);
    },
  };
}
