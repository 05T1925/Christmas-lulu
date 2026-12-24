import * as T from 'three';
import {arcs, catalogue} from '../data/TaurusStars.js';
import {createRandom} from '../utils/random.js';
import {CONFIG} from '../config.js';

// A single, softer return of light follows the same arrival times as the first trace.
const echo = `uniform float uAge;
  float echoAt(float arrival){
    float delay=uAge-2.64-arrival;
    float width=mix(.14,.32,smoothstep(-.03,.09,delay));
    return exp(-delay*delay/(width*width));
  }`;

// Both stars and ribbons share one tangent plane and one projection. The CPU
// projects the same model-space eye so the input radius stays in CSS pixels.
const common = echo + `uniform float uTime,uPx,uOpacity,uStrength,uScale,uMatch;
  uniform vec2 uViewport;uniform mat3 uChart;
  vec4 projectStar(vec3 p){vec3 q=uChart*vec3(p.xy,1.);return projectionMatrix*modelViewMatrix*vec4(q.xy,-1.,1.);}`;

const pointsVS = common + `
 attribute vec4 aStar;attribute vec3 aTint;
 varying vec3 tint;varying vec3 lens;varying vec2 vStarMeta;
 void main(){
   bool field=position.z<0.;
   vec4 at=field ? projectionMatrix*modelViewMatrix*vec4(position,1.) : projectStar(position);
   gl_Position=at;
   float dt=uAge-aStar.z;
   float pulse=0.,lit=0.;
   if(aStar.z>=0.){
     float peak=aStar.z==0. ? uAge-.18 : dt;
     pulse=exp(-peak*peak*22.)+.32*echoAt(max(.25,aStar.z))*uStrength;
     lit=smoothstep(-.11,.10,dt)*uStrength;
   }
   float twinkle=1.+(.03+.055*float(field))*sin(uTime*(.43+.45*aStar.w)+aStar.w*143.);
   float isAldebaran=float(aStar.z==0.);
   float isPleiades=float(aStar.z==-11.);
   float diameter=aStar.x*(1.+.26*pulse+.11*lit+isAldebaran*.22)*uScale;
   float size=max(2.,diameter*uPx);
   gl_PointSize=size;
   float horizon=smoothstep(-.94,-.64,at.y/max(.01,at.w));
   tint=aTint*aStar.y*twinkle*(1.+1.07*pulse+.51*lit)*uOpacity*horizon;
   if(aStar.z==0.)tint*=uMatch;
   if(aStar.z< -15.)tint*=.20+.79*exp(-pow(abs(uAge-aStar.w*.42-.21)*5.,2.));
   lens=vec3(size,float(field),min(1.,diameter*uPx/2.));
   float spike=isAldebaran*.28+lit*smoothstep(1.1,2.15,aStar.y)*.09;
   vStarMeta=vec2(spike,isPleiades);
 }`;

const pointsFS = `uniform float uTime;varying vec3 tint;varying vec3 lens;varying vec2 vStarMeta;
 void main(){
   vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float d=r*r;
   float field=exp(-4.4*d)*lens.z;
   float core=exp(-d*151.)+ .119*exp(-d*23.)+.018*exp(-d*4.);
   float value=mix(core,field,lens.y)*(1.-smoothstep(.76,1.,r));
   vec3 outCol=tint*value;
   if(vStarMeta.x>0.){
     // Keep the diffraction core at least one sample wide on small screens.
     vec2 q=abs(p)*2.;
     float width=max(.034,1./lens.x);
     float rays=exp(-min(q.x,q.y)/width-r*3.25)*smoothstep(.04,.15,r)*(1.-smoothstep(.58,.96,r));
     vec3 silver=mix(tint,vec3(dot(tint,vec3(.32,.56,.12))),.34);
     outCol+=silver*rays*vStarMeta.x*(.9+.1*sin(uTime*1.25));
   }else if(vStarMeta.y>.5){
     // Parallel, blue reflection wisps around the Pleiades.
     float crossDust=dot(p,vec2(-.84,1.82));
     float neb=exp(-d*2.9-crossDust*crossDust*6.)*(1.-smoothstep(.58,1.,r));
     outCol+=vec3(.12,.26,.54)*neb*length(tint)*.16;
   }
   gl_FragColor=vec4(outCol,1.);
 }`;

const pathVS = common + `
 uniform vec2 uMeteorStart,uMeteorEnd;uniform float uMeteorProg,uMeteorAlpha;
 attribute vec3 aEnd;attribute vec4 aStrip;varying vec4 vTrail;varying float vMeteor;varying float vArrival;
 void main(){
   vArrival=0.;
   if(aStrip.z < -50.){
     vMeteor=1.;
     if(uMeteorAlpha<=.001){gl_Position=vec4(2.,2.,2.,1.);vTrail=vec4(0.);return;}
     float head=uMeteorProg;float tail=max(0.,head-.34);
     vec2 a=mix(uMeteorStart,uMeteorEnd,tail),b=mix(uMeteorStart,uMeteorEnd,head);
     vec2 p=mix(a,b,aStrip.x);
     vec2 dir=(b-a)*uViewport;float len=max(1.,length(dir));
     vec2 n=vec2(-dir.y,dir.x)/len;
     vec2 ndc=p*2.-1.+n*aStrip.y*(3.0/uViewport);
     gl_Position=vec4(ndc,0.,1.);
     vTrail=vec4(aStrip.y,aStrip.x,uMeteorAlpha,1.);
     return;
   }
   vMeteor=0.;
   vec4 a=projectStar(position),b=projectStar(aEnd);
   vec2 v=(b.xy/max(.01,b.w)-a.xy/max(.01,a.w))*.5*uViewport;
   float len=max(.01,length(v));vec2 n=vec2(-v.y,v.x)/len;
   gl_Position=mix(a,b,aStrip.x);
   gl_Position.xy+=n*aStrip.y*gl_Position.w*6./uViewport;
   float part=clamp((uAge-aStrip.z)/(aStrip.w-aStrip.z),0.,1.);
   vTrail=vec4(aStrip.y*3.,(aStrip.x-part)*len,part,step(0.,uAge-aStrip.z));
   vArrival=mix(aStrip.z,aStrip.w,aStrip.x);
 }`;

const pathFS = echo + `uniform float uStrength,uOpacity;
 varying vec4 vTrail;varying float vMeteor;varying float vArrival;
 void main(){
   if(vMeteor>.5){
     float y=vTrail.x,x=vTrail.y,op=vTrail.z;
     if(op<=.001)discard;
     float core=exp(-y*y*6.5);
     float along=pow(clamp(x,0.,1.),2.4)*(1.-smoothstep(.96,1.,x));
     float tip=exp(-pow((x-.94)*14.,2.)-y*y*3.5);
     vec3 col=mix(vec3(.56,.78,.96),vec3(.96,.98,1.),tip);
     gl_FragColor=vec4(col*(along*.72+tip*1.15)*core*op,1.);
     return;
   }
   float y=vTrail.x,d=vTrail.y;
   float w=max(.48,.58*fwidth(y));
   float fine=(.55/w)*exp(-y*y/(w*w))*.162+.012*exp(-.55*y*y);
   float tip=exp(-d*d*.076-y*y*.63)*(1.-smoothstep(.88,1.,vTrail.z));
   float tail=exp(-abs(d)*.062-y*y*1.95)*(1.-smoothstep(.89,1.,vTrail.z));
   float echo=echoAt(vArrival);
   float intensity=(fine*(1.+.62*echo)+.64*tip+.23*tail)*(1.-smoothstep(.0,2.,d))*vTrail.w;
   vec3 lineCol=mix(vec3(.54,.72,.92),vec3(.80,.94,1.),echo);
   gl_FragColor=vec4(lineCol*intensity*uOpacity*uStrength,1.);
 }`;

const attr = (g, name, a, n) => g.setAttribute(name, new T.Float32BufferAttribute(a, n));
const byId = Object.fromEntries(catalogue.map(s => [s.id, s]));
const GUARD_IDS = ['alpha', 'beta', 'zeta', 'gamma', 'delta1', 'epsilon', 'alcyone'];

export function createTaurus(e) {
  const group = new T.Object3D();
  const map = new T.Matrix3();
  const rand = createRandom(CONFIG.seed ^ 0x27007);
  const u = {
    uMatch: {value: 1},
    uTime: {value: 0},
    uPx: {value: e.pixelRatio},
    uOpacity: {value: 0},
    uAge: {value: -10},
    uScale: {value: 1},
    uStrength: {value: 0},
    uViewport: {value: new T.Vector2()},
    uChart: {value: map},
    uMeteorStart: {value: new T.Vector2(0.56, 0.87)},
    uMeteorEnd: {value: new T.Vector2(0.26, 0.71)},
    uMeteorProg: {value: 0},
    uMeteorAlpha: {value: 0},
  };
  const material = (vs, fs) => new T.ShaderMaterial({
    vertexShader: vs,
    fragmentShader: fs,
    uniforms: u,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });

  const g = new T.BufferGeometry(), p = [], a = [], tint = [];
  for (const s of catalogue) {
    const warm = s.role === 'wake', cluster = s.group === 'm45', major = s.arrival >= 0;
    const size = warm ? 41 : Math.max(7, 29 - 3.4 * s.mag) * (cluster ? 0.90 : 1);
    const energy = warm ? 2.45 : (major ? 1.34 : cluster ? 1.12 : 0.55) * Math.pow(1.41, 3.5 - s.mag);
    p.push(s.x, s.y, 0);
    // Negative arrival slots distinguish passive stars, M45 and the wake dust.
    a.push(size, energy, cluster ? -11 : s.arrival, rand());
    if (warm) tint.push(1, 0.285, 0.078);
    else if (cluster) tint.push(0.40, 0.67, 1.25);
    else if (s.kelvin < 5800) tint.push(1.06, 0.85, 0.63);
    else if (s.kelvin < 8000) tint.push(0.87, 0.93, 1.04);
    else tint.push(0.57, 0.78, 1.11);
  }
  for (const [id, n, sigma] of [['alcyone', 63, 0.015], ['alpha', 29, 0.021], ['gamma', 33, 0.038], ['epsilon', 24, 0.033]]) {
    const seed = byId[id];
    for (let i = 0; i < n; i++) {
      const t = rand() * Math.PI * 2;
      const r = sigma * Math.sqrt(-Math.log(0.001 + 0.997 * rand()));
      p.push(seed.x + Math.cos(t) * r, seed.y + Math.sin(t) * r * 0.77, 0);
      a.push(4.2 + rand() * 6, 0.035 + 0.29 * rand() ** 2, id === 'alpha' ? -20 : -10, rand());
      tint.push(...(id === 'alcyone' ? [0.37, 0.61, 1.12] : [0.84, 0.87, 0.96]));
    }
  }
  for (let i = 0; i < 23500; i++) {
    const x = rand.signed() * 1.28, y = rand.signed() * 0.79;
    const band = Math.exp(-36 * (y - 0.24 * x - 0.12) ** 2);
    const cloud = 0.52 + 0.24 * Math.sin(21 * x + 6 * y) + 0.24 * Math.sin(29 * y - 4 * x);
    if (rand() > 0.23 + 0.21 * cloud + 0.49 * band) continue;
    const power = rand() ** 5, blue = rand();
    p.push(x, y, -1);
    a.push(1.08 + power * 1.85, 0.026 + power * (0.28 + 0.29 * cloud), -10, rand());
    tint.push(0.66 + 0.28 * blue, 0.81 + 0.10 * blue, 1.08);
  }
  attr(g, 'position', p, 3);
  attr(g, 'aStar', a, 4);
  attr(g, 'aTint', tint, 3);
  const stars = new T.Points(g, material(pointsVS, pointsFS));
  stars.frustumCulled = false;
  stars.renderOrder = -920;
  group.add(stars);

  let paths;
  if (e.params.get('trails') !== 'off') {
    const lines = new T.BufferGeometry(), start = [], end = [], strip = [];
    for (const [id, to, t0, t1] of arcs) {
      const s = byId[id], d = byId[to];
      for (const [x, y] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) {
        start.push(s.x, s.y, 0);
        end.push(d.x, d.y, 0);
        strip.push(x, y, t0, t1);
      }
    }
    // 6-vertex high-altitude winter meteor batched directly inside paths (zero extra geometry or draw call!)
    for (const [x, y] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) {
      start.push(0, 0, 0);
      end.push(0, 0, 0);
      strip.push(x, y, -100, 0);
    }
    attr(lines, 'position', start, 3);
    attr(lines, 'aEnd', end, 3);
    attr(lines, 'aStrip', strip, 4);
    paths = new T.Mesh(lines, material(pathVS, pathFS));
    paths.frustumCulled = false;
    paths.renderOrder = -921;
    group.add(paths);
  }

  const meteorInfo = {active: false, x: 0, y: 0, weight: 0};
  e.scene.add(group);
  let w = 0, h = 0;
  const eye = new T.Vector3(), m45 = new T.Vector3(), projected = new T.Vector3(), probe = new T.Vector3();
  const bounds = {minX: 0, maxX: 0, minY: 0, maxY: 0};

  function project(s, out) {
    projected.set(s.x, s.y, 1).applyMatrix3(map);
    projected.z = -1;
    projected.applyMatrix4(group.matrixWorld).project(e.camera);
    out.set((1 + projected.x) * w * 0.5, (1 - projected.y) * h * 0.5, projected.z);
    return out;
  }

  // Fit the rigid similarity chart (preserving all J2000 relative bearings & distances)
  // while keeping horn tips (zeta, beta) and major stars comfortably clear of #star-back,
  // #night-photo, #pause-toggle and #lake-visit across all 5 viewports.
  function fit(lake, view) {
    w = e.width;
    h = e.height;
    const aspect = w / h;
    const portrait = 1 - T.MathUtils.smootherstep(aspect, 0.65, 1.27);
    const angle = -0.125 - 0.833 * portrait;
    const c = Math.cos(angle), s = Math.sin(angle);
    const f = 2 / e.camera.projectionMatrix.elements[5];
    const k = Math.min(
      (0.71 + 0.055 * portrait) * aspect / (0.474 - 0.157 * portrait),
      (0.54 + 0.046 * portrait) / (0.273 + 0.092 * portrait)
    ) * f;
    const short = 1 - T.MathUtils.smoothstep(h, 310, 570);
    const compact = 1 - T.MathUtils.smoothstep(h, 580, 850);

    // Slightly tighter scale & lower safeY on portrait/compact phones so Taurus horns sit
    // well below #star-back while staying comfortably above the puppy silhouette.
    let scale = k
      * (1 - lake * (0.275 - 0.08 * portrait))
      * (1 - view * (0.065 + 0.14 * portrait + 0.19 * short + 0.06 * portrait * compact));
    const shift = (0.093 - 0.105 * portrait - 0.058 * short) * aspect * view;
    const safeY = 0.022 + portrait * (0.068 + 0.055 * compact) + short * 0.032;

    let tx = (0.008 - 0.015 * portrait - shift) * f;
    let ty = (0.068 - 0.042 * portrait + 0.052 * lake - view * safeY) * f;

    // Safe sky box in CSS pixels for the constellation guard stars
    const topSafe = Math.max(portrait > 0.5 ? 86 : 66, h * (portrait > 0.5 ? 0.145 : 0.13));
    const botSafe = h * (view > 0.2 ? (portrait > 0.5 ? 0.58 : 0.62) : 0.66);
    const leftSafe = Math.max(22, w * 0.06);
    const rightSafe = w - Math.max(22, w * 0.06);

    // 2-pass exact camera-projected rigid guard (preserves angles & ratios 100%)
    for (let pass = 0; pass < 2; pass++) {
      map.set(c * scale, -s * scale, tx, s * scale, c * scale, ty, 0, 0, 1);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const id of GUARD_IDS) {
        project(byId[id], probe);
        if (probe.x < minX) minX = probe.x;
        if (probe.x > maxX) maxX = probe.x;
        if (probe.y < minY) minY = probe.y;
        if (probe.y > maxY) maxY = probe.y;
      }
      bounds.minX = minX; bounds.maxX = maxX; bounds.minY = minY; bounds.maxY = maxY;

      const curH = Math.max(1, maxY - minY);
      const curW = Math.max(1, maxX - minX);
      const availH = Math.max(60, botSafe - topSafe);
      const availW = Math.max(80, rightSafe - leftSafe);
      const shrink = Math.min(1, availH / curH, availW / curW);
      if (shrink < 0.995) {
        scale *= shrink;
      }
      // Shift vertically downward if top horn approaches #star-back / #night-photo safe top
      if (minY < topSafe) {
        const dyPx = topSafe - minY;
        ty -= (dyPx / h) * f;
      } else if (maxY > botSafe) {
        const dyPx = maxY - botSafe;
        ty += (dyPx / h) * f;
      }
      if (minX < leftSafe) {
        tx += ((leftSafe - minX) / w) * f * aspect;
      } else if (maxX > rightSafe) {
        tx -= ((maxX - rightSafe) / w) * f * aspect;
      }
    }
    map.set(c * scale, -s * scale, tx, s * scale, c * scale, ty, 0, 0, 1);
    u.uViewport.value.set(w, h);
    u.uPx.value = e.pixelRatio;
    u.uScale.value = T.MathUtils.clamp(Math.min(w, h) / 590, 0.79, 1.17);
  }

  function update(q, opacity, age, strength, match, lake = 0, view = 0) {
    u.uMatch.value = match;
    group.position.copy(e.camera.position);
    group.quaternion.copy(q);
    group.updateMatrixWorld(true);
    fit(lake, view);
    group.visible = opacity > 0.0001;
    u.uTime.value = e.time;
    u.uOpacity.value = opacity;
    u.uAge.value = age;
    u.uStrength.value = strength;
    // Sparse, quiet winter meteor every 27.5s in upper safe sky (batched inside paths, 0 extra geometries)
    meteorInfo.active = false;
    meteorInfo.weight = 0;
    u.uMeteorAlpha.value = 0;
    if (!e.reducedMotion && !e.freezeTime && opacity > 0.72 && e.params.get('meteor') !== 'off') {
      const mPeriod = 27.5;
      const mCycle = Math.floor(e.time / mPeriod);
      const mPhase = (e.time % mPeriod) - 11.4;
      if (mPhase >= 0 && mPhase < 0.86) {
        const k = T.MathUtils.smootherstep(mPhase / 0.86, 0, 1);
        const alt = mCycle % 2 === 0;
        const sx = alt ? 0.56 : 0.78;
        const sy = alt ? 0.87 : 0.84;
        const ex = alt ? 0.26 : 0.50;
        const ey = alt ? 0.71 : 0.69;
        u.uMeteorStart.value.set(sx, sy);
        u.uMeteorEnd.value.set(ex, ey);
        u.uMeteorProg.value = k;
        const env = T.MathUtils.smoothstep(k, 0, 0.18) * (1 - T.MathUtils.smoothstep(k, 0.72, 1));
        u.uMeteorAlpha.value = opacity * env * 0.78;
        meteorInfo.active = env > 0.01;
        meteorInfo.weight = env;
        meteorInfo.x = T.MathUtils.lerp(sx, ex, k) * w;
        meteorInfo.y = (1 - T.MathUtils.lerp(sy, ey, k)) * h;
      }
    }
    const trailsOn = age >= 0.21 && strength > 0.001;
    if (paths) paths.visible = trailsOn || meteorInfo.active;
    project(byId.alpha, eye);
    project(byId.alcyone, m45);
  }

  const count = p.length / 3;
  return {
    update,
    eye,
    m45,
    meteor: meteorInfo,
    bounds,
    group,
    diagnostics() {
      return {
        eye: eye.toArray(),
        m45: m45.toArray(),
        count,
        trails: !!(paths && u.uAge.value >= 0.21 && u.uStrength.value > 0.001),
        meteor: meteorInfo.active,
        chart: Object.fromEntries(catalogue.map(s => [s.id, project(s, new T.Vector3()).toArray().slice(0, 2)])),
      };
    },
    dispose() {
      group.removeFromParent();
      for (const obj of group.children) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
    },
  };
}
