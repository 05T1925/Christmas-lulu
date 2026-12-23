import * as T from 'three';
import {createRandom} from '../utils/random.js';
// One snow crystal and fourteen crumbs. The emission point is latched once
// when the muzzle snaps sideways, not attached to it during the fall.
export function noseSnow(e){
  const rand=createRandom(10256),g=new T.BufferGeometry(),seed=[];
  for(let j=0;j<15;j++)seed.push(j?rand.range(-.41,.49):0,rand.range(.16,.59),j?rand():-1);
  g.setAttribute('position',new T.Float32BufferAttribute(seed,3));
  const u={origin:{value:new T.Vector2()},anchor:{value:new T.Vector2()},unit:{value:1},screen:{value:new T.Vector2()},age:{value:0},px:{value:1}};
  const m=new T.ShaderMaterial({uniforms:u,transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`uniform vec2 origin,anchor,screen;uniform float unit,age,px;varying float alpha,big,spin,spark;
    void main(){vec2 v;big=step(position.z,0.);spark=fract(position.z*17.3);
      if(big>.5){float t=1.-smoothstep(0.,1.86,age);
        v=origin+unit*vec2(t*(-.34+.17*sin(age*4.36)),-.77*t);
        spin=(1.-smoothstep(1.55,1.95,age))*age*1.45+.32;
        alpha=smoothstep(0.,.22,age)*(1.-smoothstep(2.47,2.56,age));gl_PointSize=px*clamp(.074*unit,8.5,16.5);
      }else{float t=age-2.5-.082*position.z;
        spin=t*4.2+position.z*6.28;
        v=anchor+unit*vec2(position.x*t*1.48,-position.y*t+1.01*t*t);
        alpha=smoothstep(0.,.04,t)*(1.-smoothstep(.22,.8,t))*.90;gl_PointSize=px*(2.0+position.z*2.4);}
      gl_Position=vec4(v/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}`,
    fragmentShader:`varying float alpha,big,spin,spark;
    void main(){
      vec2 q=gl_PointCoord-.5;
      float cs=cos(spin),sn=sin(spin);
      vec2 r=mat2(cs,-sn,sn,cs)*q;
      float d=length(r);
      if(big>.5){
        float ang=abs(mod(atan(r.y,r.x+0.0001)+3.14159265,1.04719755)-.52359877);
        vec2 f=vec2(cos(ang),sin(ang))*d;
        float stem=(1.-smoothstep(.014,.042,abs(f.y)))*(1.-smoothstep(.42,.49,f.x));
        float diagA=abs((f.x-.18)*.72-f.y);
        float branchA=(1.-smoothstep(.012,.034,diagA))*smoothstep(.15,.20,f.x)*(1.-smoothstep(.30,.36,f.x));
        float core=exp(-d*d*95.);
        float crystal=clamp(max(stem,branchA*.85)+core*.55,0.,1.)*(1.-smoothstep(.45,.50,d));
        vec3 col=mix(vec3(.78,.91,1.),vec3(1.,.99,.97),core*.65+stem*.30);
        gl_FragColor=vec4(col,crystal*alpha);
      }else{
        float glint=.72+.28*sin(spin*2.4+spark*19.);
        float a=(1.-smoothstep(.06,.48,d))*glint;
        gl_FragColor=vec4(mix(vec3(.80,.91,1.),vec3(1.,.97,.92),spark*.35),a*alpha);
      }
    }`});
  const obj=new T.Points(g,m);obj.renderOrder=-881;obj.frustumCulled=false;e.scene.add(obj);
  let latched=false;
  const anchor=new T.Vector2();
  return {update(nose,unit,age){obj.visible=age>=0&&age<3.43;if(age<2.5)latched=false;
    if(!obj.visible)return;
    u.origin.value.set(nose.x,nose.y - .32*T.MathUtils.clamp(.074*unit,8.5,16.5));
    u.screen.value.set(e.width,e.height);u.age.value=age;u.unit.value=unit;u.px.value=e.pixelRatio;
    if(!latched&&age>=2.5){anchor.set(nose.x/e.width,u.origin.value.y/e.height);latched=true;}
    if(latched)u.anchor.value.set(anchor.x*e.width,anchor.y*e.height);
  },dispose(){obj.removeFromParent();m.dispose();g.dispose();}};
}
