import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { smoothstep, smootherstep } from '../utils/random.js';

function constellationPoints() {
  const points = [];
  const lines = [];
  const addLetter = (letter, points2d, segments) => {
    const offset = points.length;
    for (const [x, y] of points2d) points.push({ letter, x, y });
    for (const [a, b] of segments) lines.push([offset + a, offset + b]);
  };
  addLetter('X', [[0, 0], [1, 0], [.5, .5], [0, 1], [1, 1]], [[0, 2], [1, 2], [2, 3], [2, 4]]);
  addLetter('S', [[.92, .08], [.48, 0], [.08, .18], [.16, .43], [.76, .52], [.94, .75], [.50, 1], [.06, .86]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7]]);
  addLetter('Y', [[0, 0], [1, 0], [.5, .48], [.5, .76], [.5, 1]], [[0, 2], [1, 2], [2, 3], [3, 4]]);
  return { points, lines };
}

function createScreenPoints(scene) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(17 * 3), 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(Array.from({ length: 17 }, (_, index) => 2.2 + (index % 4) * .25), 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uWeight: { value: 0 }, uPixelRatio: { value: 1 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      uniform float uWeight;
      void main() {
        gl_Position = vec4(position.xy, 0.82, 1.0);
        gl_PointSize = aSize * uPixelRatio * (1.0 + 0.52 * uWeight);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uWeight;
      uniform float uTime;
      void main() {
        vec2 q = abs((gl_PointCoord - .5) * 2.0);
        float d = length(q);
        float core = 1.0 - smoothstep(.20, 1.0, d);
        float cross = (1.0 - smoothstep(.025, .24, min(q.x, q.y)))
          * (1.0 - smoothstep(.52, 1.0, max(q.x, q.y)));
        float shimmer = .88 + .12 * sin(uTime * 2.2 + gl_PointCoord.x * 5.0);
        float alpha = (core * .52 + cross * .18 * shimmer) * uWeight * .55;
        if (alpha < .002) discard;
        gl_FragColor = vec4(vec3(.76, .86, .91), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -1;
  scene.add(points);
  return { points, geometry, material };
}

function createScreenLines(scene, segments) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(segments * 2 * 3), 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uWeight: { value: 0 }, uTime: { value: 0 }, uScanBounds: { value: new THREE.Vector2(-1, 1) } },
    vertexShader: /* glsl */ `
      varying vec2 vPosition;
      void main() {
        vPosition = position.xy;
        gl_Position = vec4(position.xy, 0.82, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uWeight;
      uniform float uTime;
      uniform vec2 uScanBounds;
      varying vec2 vPosition;
      void main() {
        float axis = clamp((vPosition.x - uScanBounds.x) / max(.001, uScanBounds.y - uScanBounds.x), 0., 1.);
        float phase = fract(uTime * .48);
        float scan = 1.0 - smoothstep(.0, .17, abs(phase - axis));
        vec3 base = vec3(.62, .74, .80);
        vec3 color = mix(base, vec3(.92, .98, 1.0), scan * .72);
        float alpha = uWeight * (.12 + scan * .12);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.renderOrder = -2;
  scene.add(lines);
  return { lines, geometry, material };
}

export function createSkyStory(scene, { enabled = true } = {}) {
  const source = constellationPoints();
  const pointLayer = enabled ? createScreenPoints(scene) : null;
  const lineLayer = enabled ? createScreenLines(scene, source.lines.length) : null;
  const screenPoints = [];
  const actorWorld = new THREE.Vector3();
  const sourceWorld = new THREE.Vector3();
  const targetWorld = new THREE.Vector3();
  const targetView = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const state = {
    enabled,
    storyProgress: 1,
    pathProgress: 1,
    actorId: 'sky-star-0',
    topStarInstanceCount: 1,
    sourceScreen: [0, 0],
    currentScreen: [0, 0],
    targetScreen: [0, 0],
    lineWeight: 0,
    pointWeight: 0,
    aftermathWeight: 0,
    fullyOffscreen: false,
    finite: true,
    scale: 1,
    drawCalls: 0,
    geometryCount: enabled ? 2 : 0,
    textureCount: 0,
    renderTargetCount: 0,
    actorWorld,
  };
  let width = 1440;
  let height = 900;
  let sourceNdc = [0, 0];

  function resize(nextWidth, nextHeight, pixelRatio = 1) {
    width = nextWidth;
    height = nextHeight;
    if (!enabled) return;
    const mobile = width < 600;
    const landscape = width < 1000 && width / height > 1.45;
    const layout = mobile
      ? { left: 20, top: 150, letterWidth: 40, gap: 10, glyphHeight: 86 }
      : landscape
        ? { left: 24, top: 50, letterWidth: 40, gap: 15, glyphHeight: 64 }
        : { left: 70, top: 80, letterWidth: 80, gap: 30, glyphHeight: 110 };
    screenPoints.length = 0;
    const letterOffsets = { X: 0, S: 1, Y: 2 };
    for (const point of source.points) {
      const x = layout.left + letterOffsets[point.letter] * (layout.letterWidth + layout.gap) + point.x * layout.letterWidth;
      const y = layout.top + point.y * layout.glyphHeight;
      screenPoints.push([x, y]);
    }
    const [sx, sy] = screenPoints[0];
    sourceNdc = [sx / width * 2 - 1, 1 - sy / height * 2];
    state.sourceScreen = [sx, sy];
    const positions = pointLayer.geometry.getAttribute('position');
    let pointIndex = 0;
    for (let index = 1; index < screenPoints.length; index += 1) {
      const [x, y] = screenPoints[index];
      positions.setXYZ(pointIndex, x / width * 2 - 1, 1 - y / height * 2, 0);
      pointIndex += 1;
    }
    positions.needsUpdate = true;
    let scanMin = 1;
    let scanMax = -1;
    for (const [x] of screenPoints) {
      const ndcX = x / width * 2 - 1;
      scanMin = Math.min(scanMin, ndcX);
      scanMax = Math.max(scanMax, ndcX);
    }
    lineLayer.material.uniforms.uScanBounds.value.set(scanMin, scanMax);
    const linePositions = lineLayer.geometry.getAttribute('position');
    source.lines.forEach(([a, b], index) => {
      for (const [side, pointIndex2] of [[0, a], [1, b]]) {
        const [x, y] = screenPoints[pointIndex2];
        linePositions.setXYZ(index * 2 + side, x / width * 2 - 1, 1 - y / height * 2, 0);
      }
    });
    linePositions.needsUpdate = true;
    pointLayer.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  function projectToScreen(world, camera, out) {
    projected.copy(world).project(camera);
    out[0] = (projected.x * .5 + .5) * width;
    out[1] = (-projected.y * .5 + .5) * height;
    return projected.z <= 1 && out[0] >= 0 && out[0] <= width && out[1] >= 0 && out[1] <= height;
  }

  function update(progress, camera, time = 0) {
    state.storyProgress = progress;
    const lineAppear = smoothstep(progress / .08);
    const lineLeave = 1 - smoothstep((progress - .18) / .18);
    const pointLeave = 1 - smoothstep((progress - .24) / .26);
    state.lineWeight = enabled ? lineAppear * lineLeave : 0;
    state.pointWeight = enabled ? .65 * pointLeave : 0;
    state.aftermathWeight = enabled ? smoothstep((progress - .78) / .07) * (1 - smoothstep((progress - .85) / .13)) : 0;
    const fall = enabled ? smootherstep((progress - .10) / .76) : 1;
    state.pathProgress = fall;
    state.scale = THREE.MathUtils.lerp(.38, 1, fall);

    targetWorld.set(0, CONFIG.tree.baseY + CONFIG.tree.height + CONFIG.tree.star.offsetY + Math.sin(time * 0.55) * CONFIG.tree.star.floatAmount, 0);
    targetView.copy(targetWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = Math.max(.1, -targetView.z);
    const halfFov = Math.tan(THREE.MathUtils.degToRad(CONFIG.camera.fov * .5));
    const targetNdcX = targetView.x / (halfFov * camera.aspect * depth);
    const targetNdcY = targetView.y / (halfFov * depth);
    const arc = Math.sin(fall * Math.PI) * (1 - fall) * .10;
    const ndcX = THREE.MathUtils.lerp(sourceNdc[0], targetNdcX, fall) + arc * .18;
    const ndcY = THREE.MathUtils.lerp(sourceNdc[1], targetNdcY, fall) - arc;
    actorWorld.set(
      ndcX * halfFov * camera.aspect * depth,
      ndcY * halfFov * depth,
      -depth,
    ).applyMatrix4(camera.matrixWorld);
    sourceWorld.set(
      sourceNdc[0] * halfFov * camera.aspect * depth,
      sourceNdc[1] * halfFov * depth,
      -depth,
    ).applyMatrix4(camera.matrixWorld);

    projectToScreen(sourceWorld, camera, state.sourceScreen);
    projectToScreen(actorWorld, camera, state.currentScreen);
    projectToScreen(targetWorld, camera, state.targetScreen);
    state.fullyOffscreen = state.currentScreen[0] < 0 || state.currentScreen[0] > width
      || state.currentScreen[1] < 0 || state.currentScreen[1] > height;
    state.finite = [...state.sourceScreen, ...state.currentScreen, ...state.targetScreen, progress, fall, state.scale, state.aftermathWeight].every(Number.isFinite);
    if (enabled) {
      pointLayer.material.uniforms.uWeight.value = state.pointWeight;
      pointLayer.material.uniforms.uTime.value = time;
      lineLayer.material.uniforms.uWeight.value = state.lineWeight;
      lineLayer.material.uniforms.uTime.value = time;
      pointLayer.points.visible = state.pointWeight > .002;
      lineLayer.lines.visible = state.lineWeight > .002;
      state.drawCalls = Number(pointLayer.points.visible) + Number(lineLayer.lines.visible);
    }
  }

  return {
    state,
    resize,
    update,
    getDiagnostics() {
      return {
        ...state,
        actorWorld: undefined,
        sourceScreen: state.sourceScreen.map((value) => Number(value.toFixed(4))),
        currentScreen: state.currentScreen.map((value) => Number(value.toFixed(4))),
        targetScreen: state.targetScreen.map((value) => Number(value.toFixed(4))),
        storyProgress: Number(state.storyProgress.toFixed(4)),
        pathProgress: Number(state.pathProgress.toFixed(4)),
        lineWeight: Number(state.lineWeight.toFixed(4)),
        pointWeight: Number(state.pointWeight.toFixed(4)),
        aftermathWeight: Number(state.aftermathWeight.toFixed(4)),
        scale: Number(state.scale.toFixed(4)),
      };
    },
    dispose() {
      if (pointLayer) {
        pointLayer.geometry.dispose();
        pointLayer.material.dispose();
        scene.remove(pointLayer.points);
      }
      if (lineLayer) {
        lineLayer.geometry.dispose();
        lineLayer.material.dispose();
        scene.remove(lineLayer.lines);
      }
    },
  };
}
