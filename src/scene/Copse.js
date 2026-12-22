import * as T from 'three';
import {createRandom} from '../utils/random.js';

const {clamp, smoothstep} = T.MathUtils;

export function createCopse(e) {
  const rand = createRandom(94312), pos = [], colors = [];
  function point(x, y, c) { pos.push(x, y, 0); colors.push(0.51 * c, 0.76 * c, 1.2 * c); }
  function stroke(x, y, X, Y, w, b, c) {
    const a = Math.atan2(Y - y, X - x), dx = -Math.sin(a), dy = Math.cos(a);
    point(x + dx * w, y + dy * w, c); point(x - dx * w, y - dy * w, c * 0.6); point(X + dx * b, Y + dy * b, c);
    point(X + dx * b, Y + dy * b, c); point(x - dx * w, y - dy * w, c * 0.6); point(X - dx * b, Y - dy * b, c * 0.7);
  }
  function spruce(x, y, H, s) {
    stroke(x, y, x - 0.012 * H, y + H, 0.019 * H, 0.001, 0.017);
    const tiers = rand.range(28, 41) | 0;
    for (let i = 0; i < tiers; i++) {
      const t = 0.095 + 0.89 * (i + rand() * 0.68) / tiers, X = x - 0.012 * H * t, Y = y + t * H;
      for (const sign of [-1, 1]) {
        const L = H * (1.095 - t) * rand.range(0.135, 0.24), droop = rand.range(0.32, 0.79);
        for (let j = 0; j < 11; j++) {
          const a = j / 11, u = X + sign * a * L, v = Y - L * (droop * a + 0.08 * Math.sin(4 * a)), w = L * (1.2 - a) * 0.16;
          stroke(u, v, u + sign * 0.12 * L, v - 0.045 * L, w, 0.76 * w, 0.012 * s);
          const n = rand.range(0.65, 1.35);
          stroke(u, v + 0.74 * w, u + sign * 0.17 * L, v + w * 0.24, 0.56 * w * n, 0.16 * w, s * rand.range(0.074, 0.171));
          stroke(u, v, u + sign * 0.10 * L, v - w * rand.range(0.8, 1.9), 0.42 * w, 0, 0.019 * s);
        }
      }
    }
  }
  for (const [x, y, h, l] of [
    [1.105, 0.105, 0.32, 0.69], [1.16, 0.14, 0.41, 0.52], [1.23, 0.13, 0.293, 0.55],
    [1.345, 0.147, 0.343, 0.47], [1.46, 0.13, 0.488, 0.84], [1.51, 0.12, 0.61, 0.66],
    [1.556, 0.08, 0.86, 1.13], [1.60, 0.11, 0.79, 1.0],
  ]) spruce(x, y, h, l);

  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const u = {
    p: {value: 0},
    v: {value: 0},
    wind: {value: 0},
    clock: {value: 0},
    drop: {value: 0},
    dodge: {value: 0},
    haze: {value: e.companion && e.params.get('air') !== 'off' ? 1 : 0},
  };
  const mat = new T.ShaderMaterial({
    uniforms: u, vertexColors: true, transparent: true, side: T.DoubleSide,
    forceSinglePass: true, depthTest: false, depthWrite: false,
    vertexShader: `uniform float p,v,wind,clock,drop,haze;varying vec3 tint;
    void main(){vec2 a=position.xy;a.x-=.58*p; a.y+=v*.113-drop*.68;
    float sway=(.0032*wind+.0014*sin(clock*1.05+a.x*11.+a.y*5.))*smoothstep(.14,.92,a.y);
    a.x+=sway;
    tint=color+vec3(.009,.016,.033)*(1.-smoothstep(.19,.84,a.y));
    tint=mix(tint,vec3(.032,.054,.096),.17*haze*(1.-smoothstep(.54,.95,a.x))*smoothstep(.16,.85,p));gl_Position=vec4(a*2.-1.,0.,1.);}`,
    fragmentShader: `varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.renderOrder = -886;
  mesh.frustumCulled = false;
  e.scene.add(mesh);

  // Foreground batch: grass stalks, trunk, and low spruce boughs.
  // Round-67 verified: subtle 6%–8% foreground lateral dodge protects eyes/nose/ears without zooming camera.
  pos.length = colors.length = 0;
  for (const [x, y] of [[1.48, 0.166], [1.571, 0.137], [1.621, 0.086], [1.36, 0.053], [1.42, 0.078]]) {
    for (let i = 0; i < 11; i++) {
      const u0 = x + rand.signed() * 0.021, v0 = y + rand.signed() * 0.008;
      const d = rand.signed() * 0.024, h0 = rand.range(0.012, 0.063);
      stroke(u0, v0, u0 + d * 0.26, v0 + h0 * 0.59, 0.0013, 0.00072, 0.025);
      stroke(u0 + d * 0.26, v0 + h0 * 0.59, u0 + d, v0 + h0, 0.00083, 0.00034, 0.038);
      if (i % 3 === 0) stroke(u0 + d, v0 + h0, u0 + d + 0.003, v0 + h0 + 0.004, 0.0013, 0.00041, 0.15);
    }
  }
  stroke(1.696, 0.123, 1.733, 1.09, 0.041, 0.022, 0.009);
  stroke(1.66, 0.16, 1.712, 1.03, 0.004, 0.003, 0.052);
  for (let i = 0; i < 33; i++) {
    const y = 0.128 + i * 0.027, x = 1.69 + 0.041 * y + rand.signed() * 0.019;
    stroke(x, y, x + 0.005, y + 0.052, 0.001, 0.0016, rand.range(0.014, 0.031));
  }
  // Low spruce boughs with recorded world-space tip anchors for exact bough snow projection
  const boughDefs = [[0.35, 0.078], [0.49, 0.113], [0.72, 0.134], [0.86, 0.196]];
  for (const [y, L] of boughDefs) {
    for (let i = 0; i < 75; i++) {
      const a = rand(), x = 1.707 - L * a, Y = y - 0.041 * Math.sin(2.25 * a);
      const len = rand.range(0.009, 0.043) * (1.15 - 0.66 * a);
      stroke(x, Y, x - len * 0.7, Y - len, 0.0043, 0.0003, 0.012);
      stroke(x, Y + 0.004, x - 0.014, Y + 0.005 - 0.003 * rand(), 0.0048, 0.001, rand.range(0.043, 0.125));
    }
  }

  const front = new T.BufferGeometry();
  front.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  front.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const m = new T.ShaderMaterial({
    uniforms: u, vertexColors: true, transparent: true, side: T.DoubleSide,
    forceSinglePass: true, depthTest: false, depthWrite: false,
    vertexShader: `uniform float p,wind,clock,drop,dodge;varying vec3 c;
    void main(){vec2 pos=position.xy;
    float reach=max(0.,1.707-pos.x);
    float tipBend=reach*reach*16.*(.0038*wind+.0022*sin(clock*1.45+pos.y*9.5));
    pos.x-=.71*p-dodge;pos.y-=drop+tipBend*.55;pos.x+=wind*.001*pos.y+tipBend;
    gl_Position=vec4(pos*2.-1.,0.,1.);
    float snowTip=smoothstep(.045,.125,color.b)*smoothstep(.03,.16,reach);
    float moonBreath=.86+.14*sin(clock*.72+pos.y*7.4);
    c=color+vec3(.028,.062,.078)*snowTip*moonBreath;}`,
    fragmentShader: `varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}`,
  });
  const foreground = new T.Mesh(front, m);
  foreground.renderOrder = -878;
  foreground.frustumCulled = false;
  e.scene.add(foreground);

  let smoothDodge = 0;
  const dodgeAllowed = e.companion && e.params.get('boughDodge') !== 'off';
  // Primary reachable low bough anchor in geometry bind space (mid-bough y=0.72, a=0.72)
  const anchorBindX = 1.707 - 0.134 * 0.72;
  const anchorBindY = 0.72 - 0.041 * Math.sin(2.25 * 0.72);
  const anchor = {x: 0.9, y: 0.68};

  function update(p, view = 0, sight = null) {
    const vert = 1 - smoothstep(e.width / e.height, 0.59, 1.2);
    const drop = view * (0.064 + 0.039 * vert);
    const wind = e.reducedMotion ? 0 : e.wind.state.air;
    const clock = e.reducedMotion ? 0 : e.time;

    // Multi-point face/eye/nose/ear occlusion test against low foreground boughs (never face-center only).
    // Applies gentle 6%–7.5% lateral foreground shift only when landmarks approach the bough reach.
    let targetDodge = 0;
    if (dodgeAllowed && p > 0.5 && sight && e.width > 0 && e.height > 0) {
      const pts = [sight.eyeL, sight.eyeR, sight.nose, sight.earR, sight.face];
      const padX = Math.max(18, sight.unit * 0.09) / e.width;
      for (const pt of pts) {
        if (!pt) continue;
        const nx = pt[0] / e.width;
        const ny = 1 - pt[1] / e.height;
        for (const [by, L] of boughDefs) {
          const boughY = by - drop;
          const boughLeft = 1.707 - L - 0.71 * p;
          if (Math.abs(ny - boughY) < 0.115 && nx + padX > boughLeft) {
            const overlap = clamp((nx + padX - boughLeft) / 0.12, 0, 1);
            targetDodge = Math.max(targetDodge, 0.060 + 0.015 * overlap);
          }
        }
      }
      // On tall narrow phones, apply gentle baseline 6% clear margin for the outer bough near the puppy's right ear
      if (vert > 0.55) targetDodge = Math.max(targetDodge, 0.062 * smoothstep(vert, 0.55, 0.95));
    }
    smoothDodge += (targetDodge - smoothDodge) * (e.reducedMotion ? 1 : 0.16);
    u.dodge.value = smoothDodge;
    u.drop.value = drop;
    u.p.value = p;
    u.wind.value = wind;
    u.clock.value = clock;
    u.v.value = vert;

    // Project real world bough anchor using the exact same cantilever wind transform as foreground shader
    const reach = Math.max(0, 1.707 - anchorBindX);
    const tipBend = reach * reach * 16 * (0.0038 * wind + 0.0022 * Math.sin(clock * 1.45 + anchorBindY * 9.5));
    anchor.x = anchorBindX - 0.71 * p + smoothDodge + wind * 0.001 * anchorBindY + tipBend;
    anchor.y = anchorBindY - drop - tipBend * 0.55;
  }

  return {
    update,
    boughAnchor: () => anchor,
    snapshot: () => ({dodge: smoothDodge, anchor: [anchor.x, anchor.y]}),
    dispose() {
      foreground.removeFromParent();
      front.dispose();
      m.dispose();
      mesh.removeFromParent();
      g.dispose();
      mat.dispose();
    },
  };
}
