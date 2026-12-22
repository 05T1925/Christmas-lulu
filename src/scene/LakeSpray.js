import * as T from 'three';
import {createRandom} from '../utils/random.js';

// A single snow-laden spruce spray entering from the near right bank. Coordinates
// are local to the shore, in units of the shorter side. It never spans the water.
export function lakeSpray(uniforms){
  const r=createRandom(83139),pos=[],colors=[];
  function vertex(x,y,c){pos.push(x,y,0);colors.push(c*.62,c*.81,c*1.19);}
  function stroke(x,y,X,Y,w,tip,c){
    const a=Math.atan2(Y-y,X-x),dx=-Math.sin(a),dy=Math.cos(a);
    vertex(x-dx*w,y-dy*w,c*.52);vertex(X-dx*tip,Y-dy*tip,c*.65);vertex(x+dx*w,y+dy*w,c);
    vertex(x+dx*w,y+dy*w,c);vertex(X-dx*tip,Y-dy*tip,c*.65);vertex(X+dx*tip,Y+dy*tip,c*1.17);
  }
  function sprig(x,y,a,L){
    const dx=Math.cos(a)*L,dy=Math.sin(a)*L;
    stroke(x,y,x+dx,y+dy,.0017,.0004,.019);
    for(let i=0;i<48;i++){
      const t=r(),u=x+t*dx,v=y+t*dy;
      const theta=a+(i%2?-1:1)*r.range(.29,1.14)*(1-.45*t)-.29;
      const l=L*r.range(.14,.52)*(1-.36*t);
      stroke(u,v,u+l*Math.cos(theta),v+l*Math.sin(theta),r.range(.00044,.0013),.00008,r.range(.007,.031));
    }
    if(r()<.17)return;
    let px=x,py=y+.003,pw=.0001;
    for(let i=1;i<=18;i++){
      const t=i/18,w=L*(.081+.036*r())*Math.sin(t*Math.PI)**.48;
      const X=x+t*dx*.91,Y=y+.003+dy*t*.91+w*.78+r.signed()*.00084;
      stroke(px,py,X,Y,pw,w,r.range(.143,.232));px=X;py=Y;pw=w;
    }
  }
  for(const [x,y,L,a] of [[-.026,.095,.203,.235],[-.021,.117,.134,.693],[-.028,.072,.139,-.245]]){
    let px=x,py=y;
    for(let j=0;j<12;j++){
      const t=(j+1)/12,X=x+L*t*Math.cos(a),Y=y+L*t*Math.sin(a)-.021*Math.sin(t*3.09);
      stroke(px,py,X,Y,.0045*(1.1-t),.0045*(1-t),.011);
      for(const sign of [-1,1])sprig(X,Y,a+sign*r.range(.43,1.29),r.range(.024,.055)*(1.23-.59*t));
      px=X;py=Y;
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mat=new T.ShaderMaterial({uniforms,vertexColors:true,depthTest:false,depthWrite:false,transparent:true,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`uniform vec2 uSize;uniform float uLine,uTrip,uWind,uRoam,uTime;varying vec3 vPaint;void main(){
      vec2 p=position.xy;float k=min(uSize.x,uSize.y);p.x-=.242*(1.-smoothstep(.27,1.,uTrip));
      p.y+=.031+uWind*.002*p.x;vec2 screen=vec2(1.,uLine)+vec2(-p.x,p.y)*k/uSize;
      screen.x-=.068*sin(3.14159*uRoam);screen.y+=.252*uRoam+.028*sin(3.14159*uRoam);
      gl_Position=vec4(screen*2.-1.,0.,1.);
      float snowEdge=smoothstep(.12,.24,color.b);
      float rim=.85+.15*sin(uTime*.65+p.x*22.+p.y*14.);
      vPaint=color+vec3(.026,.058,.076)*snowEdge*rim;}`,
    fragmentShader:`varying vec3 vPaint;void main(){gl_FragColor=vec4(vPaint,1.);}`});
  const mesh=new T.Mesh(g,mat);mesh.renderOrder=-889;mesh.frustumCulled=false;return mesh;
}
