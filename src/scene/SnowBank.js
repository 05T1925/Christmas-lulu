import * as T from 'three';

const {smoothstep, clamp} = T.MathUtils;
export const travel = 0.71, restX = 1.376;
export const puppyScale = (w, h, view = 0) => Math.min(w * 0.405, h * 0.37) * (1 - 0.105 * view);
export const lowerBank = (w, h) => 0.064 + 0.039 * (1 - smoothstep(w / h, 0.59, 1.2));

// Inverse of the footprint projection, relative to the camera at the first step.
export function groundOffset(out, route) {
  if (!route) return out.set(0, 0, 0);
  const {frame, pose, blend} = route;
  const offsetX = pose.point.x * frame.z + .666 - frame.x;
  const offsetY = -.22 * pose.point.z * frame.w + .205 - frame.y;
  return out.set(blend, blend * offsetX, blend * offsetY);
}

const prints = [
  [0.725, 0.042, 0.62, 1], [0.814, 0.078, 0.29, 0.90], [0.938, 0.088, 0.48, 0.91],
  [1.043, 0.126, 0.36, 0.78], [1.111, 0.141, 0.61, 0.77], [1.194, 0.18, 0.49, 0.63],
  [1.259, 0.192, 0.78, 0.61], [1.308, 0.229, 0.54, 0.51], [1.376, 0.247, 0.72, 0.43],
];

function unbend(x, p) {
  return x - p * (0.408 + 0.592 * smoothstep(x, 0.68, 1.52));
}

export function land(x, v, slide) {
  const dx = x + slide;
  const bank = drift(dx, v) - (slide / travel) * (0.18 - 0.034 * v) * (1 - smoothstep(dx, 1.045, 1.213));
  const ramp = .381 * smoothstep(dx, .858, 1.244) + .04 * (dx - 1.17)
    + .007 * Math.sin(26 * dx) + .003 * Math.sin(79 * dx);
  const portrait = v * smoothstep(slide, .35, travel) * (1 - smoothstep(dx, 1.16, 1.235));
  return T.MathUtils.lerp(bank, ramp, portrait);
}

export function drift(x, v) {
  const rolling = 0.137 * smoothstep(x, 0.565, 0.874)
    + (0.16 + 0.115 * v) * smoothstep(x, 0.92, 1.38)
    + 0.031 * smoothstep(x, 1.401, 1.83)
    + 0.012 * Math.sin(x * 18) + 0.006 * Math.sin(47 * x + 2) + 0.003 * Math.sin(x * 106);
  const shelf = 0.296 + 0.115 * v + 0.071 * (x - restX) + 0.0021 * Math.sin((x - restX) * 88);
  return T.MathUtils.lerp(rolling, shelf, smoothstep(x, 1.135, 1.24) * (1 - smoothstep(x, 1.49, 1.603)));
}

const vs = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const fs = `varying vec2 v;uniform vec2 size;uniform float slide,vertical,hovered,weight;
uniform vec4 tracks[9];uniform vec2 rest;uniform float lowering,clock,auroraGlow,pawPress,offerPaw,stillMode;
uniform vec3 trail;
float pawDistance(float x){return min(abs(x+.214),abs(x-.151));}
float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
float bank(float x){
 float rolling=.137*smoothstep(.565,.874,x)+(.16+.115*vertical)*smoothstep(.92,1.38,x)+.031*smoothstep(1.401,1.83,x)+.012*sin(x*18.)+.006*sin(47.*x+2.)+.003*sin(x*106.);
 float shelf=.296+.115*vertical+.071*(x-rest.x)+.0021*sin((x-rest.x)*88.);
 return mix(rolling,shelf,smoothstep(1.135,1.24,x)*(1.-smoothstep(1.49,1.603,x)));
}
void main(){
 vec2 pixel=fwidth(v);
 vec2 p=v+vec2(slide,lowering);float x=p.x;
 float height=bank(x)-slide/.71*(.18-.034*vertical)*(1.-smoothstep(1.045,1.213,x));
 float ramp=.381*smoothstep(.858,1.244,x)+.04*(x-1.17)+.007*sin(26.*x)+.003*sin(79.*x);
 float portrait=vertical*smoothstep(.35,.71,slide)*(1.-smoothstep(1.16,1.235,x));
 float depth=mix(height,ramp,portrait)-p.y;
 float ridge=.247-.031*vertical+.012*sin(9.*v.x+trail.y)+(.10+.064*vertical)*smoothstep(.12,.50,v.x);
 depth=mix(depth,ridge-v.y,trail.x);
 p+=trail.yz;
 if(x<.57||depth<-.012)discard;
 float aa=1./size.y;
 float seated=1.-smoothstep(.08,.66,trail.x);
 float load=seated;
 if(rest.y>0.){
   float u=(x-rest.x)*size.x/rest.y;
   float pad=pawDistance(u);
   load*=1.+offerPaw*mix(-.81,.17,smoothstep(-.08,.02,u));
   float press=load*(1.+.18*pawPress);
   depth+=rest.y/size.y*(.025*press*exp(-pow(abs(pad-.107)*36.,2.))-.016*press*exp(-pad*pad*205.));
 }
 vec2 tex=p*size;float grain=hash(floor(tex));float small=noise(tex*.29);float fine=noise(tex*.064);
 depth+=(small-.5)*.003+(fine-.5)*.007;
 float edge=smoothstep(-aa,aa,depth)*smoothstep(.575,.69,x);
 if(edge<.001)discard;
 float slope=noise(vec2(p.x*11.,p.y*17.+sin(p.x*23.)*.42));
 float hollow=noise(vec2(28.*p.x,p.y*65.-p.x*14.+slope));
 float crest=p.y-.026*sin(6.2*p.x+.62*slope)-.015*sin(13.4*p.x)-.007*hollow;
 float driftLine=noise(vec2(p.x*5.3,crest*42.));
 float light=.60+.40*slope+.14*hollow+.05*fine+.07*small+.069*grain;
 light+=.17*driftLine+.06*smoothstep(.74,.95,driftLine);
 // Sample the same wind-packed surface towards the moon. A raised lip
 // catches light on one side and shades the sheltered side of the drift.
 vec2 wind=vec2(4.8*p.x+3.*crest,22.*crest+.22*slope);
 float soft=.061+dot(pixel,vec2(4.8,22.));
 float rise=smoothstep(.53-soft,.53+soft,noise(wind));
 float lee=smoothstep(.53-soft,.53+soft,noise(wind+vec2(-.043,.16)));
 float exposure=smoothstep(.012,.060,depth)*(.26+.74*driftLine);
 float relief=rise-lee;
 light+=exposure*(.24*relief+.20*max(relief,0.)+.03*rise);
 light+=.23*exp(-depth*63.);light-=.21*exp(-pow(abs(depth-.045)*28.,2.));
 light-=.36*exp(-pow(abs(x-1.54)*5.,2.)-depth*8.);
 float flank=smoothstep(.98,1.46,x);
 light*=1.-flank*(.32+.11*noise(vec2(p.x*17.+p.y*4.,p.y*3.)));
 light+=.14*exp(-pow(abs(crest-.104)*39.,2.))*(.5+.5*slope);
 vec3 snow=mix(vec3(.034,.066,.125),vec3(.22,.326,.46),clamp(depth*4.3+.23+slope*.21,.0,1.))*light;
 snow+=vec3(.072,.107,.14)*exp(-abs(depth)*200.)*(.49+.75*fine);

 // Subtle winter-night aurora snow wash + distant warm hearth edge tint on the lake-facing slope
 float slopeFace=smoothstep(.0,.095,depth)*(1.-smoothstep(.09,.28,depth));
 float lakeRim=smoothstep(.60,.92,x)*(1.-smoothstep(1.22,1.56,x));
 snow+=vec3(.028,.078,.092)*auroraGlow*(.38+.62*slope)*slopeFace;
 snow+=vec3(.032,.018,.009)*lakeRim*exp(-abs(depth-.014)*48.)*(.45+.55*fine);

 // Restrained moonlit snow micro-glints: sparse ice crystal facets twinkling gently in grazing light
 vec2 cell=floor(tex*.42);
 float h1=hash(cell);
 if(h1>.9925){
   vec2 local=fract(tex*.42)-.5;
   float facet=exp(-dot(local,local)*22.);
   float phase=stillMode>.5 ? .55 : (.5+.5*sin(clock*(1.15+1.45*fract(h1*97.))+h1*628.+slide*24.));
   float glint=pow(phase,7.)*facet*smoothstep(.005,.045,depth)*(1.-flank*.65);
   snow+=mix(vec3(.34,.48,.66),vec3(.38,.66,.68),auroraGlow*.55)*glint*(.42+.55*auroraGlow);
 }

 if(p.x>1.12){
   for(int j=0;j<3;j++){
     vec2 origin=j==0?vec2(1.52,.192):j==1?vec2(1.613,.144):vec2(1.457,.092);
     vec2 radius=j==0?vec2(.074,.059):j==1?vec2(.058,.047):vec2(.035,.023);
     radius.y*=1.-.44*vertical;
     vec2 r=(p-origin)/radius;r.y+=.14*r.x;
     float rock=max(max(length(r*vec2(1.,.94)),.64-r.y),.68*abs(r.x)+.81*r.y-.22*r.x)+.23*(fine-.5)+.06*grain;
     float cap=smoothstep(.01,.29,r.y+.27*(fine-.5)+.20*r.x);
     snow*=1.-.32*exp(-r.x*r.x*.84-2.8*pow(abs(r.y+.29),2.));
     float plane=smoothstep(-.38,.23,r.y-.34*r.x+.26*fine);
     vec3 shale=mix(vec3(.035,.059,.101),vec3(.094,.143,.192),plane)*(.7+.46*fine+.19*grain);
     float lip=exp(-abs(rock-.83)*10.)*smoothstep(.08,.49,r.y);
     vec3 powder=vec3(.19,.268,.35)*(.76+.34*fine+.17*lip);
     snow=mix(snow,mix(shale,powder,cap),1.-smoothstep(.90,1.05,rock));
   }
   float streak=noise(vec2(7.*p.x+p.y*5.,p.y*54.));
   snow*=.94+.11*streak;
 }
 for(int i=0;i<9;i++){
   vec4 b=tracks[i];vec2 q=(v-b.xy)*size/b.w;
   if(abs(q.x)>1.6||abs(q.y)>1.6)continue;
   float s=sin(b.z),c=cos(b.z);q=mat2(c,-s,s,c)*q;
   q.y+=.035*(small-.5);float a=abs(q.y)*1.22;
   float inner=length(vec2((q.x-.61)*.80,a-.224))-.177;
   float outer=length(vec2((q.x-.295)*.86,a-.612))-.164;
   float pad=length(vec2(q.x+.333+.105*exp(-a*a*19.),a*(.79+.31*q.x)))-.39;
   float d=min(pad,min(inner,outer))+.038*(grain-.5)+.024*(small-.5);
   float blur=clamp(.63/b.w,.04,.16);
   float cavity=1.-smoothstep(-blur,blur,d);
   snow*=1.-cavity*(.66+.12*q.x+.047*grain);
   snow+=vec3(.126,.185,.25)*exp(-pow(abs(d-.075)*10.,2.))*(.34+.18*q.y+.31*small+.32*hovered);
 }
 if(rest.y>0. && depth<.14){
   float u=(x-rest.x)*size.x/rest.y;
   float d=pawDistance(u);
   float z=max(depth,0.)*size.y/rest.y;
   float toes=load*(.69+.11*pawPress)*exp(-d*d*87.-z*17.);
   float haunch=.51*exp(-pow(abs(u-.39)*4.6,2.)-z*19.);
   float body=.26*exp(-pow(abs(u-.11)*2.2,2.)-z*7.);
   snow*=(1.-toes)*(1.-seated*(haunch+body));
   snow+=vec3(.049,.082,.12)*exp(-pow(abs(d-.114)*46.,2.)-z*32.)*(.5+fine)*(1.+.16*pawPress)*load;
 }
 gl_FragColor=vec4(snow,edge*weight);
}`;

export function createBank(e) {
  const marks = prints.map(row => new T.Vector4(...row));
  const u = {
    tracks: {value: marks},
    rest: {value: new T.Vector2(restX, 0)},
    size: {value: new T.Vector2()},
    slide: {value: 0},
    vertical: {value: 0},
    weight: {value: 1},
    hovered: {value: 0},
    lowering: {value: 0},
    clock: {value: 0},
    auroraGlow: {value: 0},
    pawPress: {value: 0},
    offerPaw: {value: 0},
    trail: {value:new T.Vector3()},
    stillMode: {value: 0},
  };
  const g = new T.PlaneGeometry(2, 2);
  const mat = new T.ShaderMaterial({uniforms: u, vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false, transparent: true});
  const mesh = new T.Mesh(g, mat);
  mesh.renderOrder = -880;
  mesh.frustumCulled = false;
  e.scene.add(mesh);
  let w = 0, h = 0, slide = 0, vertical = 0;

  function update(p, k, view = 0, aurora = 0, press = 0, route = null, offerPaw = 0) {
    if (w !== e.width || h !== e.height) {
      w = e.width; h = e.height;
      u.size.value.set(w, h);
      vertical = u.vertical.value = 1 - smoothstep(w / h, 0.59, 1.2);
    }
    const next = travel * p;
    if (k > 0.025 && k < 0.35 && !mesh.userData.warmed) {
      mesh.userData.warmed = true;
      e.post.prepareLocal(mesh);
    }
    u.lowering.value = lowerBank(w, h) * view;
    u.rest.value.y = e.params.get('puppy') === 'off' || p <= 0.16 ? 0 : puppyScale(w, h, view);
    const blend = route?.blend ?? 0;
    mesh.renderOrder = route ? -885 : -880;
    groundOffset(u.trail.value, route);
    if (blend >= .66) u.rest.value.y = 0;
    u.clock.value = e.time;
    u.auroraGlow.value = e.params.get('snowGlint') === 'off' ? 0 : aurora;
    u.pawPress.value = press;
    u.offerPaw.value = offerPaw;
    u.stillMode.value = Number(e.reducedMotion || e.paused || e.freezeTime);
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i], row = prints[i];
      m.x = unbend(row[0], next);
      m.x += blend*1.3;
      const high = land(m.x, vertical, next);
      m.y = Math.min(high - 0.021, row[1] + p * (0.011 + 0.035 * vertical) * i / 9) - u.lowering.value;
      m.w = clamp(Math.min(w * 0.033, h * 0.027), 10.4, 21) * row[3] * (1 - 0.29 * p);
    }
    slide = u.slide.value = next;
    u.weight.value = smoothstep(k, 0.43, 0.98);
    mesh.visible = k > 0.43;
  }

  function snow(px, py) {
    return px / w + slide > 0.616 && 1 - py / h + u.lowering.value < land(px / w, vertical, slide) + 0.005;
  }
  function hit(px, py, touch) {
    if (!snow(px, py)) return false;
    for (let i = 0; i < 3; i++) {
      const b = marks[i], dx = px - b.x * w, dy = (1 - b.y) * h - py;
      if (Math.hypot(dx, dy * 1.13) < (touch ? Math.max(23, b.w + 8) : b.w + 3)) return true;
    }
    return false;
  }

  return {
    update, hit, snow,
    over(value) { u.hovered.value = Number(value); },
    marks() { return marks.map(b => [b.x * w, (1 - b.y) * h, b.w]); },
    dispose() { mesh.removeFromParent(); mat.dispose(); g.dispose(); },
  };
}
