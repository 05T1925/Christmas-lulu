import * as T from 'three';

// Three overlapping wisps travel along the projected nose axis. Their
// leading edges move faster than the trailing edge of the exhalation.
export function createBreath(e){
 const u={source:{value:new T.Vector2()},axis:{value:new T.Vector2()},scale:{value:new T.Vector2()},life:{value:0},wind:{value:0}};
 const g=new T.PlaneGeometry(2,2),mat=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,depthTest:false,
 vertexShader:`uniform vec2 source,axis,scale;varying vec2 q;
 void main(){q=vec2(uv.x*.98-.032,(uv.y-.5)*.72);vec2 d=axis*q.x+vec2(-axis.y,axis.x)*q.y;
 gl_Position=vec4((source+d*scale)*2.-1.,0.,1.);}`,
 fragmentShader:`uniform float life,wind;varying vec2 q;
 float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
 float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
 void main(){
   vec2 v=q*vec2(10.,12.)-vec2(life*4.,life*1.5);
   float n=.55*noise(v)+.29*noise(v*2.7)+.16*noise(v*6.);
   float a=0.;
   for(int j=0;j<3;j++){
     float t=life-.107*float(j);if(t<0.)continue;
     vec2 c=vec2(.028+.57*t-.056*t*t,-.156*t*t+.018*sin(12.*t+float(j))+.055*wind*t);
     vec2 d=(q-c+vec2(.12,.16)*(n-.5)*(.31+t))/vec2(.046+.19*t,.024+.139*t);
     a+=exp(-dot(d,d)*1.32)*smoothstep(0.,.065,t)*(1.-smoothstep(.12,.79,t))*(.064+.205*n);
   }
   a*=smoothstep(0.,.034,q.x)*(1.-smoothstep(.76,1.,life));
   gl_FragColor=vec4(vec3(.61,.73,.90),a);
 }`});
 const m=new T.Mesh(g,mat);m.renderOrder=-882;m.frustumCulled=false;e.scene.add(m);
 const schedule=[3.61,8.37,14.83,19.17,26.02];
 let phase=-1;
 return {get phase(){return phase;},update(nose,aim,unit,t,still){
   phase=-1;const at=t%30.61;
   if(!still)for(const start of schedule)if(at>=start&&at<start+1.39)phase=(at-start)/1.39;
   m.visible=phase>=0;if(!m.visible)return;
   u.source.value.set(nose.x/e.width,1-nose.y/e.height);
   u.scale.value.set(.61*unit/e.width,.61*unit/e.height);
   u.axis.value.set(Math.min(-.046*unit,aim.x-nose.x),Math.min(0,nose.y-aim.y)*.46).normalize();
   u.life.value=phase;u.wind.value=e.wind.state.air;
 },dispose(){m.removeFromParent();g.dispose();mat.dispose();}};
}
