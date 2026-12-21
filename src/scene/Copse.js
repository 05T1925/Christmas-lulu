import * as T from 'three';
import {createRandom} from '../utils/random.js';

export function createCopse(e){
 const rand=createRandom(94312),pos=[],colors=[];
 function point(x,y,c){pos.push(x,y,0);colors.push(.51*c,.76*c,1.2*c);}
 function stroke(x,y,X,Y,w,b,c){
   const a=Math.atan2(Y-y,X-x),dx=-Math.sin(a),dy=Math.cos(a);
   point(x+dx*w,y+dy*w,c);point(x-dx*w,y-dy*w,c*.6);point(X+dx*b,Y+dy*b,c);
   point(X+dx*b,Y+dy*b,c);point(x-dx*w,y-dy*w,c*.6);point(X-dx*b,Y-dy*b,c*.7);
 }
 function spruce(x,y,H,s){
   stroke(x,y,x-.012*H,y+H,.019*H,.001,.017);
   const tiers=rand.range(28,41)|0;
   for(let i=0;i<tiers;i++){
     const t=.095+.89*(i+rand()*.68)/tiers,X=x-.012*H*t,Y=y+t*H;
     for(const sign of [-1,1]){
       const L=H*(1.095-t)*rand.range(.135,.24),droop=rand.range(.32,.79);
       for(let j=0;j<11;j++){
         const a=j/11,u=X+sign*a*L,v=Y-L*(droop*a+.08*Math.sin(4*a)),w=L*(1.2-a)*.16;
         stroke(u,v,u+sign*.12*L,v-.045*L,w,.76*w,.012*s);
         const n=rand.range(.65,1.35);
         stroke(u,v+.74*w,u+sign*.17*L,v+w*.24,.56*w*n,.16*w,s*rand.range(.074,.171));
         stroke(u,v,u+sign*.10*L,v-w*rand.range(.8,1.9),.42*w,0,.019*s);
       }
     }
   }
 }
 for(const [x,y,h,l] of [[1.105,.105,.32,.69],[1.16,.14,.41,.52],[1.23,.13,.293,.55],[1.345,.147,.343,.47],[1.46,.13,.488,.84],[1.51,.12,.61,.66],[1.556,.08,.86,1.13],[1.60,.11,.79,1.]])spruce(x,y,h,l);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const u={p:{value:0},v:{value:0},wind:{value:0}};
 const mat=new T.ShaderMaterial({uniforms:u,vertexColors:true,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthTest:false,depthWrite:false,
 vertexShader:`uniform float p,v,wind;varying vec3 tint;
 void main(){vec2 a=position.xy;a.x-=.58*p; a.y+=v*.113; a.x+=.003*wind*a.y;
 tint=color+vec3(.009,.016,.033)*(1.-smoothstep(.19,.84,a.y));gl_Position=vec4(a*2.-1.,0.,1.);}`,
 fragmentShader:`varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}`});
 const mesh=new T.Mesh(g,mat);mesh.renderOrder=-886;mesh.frustumCulled=false;e.scene.add(mesh);
 // One foreground batch: grass stalks, bark and low boughs. The trunk
 // occupies the outer edge of the clearing, in front of the haunches.
 pos.length=colors.length=0;
 for(const [x,y] of [[1.48,.166],[1.571,.137],[1.621,.086],[1.36,.053],[1.42,.078]]){
   for(let i=0;i<11;i++){
     const u=x+rand.signed()*.021,v=y+rand.signed()*.008,d=rand.signed()*.024,h=rand.range(.012,.063);
     stroke(u,v,u+d*.26,v+h*.59,.0013,.00072,.025);
     stroke(u+d*.26,v+h*.59,u+d,v+h,.00083,.00034,.038);
     if(i%3===0)stroke(u+d,v+h,u+d+.003,v+h+.004,.0013,.00041,.15);
   }
 }
 stroke(1.696,.123,1.733,1.09,.041,.022,.009);
 stroke(1.66,.16,1.712,1.03,.004,.003,.052);
 for(let i=0;i<33;i++){
   const y=.128+i*.027,x=1.69+.041*y+rand.signed()*.019;
   stroke(x,y,x+.005,y+.052,.001,.0016,rand.range(.014,.031));
 }
 for(const [y,L] of [[.35,.078],[.49,.113],[.72,.134],[.86,.196]]){
   for(let i=0;i<75;i++){
     const a=rand(),x=1.707-L*a,Y=y-.041*Math.sin(2.25*a),len=rand.range(.009,.043)*(1.15-.66*a);
     stroke(x,Y,x-len*.7,Y-len,.0043,.0003,.012);
     stroke(x,Y+.004,x-.014,Y+.005-.003*rand(),.0048,.001,rand.range(.043,.125));
   }
 }
 const front=new T.BufferGeometry();front.setAttribute('position',new T.Float32BufferAttribute(pos,3));front.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const m=new T.ShaderMaterial({uniforms:u,vertexColors:true,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthTest:false,depthWrite:false,vertexShader:`uniform float p,wind;varying vec3 c;void main(){vec2 pos=position.xy;pos.x-=.71*p;pos.x+=wind*.001*pos.y;gl_Position=vec4(pos*2.-1.,0.,1.);c=color;}`,fragmentShader:`varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}`});
 const foreground=new T.Mesh(front,m);foreground.renderOrder=-878;foreground.frustumCulled=false;e.scene.add(foreground);
 return {update(p){u.p.value=p;u.wind.value=e.wind.state.air;u.v.value=1-T.MathUtils.smoothstep(e.width/e.height,.59,1.2);},dispose(){foreground.removeFromParent();front.dispose();m.dispose();mesh.removeFromParent();g.dispose();mat.dispose();}};
}
