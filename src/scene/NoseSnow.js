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
    vertexShader:`uniform vec2 origin,anchor,screen;uniform float unit,age,px;varying float alpha,big;
    void main(){vec2 v;big=step(position.z,0.);
      if(big>.5){float t=1.-smoothstep(0.,1.86,age);
        v=origin+unit*vec2(t*(-.34+.17*sin(age*4.36)),-.77*t);
        alpha=smoothstep(0.,.22,age)*(1.-smoothstep(2.47,2.56,age));gl_PointSize=px*clamp(.066*unit,7.,14.);
      }else{float t=age-2.5-.082*position.z;
        v=anchor+unit*vec2(position.x*t*1.48,-position.y*t+1.01*t*t);
        alpha=smoothstep(0.,.04,t)*(1.-smoothstep(.22,.8,t))*.85;gl_PointSize=px*(1.9+position.z*2.2);}
      gl_Position=vec4(v/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}`,
    fragmentShader:`varying float alpha,big;void main(){vec2 q=gl_PointCoord-.5;float d=length(q);float spokes=pow(.5+.5*cos(6.*atan(q.y,q.x)),3.);float a=1.-smoothstep(.07,.49,d);if(big>.5)a+=.67*spokes*(1.-smoothstep(.29,.47,d));gl_FragColor=vec4(.82,.92,1.,min(1.,a)*alpha);}`});
  const obj=new T.Points(g,m);obj.renderOrder=-881;obj.frustumCulled=false;e.scene.add(obj);
  let latched=false;
  const anchor=new T.Vector2();
  return {update(nose,unit,age){obj.visible=age>=0&&age<3.43;if(age<2.5)latched=false;
    if(!obj.visible)return;
    u.origin.value.set(nose.x,nose.y);u.screen.value.set(e.width,e.height);u.age.value=age;u.unit.value=unit;u.px.value=e.pixelRatio;
    if(!latched&&age>=2.5){anchor.set(nose.x/e.width,nose.y/e.height);latched=true;}
    if(latched)u.anchor.value.set(anchor.x*e.width,anchor.y*e.height);
  },dispose(){obj.removeFromParent();m.dispose();g.dispose();}};
}
