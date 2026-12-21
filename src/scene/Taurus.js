import * as T from 'three';
import {arcs,catalogue} from '../data/TaurusStars.js';
import {createRandom} from '../utils/random.js';
import {CONFIG} from '../config.js';

// Both stars and ribbons share one tangent plane and one projection. The CPU
// projects the same model-space eye so the input radius stays in CSS pixels.
const common=`uniform float uTime,uPx,uOpacity,uAge,uStrength,uScale,uMatch;
  uniform vec2 uViewport;uniform mat3 uChart;
  vec4 projectStar(vec3 p){vec3 q=uChart*vec3(p.xy,1.);return projectionMatrix*modelViewMatrix*vec4(q.xy,-1.,1.);}`;
const pointsVS=common+`
 attribute vec4 aStar;attribute vec3 aTint;
 varying vec3 tint;varying vec3 lens;
 void main(){
   bool field=position.z<0.;
   vec4 at=field ? projectionMatrix*modelViewMatrix*vec4(position,1.) : projectStar(position);
   gl_Position=at;
   float dt=uAge-aStar.z;
   float pulse=exp(-dt*dt*19.)*step(-1.,aStar.z);
   if(aStar.z==0.) pulse=exp(-pow(abs(uAge-.18)*5.,2.));
   float lit=smoothstep(-.11,.10,dt)*step(-1.,aStar.z)*uStrength;
   float twinkle=1.+(.03+.055*float(field))*sin(uTime*(.43+.45*aStar.w)+aStar.w*143.);
   float diameter=aStar.x*(1.+.26*pulse+.11*lit)*uScale;
   float size=max(2.,diameter*uPx);
   gl_PointSize=size;
   float horizon=smoothstep(-.94,-.64,at.y/max(.01,at.w));
   tint=aTint*aStar.y*twinkle*(1.+1.07*pulse+.51*lit)*uOpacity*horizon;
   if(aStar.z==0.)tint*=uMatch;
   if(aStar.z< -15.)tint*=.20+.79*exp(-pow(abs(uAge-aStar.w*.42-.21)*5.,2.));
   lens=vec3(size,field?1.:0.,min(1.,diameter*uPx/2.));
 }`;
const pointsFS=`varying vec3 tint;varying vec3 lens;
 void main(){
   vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float d=r*r;
   float field=exp(-4.4*d)*lens.z;
   float core=exp(-d*151.)+ .119*exp(-d*23.)+.018*exp(-d*4.);
   float value=mix(core,field,lens.y)*(1.-smoothstep(.76,1.,r));
   gl_FragColor=vec4(tint*value,1.);
 }`;
const pathVS=common+`
 attribute vec3 aEnd;attribute vec4 aStrip;varying vec4 vTrail;
 void main(){
   vec4 a=projectStar(position),b=projectStar(aEnd);
   vec2 v=(b.xy/max(.01,b.w)-a.xy/max(.01,a.w))*.5*uViewport;
   float len=max(.01,length(v));vec2 n=vec2(-v.y,v.x)/len;
   gl_Position=mix(a,b,aStrip.x);
   gl_Position.xy+=n*aStrip.y*gl_Position.w*6./uViewport;
   float part=clamp((uAge-aStrip.z)/(aStrip.w-aStrip.z),0.,1.);
   vTrail=vec4(aStrip.y*3.,(aStrip.x-part)*len,part,step(0.,uAge-aStrip.z));
 }`;
const pathFS=`uniform float uStrength,uOpacity;varying vec4 vTrail;
 void main(){float y=vTrail.x,d=vTrail.y;
   float w=max(.48,.58*fwidth(y));
   float fine=(.55/w)*exp(-y*y/(w*w))*.162+.012*exp(-.55*y*y);
   float tip=exp(-d*d*.076-y*y*.63)*(1.-smoothstep(.88,1.,vTrail.z));
   float tail=exp(-abs(d)*.062-y*y*1.95)*(1.-smoothstep(.89,1.,vTrail.z));
   float intensity=(fine+.64*tip+.23*tail)*(1.-smoothstep(.0,2.,d))*vTrail.w;
   gl_FragColor=vec4(vec3(.54,.72,.92)*intensity*uOpacity*uStrength,1.);
 }`;
const attr=(g,name,a,n)=>g.setAttribute(name,new T.Float32BufferAttribute(a,n));
const byId=Object.fromEntries(catalogue.map(s=>[s.id,s]));
export function createTaurus(e){
  const group=new T.Object3D(),map=new T.Matrix3(),rand=createRandom(CONFIG.seed^0x27007);
  const u={uMatch:{value:1},uTime:{value:0},uPx:{value:e.pixelRatio},uOpacity:{value:0},uAge:{value:-10},uScale:{value:1},uStrength:{value:0},uViewport:{value:new T.Vector2()},uChart:{value:map}};
  const material=(vs,fs)=>new T.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms:u,transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending});
  const g=new T.BufferGeometry(),p=[],a=[],tint=[];
  for(const s of catalogue){
    const warm=s.role==='wake',cluster=s.group==='m45',major=s.arrival>=0;
    const size=warm?41:Math.max(7,29-3.4*s.mag)*(cluster?.90:1);
    const energy=warm?2.45:(major?1.34:cluster?1.12:.55)*Math.pow(1.41,3.5-s.mag);
    p.push(s.x,s.y,0);a.push(size,energy,s.arrival,rand());
    tint.push(...(warm?[1,.285,.078]:cluster?[.40,.67,1.25]:s.kelvin>8000?[.61,.8,1.08]:[.93,.94,1.]));
  }
  // Secondary grain: not part of the catalogue or joining paths.
  for(const [id,n,sigma] of [['alcyone',63,.015],['alpha',29,.021],['gamma',33,.038],['epsilon',24,.033]]){
    const seed=byId[id];
    for(let i=0;i<n;i++){
      const t=rand()*Math.PI*2,r=sigma*Math.sqrt(-Math.log(.001+.997*rand()));
      p.push(seed.x+Math.cos(t)*r,seed.y+Math.sin(t)*r*.77,0);
      a.push(4.2+rand()*6,.035+.29*rand()**2,id==='alpha'?-20:-10,rand());
      tint.push(...(id==='alcyone'?[.37,.61,1.12]:[.84,.87,.96]));
    }
  }
  for(let i=0;i<23500;i++){
    const x=rand.signed()*1.28,y=rand.signed()*.79;
    const band=Math.exp(-36*(y-.24*x-.12)**2),cloud=.52+.24*Math.sin(21*x+6*y)+.24*Math.sin(29*y-4*x);
    if(rand()>.23+.21*cloud+.49*band)continue;
    const power=rand()**5,blue=rand();p.push(x,y,-1);
    a.push(1.08+power*1.85,.026+power*(.28+.29*cloud),-10,rand());tint.push(.66+.28*blue,.81+.10*blue,1.08);
  }
  attr(g,'position',p,3);attr(g,'aStar',a,4);attr(g,'aTint',tint,3);
  const stars=new T.Points(g,material(pointsVS,pointsFS));stars.frustumCulled=false;stars.renderOrder=-920;group.add(stars);
  let paths;
  if(e.params.get('trails')!=='off'){
    const lines=new T.BufferGeometry(),start=[],end=[],strip=[];
    for(const [id,to,t0,t1] of arcs){
      const s=byId[id],d=byId[to];
      for(const [x,y] of [[0,-1],[1,-1],[1,1],[0,-1],[1,1],[0,1]]){
        start.push(s.x,s.y,0);end.push(d.x,d.y,0);strip.push(x,y,t0,t1);
      }
    }
    attr(lines,'position',start,3);attr(lines,'aEnd',end,3);attr(lines,'aStrip',strip,4);
    paths=new T.Mesh(lines,material(pathVS,pathFS));paths.frustumCulled=false;paths.renderOrder=-921;group.add(paths);
  }
  e.scene.add(group);
  let w=0,h=0;const eye=new T.Vector3(),m45=new T.Vector3(),projected=new T.Vector3();
  let shore=-1;
  function fit(lake){
    if(e.width===w&&e.height===h&&lake===shore)return;w=e.width;h=e.height;shore=lake;
    const aspect=w/h,portrait=1-T.MathUtils.smootherstep(aspect,.65,1.27),angle=-.125-.833*portrait;
    const c=Math.cos(angle),s=Math.sin(angle),f=2/e.camera.projectionMatrix.elements[5];
    const k=Math.min((.71+.055*portrait)*aspect/(.474-.157*portrait),(.54+.046*portrait)/(.273+.092*portrait))*f;
    const scale=k*(1-lake*(.275-.10*portrait));
    map.set(c*scale,-s*scale,(.008-.025*portrait)*f,s*scale,c*scale,(.068-.033*portrait+.056*lake)*f,0,0,1);
    u.uViewport.value.set(w,h);u.uPx.value=e.pixelRatio;u.uScale.value=T.MathUtils.clamp(Math.min(w,h)/590,.79,1.17);
  }
  function project(s,out){
    projected.set(s.x,s.y,1).applyMatrix3(map);projected.z=-1;
    projected.applyMatrix4(group.matrixWorld).project(e.camera);
    out.set((1+projected.x)*w*.5,(1-projected.y)*h*.5,projected.z);return out;
  }
  function update(q,opacity,age,strength,match,lake=0){
    u.uMatch.value=match;
    fit(lake);group.position.copy(e.camera.position);group.quaternion.copy(q);group.updateMatrixWorld(true);
    group.visible=opacity>.0001;
    u.uTime.value=e.time;u.uOpacity.value=opacity;u.uAge.value=age;u.uStrength.value=strength;
    if(paths)paths.visible=age>=.21&&strength>.001;
    project(byId.alpha,eye);project(byId.alcyone,m45);
  }
  const count=p.length/3;
  return {update,eye,m45,group,diagnostics(){return {eye:eye.toArray(),m45:m45.toArray(),count,trails:!!paths?.visible,
    chart:Object.fromEntries(catalogue.map(s=>[s.id,project(s,new T.Vector3()).toArray().slice(0,2)]))};},
    dispose(){group.removeFromParent();for(const obj of group.children){obj.geometry.dispose();obj.material.dispose();}}};
}
