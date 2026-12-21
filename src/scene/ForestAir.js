import * as T from 'three';
import {createRandom} from '../utils/random.js';

export function createForestAir(e){
 const rnd=createRandom(112057),p=[],g=new T.BufferGeometry();
 for(let j=0;j<147;j++)p.push(rnd(),rnd(),rnd());
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 const u={clock:{value:0},amount:{value:0},ratio:{value:1},wind:{value:0},face:{value:new T.Vector2()}};
 const mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthTest:false,depthWrite:false,
 vertexShader:`uniform float clock,amount,ratio,wind;uniform vec2 face;varying float alpha;
 void main(){float depth=position.z,t=clock*(.028+.045*depth);
 vec2 q=vec2(fract(position.x+wind*.013+.019*sin(t*6.+position.y*37.)-.153*amount*depth),fract(position.y-t));
 float quiet=smoothstep(.105,.23,length((q-face)*vec2(1.,1.35)));
 alpha=smoothstep(.19,.84,amount)*(.08+.28*depth)*quiet*smoothstep(.02,.22,q.y)*(1.-smoothstep(.61,.9,q.y));
 gl_PointSize=ratio*(1.2+2.14*depth*depth);gl_Position=vec4(q*2.-1.,0.,1.);}`,
 fragmentShader:`varying float alpha;void main(){gl_FragColor=vec4(.58,.72,.86,alpha*(1.-smoothstep(.0,.50,length(gl_PointCoord-.5))));}`});
 const cloud=new T.Points(g,mat);cloud.frustumCulled=false;cloud.renderOrder=-875;e.scene.add(cloud);
 return {update(p,eye){cloud.visible=!e.reducedMotion&&p>.19;u.clock.value=e.time;u.ratio.value=e.pixelRatio;u.amount.value=p;u.wind.value=e.wind.state.air;u.face.value.set(eye?eye.x/e.width:.66,eye?1-eye.y/e.height:.5);},
   dispose(){cloud.removeFromParent();g.dispose();mat.dispose();}};
}
