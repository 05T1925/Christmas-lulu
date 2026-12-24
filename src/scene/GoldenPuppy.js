import * as T from 'three';
import {J, HZ, HY, eyeX, eyeY, goldenGeometry} from './GoldenCoat.js';
import {travel, drift, restX, puppyScale, lowerBank} from './SnowBank.js';
import {createBreath} from './PuppyBreath.js';
import {gait} from '../core/Trail.js';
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
      p.y -= .047*uPant*chin;
    } else if (part == 4. && kind == 0.) {
      p.z -= .052*(1.-smoothstep(.25,.88,uPant));
    } else if (kind > 4.5) {
      float show = smoothstep(.29,.83,uPant);
      p.z -= .205*(1.-show);
      p.y += .045*(1.-show);
      p.x *= .56+.44*show;
    }
    mat4 joint = joints[int(part)];
    // Let the pads settle into the paw as its sole meets the snow.
    if (kind == 4. && part >= ${J.leftPaw}.) {
      p.y += .023*(1.-smoothstep(.02,.16,joint[3].y+uGroundSlope*joint[3].z));
    }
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
    if (kind == 1.) {
      float side = int(part) == ${J.leftEar} ? -1. : 1.;
      float curl = sin(19.*P.y + 4.*P.z + side*.29);
      coatUV.x = P.x + side*(.29*P.z + .021*curl - .12*P.y);
    }
    if (int(part) == ${J.head}) {
      // Radiate away from the bridge of the nose and curve over the brow.
      float cheek = smoothstep(.124,.28,abs(P.x)) * (1.-smoothstep(-.133,.059,P.y));
      coatUV.x = P.x * (1.+.48*P.y) + .095*P.z + .64*sign(P.x)*cheek*P.y;
    }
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
    bool torso = int(part) == ${J.chest} || int(part) == ${J.pelvis};
    if (torso && uGroundSlope < .055) {
      // Shade the folded belly and bib as one curved surface between the legs.
      vec3 bib = v - joints[${J.chest}][3].xyz;
      float blend = (1.-smoothstep(.014,.055,uGroundSlope))
        * (1.-smoothstep(.09,.28,bib.x)) * (1.-smoothstep(-.15,-.036,bib.y));
      vec3 outward = vec3(bib.x-.04, .52*bib.y, .24);
      n = mix(n,normalize(outward),blend);
      hair = mix(hair,vec3(.99,.76,.427),blend);
      coatUV = mix(coatUV,vec2(bib.x+.34*bib.x*bib.y,bib.y),blend);
    }
    if ((back || torso || (leg && p.y > -.19)) && uGroundSlope > .014) {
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
      float join = leg ? smoothstep(-.19,-.064,p.y) : 1.;
      join *= smoothstep(.014,.055,uGroundSlope);
      if (back) join *= 1.-smoothstep(.135,.22,uGroundSlope)*(1.-smoothstep(-.19,-.075,q.z));
      float ruff = smoothstep(.12,.49,q.y+.17*q.z);
      float belly = smoothstep(.036,.285,q.z-.018*sin(23.*q.y));
      vec3 flank = mix(vec3(.83,.365,.074),vec3(.998,.604,.233),.66*smoothstep(-.08,.27,-q.z));
      flank = mix(flank,vec3(1.,.824,.51),.6*ruff + .38*belly);
      n = mix(n,normalize(outward),join);
      hair = mix(hair,flank,join);
      // The longer guard hairs part around the shoulder and stream back along the ribs.
      float comb = (.48-.31*ruff)*q.z + .025*sin(15.*q.y + 4.*q.z);
      coatUV = mix(coatUV,vec2(q.y+.31*q.x+comb,q.z),join);
    }
    if (int(part) == ${J.tailRoot} && p.y < .11) {
      float join = (1.-smoothstep(-.026,.11,p.y))*smoothstep(.08,.21,uGroundSlope);
      vec3 rump = (joints[${J.back}] * vec4(0.,-.31,.015,1.)).xyz;
      n = mix(n, normalize(v-rump), .89*join);
      hair = mix(hair, vec3(.912,.487,.148), join);
    }
    // Restore continuous brush coordinates across the knee's change of parent.
    if (int(part) == ${J.forearm} || int(part) == ${J.forearm+1} ||
        int(part) == ${J.hock} || int(part) == ${J.hock+1}) coatUV.y -= .275;
    N = normalize(n);
  }`;

const fs = `uniform float uSoftSmile, uWarmSide, uCoatSnow, uStarGlint, uGroundSlope, uFurPhase;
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
    uv.x += .031*wave;
    vec2 lock = uv*vec2(64.,19.);
    float strands = fleck(lock*vec2(2.75,1.33))-.5;
    float detail = 1.-smoothstep(.52,1.85,fwidth(lock.x));
    return 1.+.126*(wave-.5)+.156*(fleck(lock)-.5)+.207*strands*detail;
  }
  // Both margins approach the same crease. The orbital patch follows the
  // curved skull around to its profile, even on a subpixel blink.
  vec3 eye(vec3 coat, vec3 n) {
    bool left = P.x < 0.;
    vec2 q = vec2(abs(P.x) - ${eyeX}, P.y - (${eyeY} + ${HY}));
    float u = q.x / .056;
    float arch = max(0.,1.-u*u);
    float brow = left ? uBrow.x : uBrow.y;
    float browLine = q.y - (.092 + brow - .025*u*u - .017*u);
    float browPatch = exp(-browLine*browLine*1850.-u*u*1.72);
    coat *= mix(vec3(1.),vec3(1.18,1.25,1.32),browPatch);
    float upper = left ? uLids.x : uLids.y;
    float lower = left ? uLids.z : uLids.w;
    float open = clamp((upper-lower)*.69,0.,1.);
    float crease = (.004+.01*(1.-open))*arch + .004*u;
    float arc = sqrt(arch)*(.70+.30*arch);
    float top = crease + .052*upper*arc - .008*u*arch*open;
    float bottom = crease + .051*lower*arc;
    float edge = max(max(q.y-top,bottom-q.y),abs(q.x)-.056);
    float aa = clamp(.48*fwidth(edge),.0009,.0075);
    // Shade the socket outside the moving lid, fading out at both canthi.
    float overhang = 1.-smoothstep(.002,.028,edge);
    coat *= 1.-.34*overhang*(.42+.58*arch);
    float lash = .0018 + .003*smoothstep(-.009,.008,q.y-crease);
    float lashMask = 1.-smoothstep(lash-aa,lash+aa,edge);
    vec3 c = mix(coat,vec3(.052,.023,.014),lashMask*(.31+.69*sqrt(arch)));
    float aperture = (1.-smoothstep(-aa,aa,edge))*smoothstep(.015,.14,open);
    vec2 gaze = vec2(left ? uGaze.x : uGaze.y,uGaze.z);
    vec2 uv = (vec2(left ? -q.x : q.x,q.y)-gaze*vec2(.047,.038))/.056;
    float r = length(uv);
    float iris = smoothstep(.49,.63,r)*(1.-smoothstep(.8,1.05,r));
    vec3 chestnut = mix(vec3(.225,.087,.027),vec3(.041,.015,.007),smoothstep(-.72,.12,uv.y));
    vec3 color = mix(vec3(.012,.005,.008),chestnut,iris);
    // A shaded crescent at the corner reveals the gaze at phone scale.
    color += vec3(.075,.051,.027)*smoothstep(.94,1.19,r)*smoothstep(.56,.95,abs(u));
    color += vec3(.007,.014,.026)*smoothstep(.08,.69,uv.y);
    vec2 image = uv + gaze*.47 + n.xy*.36;
    vec2 delta = image - mix(vec2(-.26,.297),vec2(-.34,.385),uStarGlint);
    float d = length(delta*vec2(.94,1.18));
    float feather = clamp(fwidth(d)*.46,.034,.19);
    float glint = 1.-smoothstep(.104-feather,.104+feather,d);
    // Soft sky above the iris, warm crescent along the wet lower lid.
    float sky = image.y-.43+.34*image.x*image.x;
    color += vec3(.032,.048,.081)*exp(-42.*sky*sky-3.8*image.x*image.x);
    color += vec3(.087,.05,.027)*exp(-pow(abs(q.y-bottom-.004)*249.,2.)-2.6*u*u);
    vec2 point = image-vec2(.27,-.29);
    float glimmer = exp(-164.*dot(point,point));
    float reflected = exp(-39.*pow(abs(r-.77),2.))*smoothstep(.25,.79,-uv.y);
    color += vec3(.078,.038,.011)*reflected;
    // A moving teal streak in the wet surface catches the northern lights.
    float curtain = image.y - .27 - .18*image.x + .08*sin(5.*image.x);
    color += vec3(.009,.036,.043)*exp(-88.*curtain*curtain-2.8*image.x*image.x)*open;
    color *= .34+.66*smoothstep(0.,.038,top-q.y);
    color += smoothstep(.31,.83,open)*(glint*mix(vec3(1.08,1.2,1.32),vec3(1.4,.8,.23),uStarGlint)+glimmer*vec3(.28,.19,.10));
    return mix(c,color,aperture);
  }
  vec3 muzzle(vec3 c) {
    float a = abs(P.x);
    float ly = P.y - (${HY});
    float side = smoothstep(.048,.16,a);
    float smile = uSoftSmile * (P.x > 0. ? .033 : .026) + .013*uPant;
    float lip = ly + .153 + .009*smoothstep(0.,.054,a) - (.01+smile)*side;
    float width = min(.009,max(.0015,fwidth(ly)*.62));
    float gap = .042*uPant*(1.-smoothstep(.024,.132,a));
    float mouth = 1.-smoothstep(.002,.005+width,max(lip,-lip-gap));
    float cleft = (1.-smoothstep(.001,.003+width,a))*smoothstep(-.157,-.148,ly)*(1.-smoothstep(-.116,-.092,ly));
    vec3 inside = mix(vec3(.026,.008,.01),vec3(.121,.022,.025),smoothstep(.005,.052,-lip));
    float ink = max(mouth*(1.-smoothstep(.073,.15,a)),cleft)*smoothstep(.271,.353,P.z);
    float fold = exp(-pow(abs(lip+.009)*42.,2.))*(1.-smoothstep(.076,.15,a));
    float pad = exp(-pow(abs(a-.069)*17.,2.)-pow(abs(ly+.124)*33.,2.));
    c *= 1.+(.12*pad-.31*fold)*smoothstep(.264,.373,P.z);
    return mix(c,inside,ink*mix(.82,1.,uPant));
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
      if (tag > .5 || (part > .5 && part < 1.5) || int(part) == ${J.back}) {
        // Light catches across the locks. Tilt the tangent into the direction
        // of the curl and let the moon pick up the tips as the ear turns.
        float curl = sin(24.*coatUV.x + 6.*coatUV.y);
        vec3 flow = vec3(.29*curl, -1., .19);
        vec3 tangent = flow - n*dot(flow,n);
        float halfAngle = dot(tangent,vec3(-.34,.41,.846)) + .08*curl;
        float guard = .5 + .5 * sin(11.*coatUV.y + 4.*coatUV.x + uFurPhase + .5*curl);
        float sheen = exp(-halfAngle*halfAngle*17.) * min(1.,dot(tangent,tangent)*2.)
          * (.89 + .11*guard) * (1. - .16*uCoatSnow);
        c += vec3(.08,.057,.031)*sheen*lit;
      }
      if (part < 2.5) {
        float shadow = .94-.43*smoothstep(-.045,.197,P.y);
        if (part < 1.5) {
          float bibX = part < .5 ? P.x+.21 : P.x;
          float under = (1.-smoothstep(.075,.272,bibX))*(1.-smoothstep(.22,.36,height));
          shadow = mix(shadow,.19+.65*smoothstep(.003,.345,height),under);
        }
        c *= mix(shadow,1.,smoothstep(.014,.055,uGroundSlope));
      }
      if (part > 2.5 && part < 3.5) {
        float cheek = smoothstep(.166,.32,abs(P.x));
        c *= 1.-.24*cheek*(1.-smoothstep(.09,.24,P.y));
      }
      if (part > 2.5 && part < 4.5) c += hair * vec3(.083,.071,.055) * (1.-lit);
      if (part >= ${J.leftShoulder}. && part < ${J.back}. && (part < ${J.tailRoot}. || part > ${J.tailTip}.)) {
        c *= .83+.17*smoothstep(.015,.17,height);
      }
      c *= .83 + .17*smoothstep(.014,.36,n.z);
      // Cool light at the silhouette, with warm transmission through the fine ear fur.
      vec3 edgeLight = tag > .5 ? vec3(.43,.30,.22) : vec3(.26,.43,.69);
      c += edgeLight*rim;
      if (tag > .5) {
        float fold = .5+.5*sin(P.x*88. + 1.7*sin(P.y*20.) + P.z*29.);
        c *= .906+.18*fold;
        c += vec3(.046,.014,.004)*smoothstep(.21,.4,-P.y);
      }
      c *= mix(.44,1.,smoothstep(-.008,.05,height));
      if (height < .02 && part >= ${J.leftShoulder}.) {
        // Snow obscures the lower edge of a planted toe.
        float packed = 1.-smoothstep(-.018,.012,height+.008*(fleck(coatUV*78.)-.5));
        c = mix(c,vec3(.103,.157,.231),.91*packed);
      }
      if (n.y > .58 && (part < 3.5 || tag > .5 || part >= ${J.tailRoot}.)) {
        float crown = part > 2.5 && part < 3.5 ? smoothstep(.09,.22,P.y) : 1.;
        float flake = speckle(P.xz*84. + P.y*14.);
        float frost = smoothstep(.94,.995,flake)*smoothstep(.58,.89,n.y)*uCoatSnow*crown;
        c = mix(c,vec3(.71,.82,.98),frost);
      }
      if (part > 2.5 && part < 3.5 && P.z > .18) {
        c = muzzle(c);
        c = eye(c,n);
      }
    } else if (tag < 2.5) {
      vec3 h = normalize(vec3(-.33,.52,.91));
      float spec = max(0.,dot(n,h));
      float grain = fleck((P.xy+.43*P.z)*163.);
      float wet = pow(spec,29.)*(.26+grain) + .71*pow(spec,166.);
      c = hair*(.42+.44*max(0.,key)) + vec3(.13,.16,.22)*wet + vec3(.018,.027,.042)*sky;
    } else if (tag < 3.5) {
      float thread = (P.x + .34*P.z)*261.;
      float rib = cos(thread + .36*sin(P.y*228.))*(1.-smoothstep(1.,3.1,fwidth(thread)));
      float fold = smoothstep(-.5,.84,key);
      float stitch = sin(P.y*294. + 2.6*abs(sin(.5*thread))) * (1.-smoothstep(.9,3.,fwidth(P.y)*294.));
      c = hair * mix(vec3(.20,.135,.24), vec3(.73,.72,.76),fold) * (1.+.112*rib+.12*stitch);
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
    } else if (tag > 4.5) {
      float groove = exp(-pow(abs(P.x)*145.,2.))*smoothstep(-.042,-.013,P.y);
      c = hair*(.46+.31*key+.21*smoothstep(-.025,.014,-P.y))*(1.-.36*groove);
      c += vec3(.102,.034,.039)*smoothstep(.11,.75,n.y);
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
      uFurPhase: {value: 0},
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
  const legTurn = new T.Quaternion();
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
    q.setFromUnitVectors(downAxis, direction.normalize()).multiply(legTurn);
    joints[id].compose(xyz.lerpVectors(a, b, .5), q, size.set(1, length / .275, 1));
  }

  // Interpolate joint endpoints first. Scaling a swinging segment around its
  // midpoint would pull the ankle away from a planted paw during the rise.
  function placeLeg(i, front, pose, stride, ground, press, petBody, offer = 0, load = 0) {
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
      // Keep the paw planted while the shoulder blade accepts a quiet lateral
      // weight transfer. The transfer is disabled on the trail, so footpoints
      // and route contact events remain exact.
      upper.set(pawX*.81+.023*offer + .003 * load * sign, .441+.008*pawPress+.026*reach + .010 * load * sign, .151+chestLean);
      knee.set(pawX+.016*offer, .254-press+.078*reach, .237+.42*chestLean-.042*reach);
    } else {
      upper.set(.21 + .15 * sign + .002 * load * sign, .329 + .006 * load * sign, -.224);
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
    // Turn the entire leg around its long axis with the planted paw. This
    // keeps the skin from twisting shut when the puppy turns into profile.
    const foot = joints[paw].elements;
    legTurn.setFromAxisAngle(downAxis, -Math.atan2(foot[8],foot[10]));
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
    ['nose', J.head, 0, -.069 + HY, .464 + HZ, .103, .073],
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
  let previousYaw = null, rootLag = 0, tipLag = 0;
  let trailYawLag = 0, trailYawReady = false;

  function update(p, t, quiet, m = idlePose, star, meteor = null, trail = null) {
    const w = e.width, h = e.height;
    const vert = 1 - smoothstep(w / h, 0.59, 1.2);
    unit = puppyScale(w, h, m.view);
    const base = drift(restX, vert);
    frame.set(restX - travel * p, base - m.view * lowerBank(w, h), unit / w, unit / h);
    const stride = trail?.blend ?? 0;
    const bow = quiet ? 0 : stride * (m.bow ?? 0);
    const pose = bow > .0001 ? gait(trail.phase, bow) : trail?.pose;
    const stand = ease(stride,.018,.587);
    const gaitSway = pose?.sway ?? 0;
    const gaitBeat = pose?.beat ?? 0;
    const walking = (pose?.speed ?? 0) * stride;
    const backPitch = pose ? Math.atan2(pose.shoulder - pose.hip, .67) : 0;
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
    const resetMotion = quiet || t < lastT || t - lastT > .25;
    const dtStep = quiet ? 0 : clamp(t - lastT, 0, 0.12);
    lastT = t;
    poseTime = t;

    // Let the tail root follow a curved route with a short angular lag. The
    // body keeps the path heading while the tail settles behind the turn.
    if (trail && pose) {
      if (!trailYawReady || resetMotion) {
        trailYawLag = pose.yaw;
        trailYawReady = true;
      } else if (dtStep > 0) {
        const delta = Math.atan2(Math.sin(pose.yaw - trailYawLag), Math.cos(pose.yaw - trailYawLag));
        trailYawLag += delta * (1 - Math.exp(-dtStep * 9.5));
      }
    } else {
      trailYawReady = false;
    }

    const dt = quiet ? -20 : t - reactAt;
    const cycle = t % 28.4;

    attention = Math.max(m.hello, envelope(dt, 0, 0.45, 1.22, 2.47));
    const pet = m.pet;
    const petEye = m.petEye ?? pet;
    const petHead = m.petHead ?? pet;
    const petBody = m.petBody ?? pet;
    const nuzzle = m.nuzzle ?? 0;
    const press = Math.abs(nuzzle);
    const look = m.look;
    const glanceBack = m.glanceBack ?? 0;
    const turnBack = m.turnBack ?? 0;
    const lookNeck = m.lookNeck ?? look;
    const lookChest = m.lookChest ?? look;
    const reach = m.reach;
    const shake = m.shake;
    const notice = m.notice ?? 0;
    const offer = (m.offerPaw ?? 0) * (1 - stride);

    const active = Math.max(pet, look, reach, attention, notice * 0.65);
    const focus = Math.max(active, Math.abs(m.eyeX), Math.abs(m.eyeY), m.windowEye ?? 0, stride);
    const idle = ease(t, 1.88, 2.75) * (1 - Math.min(1, focus));
    const sniff = (0.48 * pulse(t, 0.26, 0.115) + 0.58 * pulse(t, 0.65, 0.118)) * (1 - Math.min(1, active));
    const check = quiet ? 0 : idle * (pulse(cycle, 11.4, 1.25) + 0.52 * pulse(cycle, 21.6, 1.05));
    const sway = quiet ? 0 : idle * (0.58 * Math.sin(t * 0.52 + 0.7) + 0.42 * Math.sin(t * 0.31 + 2.1));
    const stanceLoad = quiet ? 0 : idle * (0.64 * Math.sin(t * 0.37 + .8) + 0.36 * Math.sin(t * 0.19 - .4));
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
    const meteorW = !quiet && focus < 0.08 && meteor?.active ? clamp(meteor.weight, 0, 1) : 0;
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
    const chestRoll = -.025 * (m.bodyX ?? 0) + .018 * sway + .012 * stanceLoad - .065 * offer - .026 * nuzzle;
    chestLean = petBody * 0.036 + attention * 0.015;

    neckPitch = 0.21 * low + 0.03 * sniff - 0.04 * attention - 0.095 * reach - lookNeck * (0.14 + 0.16 * Math.max(0.05, up)) + 0.035 * petBody - .04 * press;
    const neckYaw = baseTurn * 0.35 + (targetSide - baseTurn) * 0.34 * lookNeck + 0.11 * (m.bodyX ?? 0) + 0.12 * shake - .17 * targetSide * turnBack;
    const neckRoll = -0.04 * attention + 0.045 * (m.bodyX ?? 0) + 0.05 * shake;

    const lead = m.pathTurn ?? 0;
    const headYawTotal = baseTurn + (-0.02 - baseTurn) * attention + 0.14 * petHead + 0.26 * (m.headX ?? m.x) + 0.34 * shake + 0.04 * reach + look * (targetSide - baseTurn) - .21*lead
      - .76 * targetSide * turnBack;
    turn = headYawTotal;
    const headYawLocal = headYawTotal - chestYaw - neckYaw;

    headPitch = 0.04 + 0.24 * low + 0.035 * sniff + 0.085 * check + 0.010 * inhale
      - 0.055 * attention - 0.11 * (m.headY ?? m.y) - 0.155 * reach
      - look * (0.14 + 0.28 * Math.max(0.06, up)) + .18*lead + .24*turnBack;
    tilt = 0.015 + 0.020 * sway + 0.052 * envelope(t, 1.85, 2.55, 3.05, 4.10)
      - 0.15 * attention - 0.19 * (m.headX ?? m.x) + 0.12 * shake - 0.048 * look - 0.045 * petHead - .104 * nuzzle - .112 * turnBack;

    mat.uniforms.uSoftSmile.value = clamp(m.softSmile ?? 0, 0, 1);
    mat.uniforms.uWarmSide.value = e.evening ? 0.55 + 0.45 * e.evening.uniforms.uDusk.value.w : 1;
    mat.uniforms.uStarGlint.value = clamp(look * 0.85 + (m.light ?? 0) * 0.55, 0, 1);
    const breeze = quiet ? 0 : (e.wind?.state?.air ?? 0);
    mat.uniforms.uFurPhase.value = quiet ? 0 : t * (.48 + .12 * Math.min(1, Math.abs(breeze))) + .14 * inhale + .08 * stanceLoad;

    // 1. Pelvis
    const pelvisGround = (drift(restX + 0.22 * unit / w, vert) - base) * h / unit;
    bind(
      J.pelvis, -1,
      0.21 + 0.012 * sway + 0.004 * stanceLoad + 0.010 * (m.bodyX ?? 0),
      pelvisGround + 0.175 - 0.008 * low,
      -0.18 + chestLean * 0.45,
      0.015 * low,
      0.02 * sway - 0.04 * lookChest,
      0.012 * sway
    );

    // 2. Chest
    bind(
      J.chest, J.pelvis,
      -.21 + .010 * (m.bodyX ?? 0) + .025 * offer + .01 * nuzzle,
      .229 + .009 * inhale + 0.016 * lookChest - 0.018 * low - 0.008 * petBody,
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
      target.makeTranslation(gaitSway,rise+pose.hip,-.21).premultiply(root);
      target.scale(size.set(.44,.51,.56));
      blendJoint(J.pelvis,stand);
      target.makeTranslation(gaitSway,rise+.032+pose.shoulder,.22-.056*bow).premultiply(root);
      target.scale(size.set(.62,.72,.82));
      blendJoint(J.chest,stand);
    }

    // 3. Neck
    const neckExtend = 0.018 * lookNeck + 0.012 * reach - 0.015 * low;
    bind(
      J.neck, J.chest,
      -0.032 + 0.012 * (m.headX ?? m.x) - 0.016 * lookNeck + .022 * nuzzle,
      .176 + neckExtend,
      0.064 + 0.020 * low + 0.024 * petBody + 0.012 * attention,
      neckPitch,
      neckYaw,
      neckRoll
    );

    if (trail) {
      target.makeRotationFromEuler(rotation.set(-backPitch, pose.yaw + .67*trail.lookNeck - .27*(m.windowNeck ?? 0), 0, 'YXZ'));
      target.scale(size.set(.83,1.04,.85));
      target.setPosition(xyz.set(gaitSway,.76+pose.bob+.65*pose.shoulder+.009*inhale-.105*bow,.409-.064*bow).applyMatrix4(root));
      // Apply contact in screen space, even when the body faces down the trail.
      target.elements[12] += .028 * nuzzle;
      blendJoint(J.neck,T.MathUtils.lerp(stride,stand,.55));
    }

    // The knot rests on the outside shoulder. The loose wool trails the stride.
    const clothSwing = .075 * breeze + .12 * shake;
    const scarfTurn = trail ? stride * (1 - .57*trail.lookNeck) : 0;
    bind(J.scarf, J.neck, .206 + .095*scarfTurn, -.107 - .043*stride, .317 - .156*scarfTurn,
      .13 + clothSwing + .103*walking*Math.sin(gaitBeat-.64), .31 + .79*scarfTurn, .09 - .28*tilt + .24*walking);
    bind(J.fringe, J.scarf, .04, -.16, .05, .025 + clothSwing*.62 + .14*walking*Math.sin(gaitBeat-1.52), -.12*shake,
      .035*inhale + .08*breeze + walking*(.21 + .13*Math.sin(gaitBeat-1.24)));

    // 4. Head (occiput pivot)
    bind(
      J.head, J.neck,
      -0.010 + 0.015 * (m.headX ?? m.x) - 0.012 * look + .023 * nuzzle,
      0.156 - 0.022 * low - 0.010 * sniff + 0.008 * attention + 0.012 * look + 0.009 * reach + 0.014 * (m.headY ?? m.y) - 0.012 * petHead + .013 * press,
      0.028 + 0.028 * low + 0.018 * petHead + 0.016 * attention,
      headPitch,
      headYawLocal,
      tilt
    );

    if (trail) {
      const walkingGaze = T.MathUtils.lerp(pose.yaw, -1.245, .73);
      const waitingGaze = pose.yaw + 1.61;
      const gaze = T.MathUtils.lerp(walkingGaze, waitingGaze, trail.look) + .26*(m.headX ?? 0) - .62*towardWindow;
      const pitch = -.085 + .037*pose.speed*Math.sin(gaitBeat-.6) - .44*backPitch + .012*inhale
        + .036*petHead - .09*(m.headY ?? 0) - .04*attention + .11*towardWindow - .045*press;
      const roll = -.09*trail.look - .15*(m.headX ?? 0) - .055*petHead - .11*attention + .235*bow - .12*nuzzle;
      target.makeRotationFromEuler(rotation.set(pitch-.19*bow, gaze, roll, 'ZXY'));
      target.setPosition(xyz.set(gaitSway,.946+pose.bob+.54*pose.shoulder+.009*inhale-.15*bow,.483+.036*walking-.04*bow).applyMatrix4(root));
      target.elements[12] += .06 * nuzzle;
      target.elements[13] += .013 * press;
      blendJoint(J.head,stride);
    }

    joints[J.head].scale(size.set(1.09,1.105,1.04));

    // 5. Lower jaw
    const jawTuck = -0.055 * look;
    const pant = quiet ? 0 : Math.max(offer, .82*attention, walking*.82) * (.93 + .07*Math.sin(7*t));
    mat.uniforms.uPant.value = pant;
    const jawRelax = .184*pant + .020*clamp((m.softSmile ?? 0) - .35, 0, 1);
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
    const squint = clamp(petEye * .87 + notice * .06 + .086*attention, 0, 1);
    const alertLift = -0.12 * clamp(snowEyeFocus + 0.45 * attention + 0.35 * (m.lead * (1 - look)), 0, 1);
    const closeL = Math.max(baseBlinkL, Math.min(1, squint + .17*press - .081*nuzzle));
    const closeR = Math.max(baseBlinkR, Math.min(1, squint + .17*press + .081*nuzzle));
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
    // Subtract the turn already made by the head. Keep the glance in the
    // local eyelid frame when the puppy tips its head toward the hand.
    // The projected right axis collapses in profile. The up axis stays
    // visible over the entire turn, including the sit-to-run blend.
    const head = joints[J.head].elements;
    const gazeRoll = Math.atan2(-head[4], head[5]);
    const yaw = Math.atan2(head[8], head[10]);
    const pitch = Math.atan2(-head[9], Math.hypot(head[8],head[10]));
    if (resetMotion || previousYaw === null) {
      previousYaw = yaw;
      rootLag = tipLag = 0;
    } else if (dtStep > 0) {
      const turn = yaw - previousYaw;
      const velocity = Math.atan2(Math.sin(turn), Math.cos(turn)) / dtStep;
      const drag = Math.tanh(.38 * velocity);
      rootLag = T.MathUtils.damp(rootLag, drag, 16, dtStep);
      tipLag = T.MathUtils.damp(tipLag, rootLag, 8, dtStep);
      previousYaw = yaw;
    }
    const horizontal = gazeYaw + leadEyes - cabinGlance - .118*(m.headX ?? 0)
      + .079*(1-stride)*(1-look)*(1-attention)
      - targetSide*(.48*glanceBack-.24*turnBack);
    const vertical = -gazePitch + .105 - .115*towardWindow - .07*(m.headY ?? 0) - .18*glanceBack;
    const eyeYaw = clamp(horizontal*Math.cos(gazeRoll)+vertical*Math.sin(gazeRoll), -.37, .37);
    const eyePitch = clamp(vertical*Math.cos(gazeRoll)-horizontal*Math.sin(gazeRoll), -.32, .32);
    const convergence = .055 + .145 * snowCrossEye;
    mat.uniforms.uGaze.value.set(
      eyeYaw * (eyeYaw > 0 ? .82 : 1) + convergence,
      eyeYaw * (eyeYaw < 0 ? .82 : 1) - convergence,
      eyePitch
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

      const brow = .024*earPerk - .016*close + .011*snowEyeFocus + .007*earTwitch - .008*sign*attention;
      mat.uniforms.uBrow.value.setComponent(i, brow);
      const seam = -.07 + .095 * petEye;
      const lids = mat.uniforms.uLids.value;
      lids.setComponent(i, T.MathUtils.lerp(.796 - alertLift + .19*eyePitch, seam, close));
      lids.setComponent(i+2, T.MathUtils.lerp(-.704 + .17*eyePitch + .055*attention, seam, close));

      // 2-Stage Ear: ear root responds first, ear tip follows with genuine soft secondary lag
      const nearEar = Math.max(0, sign * nuzzle);
      const earBasePitch = -.38 * pitch + .102*nearEar - sign*.093*rootLag + walking * .138 * Math.sin(gaitBeat - .83 + .21*i) + follow * 0.36 + 0.16 * earDrop - 0.15 * earPerk - 0.12 * earTwitch;
      const earBaseYaw = -sign * (0.09 + 0.11 * earDrop - 0.08 * earPerk) - 0.18 * shake + 0.14 * m.ear;
      const earBaseRoll = -.34 * gazeRoll - .064*rootLag + sign * (follow * 0.28 - 0.18 * earDrop + 0.13 * earPerk + 0.08 * earTwitch + 0.010 * Math.sin(t * 1.42 + i * 1.3)) + 0.14 * m.ear;
      bind(
        J.leftEar + i, J.head,
        .243 * sign,
        .138 - .020 * earDrop + 0.010 * earPerk - .016 * nearEar,
        .047 - .010 * earDrop,
        earBasePitch,
        earBaseYaw,
        earBaseRoll
      );

      // Ear tip child: lags behind ear root + catches subtle forest breeze flutter
      const tipSwing = m.earTipSwing ?? m.ear;
      const windFlutter = breeze * (0.024 + 0.016 * Math.sin(t * 2.6 + i * 1.9));
      const tipPitch = -.13 * pitch - sign*.16*tipLag + walking * .18 * Math.sin(gaitBeat - 1.66 + .21*i) + 0.12 * earTipDrop - 0.08 * earTipPerk + 0.10 * Math.abs(tipSwing) + windFlutter * 0.4;
      const tipRoll = -.16 * gazeRoll - .107*tipLag + sign * (-0.12 * earTipDrop + 0.10 * earTipPerk + 0.14 * earTwitch + 0.012 * Math.sin(t * 1.42 - 0.35 + i * 1.3)) + 0.28 * tipSwing + windFlutter;
      bind(
        J.leftEarTip + i, J.leftEar + i,
        0.078 * sign,
        -0.165,
        0.036,
        tipPitch,
        -0.14 * tipSwing - .096 * tipLag,
        tipRoll
      );

      const pawX = i ? .151 : -.214;
      const ground = (drift(restX + pawX * unit / w, vert) - base) * h / unit;
      placeLeg(i, true, pose, stride, ground, .004 * breathLift + .007 * petBody, petBody, offer, stanceLoad);
      placeLeg(i, false, pose, stride, pelvisGround, 0, 0, 0, stanceLoad);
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
      target.makeRotationX(Math.PI/2 - backPitch);
      target.setPosition(gaitSway,.56+pose.bob+.5*(pose.shoulder+pose.hip)+.009*inhale,0).premultiply(root);
      // The spine fills the space between the shoulders and hips before
      // the seated haunch tucks away.
      blendJoint(J.back,ease(stride,0,.484));
      const tailSwing = .135*Math.sin(3.6*t) + .22*pose.speed*Math.sin(.5*gaitBeat) + wRoot;
      const tailPitch = -1.19 + .29*bow - .19*pose.speed + .053*pose.speed*Math.sin(gaitBeat-.92);
      target.makeRotationFromEuler(rotation.set(tailPitch,trailYawLag+tailSwing,0,'YXZ'));
      target.setPosition(xyz.set(gaitSway,.60+pose.bob+pose.hip,-.453).applyMatrix4(root));
      blendJoint(J.tailRoot,stride);
    }
    // Derive both child poses from the blended root on every frame.
    for (const id of [J.tailMid, J.tailTip]) {
      const mid = id === J.tailMid;
      const wave = mid ? wMid : wTip;
      const roll = .14 * Math.sin(t * 3.6 - (id - J.tailRoot) * .49);
      bind(id, id - 1, mid ? .008 : -.006, mid ? .138 : .148, 0,
        T.MathUtils.lerp(mid ? .14 + .28*wave : .18 + .34*wave,
          (mid ? .16 : .26) + .078*walking*Math.sin(gaitBeat-(mid ? 1.72 : 2.58)), stride),
        (mid ? .12 : .14) * wave,
        T.MathUtils.lerp(mid ? .18 - .30*wave : .22 - .34*wave, roll-.51*wave, stride));
    }
    if (stride > 0) {
      // The seated haunch fills the folded silhouette. Tuck it into the
      // standing spine after deriving the tail so it cannot break the flank.
      joints[J.pelvis].scale(size.setScalar(1 - .34 * stand));
      // Orthographic bank plane, shared with footprints and paw shadows.
      target.makeShear(0,0,0,0,0,-.22*stride);
      for (const joint of joints) joint.premultiply(target);
    }
    project(nose, J.head, 0, -.033 + HY, .457 + HZ);
    project(aim, J.head, -0.08, -0.168 + HY, 0.685 + HZ);
    project(eyeL, J.head, -eyeX, eyeY+HY, .25+HZ);
    project(eyeR, J.head, eyeX, eyeY+HY, .25+HZ);
    project(face, J.head, 0, 0.010 + HY, 0.14 + HZ);
    project(earLPt, J.leftEarTip, -0.04, -0.10, 0.04);
    project(earRPt, J.rightEarTip, 0.04, -0.10, 0.04);
    project(tail, J.tailTip, -0.05, 0.15, 0);

    breath?.update(nose, aim, unit, t, quiet || m.snow >= 0, walking, eyeL, eyeR);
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
