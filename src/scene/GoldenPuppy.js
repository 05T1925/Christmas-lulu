import * as T from 'three';
import {J, HZ, HY, eyeX, eyeY, goldenGeometry} from './GoldenCoat.js';
import {travel, drift, restX, puppyScale, lowerBank} from './SnowBank.js';
import {createBreath} from './PuppyBreath.js';
import {noseSnow} from './NoseSnow.js';

const {smootherstep: ease, smoothstep, clamp} = T.MathUtils;
const JOINT_COUNT = J.fringe + 1;

const vs = `attribute vec3 binding, origin;
  attribute float kind;
  uniform mat4 joints[${JOINT_COUNT}];
  uniform vec4 frame;
  uniform float uGroundSlope, uPant;
  varying vec3 hair, N, P;
  varying vec2 coatUV;
  varying float tag, part, height;
  // All transforms have positive determinant. The cofactor matrix gives
  // inverse-transpose normals without a matrix inverse for each vertex.
  vec3 jointNormal(mat4 j) {
    vec3 x = j[0].xyz, y = j[1].xyz, z = j[2].xyz;
    return normalize(mat3(cross(y,z),cross(z,x),cross(x,y)) * normal);
  }
  void main(){
    vec3 p = position;
    part = binding.x;
    if (part == 3. && kind < .5) {
      float chin = (1.-smoothstep(-.232,-.174,p.y))*smoothstep(.22,.39,p.z);
      p.y -= .028*uPant*chin;
    }
    mat4 joint = joints[int(part)];
    vec3 v = (joint * vec4(p, 1.)).xyz;
    vec3 n = jointNormal(joint);
    if (binding.z > 0.) {
      mat4 child = joints[int(binding.y)];
      v = mix(v, (child * vec4(p-origin, 1.)).xyz, binding.z);
      n = mix(n, jointNormal(child), binding.z);
    }
    gl_Position = vec4((frame.xy + v.xy * frame.zw) * 2. - 1., -.38 - v.z * .33, 1.);
    hair = color;
    tag = kind;
    P = position;
    coatUV = vec2(P.x+.39*P.z,P.y+.13*P.z);
    if (int(part) == ${J.head}) coatUV.x *= 1.+.55*P.y;
    height = v.y + uGroundSlope * v.z;
    // Ease the shoulder and haunch normals into the adjoining rib cage.
    bool foreleg = int(part) == ${J.leftShoulder} || int(part) == ${J.rightShoulder};
    bool leg = foreleg || int(part) == ${J.thigh} || int(part) == ${J.thigh+1};
    if (foreleg && p.y > -.13) {
      vec3 radial = v - joints[${J.chest}][3].xyz;
      float seated = 1. - smoothstep(.025,.17,uGroundSlope);
      float join = smoothstep(-.13,.045,p.y) * seated;
      n = mix(n,normalize(radial),.86*join);
      hair = mix(hair,vec3(1.,.69,.318),join);
    }
    bool back = int(part) == ${J.back};
    if (back) coatUV = vec2(p.y+.31*p.x,p.z);
    if ((back || (leg && p.y > -.21)) && uGroundSlope > .04) {
      // Undo the bank's projection to sample one coat across the spine
      // and moving legs. The upper leg and flank meet on this capsule.
      mat4 spine = joints[${J.back}];
      mat3 axes = mat3(spine);
      vec3 delta = v - spine[3].xyz;
      delta.y += uGroundSlope * delta.z;
      for (int i = 0; i < 3; i++) {
        axes[i].y += uGroundSlope * axes[i].z;
        axes[i] = normalize(axes[i]);
      }
      vec3 q = delta * axes;
      vec3 radial = q - vec3(0.,clamp(q.y,-.32,.29),.015);
      vec3 outward = axes * radial;
      outward.z += uGroundSlope * outward.y;
      float join = back ? smoothstep(-.19,-.075,q.z) : smoothstep(-.21,-.065,p.y);
      join *= smoothstep(.04,.21,uGroundSlope);
      vec3 flank = mix(vec3(.746,.319,.06),vec3(.948,.552,.153),.75*smoothstep(-.11,.24,-q.z));
      flank = mix(flank,vec3(1.,.849,.571),.59*smoothstep(.21,.54,q.y));
      n = mix(n,normalize(outward),join);
      hair = mix(hair,flank,join);
      coatUV = mix(coatUV,vec2(q.y+.31*q.x,q.z),join);
    }
    bool frontPaw = int(part) == ${J.leftPaw} || int(part) == ${J.rightPaw};
    bool hindPaw = int(part) == ${J.hindPaw} || int(part) == ${J.hindPaw+1};
    if ((frontPaw || hindPaw) && kind < .5 && p.y > .022) {
      int offset = frontPaw ? ${J.forearm-J.leftPaw} : ${J.hock-J.hindPaw};
      mat4 shin = joints[int(part) + offset];
      vec3 axis = normalize(shin[1].xyz);
      vec3 ankle = shin[3].xyz - .1375 * shin[1].xyz;
      vec3 relative = v - ankle;
      vec3 radial = relative - axis * dot(relative,axis);
      float join = smoothstep(.022,.084,p.y) * (1.-smoothstep(.071,.119,length(radial)));
      n = mix(n,radial/max(.012,length(radial)),.91*join);
      hair = mix(hair,vec3(1.,.847,.57),join);
    }
    N = normalize(n);
  }`;

const fs = `uniform float uSoftSmile, uWarmSide, uCoatSnow, uStarGlint;
  uniform float uPant;
  uniform vec3 uGaze;
  uniform vec4 uLids;
  uniform vec2 uBrow;
  varying vec3 hair, N, P;
  varying vec2 coatUV;
  varying float tag, part, height;

  float speckle(vec2 p){
    vec3 h = fract(floor(p).xyx * vec3(.1031,.11369,.13787));
    h += dot(h,h.yzx+19.19);
    return fract((h.x+h.y)*h.z);
  }
  float fleck(vec2 p) {
    vec2 f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(speckle(p),speckle(p+vec2(1.,0.)),f.x),
               mix(speckle(p+vec2(0.,1.)),speckle(p+1.),f.x), f.y);
  }
  float fur(vec2 uv) {
    float wave = fleck(uv*12.);
    uv.x += .019*wave;
    vec2 lock = uv*vec2(57.,21.);
    float strands = fleck(lock*vec2(2.8,1.75))-.5;
    float detail = 1.-smoothstep(.52,1.85,fwidth(lock.x));
    return 1.+.105*(wave-.5)+.122*(fleck(lock)-.5)+.119*strands*detail;
  }
  // Both margins approach the same crease. The orbital patch follows the
  // curved skull around to its profile, even on a subpixel blink.
  vec3 eye(vec3 coat, vec3 n) {
    bool left = P.x < 0.;
    vec2 q = vec2(abs(P.x) - ${eyeX}, P.y - (${eyeY} + ${HY}));
    float u = q.x / .065;
    float arch = max(0.,1.-u*u);
    float brow = left ? uBrow.x : uBrow.y;
    float browLine = q.y - (.086 + brow - .027*u*u - .008*u);
    float browPatch = exp(-browLine*browLine*2610.-u*u*1.56);
    coat = mix(coat, vec3(.77,.439,.156), .62*browPatch);
    float upper = left ? uLids.x : uLids.y;
    float lower = left ? uLids.z : uLids.w;
    float open = clamp((upper-lower)*.69,0.,1.);
    float crease = (.004+.011*(1.-open))*arch - .0015*u;
    float arc = sqrt(arch)*(.73+.27*arch);
    float top = crease + .057*upper*arc;
    float bottom = crease + .052*lower*arc;
    float edge = max(max(q.y-top,bottom-q.y),abs(q.x)-.065);
    float aa = clamp(.48*fwidth(edge),.0009,.0075);
    float lash = .0035 + .004*smoothstep(-.009,.008,q.y-crease);
    float lashMask = 1.-smoothstep(lash-aa,lash+aa,edge);
    vec3 c = mix(coat,vec3(.058,.019,.009),lashMask*(.42+.58*sqrt(arch)));
    float aperture = (1.-smoothstep(-aa,aa,edge))*smoothstep(.015,.14,open);
    vec2 gaze = vec2(left ? uGaze.x : uGaze.y,uGaze.z);
    vec2 uv = (vec2(left ? -q.x : q.x,q.y)-gaze*vec2(.052,.045))/.054;
    float r = length(uv);
    float iris = smoothstep(.53,.63,r)*(1.-smoothstep(.89,1.035,r));
    vec3 chestnut = mix(vec3(.272,.094,.016),vec3(.05,.014,.004),smoothstep(-.78,.18,uv.y));
    vec3 color = mix(vec3(.006,.003,.006),chestnut,iris);
    color += vec3(.033,.052,.087)*smoothstep(.01,.73,uv.y);
    color *= .47+.53*smoothstep(0.,.019,top-q.y);
    vec2 image = uv + gaze*.53 + n.xy*.26;
    vec2 delta = image - mix(vec2(-.25,.312),vec2(-.36,.39),uStarGlint);
    float d = length(delta*vec2(.87,1.13));
    float feather = clamp(fwidth(d)*.47,.034,.19);
    float glint = 1.-smoothstep(.142-feather,.142+feather,d);
    float glimmer = exp(-91.*dot(image-vec2(.29,-.35),image-vec2(.29,-.35)));
    color += smoothstep(.31,.83,open)*(glint*mix(vec3(1.,1.12,1.25),vec3(1.4,.8,.23),uStarGlint)+glimmer*vec3(.24,.16,.056));
    return mix(c,color,aperture);
  }
  vec3 muzzle(vec3 c) {
    float a = abs(P.x);
    float ly = P.y + .022;
    float smile = uSoftSmile * (P.x > 0. ? .024 : .019);
    float lip = ly + .150 + .014*smoothstep(0.,.058,a) - (.017+smile)*smoothstep(.046,.125,a);
    float width = max(.0015,fwidth(ly)*.64);
    float gap = .025*uPant*(1.-smoothstep(.036,.118,a));
    float mouth = 1.-smoothstep(.002,.005+width,max(lip,-lip-gap));
    float cleft = (1.-smoothstep(.001,.003+width,a))*smoothstep(-.155,-.142,ly)*(1.-smoothstep(-.113,-.092,ly));
    vec3 inside = vec3(.046,.011,.012);
    vec2 tongue = vec2(P.x/.044,(lip+gap+.005)/.017);
    float tip = (1.-smoothstep(.79,1.13,length(tongue))) * smoothstep(.006,.021,gap);
    inside = mix(inside,vec3(.63,.151,.164)*(.78+.22*smoothstep(0.,.009,a)),tip);
    float ink = max(mouth*(1.-smoothstep(.098,.141,a)),cleft)*smoothstep(.26,.39,P.z);
    return mix(c,inside,ink*mix(.81,1.,uPant));
  }
  void main(){
    vec3 n = normalize(N);
    vec3 keyDir = normalize(vec3(-.68,.82,.55));
    float key = dot(n,keyDir);
    float sky = max(0.,dot(n,normalize(vec3(.46,.85,-.12))));
    float rim = pow(1.-clamp(n.z,0.,1.),2.35)*sky;
    float bounce = max(0.,-n.y);
    vec3 c;
    if (tag < 1.5) {
      // A wide penumbra plus a tighter midtone transition, tinted warm in shadow.
      float lit = .78*smoothstep(-.46,1.1,key) + .22*smoothstep(-.12,.26,key);
      vec3 shade = vec3(.118,.087,.115) + vec3(.045,.07,.125)*bounce;
      vec3 light = mix(shade,vec3(.77,.667,.53),lit) + vec3(.084,.153,.286)*sky;
      light += vec3(.052,.024,.012)*uWarmSide*max(0.,-n.x);
      c = hair * light * fur(coatUV);
      c += vec3(.009,.017,.036)*bounce;
      if (tag > .5 || (part > .5 && part < 1.5)) {
        // A soft band along the falling ear and chest locks.
        float strand = n.y + .065*sin(28.*P.x + 6.*P.y) - .29;
        c += vec3(.045,.026,.012)*exp(-strand*strand*19.)*lit;
      }
      if (part > 2.5 && part < 3.5) c = muzzle(c);
      if (part < 2.5) c *= .87-.47*smoothstep(-.045,.197,P.y);
      if (part < .5) c *= .57+.43*smoothstep(.01,.25,abs(P.x+.21));
      if (part > 2.5 && part < 3.5) {
        float cheek = smoothstep(.166,.32,abs(P.x));
        c *= 1.-.32*cheek*(1.-smoothstep(.09,.24,P.y));
      }
      if (part > 2.5 && part < 4.5) c += hair * vec3(.083,.071,.055) * (1.-lit);
      if (part >= ${J.leftShoulder}. && part < ${J.back}. && (part < ${J.tailRoot}. || part > ${J.tailTip}.)) {
        c *= .83+.17*smoothstep(.015,.17,height);
      }
      c *= .83 + .17*smoothstep(.014,.36,n.z);
      c += vec3( .26,.43,.69)*rim;
      c *= mix(.46,1.,smoothstep(-.012,.048,height));
      if (n.y > .58 && (part < 3.5 || tag > .5 || part >= ${J.tailRoot}.)) {
        float crown = part > 2.5 && part < 3.5 ? smoothstep(.09,.22,P.y) : 1.;
        float flake = speckle(P.xz*84. + P.y*14.);
        float frost = smoothstep(.94,.995,flake)*smoothstep(.58,.89,n.y)*uCoatSnow*crown;
        c = mix(c,vec3(.71,.82,.98),frost);
      }
      if (part > 2.5 && part < 3.5 && P.z > .18) c = eye(c,n);
    } else if (tag < 2.5) {
      vec3 h = normalize(vec3(-.33,.52,.91));
      float spec = max(0.,dot(n,h));
      c = hair*(.43+.44*max(0.,key)) + vec3(.092,.108,.14)*pow(spec,24.) + vec3(.015,.023,.041)*sky;
    } else if (tag < 3.5) {
      float thread = (P.x + .34*P.z)*524.;
      float rib = cos(thread + .36*sin(P.y*228.))*(1.-smoothstep(1.,3.1,fwidth(thread)));
      float fold = smoothstep(-.5,.84,key);
      c = hair * mix(vec3(.20,.135,.24), vec3(.73,.72,.76),fold) * (1.+.074*rib);
      if (part < 2.5) c *= .9 - .35*smoothstep(-.1,.04,P.y);
      if (int(part) == ${J.scarf} && abs(P.y)<.067 && P.z>.045) {
        vec2 q = P.xy;
        float angle = mod(atan(q.y,q.x+.00001)+.524,1.0472)-.524;
        vec2 arm = length(q)*vec2(cos(angle),abs(sin(angle)));
        float branch = abs(arm.y-arm.x+.022) + max(0.,arm.x-.039);
        float thread = min(arm.y,branch);
        float ice = (1.-smoothstep(.001,.006,thread))*(1.-smoothstep(.045,.052,arm.x));
        c = mix(c, vec3(.89,.62,.35), ice);
      }
      c += vec3(.08,.09,.16)*rim;
    } else {
      c = hair*(part >= ${J.leftPaw}. ? .73 : .39);
    }
    gl_FragColor = vec4(c,1.);
  }`;

const pulse = (t, at, w) => Math.exp(-(((t - at) / w) ** 2));
const envelope = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d));

function blinkPulse(t, at) {
  const dt = t - at;
  if (dt < -0.08 || dt > 0.22) return 0;
  return ease(dt, -0.075, -0.010) * (1 - ease(dt, 0.024, 0.172));
}

export function prepareCoat() {
  let worker, data = null, closed = false;
  function stop() { if (worker) { worker.terminate(); worker = null; } }
  try {
    worker = new Worker(new URL('./coat.worker.js', import.meta.url), {type: 'module'});
    worker.onmessage = ev => { if (!closed) data = ev.data; stop(); };
    worker.onerror = ev => { ev.preventDefault(); stop(); };
  } catch { stop(); }
  return {
    get ms() { return data?.ms; },
    take() {
      closed = true; stop();
      if (!data) return null;
      const g = new T.BufferGeometry();
      g.setIndex(new T.BufferAttribute(data.index, 1));
      for (const [name, a] of Object.entries(data.arrays)) {
        g.setAttribute(name, new T.BufferAttribute(a, name === 'kind' ? 1 : 3));
      }
      data = null;
      return g;
    },
    dispose() { closed = true; stop(); data = null; },
  };
}

export function createPuppy(e, prepared) {
  const joints = Array.from({length: JOINT_COUNT}, () => new T.Matrix4());
  const frame = new T.Vector4();
  const mat = new T.ShaderMaterial({
    vertexColors: true,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    uniforms: {
      joints: {value: joints},
      frame: {value: frame},
      uGroundSlope: {value: 0},
      uLids: {value: new T.Vector4()},
      uBrow: {value: new T.Vector2()},
      uGaze: {value: new T.Vector3()},
      uSoftSmile: {value: 0},
      uPant: {value: 0},
      uWarmSide: {value: 1},
      uCoatSnow: {value: 0.16},
      uStarGlint: {value: 0},
    },
    vertexShader: vs,
    fragmentShader: fs,
  });
  const pup = new T.Mesh(prepared || goldenGeometry(), mat);
  pup.frustumCulled = false;
  pup.renderOrder = -884;
  e.scene.add(pup);

  const breath = e.params.get('breath') === 'off' ? null : createBreath(e);
  const xyz = new T.Vector3();
  const size = new T.Vector3();
  const rotation = new T.Euler();
  const q = new T.Quaternion();
  const downAxis = new T.Vector3(0, -1, 0);
  const direction = new T.Vector3();
  const root = new T.Matrix4();
  const target = new T.Matrix4();
  const fromPosition = new T.Vector3(), fromScale = new T.Vector3(), fromRotation = new T.Quaternion();

  function blendJoint(id, weight) {
    joints[id].decompose(fromPosition, fromRotation, fromScale);
    target.decompose(xyz, q, size);
    joints[id].compose(fromPosition.lerp(xyz, weight), fromRotation.slerp(q, weight), fromScale.lerp(size, weight));
  }

  const upper = new T.Vector3(), knee = new T.Vector3(), ankle = new T.Vector3();
  const stance = new T.Vector3();

  function segment(id, a, b) {
    direction.subVectors(b, a);
    const length = direction.length();
    q.setFromUnitVectors(downAxis, direction.normalize());
    joints[id].compose(xyz.lerpVectors(a, b, .5), q, size.set(1, length / .275, 1));
  }

  // Interpolate joint endpoints first. Scaling a swinging segment around its
  // midpoint would pull the ankle away from a planted paw during the rise.
  function placeLeg(i, front, pose, stride, ground, press, petBody, offer = 0) {
    const sign = i * 2 - 1;
    const paw = (front ? J.leftPaw : J.hindPaw) + i;
    const pawX = front ? (i ? .151 : -.214) : .224 + .152 * sign;
    const radius = front ? 1 : .83;
    const reach = i === 0 ? offer : 0;
    const pawZ = front ? .277 + .012 * petBody + .084 * reach : -.115;
    bind(paw, -1, pawX + .012 * reach, ground - press + .147 * reach, pawZ,
      -.03 * petBody - .58 * reach, .095 * sign, -.035 * sign + .08*reach,
      radius + .18 * press, radius - .24 * press, radius);
    if (front) {
      upper.set(pawX*.81+.023*offer, .441+.008*pawPress+.026*reach, .151+chestLean);
      knee.set(pawX+.016*offer, .254-press+.078*reach, .237+.42*chestLean-.042*reach);
    } else {
      upper.set(.21 + .15 * sign, .329, -.224);
      knee.set(.21 + .16 * sign, .177, -.145);
    }
    if (pose) {
      const leg = pose.legs[(front ? 0 : 2) + i];
      target.makeRotationFromEuler(rotation.set(leg.pitch, leg.yaw, 0, 'YXZ'));
      target.setPosition(xyz.subVectors(leg.paw, pose.point));
      target.scale(size.setScalar(front ? .84 : 1));
      blendJoint(paw, stride);
      upper.lerp(stance.copy(leg.upper).applyMatrix4(root), stride);
      knee.lerp(stance.copy(leg.knee).applyMatrix4(root), stride);
    }
    ankle.setFromMatrixPosition(joints[paw]);
    ankle.y += .085;
    segment((front ? J.leftShoulder : J.thigh) + i, upper, knee);
    segment((front ? J.forearm : J.hock) + i, knee, ankle);
  }

  const eyeL = new T.Vector3(), eyeR = new T.Vector3();
  const nose = new T.Vector3(), aim = new T.Vector3(), face = new T.Vector3();
  const earLPt = new T.Vector3(), earRPt = new T.Vector3(), tail = new T.Vector3();

  let unit = 0, poseTime = 0, reactAt = -20;
  let lift = 0, attention = 0, tilt = 0, turn = 0, blink = 1, wag = 0;
  let headPitch = 0, neckPitch = 0, chestLean = 0, pawPress = 0;
  let coatSnow = 0.18, lastT = 0, dustBurst = 0;

  function bind(j, parent, x, y, z, pitch = 0, yaw = 0, roll = 0, sx = 1, sy = 1, sz = 1) {
    q.setFromEuler(rotation.set(pitch, yaw, roll, 'ZXY'));
    joints[j].compose(xyz.set(x, y, z), q, size.set(sx, sy, sz));
    if (parent >= 0) joints[j].premultiply(joints[parent]);
  }

  function project(out, j, x, y, z) {
    out.set(x, y, z).applyMatrix4(joints[j]);
    out.set((frame.x + out.x * frame.z) * e.width, (1 - frame.y - out.y * frame.w) * e.height, out.z);
  }

  const flakes = e.companion && e.params.get('snowcatch') !== 'off' ? noseSnow(e) : null;

  const regions = [
    ['nose', J.head, 0, -.069 + HY, .449 + HZ, .100, .071],
    ['forehead', J.head, 0, 0.125 + HY, 0.215 + HZ, 0.225, 0.155],
    ['cheekL', J.head, -0.152, -0.060 + HY, 0.180 + HZ, 0.135, 0.145],
    ['cheekR', J.head, 0.152, -0.060 + HY, 0.180 + HZ, 0.135, 0.145],
    ['earL', J.leftEar, -0.065, -0.180, 0.065, 0.105, 0.195],
    ['earR', J.rightEar, 0.065, -0.180, 0.065, 0.105, 0.195],
    ['bridge', J.head, 0, -0.022 + HY, 0.265 + HZ, 0.092, 0.115],
  ].map(([name, j, x, y, z, rx, ry]) => ({
    name, j, x, y, z, rx, ry,
    pt: new T.Vector3(), a: new T.Vector3(), b: new T.Vector3(),
  }));

  const idlePose = {
    view: 0, look: 0, lead: 0, hello: 0,
    x: 0, y: 0, eyeX: 0, eyeY: 0,
    headX: 0, headY: 0, bodyX: 0, bodyY: 0,
    pet: 0, petEye: 0, petHead: 0, petBody: 0,
    earDropL: 0, earDropR: 0, earPerkL: 0, earPerkR: 0,
    earTipDropL: 0, earTipDropR: 0, earTipPerkL: 0, earTipPerkR: 0, earTipSwing: 0,
    notice: 0, softSmile: 0,
    joy: 0, shake: 0, reach: 0, snow: -1, ear: 0,
    tailDrive: 0, tailLag1: 0, tailLag2: 0,
    lookNeck: 0, lookChest: 0,
  };
  let up = 0, side = 0;

  function update(p, t, quiet, m = idlePose, star, meteor = null, trail = null) {
    const w = e.width, h = e.height;
    const vert = 1 - smoothstep(w / h, 0.59, 1.2);
    unit = puppyScale(w, h, m.view);
    const base = drift(restX, vert);
    frame.set(restX - travel * p, base - m.view * lowerBank(w, h), unit / w, unit / h);
    const stride = trail?.blend ?? 0;
    const pose = trail?.pose;
    const gaitSway = pose?.sway ?? 0;
    const gaitBeat = trail ? 4*Math.PI*trail.phase : 0;
    const walking = (pose?.speed ?? 0) * stride;
    const towardWindow = (m.windowHead ?? 0) * stride;
    if (trail) {
      unit = T.MathUtils.lerp(unit, trail.unit, stride);
      frame.lerp(trail.frame, stride);
      root.makeRotationY(pose.yaw);
    }
    mat.uniforms.uGroundSlope.value = .22 * stride;

    const dx = (star?.x ?? 0) - (frame.x * w - 0.05 * unit);
    const dy = (1 - frame.y) * h - 0.635 * unit - (star?.y ?? 0);
    up = Math.atan2(dy, Math.hypot(dx, 0.44 * unit));
    side = Math.atan2(dx, 0.78 * unit);
    const dtStep = quiet ? 0 : clamp(t - lastT, 0, 0.12);
    lastT = t;
    poseTime = t;

    const dt = quiet ? -20 : t - reactAt;
    const cycle = t % 28.4;

    attention = Math.max(m.hello, envelope(dt, 0, 0.45, 1.22, 2.47));
    const pet = m.pet;
    const petEye = m.petEye ?? pet;
    const petHead = m.petHead ?? pet;
    const petBody = m.petBody ?? pet;
    const look = m.look;
    const lookNeck = m.lookNeck ?? look;
    const lookChest = m.lookChest ?? look;
    const reach = m.reach;
    const shake = m.shake;
    const notice = m.notice ?? 0;
    const offer = (m.offerPaw ?? 0) * (1 - stride);

    const active = Math.max(pet, look, reach, attention, notice * 0.65);
    const idle = ease(t, 1.88, 2.75) * (1 - Math.min(1, active));
    const sniff = (0.48 * pulse(t, 0.26, 0.115) + 0.58 * pulse(t, 0.65, 0.118)) * (1 - Math.min(1, active));
    const check = quiet ? 0 : idle * (pulse(cycle, 11.4, 1.25) + 0.52 * pulse(cycle, 21.6, 1.05));
    const sway = quiet ? 0 : idle * (0.58 * Math.sin(t * 0.52 + 0.7) + 0.42 * Math.sin(t * 0.31 + 2.1));
    const earTwitchL = quiet ? 0 : idle * (pulse(cycle, 6.2, 0.22) + 0.7 * pulse(cycle, 19.3, 0.20));
    const earTwitchR = quiet ? 0 : idle * (pulse(cycle, 15.8, 0.24) + 0.65 * pulse(cycle, 25.4, 0.18));

    lift = 1 - (1 - ease(t, 0.76, 2.06)) * (1 - Math.min(1, active));
    const low = 1 - lift;
    const inhale = quiet ? 0 : Math.sin(t * 1.94 - 0.85);
    const breathLift = 0.5 + 0.5 * inhale;
    pawPress = clamp(breathLift * 0.45 + petBody * 0.75, 0, 1);

    // Coat frost dusting accumulates slowly in the snow and brushes off cleanly when petted or shaken
    if (quiet) {
      coatSnow = 0.18;
      dustBurst = 0;
    } else {
      const brushRate = pet > 0.14 ? 0.55 * pet : 0;
      const shakeRate = Math.abs(shake) > 0.22 ? 1.8 * Math.abs(shake) : 0;
      const loss = (brushRate + shakeRate) * dtStep;
      const prevSnow = coatSnow;
      coatSnow = clamp(coatSnow + 0.018 * dtStep - loss, 0.04, 0.72);
      const shed = Math.max(0, prevSnow - coatSnow);
      dustBurst = clamp(dustBurst * Math.exp(-3.4 * dtStep) + shed * 5.2 + (pet > 0.22 ? 0.18 * dtStep : 0), 0, 1);
    }
    mat.uniforms.uCoatSnow.value = coatSnow;

    // Quiet meteor glance: if a high winter meteor streaks across the sky while idle, eyes & ears subtly notice it
    const meteorW = !quiet && active < 0.08 && meteor?.active ? clamp(meteor.weight, 0, 1) : 0;
    const mDx = meteorW > 0 ? (meteor.x - (frame.x * w - 0.05 * unit)) : 0;
    const mDy = meteorW > 0 ? ((1 - frame.y) * h - 0.635 * unit - meteor.y) : 0;
    const mSide = meteorW > 0 ? clamp(Math.atan2(mDx, 0.78 * unit), -0.9, 0.6) : 0;
    const mUp = meteorW > 0 ? clamp(Math.atan2(mDy, Math.hypot(mDx, 0.44 * unit)), 0, 0.8) : 0;

    const snowEyeFocus = m.snow >= 0 ? envelope(m.snow, 0.04, 0.38, 1.88, 2.22) : 0;
    const snowCrossEye = m.snow >= 0 ? envelope(m.snow, 1.65, 1.95, 2.28, 2.48) : 0;

    const targetSide = clamp(0.92 * side, -1.05, 0.55);
    const baseTurn = -0.34 + 0.13 * ease(t, 1.28, 2.55) + 0.048 * sway + 0.042 * sniff - 0.18 * check;

    const chestYaw = -0.10 * lookChest + 0.08 * (m.bodyX ?? 0) + 0.032 * sway - 0.06 * check;
    const chestPitch = 0.06 * low - 0.035 * lookChest + 0.042 * petBody + 0.018 * inhale;
    const chestRoll = -.025 * (m.bodyX ?? 0) + .018 * sway - .065 * offer;
    chestLean = petBody * 0.036 + attention * 0.015;

    neckPitch = 0.21 * low + 0.03 * sniff - 0.04 * attention - 0.095 * reach - lookNeck * (0.14 + 0.16 * Math.max(0.05, up)) + 0.035 * petBody;
    const neckYaw = baseTurn * 0.35 + (targetSide - baseTurn) * 0.34 * lookNeck + 0.11 * (m.bodyX ?? 0) + 0.12 * shake;
    const neckRoll = -0.04 * attention + 0.045 * (m.bodyX ?? 0) + 0.05 * shake;

    const lead = m.pathTurn ?? 0;
    const headYawTotal = baseTurn + (-0.02 - baseTurn) * attention + 0.14 * petHead + 0.26 * (m.headX ?? m.x) + 0.34 * shake + 0.04 * reach + look * (targetSide - baseTurn) - .21*lead;
    turn = headYawTotal;
    const headYawLocal = headYawTotal - chestYaw - neckYaw;

    headPitch = 0.04 + 0.24 * low + 0.035 * sniff + 0.085 * check + 0.010 * inhale
      - 0.055 * attention - 0.11 * (m.headY ?? m.y) - 0.155 * reach
      - look * (0.14 + 0.28 * Math.max(0.06, up)) + .18*lead;
    tilt = 0.015 + 0.020 * sway + 0.052 * envelope(t, 1.85, 2.55, 3.05, 4.10)
      - 0.15 * attention - 0.19 * (m.headX ?? m.x) + 0.12 * shake - 0.048 * look - 0.045 * petHead - 0.055 * (m.nuzzle ?? 0);

    mat.uniforms.uSoftSmile.value = clamp(m.softSmile ?? 0, 0, 1);
    mat.uniforms.uWarmSide.value = e.evening ? 0.55 + 0.45 * e.evening.uniforms.uDusk.value.w : 1;
    mat.uniforms.uStarGlint.value = clamp(look * 0.85 + (m.light ?? 0) * 0.55, 0, 1);
    const breeze = quiet ? 0 : (e.wind?.state?.air ?? 0);

    // 1. Pelvis
    const pelvisGround = (drift(restX + 0.22 * unit / w, vert) - base) * h / unit;
    bind(
      J.pelvis, -1,
      0.21 + 0.012 * sway + 0.010 * (m.bodyX ?? 0),
      pelvisGround + 0.175 - 0.008 * low,
      -0.18 + chestLean * 0.45,
      0.015 * low,
      0.02 * sway - 0.04 * lookChest,
      0.012 * sway
    );

    // 2. Chest
    bind(
      J.chest, J.pelvis,
      -.21 + .010 * (m.bodyX ?? 0) + .025 * offer,
      .197 + .009 * inhale + 0.016 * lookChest - 0.018 * low - 0.008 * petBody,
      0.18 + chestLean,
      chestPitch,
      chestYaw,
      chestRoll,
      1 + 0.010 * breathLift,
      1 + 0.015 * breathLift,
      1 + 0.012 * breathLift
    );

    if (trail) {
      const rise = .55 + pose.bob + .009*inhale;
      const lean = .035 * trail.prepare;
      joints[J.chest].elements[13] -= lean;
      target.makeTranslation(gaitSway,rise,-.21).premultiply(root);
      target.scale(size.set(.44,.51,.56));
      blendJoint(J.pelvis,ease(stride, 0, .88));
      target.makeTranslation(gaitSway,rise+.032,.22).premultiply(root);
      target.scale(size.set(.62,.72,.82));
      blendJoint(J.chest,ease(stride, 0, .85));
    }

    // 3. Neck
    const neckExtend = 0.018 * lookNeck + 0.012 * reach - 0.015 * low;
    bind(
      J.neck, J.chest,
      -0.032 + 0.012 * (m.headX ?? m.x) - 0.016 * lookNeck,
      .176 + neckExtend,
      0.064 + 0.020 * low + 0.024 * petBody + 0.012 * attention,
      neckPitch,
      neckYaw,
      neckRoll
    );

    if (trail) {
      target.makeRotationY(pose.yaw + .67*trail.lookNeck - .27*(m.windowNeck ?? 0));
      target.scale(size.set(.83,1.04,.85));
      target.setPosition(xyz.set(gaitSway,.76+pose.bob+.009*inhale,.37).applyMatrix4(root));
      blendJoint(J.neck,stride);
    }

    const clothSwing = .075 * breeze + .12 * shake + .11 * walking * Math.sin(gaitBeat - .64);
    bind(J.scarf, J.neck, .206, -.107, .317, .13 + clothSwing, .31, .09 - .28 * tilt);
    bind(J.fringe, J.scarf, .04, -.16, .05, .025 + clothSwing * .62, -.12 * shake,
      .035 * inhale + .08 * breeze + .15 * walking * Math.sin(gaitBeat - 1.24));

    // 4. Head (occiput pivot)
    bind(
      J.head, J.neck,
      -0.010 + 0.015 * (m.headX ?? m.x) - 0.012 * look,
      0.140 - 0.022 * low - 0.010 * sniff + 0.008 * attention + 0.012 * look + 0.009 * reach + 0.014 * (m.headY ?? m.y) - 0.012 * petHead,
      0.028 + 0.028 * low + 0.018 * petHead + 0.016 * attention,
      headPitch,
      headYawLocal,
      tilt
    );

    if (trail) {
      const walkingGaze = T.MathUtils.lerp(pose.yaw, -1.30, .66);
      const waitingGaze = pose.yaw + 1.61;
      const gaze = T.MathUtils.lerp(walkingGaze, waitingGaze, trail.look) + .26*(m.headX ?? 0) - .62*towardWindow;
      const pitch = -.085 + .045*pose.speed*Math.sin(gaitBeat-.6) + .012*inhale
        + .036*petHead - .09*(m.headY ?? 0) - .04*attention + .11*towardWindow;
      const roll = -.09*trail.look - .15*(m.headX ?? 0) - .055*petHead - .11*attention;
      target.makeRotationFromEuler(rotation.set(pitch, gaze, roll, 'ZXY'));
      target.setPosition(xyz.set(gaitSway,.92+pose.bob+.009*inhale,.46).applyMatrix4(root));
      blendJoint(J.head,stride);
    }

    // 5. Lower jaw
    const jawTuck = -0.055 * look;
    const pant = quiet ? 0 : Math.max(offer, walking*.87) * (.88 + .12*Math.sin(7*t));
    mat.uniforms.uPant.value = pant;
    const jawRelax = .095*pant + .020*clamp((m.softSmile ?? 0) - .35, 0, 1);
    bind(J.jaw, J.head, 0, -.162 + HY, .064 + HZ, jawTuck + jawRelax, 0, 0);

    // 6. Eyelids & Eyeballs (expressive awake almond aperture; glides smoothly closed on blink/pet)
    const baseBlinkL = quiet ? 0 : Math.max(
      blinkPulse(cycle, 2.95),
      blinkPulse(cycle, 7.62),
      blinkPulse(cycle, 13.45),
      blinkPulse(cycle, 18.88),
      blinkPulse(cycle, 24.40),
      blinkPulse(m.snow, 2.08),
      0.68 * Math.abs(shake)
    );
    const baseBlinkR = quiet ? 0 : Math.max(
      blinkPulse(cycle - 0.014, 2.95),
      blinkPulse(cycle - 0.014, 7.62),
      blinkPulse(cycle - 0.014, 13.45),
      blinkPulse(cycle - 0.014, 18.88),
      blinkPulse(cycle - 0.014, 24.40),
      blinkPulse(m.snow - 0.012, 2.08),
      0.68 * Math.abs(shake)
    );
    const squint = clamp(petEye * .86 + notice * .08, 0, 1);
    const alertLift = -0.12 * clamp(snowEyeFocus + 0.45 * attention + 0.35 * (m.lead * (1 - look)), 0, 1);
    const closeL = Math.max(baseBlinkL, squint);
    const closeR = Math.max(baseBlinkR, squint);
    blink = 1 - Math.max(closeL, closeR);

    const glance = quiet ? 0 : idle * (pulse(cycle, 10.78, .63) + .55*pulse(cycle, 21.05, .48));
    const gazeYaw = clamp(
      0.26 * m.eyeX + 0.32 * side * (m.lead - 0.55 * look) - 0.14 * snowEyeFocus + 0.26 * mSide * meteorW - .20 * glance - .12*(m.pathGlance ?? 0),
      -0.36, 0.36
    );
    const gazePitch = clamp(
      -0.22 * m.eyeY - 0.28 * up * (m.lead - 0.48 * look) - 0.24 * snowEyeFocus + 0.22 * snowCrossEye - 0.22 * mUp * meteorW,
      -0.32, 0.30
    );

    const leadEyes = trail ? .32 * (trail.lookEye - trail.look) * stride : 0;
    const cabinGlance = .34 * (m.windowEye ?? 0) * stride - .19*towardWindow;
    const eyeYaw = clamp(gazeYaw + leadEyes - cabinGlance, -.36, .36);
    const convergence = .055 + .145 * snowCrossEye;
    mat.uniforms.uGaze.value.set(
      eyeYaw * (eyeYaw > 0 ? .82 : 1) + convergence,
      eyeYaw * (eyeYaw < 0 ? .82 : 1) - convergence,
      -gazePitch + .044 - .115*towardWindow
    );
    const follow = 0.085 * pulse(t, 1.67, 0.27) - 0.045 * pulse(t, 2.14, 0.21) + 0.048 * m.joy + 0.24 * m.ear + 0.075 * (m.lead - look) + 0.08 * meteorW;

    for (let i = 0; i < 2; i++) {
      const sign = i * 2 - 1;
      const close = i === 0 ? closeL : closeR;
      const earDrop = i === 0 ? (m.earDropL ?? pet) : (m.earDropR ?? pet);
      const earPerk = i === 0 ? (m.earPerkL ?? 0) + .62*towardWindow : (m.earPerkR ?? 0);
      const earTipDrop = i === 0 ? (m.earTipDropL ?? earDrop) : (m.earTipDropR ?? earDrop);
      const earTipPerk = i === 0 ? (m.earTipPerkL ?? earPerk) : (m.earTipPerkR ?? earPerk);
      const earTwitch = i === 0 ? earTwitchL : earTwitchR;

      const brow = .019*earPerk - .009*close + .011*snowEyeFocus + .007*earTwitch;
      mat.uniforms.uBrow.value.setComponent(i, brow);
      const seam = -.07 + .095 * petEye;
      const lids = mat.uniforms.uLids.value;
      lids.setComponent(i, T.MathUtils.lerp(.77 - alertLift - .23*gazePitch, seam, close));
      lids.setComponent(i+2, T.MathUtils.lerp(-.687 - .16*gazePitch, seam, close));

      // 2-Stage Ear: ear root responds first, ear tip follows with genuine soft secondary lag
      const earBasePitch = -.46 * headPitch + walking * .138 * Math.sin(gaitBeat - .83 + .21*i) + follow * 0.36 + 0.16 * earDrop - 0.15 * earPerk - 0.12 * earTwitch;
      const earBaseYaw = -sign * (0.09 + 0.11 * earDrop - 0.08 * earPerk) - 0.18 * shake + 0.14 * m.ear;
      const earBaseRoll = -0.34 * tilt + sign * (follow * 0.28 - 0.18 * earDrop + 0.13 * earPerk + 0.08 * earTwitch + 0.010 * Math.sin(t * 1.42 + i * 1.3)) + 0.14 * m.ear;
      bind(
        J.leftEar + i, J.head,
        .243 * sign,
        .138 - .020 * earDrop + 0.010 * earPerk,
        .047 - .010 * earDrop,
        earBasePitch,
        earBaseYaw,
        earBaseRoll
      );

      // Ear tip child: lags behind ear root + catches subtle forest breeze flutter
      const tipSwing = m.earTipSwing ?? m.ear;
      const windFlutter = breeze * (0.024 + 0.016 * Math.sin(t * 2.6 + i * 1.9));
      const tipPitch = -.14 * headPitch + walking * .18 * Math.sin(gaitBeat - 1.66 + .21*i) + 0.12 * earTipDrop - 0.08 * earTipPerk + 0.10 * Math.abs(tipSwing) + windFlutter * 0.4;
      const tipRoll = -0.16 * tilt + sign * (-0.12 * earTipDrop + 0.10 * earTipPerk + 0.14 * earTwitch + 0.012 * Math.sin(t * 1.42 - 0.35 + i * 1.3)) + 0.28 * tipSwing + windFlutter;
      bind(
        J.leftEarTip + i, J.leftEar + i,
        0.078 * sign,
        -0.165,
        0.036,
        tipPitch,
        -0.14 * tipSwing,
        tipRoll
      );

      const pawX = i ? .151 : -.214;
      const ground = (drift(restX + pawX * unit / w, vert) - base) * h / unit;
      placeLeg(i, true, pose, stride, ground, .004 * breathLift + .007 * petBody, petBody, offer);
      placeLeg(i, false, pose, stride, pelvisGround, 0, 0);
    }

    // 7. 3-Segment Tail
    const happy = envelope(dt, 0.16, 0.48, 1.30, 2.15);
    const welcome = envelope(t, 1.55, 2.22, 3.45, 4.45);
    const idlePause = quiet ? 0 : smoothstep(Math.sin(t * .42 + .4), -.15, .45);
    const wagAmp = Math.max(happy * 0.72, m.tailDrive ?? (m.joy * 0.65));
    const wagAmpMid = Math.max(happy * 0.72, m.tailLag1 ?? wagAmp);
    const wagAmpTip = Math.max(happy * 0.72, m.tailLag2 ?? wagAmpMid);

    const sweep = (u, amp) =>
      (quiet ? 0 : 0.075 * idlePause * Math.sin(1.75 * u)) +
      0.20 * welcome * (1 - clamp(amp, 0, 1)) * Math.sin(6.4 * (u - 1.66)) +
      0.34 * amp * Math.sin(6.8 * (u - 0.21));

    const wRoot = sweep(t, wagAmp);
    const wMid = sweep(t - 0.085, wagAmpMid);
    const wTip = sweep(t - 0.175, wagAmpTip) + breeze * 0.032 * Math.sin(t * 2.1 + 0.7);
    wag = wRoot;

    bind(J.tailRoot, J.pelvis, 0.22 - 0.045 * vert, -0.075, -0.22, -0.26 + wRoot * 0.75, 0.14 + wRoot * 0.35, -0.68 + 0.18 * vert - 0.34 * wRoot);

    bind(J.back, -1, .08, .306, -.097, Math.PI/2, 0, 0, .56, .36, .53);
    if (trail) {
      target.makeRotationX(Math.PI/2);
      target.setPosition(gaitSway,.56+pose.bob+.009*inhale,0).premultiply(root);
      blendJoint(J.back, ease(stride, .07, .81));
      const tailSwing = .135*Math.sin(3.6*t) + .22*pose.speed*Math.sin(trail.phase*6.28) + wRoot;
      target.makeRotationFromEuler(rotation.set(-1.14,pose.yaw+tailSwing,0,'YXZ'));
      target.setPosition(xyz.set(gaitSway,.61+pose.bob,-.49).applyMatrix4(root));
      blendJoint(J.tailRoot,stride);
    }
    // Derive both child poses from the blended root on every frame.
    for (const id of [J.tailMid, J.tailTip]) {
      const mid = id === J.tailMid;
      const wave = mid ? wMid : wTip;
      const roll = .14 * Math.sin(t * 3.6 - (id - J.tailRoot) * .49);
      bind(id, id - 1, mid ? .008 : -.006, mid ? .138 : .148, 0,
        T.MathUtils.lerp(mid ? .14 + .28*wave : .18 + .34*wave, .12, stride),
        (mid ? .12 : .14) * wave,
        T.MathUtils.lerp(mid ? .18 - .30*wave : .22 - .34*wave, roll-.51*wave, stride));
    }
    if (stride > 0) {
      // The seated haunch fills the folded silhouette. Tuck it into the
      // standing spine after deriving the tail so it cannot break the flank.
      joints[J.pelvis].scale(size.setScalar(1 - .34 * ease(stride, .24, .63)));
      // Orthographic bank plane, shared with footprints and paw shadows.
      target.makeShear(0,0,0,0,0,-.22*stride);
      for (const joint of joints) joint.premultiply(target);
    }
    project(nose, J.head, 0, -.033 + HY, .442 + HZ);
    project(aim, J.head, -0.08, -0.168 + HY, 0.685 + HZ);
    project(eyeL, J.head, -eyeX, eyeY+HY, .25+HZ);
    project(eyeR, J.head, eyeX, eyeY+HY, .25+HZ);
    project(face, J.head, 0, 0.010 + HY, 0.14 + HZ);
    project(earLPt, J.leftEarTip, -0.04, -0.10, 0.04);
    project(earRPt, J.rightEarTip, 0.04, -0.10, 0.04);
    project(tail, J.tailTip, -0.05, 0.15, 0);

    breath?.update(nose, aim, unit, t, quiet || m.snow >= 0);
    flakes?.update(nose, unit, m.snow);

    for (const r of regions) {
      project(r.pt, r.j, r.x, r.y, r.z);
      project(r.a, r.j, r.x + r.rx, r.y, r.z);
      project(r.b, r.j, r.x, r.y + r.ry, r.z);
      r.a.sub(r.pt);
      r.b.sub(r.pt);
    }
  }

  function part(x, y, touch) {
    for (const r of regions) {
      const {a, b, pt} = r;
      const dx = x - pt.x, dy = y - pt.y;
      const det = a.x * b.y - a.y * b.x;
      if (Math.abs(det) < 0.5) continue;
      const rx = (dx * b.y - dy * b.x) / det;
      const ry = (dy * a.x - dx * a.y) / det;
      const pad = (touch ? 5 : 2) / Math.max(9, unit * r.rx);
      if (rx * rx + ry * ry < (1 + pad) ** 2) return r.name;
    }
    return null;
  }

  function sightPoints() {
    return {
      eyeL: eyeL.toArray(),
      eyeR: eyeR.toArray(),
      nose: nose.toArray(),
      earL: earLPt.toArray(),
      earR: earRPt.toArray(),
      face: face.toArray(),
      unit,
    };
  }

  return {
    update,
    eye: face,
    frame,
    pawJoints: [joints[J.leftPaw], joints[J.rightPaw], joints[J.hindPaw], joints[J.hindPaw + 1]],
    part,
    sightPoints,
    get unit() { return unit; },
    get pawPress() { return pawPress; },
    get dustBurst() { return dustBurst; },
    get coatSnow() { return coatSnow; },
    get crown() { return regions[1].pt; },
    hit(x, y) { return !!part(x, y, false); },
    attend() { if (poseTime - reactAt >= 2.6) reactAt = poseTime; },
    snapshot() {
      return {
        zones: Object.fromEntries(regions.map(r => [r.name, r.pt.toArray().slice(0, 2)])),
        up, side,
        eye: eyeL.toArray(),
        eyeR: eyeR.toArray(),
        gaze: mat.uniforms.uGaze.value.toArray(),
        nose: nose.toArray(),
        face: face.toArray(),
        tail: tail.toArray(),
        unit, lift, turn, tilt, blink, wag, attention, poseTime,
        headPitch, neckPitch, chestLean, coatSnow, pawPress,
        pawLift: joints[J.leftPaw].elements[13],
        joints: JOINT_COUNT,
        breath: breath?.phase,
      };
    },
    dispose() {
      flakes?.dispose();
      breath?.dispose();
      pup.removeFromParent();
      pup.geometry.dispose();
      mat.dispose();
    },
  };
}
