import * as T from 'three';
import {createRandom} from '../utils/random.js';

// The deterministic crystal field is local to this window. Each stem forks
// in the direction of its own growth, with fresh air between the fans.
export function lace(){
  const s=512,bytes=new Uint8Array(s*s),rng=createRandom(901515);
  function stem(x,y,angle,len,depth,energy){
    const twist=rng.signed()*.017,freq=rng.range(2,4);
    let next=3;
    for(let i=0;i<len;i++){
      angle+=twist+.019*rng.signed();x+=Math.cos(angle);y+=Math.sin(angle);
      if(x<1||x>=s-1||y<1||y>=s-1)break;
      const k=(y|0)*s+(x|0),v=energy*(1-i/len*.56);
      bytes[k]=Math.max(bytes[k],v);if(depth>1){bytes[k+1]=Math.max(bytes[k+1],v*.42);bytes[k+s]=Math.max(bytes[k+s],v*.23);}
      if(depth&&i>=next){
        next+=freq*rng.range(.86,1.68);
        for(const sign of [-1,1])if(rng()>.13)stem(x,y,angle+sign*rng.range(.56,1.08),len*(1-i/len)*rng.range(.21,.47),depth-1,energy*rng.range(.63,1));
      }
    }
  }
  for(let i=0;i<210;i++){
    const t=rng()*s,side=i%4;
    const x=[1,s-2,t,t][side],y=[t,t,1,s-2][side];
    stem(x,y,[0,Math.PI,1.57,-1.57][side]+rng.signed()*.94,rng.range(24,139),2,rng.range(148,255));
  }
  for(const x of [174,337])for(let j=0;j<39;j++)stem(x,rng()*s,(j%2?Math.PI:0)+rng.signed(),rng.range(12,55),2,183);
  const tex=new T.DataTexture(bytes,s,s,T.RedFormat);tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;return tex;
}
const planeVertex=`varying vec2 vUv;varying vec3 vView;
 void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vView=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`;
const winterNoise=`float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
 float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}`;
const S=256;
const rail=(x,y)=>Math.min(x,1-x)<.009||y<.078||y>.989||Math.abs(Math.abs(x-.5)-.306/1.92)<.012||Math.abs(y-.785)<.012;
export function makeWindow(e,u){
  const frost=e.params.get('frost')!=='off',steam=e.params.get('steam')!=='off';
  const data=new Uint8Array(S*S),map=new T.DataTexture(data,S,S,T.RedFormat);
  let submitMs=0;
  const requestUpload=()=>{
    const begin=performance.now();map.needsUpdate=true;e.renderer.initTexture(map);
    submitMs=Math.max(submitMs,performance.now()-begin);
  };
  map.magFilter=map.minFilter=T.LinearFilter;map.generateMipmaps=false;map.needsUpdate=true;
  let ice=null;
  // A single transfer is attached to the existing pane, never retained at the tree.
  const pane=new T.Mesh(new T.PlaneGeometry(1.92,1.77),new T.ShaderMaterial({uniforms:{...u,uFrost:{value:ice},uClear:{value:map}},transparent:true,depthWrite:false,vertexShader:planeVertex,
    fragmentShader:`varying vec2 vUv;varying vec3 vView;uniform vec4 uDusk;uniform float uTime,uNearMix,uOpen,uDesk;uniform sampler2D uFrost,uClear;
    ${winterNoise}
    void main(){
      vec2 p=vUv,edge=min(p,1.-p);float border=min(min(edge.x,edge.y),min(abs(abs(p.x-.5)-.1594),abs(p.y-.785)));
      float mist=.5*noise(p*6.8)+.27*noise(p*22.)+.13*noise(p*48.)+.10*noise(p*178.);
      float grain=noise(p*324.);
      float fern=${frost?'texture2D(uFrost,p).r':'0.'};
      float gone=${frost?'texture2D(uClear,p).r':'1.'};
      float rim=exp(-border*23.);
      float opaque=clamp(.40+.70*(mist-.42)+.37*rim+.81*fern+.09*(grain-.5),.19,.978)*(1.-gone);
      float reflection=noise(vec2(13.*p.x+vView.x*.58,p.y+.04*uTime));
      float bough=smoothstep(.38,.89,noise(vec2(56.*p.x,3.*p.y))+.14*sin(p.y*79.));
      float ribbon=exp(-pow(abs(p.y-.78+.11*reflection-.074*sin(4.1*p.x))*12.,2.))*reflection;
      vec3 air=mix(vec3(.235,.308,.411),vec3(.077,.146,.264),uDusk.y);
      vec3 coat=air*(.74+.40*mist)+vec3(.30,.388,.46)*(1.12*fern+.25*rim+.15*grain);
      float pool=exp(-dot((p-vec2(.221,.54))*vec2(3.,3.5),(p-vec2(.221,.54))*vec2(3.,3.5)));
      float hearthPulse=1.+.045*sin(uTime*1.35)+.028*sin(uTime*2.9+1.1);
      coat+=vec3(.56,.265,.087)*pool*hearthPulse*(1.-rim*.78);
      float meltBand=smoothstep(.04,.44,gone)*(1.-smoothstep(.46,.94,gone));
      float iceSparkle=smoothstep(.58,.96,noise(p*92.+vec2(vView.x*3.4,vView.y*2.8)));
      vec3 glass=air*(1.-.44*bough)+vec3(.08,.23,.25)*ribbon+vec3(.032,.084,.108)*smoothstep(.35,.95,p.y)*(.5+.5*sin(p.x*5.2-uTime*.22));
      float wet=.045+.095*rim+.036*reflection+.15*ribbon+.20*meltBand;
      float a=opaque+wet*(1.-opaque);
      vec3 tint=mix(glass,coat,opaque/max(.001,a));
      tint+=mix(vec3(.24,.36,.48),vec3(.78,.49,.24),.42+.58*pool)*meltBand*(.42+.58*fern+.36*iceSparkle)*hearthPulse;
      float farWeight=1.-smoothstep(.075,.27,gl_FragCoord.w);
      vec3 lamp=mix(vec3(.17,.19,.22),vec3(1.24,.52,.18)*hearthPulse,.25+.75*uDusk.w);
      gl_FragColor=vec4(mix(tint,lamp,farWeight),mix(a,.92,farWeight)*uNearMix*(1.-smoothstep(.05,.6,uDesk)));
    }`}));
  pane.position.set(0,1.55,-.023);pane.renderOrder=1;
  const vapor=new T.Mesh(new T.PlaneGeometry(.92,.64),new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,vertexShader:planeVertex,
    fragmentShader:`varying vec2 vUv;uniform float uNearMix,uTime,uOpen,uDesk,uBreath;uniform vec2 uSill;${winterNoise}
      void main(){if(uSill.x>0. && gl_FragCoord.y*uSill.y>1.-uSill.x)discard;
        // Original tea vapor centered over the cup (cup sits at x=0.66 in this widened plane)
        vec2 cupUv=vec2((vUv.x-.46)/.391,vUv.y/.762);
        float t=uTime*.66;
        float teaA=0.;
        if(cupUv.x>0.&&cupUv.x<1.&&cupUv.y>0.&&cupUv.y<1.){
          float n=noise(vec2(5.*cupUv.x,4.*cupUv.y-1.3*t));float fog=noise(vec2(cupUv.x*13.,cupUv.y*7.-2.6*t));
          float x=cupUv.x-.5-.09*sin(t*1.4+cupUv.y*8.)-.26*(n-.5)*cupUv.y;
          float w=.035+.192*cupUv.y;float m=exp(-pow(abs(x)/w,2.))*(.28+.45*n+.38*fog);
          float thread=exp(-pow(abs(x-.078*sin(10.*cupUv.y-t*1.72))/(w*.62),2.));
          teaA=(m+.32*thread)*smoothstep(.0,.13,cupUv.y)*(1.-smoothstep(.22,.97,cupUv.y));
        }
        // Subtle drifting warm dust motes suspended in the left-side lamp cone (zero extra geometry)
        float motes=0.;
        float cone=exp(-dot((vUv-vec2(.22,.52))*vec2(2.6,1.8),(vUv-vec2(.22,.52))*vec2(2.6,1.8)));
        if(cone>.04){
          vec2 g=vUv*vec2(22.,16.)+vec2(-uTime*.11,-uTime*.18);
          vec2 cid=floor(g);float h=hash(cid);
          if(h>.86){
            vec2 o=vec2(hash(cid+5.1),hash(cid+11.7));
            vec2 f=fract(g)-(.22+.56*o)-.08*vec2(sin(uTime*.7+h*19.),cos(uTime*.5+h*23.));
            float speck=exp(-dot(f,f)*82.)*(.5+.5*sin(uTime*1.2+h*41.));
            motes=speck*cone*.38*(.45+.55*uOpen+.35*uDesk);
          }
        }
        float a=teaA*(.085+.21*uOpen+uDesk*.075+.14*uBreath)+motes;
        if(a<.0015)discard;
        vec3 col=mix(vec3(1.,.86,.68),vec3(1.,.90,.70),motes/max(a,.001));
        gl_FragColor=vec4(col,a*uNearMix*smoothstep(.50,1.76,gl_FragCoord.w));
      }`}));
  vapor.position.set(-.18,1.57,-.542);vapor.renderOrder=.54;vapor.visible=steam;
  let dirty=false,version=0,uploads=0,total=0,first=false,litAt=null,last=null;
  const ray=new T.Raycaster(),ndc=new T.Vector2();
  let keyStep=0;
  function point(x,y){
    // The physical pane remains a visibility test even without frost.
    pane.updateWorldMatrix(true,false);ray.setFromCamera(ndc.set(2*x/e.width-1,1-2*y/e.height),e.camera);
    const hit=ray.intersectObject(pane,false)[0];return hit?.uv||null;
  }
  function daub(x,y){
    if(rail(x,y))return;
    const r=.092*S,ix=x*S,iy=y*S;
    for(let j=Math.max(0,Math.floor(iy-r));j<Math.min(S,iy+r);j++)for(let i=Math.max(0,Math.floor(ix-r));i<Math.min(S,ix+r);i++){
      if(rail((i+.5)/S,(j+.5)/S))continue;
      const dx=(i+.5-ix)*1.08,dy=j+.5-iy,k=j*S+i;
      const d=Math.sqrt(dx*dx+dy*dy)/r+.032*Math.sin(i*.56+j*.82)+.017*Math.sin(i*2.1-j*.48);
      const brush=1-T.MathUtils.smoothstep(d,.36,1);
      const v=Math.round(data[k]+(255-data[k])*brush*.97);
      if(v>data[k]){total+=v-data[k];data[k]=v;dirty=true;}
    }
  }
  function rub(uv){
    if(!frost || !uv){last=null;return;}
    const a=last||uv,steps=Math.ceil(a.distanceTo(uv)*54)||1;
    for(let i=1;i<=steps;i++)daub(T.MathUtils.lerp(a.x,uv.x,i/steps),T.MathUtils.lerp(a.y,uv.y,i/steps));
    last=uv;
    if(dirty){
      if(!first){first=true;e.sound?.rustle('frost');}
      if(total>255*S*S*.044&&litAt===null)litAt=e.time;
      e.requestRender();
    }
  }
  function key(){
    const x=[.50,.177,.823][keyStep%3],y=[.49,.293,.64,.174,.875][Math.floor(keyStep/3)%5];
    last=null;rub(new T.Vector2(x-.103,y-.022));rub(new T.Vector2(x+.103,y+.022));last=null;keyStep++;
  }
  function reset(){last=null;keyStep=0;if(!total)return;total=0;data.fill(0);dirty=true;litAt=null;e.requestRender();}
  let laceMs=0,workerIce=false;
  function acceptIce(bytes,ms){
    if(ice||!frost)return;
    ice=new T.DataTexture(bytes,512,512,T.RedFormat);ice.magFilter=T.LinearFilter;
    ice.minFilter=T.LinearMipmapLinearFilter;ice.generateMipmaps=true;ice.needsUpdate=true;
    pane.material.uniforms.uFrost.value=ice;laceMs=ms;workerIce=true;
  }
  function update(t=1){
    if(t>.175&&frost&&!ice){
      const start=performance.now();ice=lace();pane.material.uniforms.uFrost.value=ice;
      laceMs=performance.now()-start;
    }
    u.uOpen.value=litAt===null?0:e.reducedMotion?1:T.MathUtils.smootherstep(e.time-litAt,0,.75);
    if(dirty){requestUpload();version++;uploads++;dirty=false;}
  }
  function clearAt(uv){
    if(!uv||rail(uv.x,uv.y))return false;
    if(!frost)return true;
    const x=uv.x*S-.5,y=uv.y*S-.5,k=Math.floor(x)+S*Math.floor(y),fx=x%1,fy=y%1;
    const lerp=T.MathUtils.lerp;
    return lerp(lerp(data[k],data[k+1],fx),lerp(data[k+S],data[k+S+1],fx),fy)>151;
  }
  return {pane,vapor,point,rub,key,reset,update,frost,acceptIce,clearAt,stop(){last=null;},valid:uv=>uv&&!rail(uv.x,uv.y),
    info(){return {frost,steam,version,uploads,submitMs,laceMs,workerIce,pending:dirty,cleared:total/(255*S*S),open:u.uOpen.value};},
    dispose(){map.dispose();ice?.dispose();}};
}

export function makeSpindrift(u){
  // Local recycling volume, replacing the three distant layers on the trail.
  const g=new T.BufferGeometry(),random=createRandom(98843),p=[];
  for(let i=0;i<1220;i++){const z=1.33+95*random()**2;p.push(.48*z+random.signed()*6.4,random()*8,z);}
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  const m=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,vertexShader:`uniform float uTime,uPath,uBreeze;varying float vA;
    void main(){vec3 p=position;float phase=p.x*64.+p.z*1.38;
    p.y=mod(p.y-uTime*(.24+.083*sin(phase)),8.);p.x+=.32*sin(phase+.65*uTime)+.26*uBreeze;
    vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(1.65/max(.1,-mv.z),1.,4.);float rim=smoothstep(.53,.95,abs(gl_Position.x)/max(.001,gl_Position.w));
    vA=uPath*(.26+.14*sin(phase))*smoothstep(0.,.23,-mv.z)*(1.-smoothstep(.6,3.6,-mv.z))*mix(.16+.84*rim,1.,smoothstep(2.,9.,p.z));}`,
    fragmentShader:`varying float vA;void main(){gl_FragColor=vec4(vec3(.76,.86,.96),vA*(1.-smoothstep(.05,.5,length(gl_PointCoord-.5))));}`});
  const snow=new T.Points(g,m);snow.renderOrder=2;snow.frustumCulled=false;return snow;
}
