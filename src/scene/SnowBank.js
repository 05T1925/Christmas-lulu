import * as T from 'three';

const {smoothstep,clamp}=T.MathUtils;
export const travel=.71,restX=1.376;
export const puppyScale=(w,h)=>Math.min(w*.37,h*.344);
const prints=[[.725,.042,.62,1],[.814,.078,.29,.90],[.938,.088,.48,.91],[1.043,.126,.36,.78],[1.111,.141,.61,.77],[1.194,.18,.49,.63],[1.259,.192,.78,.61],[1.308,.229,.54,.51],[1.376,.247,.72,.43]];
function unbend(x,p){
  return x-p*(.408+.592*smoothstep(x,.68,1.52));
}
// The camera slide, the projected feet and the snow share a gently
// compressed shelf. Hold the last part of the ridge fixed during the pan.
export function land(x,v,slide){
  const dx=x+slide;
  return drift(dx,v)-slide/travel*(.18-.034*v)*(1-smoothstep(dx,1.045,1.213));
}
export function drift(x,v){
  const rolling=.137*smoothstep(x,.565,.874)+(.16+.115*v)*smoothstep(x,.92,1.38)
    +.031*smoothstep(x,1.401,1.83)+.012*Math.sin(x*18)+.006*Math.sin(47*x+2)+.003*Math.sin(x*106);
  const shelf=.296+.115*v+.071*(x-restX)+.0021*Math.sin((x-restX)*88);
  return T.MathUtils.lerp(rolling,shelf,smoothstep(x,1.135,1.24)*(1-smoothstep(x,1.49,1.603)));
}
const vs=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const fs=`varying vec2 v;uniform vec2 size;uniform float slide,vertical,hovered,weight;
uniform vec4 tracks[9];uniform vec2 rest;
float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
float bank(float x){
 float rolling=.137*smoothstep(.565,.874,x)+(.16+.115*vertical)*smoothstep(.92,1.38,x)+.031*smoothstep(1.401,1.83,x)+.012*sin(x*18.)+.006*sin(47.*x+2.)+.003*sin(x*106.);
 float shelf=.296+.115*vertical+.071*(x-rest.x)+.0021*sin((x-rest.x)*88.);
 return mix(rolling,shelf,smoothstep(1.135,1.24,x)*(1.-smoothstep(1.49,1.603,x)));
}
void main(){
 vec2 p=v+vec2(slide,0.);float x=p.x;
 float depth=bank(x)-v.y-slide/.71*(.18-.034*vertical)*(1.-smoothstep(1.045,1.213,x));
 if(x<.57||depth<-.012)discard;
 float aa=1./size.y;
 vec2 tex=p*size;float grain=hash(floor(tex));float small=noise(tex*.29);float fine=noise(tex*.064);
 depth+=(small-.5)*.003+(fine-.5)*.007;
 float edge=smoothstep(-aa,aa,depth)*smoothstep(.575,.69,x);
 if(edge<.001)discard;
 float slope=noise(vec2(x*11.,v.y*17.+sin(x*23.)*.42));
 float hollow=noise(vec2(28.*x,v.y*65.-x*14.+slope));
 float light=.60+.49*slope+.16*hollow+.05*fine+.07*small+.069*grain;
 light+=.23*exp(-depth*63.);light-=.21*exp(-pow(abs(depth-.045)*28.,2.));
 light-=.36*exp(-pow(abs(x-1.54)*5.,2.)-depth*8.);
 float flank=smoothstep(.98,1.46,x);
 light*=1.-flank*(.32+.11*noise(vec2(x*17.+v.y*4.,v.y*3.)));
 light+=.14*exp(-pow(abs(v.y-.104-.033*sin(x*12.))*39.,2.))*(.5+.5*slope);
 vec3 snow=mix(vec3(.034,.066,.125),vec3(.22,.326,.46),clamp(depth*4.3+.23+slope*.21,.0,1.))*light;
 snow+=vec3(.072,.107,.14)*exp(-abs(depth)*200.)*(.49+.75*fine);
 if(x>1.12){
   // Slate outcrops follow a pair of uneven snow shelves.
   for(int j=0;j<3;j++){
     vec2 origin=j==0?vec2(1.52,.192):j==1?vec2(1.613,.144):j==2?vec2(1.457,.092):vec2(1.203,.069);
     vec2 radius=j==0?vec2(.074,.059):j==1?vec2(.058,.047):j==2?vec2(.035,.023):vec2(.038,.018);
     vec2 r=(p-origin)/radius;r.y+=.14*r.x;
     float rock=max(max(length(r*vec2(1.,.94)),.64-r.y),.68*abs(r.x)+.81*r.y-.22*r.x)+.23*(fine-.5)+.06*grain;
     float cap=smoothstep(.09,.32,r.y+.27*(fine-.5)+.24*r.x);
     snow*=1.-.48*exp(-r.x*r.x*.84-2.8*pow(abs(r.y+.29),2.));
     vec3 shale=vec3(.013,.022,.04)*(.65+fine+.38*grain);
     snow=mix(snow,mix(shale,vec3(.16,.237,.326)*(.73+.34*fine),cap),1.-smoothstep(.90,1.05,rock));
   }
   float streak=noise(vec2(7.*x+v.y*5.,v.y*54.));
   snow*=.94+.11*streak;
 }
 for(int i=0;i<9;i++){
   vec4 b=tracks[i];vec2 q=(v-b.xy)*size/b.w;
   if(abs(q.x)>1.6||abs(q.y)>1.6)continue;
   float s=sin(b.z),c=cos(b.z);q=mat2(c,-s,s,c)*q;
   // Four toe pads curve round a broader, tapered central pad. Leading
   // toes reach further along the trail; a little wind softens each rim.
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
   float d=min(abs(u+.225),abs(u-.129));
   snow*=1.-.43*exp(-d*d*63.-max(depth,0.)*size.y*21./rest.y);
 }
 gl_FragColor=vec4(snow,edge*weight);
}`;
export function createBank(e){
 const marks=prints.map(row=>new T.Vector4(...row));
 const u={tracks:{value:marks},rest:{value:new T.Vector2(restX,0)},size:{value:new T.Vector2()},slide:{value:0},vertical:{value:0},weight:{value:1},hovered:{value:0}};
 const g=new T.PlaneGeometry(2,2),mat=new T.ShaderMaterial({uniforms:u,vertexShader:vs,fragmentShader:fs,depthTest:false,depthWrite:false,transparent:true});
 const mesh=new T.Mesh(g,mat);mesh.renderOrder=-880;mesh.frustumCulled=false;e.scene.add(mesh);
 let w=0,h=0,slide=0,vertical=0;
 function update(p,k){
   if(w!==e.width||h!==e.height){
     w=e.width;h=e.height;u.size.value.set(w,h);vertical=u.vertical.value=1-smoothstep(w/h,.59,1.2);
   }
   const next=travel*p;
   u.rest.value.y=e.params.get('puppy')==='off'||p<=.16 ? 0 : puppyScale(w,h);
   for(let i=0;i<marks.length;i++){
     const m=marks[i],row=prints[i];m.x=unbend(row[0],next);
     const high=land(m.x,vertical,next);
     m.y=Math.min(high-.021,row[1]+p*(.011+.035*vertical)*i/9);
     m.w=clamp(Math.min(w*.033,h*.027),10.4,21)*row[3]*(1-.29*p);
   }
   slide=u.slide.value=next;u.weight.value=smoothstep(k,.43,.98);mesh.visible=k>.43;
 }
 function snow(px,py){return px/w+slide>.616&&1-py/h<land(px/w,vertical,slide)+.005;}
 function hit(px,py,touch){
   if(!snow(px,py))return false;
   for(let i=0;i<3;i++){
     const b=marks[i],dx=px-b.x*w,dy=(1-b.y)*h-py;
     if(Math.hypot(dx,dy*1.13)<(touch?Math.max(23,b.w+8):b.w+3))return true;
   }return false;
 }
 return {update,hit,snow,over(value){u.hovered.value=Number(value);},
   marks(){return marks.map(b=>[b.x*w,(1-b.y)*h,b.w]);},
   dispose(){mesh.removeFromParent();mat.dispose();g.dispose();}};
}
