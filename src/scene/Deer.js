import * as T from 'three';
import {createRandom} from '../utils/random.js';
import {travel,drift} from './SnowBank.js';
import {createBreath} from './DeerBreath.js';

const V=T.Vector3,{smootherstep:ease,smoothstep}=T.MathUtils;
const vs=`attribute float bone,kind;uniform mat4 joints[7];uniform vec4 frame;
varying vec3 coat,N,P;varying float tag;
void main(){mat4 b=joints[int(bone+.5)];vec3 v=(b*vec4(position,1.)).xyz;
 gl_Position=vec4((frame.xy+v.xy*frame.zw)*2.-1.,-.38-v.z*.28,1.);
 N=normalize(mat3(b)*normal);P=position;tag=kind;coat=color;}`;
const fs=`varying vec3 coat,N,P;varying float tag;
float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
void main(){
 vec3 n=normalize(N);vec3 fur=mix(coat,vec3(dot(coat,vec3(.21,.67,.12))),.12);
 float sky=max(0.,dot(n,normalize(vec3(.54,.89,.13))));
 float side=max(0.,dot(n,normalize(vec3(-.82,.54,.63))));
 float rim=pow(1.-clamp(n.z,0.,1.),2.9)*(.10+.90*sky);
 float grain=hash(floor((P.xy+P.z*vec2(.23,.13))*vec2(461.,386.)));
 float strand=hash(floor(vec2(P.x+P.y*.39,P.y)*vec2(293.,61.)+P.z*35.));
 float shade=tag<.5?1.:.79+.21*smoothstep(.1,.55,P.y);
 vec3 c=fur*(vec3(.16,.19,.26)+sky*vec3(.32,.49,.80)+side*vec3(.50,.425,.364))*shade;
 c+=vec3(.16,.25,.39)*rim;
 if(tag<1.5)c*=.75+.25*grain+.22*strand;
 if(tag<.5)c*=.79+.21*smoothstep(-.25,.11,P.y);
 c+=vec3(.004,.007,.012);
 if(tag>1.5&&tag<2.5)c=fur*(.32+.68*side)+vec3(.054,.074,.101)*pow(max(0.,dot(n,normalize(vec3(-.46,.56,.72)))),20.);
 if(tag>2.5)c=fur;
 gl_FragColor=vec4(c,1.);}`;

// Rings follow anatomical sections. Local +Z faces the observer, -X the lake.
function build(){
 const pos=[],norm=[],bones=[],kinds=[],rgb=[],ids=[],rnd=createRandom(91782);
 function add(g,b,c,kind=0){
   const a=g.attributes.position,n=g.attributes.normal,base=bones.length;
   for(let j=0;j<a.count;j++){
     const x=a.getX(j),y=a.getY(j),z=a.getZ(j);
     pos.push(x,y,z);norm.push(n.getX(j),n.getY(j),n.getZ(j));bones.push(b);kinds.push(kind);
     const color=new T.Color(typeof c==='function'?c(x,y,z):c);
     rgb.push(color.r,color.g,color.b);
   }
   for(const i of g.index.array)ids.push(i+base);g.dispose();
 }
 function oval(b,x,y,z,w,h,d,c,roll=0,k=0){
   const small=b===0||w<.011;
   add(new T.SphereGeometry(1,small?7:18,small?5:12).scale(w,h,d).rotateZ(roll).translate(x,y,z),b,c,k);
 }
 function loft(b,rows,vertical,paint){
   const p=[],tri=[],sides=36;
   const path=new T.CatmullRomCurve3(rows.map(([v,o])=>new V(v,o,0)));
   const widths=new T.CatmullRomCurve3(rows.map(([v,o,a,d])=>new V(v,a,d)));
   for(let i=0;i<=(rows.length-1)*4;i++){
     const f=i/((rows.length-1)*4),v=path.getPoint(f),r=widths.getPoint(f);
     for(let j=0;j<sides;j++){
       const angle=2*Math.PI*j/sides,t=v.y+Math.cos(angle)*r.y;
       p.push(vertical?t:v.x,vertical?v.x:t,Math.sin(angle)*r.z);
       if(!i)continue;const a=(i-1)*sides+j,d=(i-1)*sides+(j+1)%sides;
       if(vertical)tri.push(a,a+sides,d,d,a+sides,d+sides);else tri.push(a,d,a+sides,d,d+sides,a+sides);
     }
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(tri);g.computeVertexNormals();add(g,b,paint,b===1?1:0);
 }
 loft(0,[[-.08,-.92,.01,.01],[.14,-.88,.34,.26],[.37,-.79,.412,.32],[.77,-.80,.385,.34],[1.23,-.76,.37,.33],[1.49,-.8,.29,.26],[1.63,-.90,.02,.02]],false,(x,y)=>y>-.437?0x695346:0x84634d);
 loft(1,[[-.43,.05,.25,.25],[-.17,.025,.30,.285],[.06,0,.277,.233],[.31,-.108,.203,.183],[.53,-.216,.149,.128],[.658,-.25,.145,.111],[.747,-.284,.05,.045]],true,(x,y,z)=>x<-.176-y*.331?0xc3b299:x>.06-y*.40?0x685849:0x90755e);
 loft(2,[[-.547,-.188,.028,.037],[-.508,-.191,.078,.083],[-.411,-.166,.085,.091],[-.297,-.113,.096,.099],[-.176,-.056,.137,.125],[-.077,-.026,.177,.157],[.05,-.012,.187,.158],[.143,.006,.153,.119],[.204,.04,.055,.052],[.211,.038,.003,.003]],false,(x,y,z)=>{
   const jaw=-.152+Math.min(x+.13,0)*.225;
   if(y<jaw+.026||x<-.375&&y<-.18)return 0xd0be9e;
   if(x<-.275&&y>-.12+(x+.375)*.45)return 0x765644;
   if(Math.hypot((x+.139)*.8,y-.031)<.091&&Math.abs(z)>.09)return 0x594237;
   return y>.07?0x836348:0xad825c;
 });
 oval(2,-.523,-.174,0,.052,.042,.079,0x231e20,.2,2);
 oval(2,-.448,-.241,0,.076,.032,.068,0xd4c2ab,.185);
 for(const s of [-1,1]){
   oval(2,-.547,-.159,s*.068,.020,.010,.009,0x08090c,.46,2);
   oval(2,-.459,-.218,s*.069,.061,.004,.008,0x291f20,.22,2);
   oval(2,-.116,.068,s*.131,.052,.010,.008,0x94765c,.24);
   oval(2,-.144,-.014,s*.14,.045,.006,.007,0xb39a7b,.25);
   const eye=s>0?5:6;
   oval(eye,0,0,0,.048,.031,.019,0x251d1b,.24,2);
   oval(eye,-.007,0,s*.011,.033,.024,.016,0x150f10,.17,2);
   oval(eye,-.017,.011,s*.026,.005,.004,.004,0xc2d5da,0,3);
   const ear=s>0?3:4;
   loft(ear,[[0,0,.028,.019],[.077,.009,.064,.029],[.176,.009,.088,.033],[.275,-.003,.067,.025],[.351,-.016,.027,.013],[.382,-.023,.002,.001]],true,(x,y,z)=>z>.018&&y>.062?0x503935:y>.316?0x483c35:0xa17d60);
   oval(ear,-.003,.176,.031,.045,.117,.006,0x714f45,.043);
 }
 for(let i=0;i<53;i++){
   const x=rnd.range(.40,1.29),y=-.391-.025*Math.sin((x-.44)*4.3)-.013*rnd();
   oval(0,x,y,rnd.range(.05,.12),.009+rnd()*.021,.004+rnd()*.006,.008,0x8b9caa);
 }
 const g=new T.BufferGeometry();g.setIndex(ids);
 for(const [key,data,size] of [['position',pos,3],['normal',norm,3],['color',rgb,3],['bone',bones,1],['kind',kinds,1]])g.setAttribute(key,new T.Float32BufferAttribute(data,size));
 return g;
}

export function createDeer(e){
 const joints=Array.from({length:7},()=>new T.Matrix4()),frame=new T.Vector4();
 const mat=new T.ShaderMaterial({uniforms:{joints:{value:joints},frame:{value:frame}},vertexColors:true,transparent:true,depthWrite:true,depthTest:true,vertexShader:vs,fragmentShader:fs});
 const deer=new T.Mesh(build(),mat);deer.renderOrder=-884;deer.frustumCulled=false;e.scene.add(deer);
 const q=new T.Quaternion(),angles=new T.Euler(),v=new V(),scale=new V(),nose=new V(),eye=new V();
 function bone(i,parent,x,y,z,rx,ry,rz,sy=1){
   joints[i].compose(v.set(x,y,z),q.setFromEuler(angles.set(rx,ry,rz,'YXZ')),scale.set(1,sy,1));
   if(parent>=0)joints[i].premultiply(joints[parent]);
 }
 const breath=e.params.get('breath')==='off'?null:createBreath(e);
 const aim=new V();
 let lift=0,turn=0,blink=0,ear=0,unit=0,reactAt=-20,attention=0,poseTime=0;
 const pulse=(x,c,w)=>Math.exp(-(((x-c)/w)**2));
 function update(p,t,quiet){
   const w=e.width,h=e.height,vert=1-smoothstep(w/h,.59,1.2);
   unit=Math.min(w*.366,h*.317);const base=drift(1.40,vert);
   frame.set(1.40-travel*p,base+.65*unit/h,unit/w,unit/h);
   poseTime=t;const cycle=t%29.7,dt=t-reactAt;
   const idle=ease(t,2.2,3.1),a=t*.94;
   const dip=.105*pulse(cycle,12.41,1.28)+.065*pulse(cycle,23.12,.91);
   lift=ease(t,.82,2.22);ear=ease(t,.25,.96);
   attention=ease(dt,.18,.96)*(1-ease(dt,1.21,2.64));
   turn=.28+.47*ease(t,1.84,3.19)+idle*(.097*Math.sin(t*.51)+.048*Math.sin(t*.82))+.40*attention;
   blink=1-.96*(pulse(cycle,3.42,.075)+pulse(cycle,8.18,.082)+pulse(cycle,15.6,.093)+pulse(cycle,20.18,.065)+pulse(cycle,27.15,.076));
   const low=1-lift;
   bone(0,-1,0,-.52*(1-ease(t,1.05,2.36))+.012*Math.sin(t*1.87)*idle,0,0,0,0,1+.011*Math.sin(1.87*t)*idle);
   const bend=.58*low+.018*Math.sin(a)*idle+.45*dip;
   bone(1,-1,.29+.115*low,-.694-.51*low,0,0,0,bend,1-.53*low);
   v.set(-.30,.695,.0).applyMatrix4(joints[1]);
   bone(2,-1,v.x,v.y,v.z,-.035,turn,.54*low+.046+.029*Math.sin(a)*idle+dip+.051*attention);
   const twitch=.32*pulse(cycle,6.22,.18)+.24*pulse(cycle,18.46,.26)+.37*pulse(dt,.22,.14);
   bone(3,2,.095,.117,.082,.18,-.17,-1.09+.39*ear+.041*Math.sin(t*1.8)+twitch);
   bone(4,2,.01,.119,-.071,-.14,-.45,.79-.53*ear-.13*pulse(cycle,10.4,.31)+.042*Math.cos(t*1.46));
   for(const s of [-1,1])bone(s>0?5:6,2,-.13,.022,.143*s,0,-.22*s,.18,blink);
   function project(out,i,x,y,z){out.set(x,y,z).applyMatrix4(joints[i]);out.set((frame.x+out.x*frame.z)*w,(1-frame.y-out.y*frame.w)*h,out.z);}
   project(nose,2,-.566,-.193,.048);project(eye,5,0,0,0);project(aim,2,-.85,-.26,.048);
   breath?.update(nose,aim,unit,t,quiet);
 }
 return {update,eye,hit(x,y){return lift>.92&&Math.hypot(x-eye.x,y-eye.y)<.17*unit;},
   attend(){if(poseTime>3.2&&poseTime-reactAt>3.1)reactAt=poseTime;},
   snapshot(){return {eye:eye.toArray(),nose:nose.toArray(),lift,turn,blink,ear,unit,attention,poseTime,breath:breath?.phase,ears:[joints[3].elements.slice(0,12),joints[4].elements.slice(0,12)]};},
   dispose(){breath?.dispose();deer.removeFromParent();deer.geometry.dispose();mat.dispose();}};
}
