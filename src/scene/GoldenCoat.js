import * as T from 'three';
import {createRandom} from '../utils/random.js';

// Local axes: muzzle points +Z, up is +Y, viewer-right is +X.
// The same four chains drive the seated and walking poses.
export const J = {
  pelvis: 0,
  chest: 1,
  neck: 2,
  head: 3,
  jaw: 4,
  leftEar: 5,
  rightEar: 6,
  leftEarTip: 7,
  rightEarTip: 8,
  leftShoulder: 9,
  rightShoulder: 10,
  leftPaw: 11,
  rightPaw: 12,
  tailRoot: 13,
  tailMid: 14,
  tailTip: 15,
  forearm: 16,
  thigh: 18,
  hock: 20,
  hindPaw: 22,
  back: 24,
  scarf: 25,
  fringe: 26,
};

const {smoothstep: s} = T.MathUtils;
const spot = (x, y) => Math.exp(-x * x - y * y);

const honey = 0xe09945;
const cream = 0xffedc7;
const flax = 0xf9c46d;
const earMid = 0xdf943e;
const earDeep = 0xba6329;
export const HZ = .068;
export const HY = -.022;

// The eye and both lids sit on one convex surface, continuous with the
// brow and the cheek. The eye radius is measured along the curved face.
export const eyeX = .143, eyeY = .057;
const skull = [
  [-.235, 0, .095, .003, .004, 0],
  [-.215, 0, .099, .118, .185, .060],
  [-.188, 0, .084, .185, .231, .095],
  [-.156, 0, .054, .232, .257, .136],
  [-.115, 0, .024, .275, .265, .157],
  [-.062, 0, .008, .314, .273, .134],
  [-.005, 0, -.002, .323, .268, .078],
  [ .046, 0, -.011, .318, .269, .027],
  [ .104, 0, -.017, .313, .284, .002],
  [ .165, 0, -.022, .297, .278, 0],
  [ .223, 0, -.023, .253, .235, 0],
  [ .266, 0, -.029, .181, .176, 0],
  [ .291, 0, -.038, .098, .106, 0],
  [ .297, 0, -.041, .002, .002, 0],
].map(([y,x,z,...r]) => [y+HY,x,z+HZ,...r]);

function front(x, y, z, f, extra) {
  if (f <= 0) return z;
  const a = Math.abs(x), ly = y - HY;
  const width = .092 + .094 * (1 - s(ly, -.125, .047));
  const muzzle = extra * Math.exp(-((a / width) ** 2.7));
  const socket = spot((a-eyeX)/.083, (ly-eyeY)/.067);
  const cornea = spot((a-eyeX)/.06, (ly-eyeY)/.048);
  const brow = spot((a-.122)/.091, (ly-.128)/.046);
  const lip = spot((a-.068)/.067, (ly+.133)/.043);
  const cleft = spot(x/.022, (ly+.142)/.043);
  const cheek = spot((a-.217)/.092, (ly+.070)/.080);
  return z + f * (muzzle - .029*socket + .026*cornea + .031*brow + .049*lip - .016*cleft + .033*cheek);
}

function sample(rows, t) {
  const i = Math.min(rows.length - 2, Math.floor(t));
  const v = t - i;
  return rows[i].map((b, k) => {
    const a = rows[Math.max(0, i - 1)][k];
    const c = rows[i + 1][k];
    const d = rows[Math.min(rows.length - 1, i + 2)][k];
    return b + 0.5 * v * (c - a + v * (2 * a - 5 * b + 4 * c - d + v * (3 * (b - c) + d - a)));
  });
}

function faceColor(x, y, z) {
  const a = Math.abs(x), ly = y - HY;
  const face = s(z-HZ, .048, .204);
  const bib = s(-ly + .043*spot(x/.16,0) + .028*spot((a-.089)/.055,(ly+.114)/.09), .032, .123)
    * (1-.61*s(a,.124,.267));
  const blaze = spot(x / (.048 + .20*Math.max(0,-ly)), (ly - .028)/.154);
  const orbit = spot((a-eyeX)/.079, (ly-eyeY)/.067);
  return new T.Color(flax)
    .lerp(new T.Color(honey), .28*s(ly,.086,.32) + .49*s(a,.195,.35))
    .lerp(new T.Color(cream), face*Math.min(1,bib+.29*blaze))
    .lerp(new T.Color(0x8d4927), face*orbit*.76);
}

export function goldenGeometry() {
  const pos = [];
  const norm = [];
  const col = [];
  const binding = [];
  const origin = [];
  const kind = [];
  const indices = [];
  const rng = createRandom(0x70bd22);
  const tint = new T.Color();

  function vertex(x, y, z, nx, ny, nz, color, j, k, skin) {
    // Below the knee the two influences change from thigh/shin to shin/paw.
    // Move into shin coordinates where the knee already has full weight.
    if (skin?.ankle && y < skin.pivot[1]) {
      j = skin.joint;
      y -= skin.pivot[1];
      skin = skin.ankle;
    }
    pos.push(x, y, z);
    norm.push(nx, ny, nz);
    col.push(color.r, color.g, color.b);
    // Child coordinates share the parent axes and start at the rest pivot.
    binding.push(j, skin?.joint ?? j, skin ? skin.weight(y) : 0);
    if (skin) origin.push(...skin.pivot);
    else origin.push(0, 0, 0);
    kind.push(k);
  }

  const normal = new T.Vector3(), flow = new T.Vector3(), tangent = new T.Vector3();
  const start = new T.Vector3(), point = new T.Vector3(), bend = new T.Vector3();
  const rootColor = new T.Color();

  // Comb tapered locks along each surface. Facing follows the local normal,
  // so the same strand is visible when the head turns into profile.
  function groom(j, k, p, n, offset, length, skin) {
    const head = j === J.head, ear = k === 1;
    const tail = j === J.tailRoot || j === J.tailMid;
    const chest = j === J.chest;
    const body = j === J.pelvis || j === J.back
      || j === J.leftShoulder || j === J.rightShoulder
      || j === J.thigh || j === J.hock;
    const density = ear ? .36 : chest || tail ? .39 : head ? .24 : body ? .112 : .073;
    for (let i = 0; i < p.count; i++) {
      if (rng() > density) continue;
      start.fromBufferAttribute(p, i);
      normal.fromBufferAttribute(n, i);
      const {x,y,z} = start;
      const side = Math.sign(x);
      const curl = .36*Math.sin(47*x+22*y+10*z);
      let span = length * rng.range(.69,1.34);
      if (body) span *= 1.14;
      if (head) {
        const cheek = Math.abs(x) > .206 && y < .062 && y > -.201;
        if (cheek) {
          flow.set(side*(.8+.23*curl),-.66,-.42);
          span *= 1.4 + .7*spot((Math.abs(x)-.265)/.05,(y+.105)/.068);
        } else if (y > .14) {
          flow.set(.64+.21*Math.sin(x*27), .46, -.51);
          span *= 1+1.64*spot((x+.057)/.11,(z-.066)/.098);
        } else continue;
      } else if (ear) {
        const outward = j === J.leftEar ? -1 : 1;
        const wisp = s(-y,.13,.35);
        flow.set(.78*curl + outward*(.17-.6*wisp), -1, .21+.34*Math.sin(23*y+6*z));
        span *= .76 + .91*wisp + .23*normal.x*outward;
      } else if (chest) {
        if (y > .12 || normal.y < -.83) continue;
        flow.set(.23*side+curl*.54,-1,.23);
        span *= .47 + .58*s(z,.079,.315);
      } else if (tail) {
        flow.set(-.37*s(y,.098,.358),.96,.27*normal.z+.23+.43*curl);
        span *= (.54+.6*s(normal.z,-.48,.71))*(1-.83*s(y,.318,.437));
      } else if (j === J.back) {
        flow.set(.12*normal.x,-.65,.83);
      } else {
        if (normal.y > .35 || normal.y < -.78) continue;
        flow.set(.26*normal.x+curl,-.94,.21*normal.z);
      }
      flow.normalize();
      tangent.crossVectors(flow, normal);
      if (tangent.lengthSq()<.012) continue;
      tangent.normalize();
      flow.addScaledVector(normal,.37-flow.dot(normal)).normalize();
      const width = span * rng.range(.078, chest || tail ? .16 : .24);
      const a = kind.length;
      rootColor.fromArray(col, 3*(offset+i)).multiplyScalar(rng.range(.92,1.06));
      for (let row=0; row<3; row++) {
        const t = row*.5;
        const radius = row === 0 ? width : .69*width;
        tint.copy(rootColor).multiplyScalar(.95+.14*t);
        bend.copy(normal).addScaledVector(flow,.08*t).normalize();
        for (let edge=-1; edge<=1; edge+=2) {
          point.copy(start).addScaledVector(flow,t*span)
            .addScaledVector(normal,span*(.19*t*(1-t)-.06-.075*t*t))
            .addScaledVector(tangent,(row === 2 ? 0 : edge*radius)+t*t*span*curl*.59);
          vertex(point.x,point.y,point.z,bend.x,bend.y,bend.z,tint,j,k,skin);
          if (row === 2) break;
        }
      }
      indices.push(a,a+1,a+2, a+1,a+3,a+2, a+2,a+3,a+4);
    }
  }

  function append(g, j, paint, k, down = 0, skin) {
    const {position: p, normal: n} = g.attributes;
    const offset = kind.length;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      tint.set(typeof paint === 'function' ? paint(x, y, z) : paint);
      vertex(x, y, z, nx, ny, nz, tint, j, k, skin);
    }
    for (const i of g.index.array) indices.push(i + offset);

    if (down > 0) groom(j, k, p, n, offset, down, skin);
    g.dispose();
  }

  function section(j, rows, paint, {sides = 36, steps = 4, warp, down = 0.013, k = 0, skin} = {}) {
    const p = [], ix = [];
    for (let i = 0; i <= (rows.length - 1) * steps; i++) {
      const [y, cx, cz, w, d, e = 0] = sample(rows, i / steps);
      for (let a = 0; a < sides; a++) {
        const theta = (2 * Math.PI * a) / sides;
        const f = Math.cos(theta);
        let x = cx + Math.sin(theta) * w;
        const z = cz + f * d;
        if (j === J.leftEar || j === J.rightEar) {
          const side = j === J.leftEar ? -1 : 1;
          const fold = s((x-cx)*side,0,.074) * s(y,-.39,-.315) * s(-y,-.045,.108);
          x += side * fold * .009 * Math.sin(43*z + 1.2*Math.sin(18*y));
        }
        p.push(x, y, warp ? warp(x, y, z, f, e) : z);
        if (!i) continue;
        const b = (i - 1) * sides + a;
        const c = (i - 1) * sides + ((a + 1) % sides);
        ix.push(b, c, b + sides, c, c + sides, b + sides);
      }
    }
    const g = new T.BufferGeometry();
    // Close both end rings, including the chest and spine seen from below
    // when the puppy turns from sitting to standing.
    const last = p.length / 3 - sides;
    for (let a = 1; a < sides - 1; a++) {
      ix.push(0, a + 1, a, last, last + a, last + a + 1);
    }
    g.setIndex(ix);
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    append(g, j, paint, k, down, skin);
  }

  function oval(j, x, y, z, rx, ry, rz, c, k = 0, roll = 0, yaw = 0, pitch = 0) {
    const fine = rx > 0.018 || ry > 0.025;
    const g = new T.SphereGeometry(1, fine ? 20 : 12, fine ? 14 : 8);
    g.scale(rx, ry, rz);
    if (pitch) g.rotateX(pitch);
    if (roll) g.rotateZ(roll);
    if (yaw) g.rotateY(yaw);
    g.translate(x, y, z);
    append(g, j, c, k, 0);
  }

  // The top curl shares the lighter tips and direction of the combed crown.
  function forelock(root, middle, tip, width, depth, shade) {
    const curve = new T.QuadraticBezierCurve3(...[root,middle,tip].map(p=>new T.Vector3(...p)));
    const outward = new T.Vector3(0,1,.46).normalize();
    const across = new T.Vector3(), along = new T.Vector3(), surface = new T.Vector3();
    const color = new T.Color(shade);
    const sides = 9, rings = 8;
    for (let i=0; i<=rings; i++) {
      const u = i / rings;
      curve.getPoint(u,start);
      curve.getTangent(u,along);
      across.crossVectors(along,outward).normalize();
      surface.crossVectors(across,along).normalize();
      const radius = (.68 + .36*Math.sin(Math.PI*u)) * (1 - .99*s(u,.19,1));
      for (let k=0; k<sides; k++) {
        const angle = 2*Math.PI*k/sides;
        const x = Math.sin(angle), z = Math.cos(angle);
        point.copy(start).addScaledVector(across,x*width*radius).addScaledVector(surface,z*depth*radius);
        normal.copy(outward).addScaledVector(across,.42*x).addScaledVector(surface,.46*z)
          .addScaledVector(along,.18*u).normalize();
        tint.copy(color).multiplyScalar(.93+.16*u+.035*z);
        const a = kind.length;
        vertex(point.x, point.y, point.z, normal.x, normal.y, normal.z, tint, J.head, 0);
        if (!i) continue;
        const b = k+1===sides ? a-sides+1 : a+1;
        indices.push(a-sides,b-sides,a, b-sides,b,a);
      }
    }
  }

  // 1. PELVIS & HINDQUARTERS (seated stably on snow shelf with integrated tucked haunch)
  section(
    J.pelvis,
    [
      [-0.176, 0.03, -0.02, 0.18, 0.17],
      [-0.145, 0.05, -0.04, 0.327, 0.315],
      [-0.04, 0.04, -0.03, 0.382, 0.375],
      [0.09, -0.01, -0.01, 0.365, 0.357],
      [0.21, -0.08, 0.03, 0.309, 0.311],
      [0.31, -0.14, 0.07, 0.25, 0.26],
      [0.37, -0.17, 0.10, 0.05, 0.05],
    ],
    (x, y, z) =>
      new T.Color(honey)
        .lerp(new T.Color(flax), 0.45 * s(z, -0.08, 0.22))
        .lerp(new T.Color(cream), 0.38 * s(z, 0.08, 0.32))
        .multiplyScalar(0.84 + 0.16 * s(-x, -0.35, 0.25)),
    {
      sides: 48,
      steps: 4,
      down: 0.020,
      warp: (x, y, z, f) => z + 0.065 * spot((x - 0.22) / 0.18, (y + 0.09) / 0.14) * Math.max(0, f + 0.3),
    }
  );

  // A continuous withers-to-rump section for the extended stance, local Y along the spine.
  section(J.back, [
    [-.63,0,0,.002,.004],[-.56,0,.002,.17,.167],[-.44,0,.008,.242,.235],
    [-.29,0,.019,.269,.256],[-.11,0,.025,.234,.244],[.06,0,.018,.244,.268],
    [.19,0,.011,.268,.29],[.34,0,.006,.253,.275],[.46,0,.042,.195,.214],
    [.54,0,.071,.125,.135],[.58,0,.082,.002,.004],
  ],(x,y,z)=>new T.Color(honey).lerp(new T.Color(flax),.75*s(-z,-.11,.24))
    .lerp(new T.Color(cream),.59*s(y,.21,.54)),{sides:48,steps:5,down:.028});

  // 2. CHEST / RIB CAGE
  section(
    J.chest,
    [
      [-0.257, 0.014, -0.02, 0.06, 0.08],
      [-0.21, 0.022, -0.02, 0.215, 0.224],
      [-0.08, 0.012, 0.02, 0.295, 0.29],
      [0.05, 0.00, 0.04, 0.314, 0.309],
      [0.17, -0.02, 0.04, 0.31, 0.31],
      [0.27, -0.03, 0.03, 0.24, 0.24],
      [0.34, -0.03, 0.02, 0.04, 0.04],
    ],
    (x, y, z) =>
      new T.Color(honey)
        .lerp(new T.Color(flax), 0.48 * s(z, -0.12, 0.14))
        .lerp(new T.Color(cream), 0.62 * s(z, 0.04, 0.28))
        .multiplyScalar(1 - 0.14 * s(y, 0.06, 0.30)),
    {
      sides: 54, steps: 5, down: .061,
      warp: (x,y,z,f) => z + Math.max(0,f) * spot(x/.18,(y+.053)/.142)
        * (.038 + .003*Math.sin(61*x + 1.2*Math.sin(22*y))),
    }
  );

  // 3. NECK
  section(
    J.neck,
    [
      [-0.17, 0.015, -0.02, 0.255, 0.250],
      [-0.08, 0.008, 0.00, 0.238, 0.232],
      [0.02, 0.000, 0.012, 0.218, 0.214],
      [0.12, 0.000, 0.020, 0.200, 0.198],
      [0.183, 0.000, 0.028, 0.175, 0.163],
      [0.224, 0.000, 0.035, 0.118, 0.108],
      [0.243, 0.000, 0.041, 0.004, 0.006],
    ],
    (x, y, z) =>
      new T.Color(honey)
        .lerp(new T.Color(flax), 0.52 * s(z, -0.08, 0.14))
        .lerp(new T.Color(cream), 0.50 * s(z, 0.04, 0.20))
        .multiplyScalar(0.88 + 0.12 * s(y, -0.12, 0.16)),
    {sides: 38, steps: 4, down: 0.018}
  );

  section(J.head, skull, faceColor, {sides:96, steps:6, warp:front, down:.022});

  forelock([-.152,.203,.059],[-.064,.317,.062],[.058,.297,.037],.05,.022,0xe7a352);
  forelock([-.099,.212,.139],[.004,.308,.112],[.098,.27,.068],.039,.020,0xf2b963);

  // Short rounded underjaw, tucked behind the two upper flews.
  section(J.jaw, [
    [-.068,0,.206,.012,.015], [-.059,0,.208,.066,.084],
    [-.041,0,.205,.092,.13], [-.019,0,.202,.116,.154],
    [.006,0,.189,.121,.163], [.03,0,.149,.085,.101],
  ], cream, {sides:36,steps:3,down:0});

  // The tongue rests inside the jaw. Its tip rolls over the lower lip
  // only after the mouth opens far enough to show the pink underside.
  section(J.jaw, [
    [-.032,0,.392,.002,.004],[-.029,0,.39,.02,.011],
    [-.02,0,.383,.034,.017],[-.002,0,.375,.043,.022],
    [.016,0,.354,.046,.026],[.025,0,.327,.039,.036],
    [.032,0,.292,.023,.025],[.034,0,.272,.003,.003],
  ],0xef8383,{sides:24,steps:3,k:5,down:0,
    warp:(x,y,z,f)=>z-.006*spot(x/.008,(y+.006)/.024)*Math.max(0,f)});

  section(J.head, [
    [-.118+HY,0,.425+HZ,.005,.008],[-.108+HY,0,.424+HZ,.043,.039],
    [-.083+HY,0,.420+HZ,.074,.055],[-.055+HY,0,.411+HZ,.082,.062],
    [-.034+HY,0,.397+HZ,.072,.058],[-.019+HY,0,.393+HZ,.047,.041],
    [-.014+HY,0,.39+HZ,.003,.002],
  ], 0x3a2527, {
    sides:44, steps:4, k:2, down:0,
    warp: (x, y, z, f) => z - Math.max(0,f) * (
      .016 * spot((Math.abs(x)-.054)/.018, (y-HY+.077)/.014) +
      .004 * spot(x/.007, (y-HY+.105)/.022)),
  });

  // Folded cranberry wool, with a single weighted end trailing from the knot.
  const wool = 0xb34a50;
  section(J.neck, [
    [-.158,0,.024,.27,.295],[-.147,0,.022,.32,.344],
    [-.112,0,.025,.334,.36],[-.075,0,.023,.322,.348],
    [-.059,0,.022,.304,.331],[-.021,0,.017,.31,.329],
    [.015,0,.012,.301,.31],[.046,0,.008,.25,.26],
  ], (x,y) => new T.Color(0x7d172d).lerp(new T.Color(wool), .36+.64*s(Math.abs(y+.059),0,.04)), {
    k:3, down:0, sides:60, steps:4,
    warp:(x,y,z,f) => z+.017*Math.sin(x*11+y*12)*Math.max(0,f),
  });
  oval(J.scarf,0,0,0,.097,.085,.072,wool,3,-.18);
  section(J.scarf, [
    [-.337,.079,.055,.076,.016],[-.324,.081,.056,.081,.024],
    [-.279,.078,.065,.083,.029],[-.196,.049,.057,.08,.031],
    [-.109,.024,.041,.074,.037],[-.042,0,.01,.059,.034],[.008,0,0,.032,.026],
  ], (x,y) => (Math.abs(y+.275)<.016 || Math.abs(y+.232)<.007) ? 0xffedc5 : wool, {
    sides:22,steps:8,down:0,k:3,
    warp:(x,y,z,f)=>z+.009*f*Math.cos(x*65+y*11),
    skin:{joint:J.fringe,pivot:[.04,-.16,.05],weight:y=>s(-y,.062,.246)},
  });
  for (let i=-3;i<=3;i++) {
    oval(J.fringe,.039+.019*i,-.19+.002*i*i,.007,.009,.028,.01,0xe5b590,3,i*.045);
  }

  for (let i=0; i<2; i++) {
    const side = 2*i-1;
    const ear = J.leftEar + i;
    const paw = J.leftPaw + i;
    oval(J.head, .05*side, -.073+HY, .454+HZ, .019, .011, .008, 0x0c070c, 4, .32*side, .61*side);
    // A high fold above the ear canal, a narrow waist and an uneven,
    // forward curling tip. Positions stay in the ear root's rest space.
    section(ear, [
      [-.368,.056*side,.098,.003,.005],[-.351,.062*side,.095,.046,.062],
      [-.314,.095*side,.073,.071,.105],[-.246,.113*side,.039,.073,.128],
      [-.173,.121*side,.004,.078,.145],[-.108,.111*side,-.019,.092,.155],
      [-.034,.074*side,-.031,.116,.148],[.026,.038*side,-.038,.103,.129],
      [.061,-.018*side,-.044,.069,.081],[.079,-.065*side,-.049,.002,.003],
    ],(x,y,z)=>new T.Color(earDeep).lerp(new T.Color(earMid),s(y,-.37,-.083))
      .lerp(new T.Color(honey),s(y,-.073,.061)*.87)
      .multiplyScalar(.57+.43*s(x*side+.15*z,-.02,.129)),{
      sides:40, steps:4, down:.037, k:1,
      skin:{joint:J.leftEarTip+i,pivot:[.078*side,-.165,.036],weight:y=>s(-y,.075,.29)},
      warp:(x,y,z,f)=>z+Math.max(0,f)*(.015*Math.sin(59*x*side+1.2*Math.sin(21*y+.31*side))
        +.041*spot((x*side-.054)/.046,(y+.102)/.146)
        -.022*spot((x*side-.122)/.027,(y+.163)/.123)),
    });

    // The elbow and hock share a ring of vertices with the upper leg. Both
    // chains use .275 bone lengths with their local origins at the midpoints.
    for (const front of [true,false]) {
      const upper = (front ? J.leftShoulder : J.thigh) + i;
      const lower = (front ? J.forearm : J.hock) + i;
      const width = front ? .116 : .137;
      const ankle = {
        joint: front ? paw : J.hindPaw + i,
        pivot: [0,-.1375-.085,0],
        weight: y => 1-s(y,-.173,-.068),
      };
      const foot = front ? [
        [-.029,0,.019,.024,.032],[-.011,0,.025,.095,.115],
        [.032,0,.018,.102,.119],[.068,0,.008,.089,.095],
      ] : [
        [-.016,0,.034,.041,.057],[-.003,0,.030,.078,.105],
        [.033,0,.021,.088,.112],[.066,0,.012,.079,.090],
      ];
      section(upper, [
        ...foot.map(([y,...ring]) => [y+ankle.pivot[1]-.275,...ring]),
        [-.397,0,.001,.073,.073],[-.352,0,0,.068,.071],
        [-.285,0,0,front ? .074 : .064,.070],[-.208,0,0,.078,.085],[-.130,0,0,.094,.102],
        [-.056,0,0,width,.13],[.071,-.023*side,0,width*1.08,front ? .134 : .163],
        [.155,-.057*side,0,width,.134],[.212,-.082*side,0,.058,.066],[.233,-.094*side,0,.005,.008],
      ],(x,y)=>new T.Color(cream).lerp(new T.Color(flax),s(y,-.4,-.12))
        .lerp(new T.Color(honey),(front ? .41 : .66)*s(y,-.1,.158)),{
        sides:28,steps:3,down:.017,
        skin:{joint:lower,pivot:[0,-.275,0],weight:y=>s(-y,.052,.226),ankle},
      });
    }

    // The bottom of the front paw turns toward the viewer when offered.
    oval(paw,0,-.022,.011,.054,.014,.047,0x663837,4);
    for (const [tx, ty, tz, rx, ry, rz] of [
      [-0.061, 0.021, 0.082, 0.034, 0.034, 0.048],
      [-0.022, 0.026, 0.106, 0.037, 0.039, 0.052],
      [0.022, 0.026, 0.106, 0.037, 0.039, 0.052],
      [0.061, 0.021, 0.082, 0.034, 0.034, 0.048],
    ]) {
      oval(paw,tx,ty,tz,rx,ry,rz,cream,0,-.08*Math.sign(tx));
      oval(paw,tx,-.014,tz,.016,.013,.022,0x945150,4,0,.13*Math.sign(tx));
    }

    for (const [v, a] of [[3.78,.083], [3.98,.117], [3.47,.105]]) {
      const r = sample(skull,v);
      const x = a * side, f = Math.sqrt(1 - (x/r[3])**2);
      const z = front(x,r[0],r[2]+r[4]*f,f,r[5]);
      oval(J.head,x,r[0],z,.0046,.0038,.004,0xbe8251);
    }
  }

  section(J.tailRoot, [
    [-.124,0,0,.083,.090],[-.036,0,.002,.106,.114],
    [.057,.004,.008,.098,.108],[.128,.008,0,.087,.084],[.224,.005,0,.088,.08],
  ],honey,{sides:26,down:.053,skin:{joint:J.tailMid,pivot:[.008,.138,0],weight:y=>s(y,.047,.19)}});
  section(J.tailMid, [
    [.027,0,0,.085,.078],[.082,-.002,.004,.093,.089],
    [.151,-.009,.011,.102,.106],[.234,-.021,.024,.108,.116],
    [.316,-.044,.029,.084,.096],[.39,-.081,.03,.048,.062],[.448,-.119,.023,.003,.004],
  ], (x,y,z)=>new T.Color(honey).lerp(new T.Color(flax),s(y+.18*z,.09,.33))
    .lerp(new T.Color(cream),.78*s(y+.38*z,.241,.45)),{
    sides:30, steps:5, down:.077,
    warp:(x,y,z,f)=>z+.008*f*Math.sin(x*65+y*26)*s(y,.055,.24),
    skin:{joint:J.tailTip,pivot:[-.006,.148,0],weight:y=>s(y,.09,.23)},
  });

  const g = new T.BufferGeometry();
  g.setIndex(indices);
  for (const [key, arr, n] of [
    ['position', pos, 3],
    ['normal', norm, 3],
    ['color', col, 3],
    ['binding', binding, 3],
    ['origin', origin, 3],
    ['kind', kind, 1],
  ]) {
    g.setAttribute(key, new T.Float32BufferAttribute(arr, n));
  }
  return g;
}
