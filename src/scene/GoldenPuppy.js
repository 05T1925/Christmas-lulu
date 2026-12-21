import * as T from 'three';
import {J,goldenGeometry} from './GoldenCoat.js';
import {travel,drift,restX,puppyScale} from './SnowBank.js';
import {createBreath} from './PuppyBreath.js';

const {smootherstep:ease,smoothstep}=T.MathUtils;
const vs=`attribute float bone,kind;
  uniform mat4 joints[10];uniform vec4 frame;
  varying vec3 hair,N,P;varying float tag,part,height;
  void main(){
    mat4 joint=joints[int(bone+.5)];vec3 v=(joint*vec4(position,1.)).xyz;
    gl_Position=vec4((frame.xy+v.xy*frame.zw)*2.-1.,-.38-v.z*.33,1.);
    hair=color;tag=kind;part=bone;P=position;height=v.y;
    N=normalize(mat3(joint)*normal);
  }`;
const fs=`varying vec3 hair,N,P;varying float tag,part,height;
  float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
  float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
  void main(){
    vec3 n=normalize(N);
    float key=max(0.,dot(n,normalize(vec3(-.67,.54,.78))));
    float top=max(0.,dot(n,normalize(vec3(.47,.81,-.12))));
    float rim=pow(1.-clamp(n.z,0.,1.),3.)*(.16+.84*top);
    vec3 c;
    if(tag<1.5){
      vec2 uv=vec2(P.x+.21*P.z,P.y+.05*P.z);
      if(part>.5 && part<1.5)uv.x*=1.-.6*P.y;
      uv.x+=.006*sin(30.*uv.y+uv.x*11.)+.011*noise(uv*18.);
      vec2 comb=uv*vec2(185.,36.);
      float density=1.-smoothstep(.75,2.1,fwidth(comb.x));
      float coat=1.+.185*(noise(comb)-.5)*density+.11*(noise(comb*.5)-.5);
      vec3 light=vec3(.125,.146,.215)+vec3(.406,.353,.297)*key+vec3(.15,.293,.545)*top;
      float contact=mix(.39,1.,smoothstep(-.03,.13,height));
      c=hair*light*coat*contact;
      c+=vec3(.107,.213,.364)*rim+.024*vec3(.45,.67,1.)*max(0.,-n.y);
      if(part<.5){
        float chest=1.-smoothstep(.0,.46,length((P.xy-vec2(-.016,.45))*vec2(.86,1.21)));
        c*=.87-.49*chest;
      }
      if(part>1.5 && part<3.5)c*=.78+.18*smoothstep(-.29,.064,P.y);
      if(part>7.5)c*=.72;
    }else if(tag<2.5){
      float spec=pow(max(0.,dot(n,normalize(vec3(-.34,.72,.81)))),21.);
      c=hair*(.24+.56*key)+vec3(.039,.055,.086)*spec+vec3(.018,.025,.043)*top;
    }else if(tag<3.5)c=hair;
    else c=hair*(.21+.36*key);
    gl_FragColor=vec4(c,1.);
  }`;
const pulse=(t,at,w)=>Math.exp(-(((t-at)/w)**2));
const envelope=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));

export function createPuppy(e){
  const joints=Array.from({length:10},()=>new T.Matrix4()),frame=new T.Vector4();
  const mat=new T.ShaderMaterial({vertexColors:true,transparent:true,depthTest:true,depthWrite:true,
    uniforms:{joints:{value:joints},frame:{value:frame}},vertexShader:vs,fragmentShader:fs});
  const pup=new T.Mesh(goldenGeometry(),mat);pup.frustumCulled=false;pup.renderOrder=-884;e.scene.add(pup);
  const breath=e.params.get('breath')==='off'?null:createBreath(e);
  const xyz=new T.Vector3(),size=new T.Vector3(),rotation=new T.Euler(),q=new T.Quaternion();
  const eye=new T.Vector3(),nose=new T.Vector3(),aim=new T.Vector3(),face=new T.Vector3(),tail=new T.Vector3();
  let unit=0,poseTime=0,reactAt=-20,lift=0,attention=0,tilt=0,turn=0,blink=1,wag=0;
  function bind(j,parent,x,y,z,pitch=0,yaw=0,roll=0,sy=1){
    q.setFromEuler(rotation.set(pitch,yaw,roll,'ZXY'));
    joints[j].compose(xyz.set(x,y,z),q,size.set(1,sy,1));
    if(parent>=0)joints[j].premultiply(joints[parent]);
  }
  function project(out,j,x,y,z){
    out.set(x,y,z).applyMatrix4(joints[j]);
    out.set((frame.x+out.x*frame.z)*e.width,(1-frame.y-out.y*frame.w)*e.height,out.z);
  }
  function update(p,t,quiet){
    const w=e.width,h=e.height,vert=1-smoothstep(w/h,.59,1.2);
    unit=puppyScale(w,h);const base=drift(restX,vert);
    frame.set(restX-travel*p,base,unit/w,unit/h);
    poseTime=t;
    const dt=quiet?-20:t-reactAt,cycle=t%26.7;
    attention=envelope(dt,0,.45,1.22,2.47);
    const settle=ease(t,1.88,2.7),idle=settle*(1-attention);
    const sniff=(.5*pulse(t,.26,.115)+.6*pulse(t,.65,.116))*(1-attention);
    const check=idle*(pulse(cycle,11.8,1.12)+.55*pulse(cycle,20.4,.94));
    lift=1-(1-ease(t,.76,2.06))*(1-attention);
    const low=1-lift,inhale=Math.sin(t*1.98-.86);
    turn=-.42+.165*ease(t,1.28,2.55)+.082*idle*Math.sin(.85*t)+.055*sniff-.25*check;
    turn+=(-.017-turn)*attention;
    tilt=.022+.029*idle*Math.sin(.71*t)+.095*envelope(t,1.83,2.55,3.07,4.1)-.193*envelope(dt,.19,.73,1.2,2.1);
    const pitch=.067+.49*low+.049*sniff+.152*check+.016*inhale-.092*attention;
    const closing=Math.max(pulse(cycle,2.86,.071),pulse(cycle,7.18,.083),pulse(cycle,13.1,.084),pulse(cycle,18.5,.071),pulse(cycle,23.7,.084),pulse(dt,1.65,.086));
    blink=1-.96*closing;
    bind(J.body,-1,0,0,0,0,0,0,.99+.019*inhale);
    bind(J.head,-1,-.055-.035*low,.635-.23*low-.019*sniff+.008*inhale+.018*attention-.04*check,.155+.114*low+.046*attention,pitch,turn,tilt);
    const follow=.105*pulse(t,1.67,.27)-.051*pulse(t,2.14,.21)+.089*pulse(dt,.53,.18)-.027*pulse(dt,1.01,.21);
    for(let i=0;i<2;i++){
      const sign=i*2-1;
      bind(J.leftEar+i,J.head,.246*sign,.166,-.039,-.66*pitch+follow,-sign*.075,-.51*tilt+sign*(follow+.011*Math.sin(t*1.58+i)));
      bind(J.leftEye+i,J.head,.142*sign,.023,.21,0,.45*sign,.03*sign,blink);
      const x=i ? .129 : -.225;
      const ground=(drift(restX+x*unit/w,vert)-base)*h/unit;
      bind(J.leftPaw+i,-1,x,ground,.238,0,.075*sign,-.048*sign);
    }
    // Two short arcs: the tip lags the root and stays behind the shoulder.
    const happy=envelope(dt,.15,.44,1.33,2.14),welcome=envelope(t,1.55,2.18,3.54,4.56);
    const sweep=u=>.09*Math.sin(1.97*u)+.36*welcome*Math.sin(9.1*(u-1.66))+.47*happy*Math.sin(10.14*(u-reactAt-.21));
    wag=sweep(t);
    // The near pine crosses the outer border on tall phones.
    bind(J.tail,-1,.442-.056*vert,.068,-.42,-.32+wag,.12,-.71+.21*vert-.33*wag);
    bind(J.tip,J.tail,.013,.215,0,.21+.3*sweep(t-.105),0,.27-.32*sweep(t-.105));
    project(nose,J.head,0,-.112,.516);project(aim,J.head,-.08,-.186,.745);
    project(eye,J.leftEye,0,0,0);project(face,J.head,0,.014,.14);project(tail,J.tip,-.062,.22,0);
    breath?.update(nose,aim,unit,t,quiet);
  }
  return {update,eye:face,
    hit(x,y){return Math.hypot((x-face.x)/.427,(y-face.y)/.36)<unit||Math.hypot(x-nose.x,y-nose.y)<Math.max(22,.16*unit);},
    attend(){if(poseTime-reactAt>=2.48)reactAt=poseTime;},
    snapshot(){return {eye:eye.toArray(),nose:nose.toArray(),face:face.toArray(),tail:tail.toArray(),unit,lift,turn,tilt,blink,wag,attention,poseTime,breath:breath?.phase};},
    dispose(){breath?.dispose();pup.removeFromParent();pup.geometry.dispose();mat.dispose();}};
}
