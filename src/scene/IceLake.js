import * as T from 'three';
import {CONFIG} from '../config.js';
import {lakeSpray} from './LakeSpray.js';
import {coastFold} from './Aurora.js';

const N=10, {clamp,lerp,smoothstep}=T.MathUtils;
// One analytic shore shared by hit testing and rendering. Y is the fraction of
// lake height measured up from the near bank. No readback on pointer events.
function shelf(x){
  const edge=Math.max(0,(Math.abs(x-.52)-.29)*4.4);
  return .047+.40*edge*edge+.024*Math.sin(x*25+3)+.013*Math.sin(x*63)+.007*Math.sin(x*191+1)+.004*Math.sin(x*401);
}
function far(x){return .976-.018*Math.sin(16*x)-.008*Math.sin(65*x+.2)-.004*Math.sin(202*x);}
// A low, sloping outcrop and a smaller slate shelf. Same cut plane in GLSL.
function rock(x,y,a,b,w,h){
  const u=(x-a)/w,v=(y-b)/h;
  return Math.max(Math.hypot(u,.94*v),-v+.59,.66*Math.abs(u)+.72*v-.19*u,.9*u+.54*v);
}
const vertexShader=`uniform float uLine;varying vec2 vLake;
void main(){vLake=uv;gl_Position=vec4(2.*uv.x-1.,2.*uv.y*uLine-1.,0.,1.);}`;
const fragmentShader=`
uniform vec2 uSize,uStar,uCluster;uniform float uRoam,uShared,uCurtain;
uniform vec3 uLamp;uniform vec4 uWaves[${N}];
uniform float uLine,uTime,uClock,uSurprise,uStill,uShore,uGlow,uWind,uStrength;
varying vec2 vLake;
${coastFold}
float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
float sq(float x){return x*x;}
float shelf(float x){float rim=max(0.,(abs(x-.52)-.29)*4.4);return .047+.40*rim*rim+.024*sin(x*25.+3.)+.013*sin(x*63.)+.007*sin(x*191.+1.)+.004*sin(x*401.);}
float farEdge(float x){return .976-.018*sin(16.*x)-.008*sin(65.*x+.2)-.004*sin(202.*x);}
float cutStone(vec2 p){return max(max(length(p*vec2(1.,.94)),.59-p.y),max(.66*abs(p.x)+.72*p.y-.19*p.x,.9*p.x+.54*p.y));}
float stone(vec2 p){return min(cutStone((p-vec2(.087,.354))/vec2(.067,.119)),cutStone((p-vec2(.924,.235))/vec2(.056,.095)));}
void main(){
  vec2 p=vLake;float x=p.x,y=p.y,h=uLine*uSize.y;
  float unit=clamp(min(uSize.x,uSize.y),340.,750.);
  vec2 metric=vec2(uSize.x,h)/unit;
  float aa=1./max(h,1.);
  float n=noise(p*vec2(52.,47.)),grain=hash(floor(p*vec2(uSize.x,h)));
  vec2 ledge=p+vec2(.39*uRoam,0.);
  float iceEdge=shelf(ledge.x);float bank=farEdge(x+.05*uRoam);
  float rock=stone(ledge)+.12*(n-.5)+.036*(grain-.5);
  float gap=min(y-iceEdge,bank-y);
  float ice=1.-smoothstep(-aa,aa,gap);
  float hard=max(ice,uShore*(1.-smoothstep(.94,1.06,rock)));
  float openWater=(1.-smoothstep(.0,.03,-gap))*smoothstep(.0,.03,gap)*(1.-hard);
  float time=uTime*.24;
  vec2 q=p*metric;float depth=1.-y;
  float gust=noise(vec2(q.x*8.+time*.17,y*15.-time*.22));
  float tilt=noise(vec2(q.x*3.7-time*.08,q.y*32.+time*.14));
  float wave=0.,rim=0.,force=0.;
  vec2 deflection=vec2(0.);
  float filaments=0.;
  float surfaceBias=.008*(tilt-.5)+.004*(n-.5);
  float fringeWidth=.0024+1.24/unit;
  for(int i=0;i<${N};i++){
    vec4 w=uWaves[i];float age=uClock-w.z;
    if(age<0.||age>2.18||abs(w.w)<.001)continue;
    vec2 d=(p-w.xy)*metric;d.y*=2.28;
    if(uStill<.5)d.x-=sign(w.w)*.006*age;
    float r=length(d);float speed=.136+.019*fract(w.x*21.+w.y*8.);
    float spread=.009+speed*age*(1.-.20*age);
    float fade=abs(w.w)*(1.-smoothstep(.05,2.17,age));
    if(uStill>.5){
      float local=exp(-sq(r/.056))*(1.-smoothstep(.05,.46,age));
      rim+=.66*local*abs(w.w);force+=local*abs(w.w);continue;
    }
    float s=r-spread+surfaceBias;
    float front=s/(.012+.009*age),back=(s+.028)/.016;
    float crest=exp(-sq(front)),trough=.63*exp(-sq(back));
    float slope=crest-trough;
    float wake=exp(-sq(r/(.041+age*.10)));
    // Opposite flanks of a travelling crest bend reflected light apart.
    // The shallow inner trough pulls the same rays back into the column.
    vec2 radial=d/max(r,.006);
    deflection+=radial*fade*(front*crest-back*trough);
    float fringe=exp(-sq((s-.004)/fringeWidth));
    filaments+=fade*fringe*(.19+.81*abs(radial.y));
    wave+=fade*slope;
    rim+=fade*(.46*max(0.,slope)+.4*fringe+.13*wake);
    force+=fade*wake;
  }
  wave=clamp(wave,-1.3,1.45)*openWater;rim=min(1.35,rim)*openWater;force=min(1.2,force)*openWater;
  deflection=clamp(deflection,vec2(-.78),vec2(.78))*openWater;
  vec2 flow=q+vec2(.011,.005)*wave+vec2(.021,.012)*deflection;
  float ripple=noise(flow*vec2(15.,157.)+vec2(time*.23,time*.38+tilt));
  float broken=noise(flow*vec2(47.,388.)+vec2(time*.21,1.7*ripple+time*.28));
  float dark=.86+.18*gust+.20*(ripple-.5)+.09*(broken-.5);
  vec3 c=mix(vec3(.008,.022,.048),vec3(.036,.077,.118),.19+.50*depth+.21*tilt)*dark;
  float opacity=1.;
  if(uGlow>.5){
    // The existing mountain/forest pass is evaluated in reflected coordinates
    // below the bank. Absorption deepens toward the viewer.
    opacity=mix(.38,.987,smoothstep(0.,.57,depth));
    float wing=smoothstep(.14,.48,abs(x-.48));
    float fold=(x-.5)*clamp(uSize.x/uSize.y,.79,1.48)+.025*uWind;
    float veil=(.19+.81*noise(vec2(fold*16.+tilt*.34+.25*uWind+wave*.33,time*.16)))*wing;
    vec3 curtain=mix(vec3(.003,.037,.042),vec3(.022,.018,.049),smoothstep(.4,.81,depth));
    c+=curtain*veil*(.38+.62*ripple)*smoothstep(0.,.39,depth);
    c+=vec3(.024,.049,.062)*pow(ripple,6.)*(.13+.87*wing);
    float jitter=(ripple-.5)*.035+(broken-.5)*.022;
    if (uCurtain>.5 && openWater>.001) {
      vec2 silk=coastFold(x+jitter+.026*wave,uTime,uWind);
      float band=depth-(silk.y-.39)*1.56+.15*(ripple-.5)+.04*wave;
      float weight=exp(-sq(band*4.))*(.25+.75*wing)*(1.-.48*x);
      float glint=.24+.76*smoothstep(.39,.88,.59*ripple+.41*broken);
      c+=mix(vec3(.009,.094,.072),vec3(.021,.035,.076),smoothstep(.0,.27,band))
        *weight*glint*openWater*(1.+.32*uShared);
    }
    float kick=uClock-uSurprise;
    float split=smoothstep(.0,.45,kick)*(1.-smoothstep(.67,2.12,kick))*(1.-uStill)*openWater;
    float ax=(x-uStar.x)*metric.x;
    float ay=y-uStar.y;
    float shift=jitter+.014*wave-.097*deflection.x+.062*split*(broken-.5);
    float radius=.004+.012*(1.-y)+.012*force;
    float stripe=exp(-sq(ay/.255));
    float glints=.036+.99*smoothstep(.35,.93,.54*broken+.57*ripple);
    float ember=exp(-sq((ax+shift)/radius))*stripe*glints*(.85-.48*split);
    ember+=.078*exp(-sq(ax/.039)-sq(ay/.29));
    if(split>.001){
      float wings=abs(ax+shift*.45)-split*(.027+.068*gust)+.012*wave;
      ember+=split*exp(-sq(wings/.013)-sq(ay/.219))*smoothstep(.37,.82,broken)*1.34;
    }
    float cx=(x-uCluster.x)*metric.x;
    float spark=exp(-sq((cx+.5*shift)/.040)-sq((y-uCluster.y)/.20))*smoothstep(.59,.87,broken)*ripple;
    float lx=(x-uLamp.x)*metric.x;
    float ly=y-uLamp.y;
    float lamp=exp(-sq((lx+.48*jitter+.008*wave-.076*deflection.x)/.012)-sq(ly/.125))*uLamp.z;
    // Narrow facets face the moon at the far shore. Nearer ripples stretch
    // reflections sideways, breaking both light paths into small fragments.
    float facing=smoothstep(.48,.92,.54*broken+.52*ripple);
    float reach=.012+.044*depth+.018*force;
    float fleck=facing*facing*openWater*(.48+.52*tilt);
    float sunpath=exp(-sq((ax-.57*shift)/reach))*stripe*(1.-.72*split);
    float firepath=exp(-sq((lx-.39*shift)/(.92*reach))-sq(ly/.228))*uLamp.z;
    c+=vec3(.096,.043,.015)*exp(-sq(lx/.048)-sq(ly/.19))*uLamp.z*openWater*glints;
    c+=vec3(.53,.276,.127)*fleck*(sunpath+firepath);
    float frostLight=.17+.83*wing;
    c+=vec3(.071,.156,.187)*fleck*frostLight*(.34+.66*veil);
    float caustic=rim*smoothstep(.25,.85,broken)*openWater;
    c+=curtain*veil*uShared*.45;
    c+=(vec3(.93,.355,.112)*ember*(1.+.52*uShared)+vec3(.125,.255,.43)*spark+vec3(.79,.327,.082)*lamp*glints)*openWater;
    float gold=exp(-sq(ax/.065))*stripe;
    float amber=exp(-sq(lx/.055)-sq(ly/.235))*uLamp.z;
    c+=(vec3(.88,.44,.18)*gold+vec3(.82,.42,.14)*amber)*caustic*.42;
    // A restrained Fresnel-like return lets the constellation reach the lake
    // as broken silver, rather than adding a second reflection pass.
    float starWake=exp(-sq((ax+.30*shift)/(.014+.030*depth)))
      *exp(-sq((y-(.66+.16*depth+.018*(ripple-.5)))/.205));
    float starShards=.56+.44*smoothstep(.28,.84,.56*broken+.44*ripple);
    float starFresnel=smoothstep(.18,.86,depth)*smoothstep(.08,.78,uShared);
    float clusterWake=exp(-sq((cx+.18*shift)/(.030+.044*depth))
      -sq((y-(.70+.13*depth))/.24));
    c+=vec3(.068,.17,.23)*starWake*starShards*starFresnel*openWater;
    c+=vec3(.018,.056,.13)*clusterWake*starFresnel*.48*openWater;
    // Fragment the thin crest using the same facets as the reflected sky.
    if(filaments>.001){
      float facets=.45*broken+.3*ripple+.25*n;
      float thread=min(filaments,.92)*smoothstep(.46,.78,facets)*openWater;
      vec3 tint=mix(vec3(.16,.42,.56),vec3(1.,.65,.29),min(1.,1.43*(gold+amber)));
      c+=tint*thread;
    }
  }
  c*=1.-.20*min(force,1.);
  c+=vec3(.068,.124,.173)*rim*(.36+broken*.86);
  c+=vec3(.033,.058,.08)*max(0.,-wave)*ripple;
  // No wave coordinates or animated noise in the solid silhouettes.
  float relief=noise(p*vec2(21.,28.)+.26*n);
  float frost=noise(p*vec2(137.,93.)+n);
  vec3 glaze=vec3(.032,.076,.129)*(.60+.49*relief+.27*n+.21*grain);
  // Delicate subsurface frozen-lake fractures & deep-ice aurora gleam (zero extra passes)
  float fA=abs(noise(p*vec2(14.,32.)+vec2(2.4,relief*2.1))-.5);
  float fB=abs(noise(p*vec2(31.,62.)+vec2(n*2.2,-1.3))-.5);
  float veinA=exp(-fA*42.)*(1.-smoothstep(.02,.28,max(0.,iceEdge-y)))*.92;
  float veinB=exp(-fB*78.)*(1.-smoothstep(.04,.34,max(0.,iceEdge-y)))*.65;
  float fracture=clamp(veinA*.78+veinB*.52,0.,1.);
  glaze+=mix(vec3(.135,.245,.325),vec3(.18,.38,.40),uShared*.75)*fracture*(.55+.45*uShared+.25*relief);
  float crack=abs(gap+.014+.008*(grain-.5)+.017*(frost-.5));
  glaze+=vec3(.138,.22,.28)*exp(-crack*172.)*(.14+.80*n);
  // Shore-ice lip catches shimmering pulse when active ripples lap the frozen edge
  float lipBand=exp(-abs(iceEdge-y)*135.);
  float waveLap=clamp(rim*.85+abs(wave)*.65+force*.45,0.,1.4);
  glaze+=mix(vec3(.11,.24,.30),vec3(.42,.34,.22),exp(-sq((x-uStar.x)*metric.x/.12))*.55)*lipBand*(.13+waveLap*.66)*(.45+.55*frost);
  float iceSpark=step(.962,hash(floor(p*vec2(260.,190.))))*exp(-abs(iceEdge-y)*48.)*(.45+.55*sin(uTime*1.3+p.x*53.+p.y*37.));
  glaze+=vec3(.24,.36,.44)*iceSpark*(1.-uStill*.45);
  float drift=smoothstep(.015,.096,iceEdge-y+.038*(n-.5)+.02*(grain-.5)+.071*(relief-.5));
  vec3 snow=vec3(.16,.237,.344)*(.48+.33*n+.15*grain+.50*relief);
  glaze=mix(glaze,snow,drift*uShore);
  if(y>.72){
    float spit=smoothstep(.27,.88,relief+.19*n);
    glaze=mix(vec3(.018,.035,.065),glaze,.22+.48*spit);
    glaze+=vec3(.046,.070,.084)*exp(-abs(bank-y)*108.)*spit;
  }
  c=mix(c,glaze,ice);
  if(uShore>.5){
    float right=step(.5,ledge.x);
    float level=mix(.354,.235,right);
    float lean=ledge.x-mix(.087,.924,right);
    float base=level-mix(.049,.039,right);
    float anchor=exp(-sq((y-base+.012)/.034)-sq(lean/.064));
    c*=1.-.61*anchor*(1.-ice);
    if(rock<1.1){
      float crest=smoothstep(-.003,.034,y-level+.030*(n-.4)+.012*(frost-.5)+.25*lean);
      vec3 slate=vec3(.011,.023,.04)*(.62+.79*relief+.33*grain);
      vec3 slab=mix(slate,snow*(.85-.36*rock+.13*frost),crest);
      c=mix(c,slab,1.-smoothstep(.94,1.06,rock));
    }
  }
  gl_FragColor=vec4(c,mix(opacity,1.,hard)*uStrength);
}`;

export function createIceLake(e,response){
  const reflection=e.params.get('reflection')!=='off',shore=e.params.get('shore')!=='off',ripple=e.params.get('ripple')!=='off';
  const pool=Array.from({length:N},()=>new T.Vector4(0,0,-9,0));
  const u={uTrip:{value:0},uSize:{value:new T.Vector2()},uStar:{value:new T.Vector2()},uCluster:{value:new T.Vector2()},uLamp:{value:new T.Vector3()},uLine:{value:0},uClock:{value:0},uTime:{value:0},uWind:{value:0},uWaves:{value:pool.map(w=>w.clone())},uSurprise:{value:-10},uStill:{value:0},uStrength:{value:0},uShore:{value:Number(shore)},uGlow:{value:Number(reflection)}};
  u.uRoam={value:0};u.uShared={value:0};
  u.uCurtain={value:Number(e.params.get('veil')!=='off')};
  const material=new T.ShaderMaterial({uniforms:u,transparent:true,depthTest:false,depthWrite:false,vertexShader,fragmentShader});
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);mesh.frustumCulled=false;mesh.renderOrder=-890;e.scene.add(mesh);
  const spray=shore?lakeSpray(u):null;if(spray)e.scene.add(spray);
  let clock=0,head=0,count=0,flash=-10,last=-10,inputs=0,firstCost=0,firstFrameMs=null,startInput=null;
  let prepared=0;
  let width=0,height=0,line=0;
  const target=new T.Vector2();
  const project=(v,out)=>out.set(v.x/width,clamp(.73-(1-v.y/height-line)*.82,.32,.67));
  const clear=()=>{for(const w of pool)w.w=0;flash=last=-10;count=0;};
  function update(k,sky,z,pan=0,cue){
    u.uRoam.value=pan;
    u.uShared.value=e.params.get('glimmer')==='off'?0:cue?.light||0;
    if(width!==e.width||height!==e.height){width=e.width;height=e.height;clear();}
    if(k<.5&&prepared<2){
      if(!prepared)e.post.prepareLocal(mesh);else if(spray)e.post.prepareLocal(spray);
      prepared++;
    }
    u.uTrip.value=k;if(spray)spray.visible=k>.24;
    const aspect=width/height,vertical=1-smoothstep(aspect,.59,1.2);
    const base=CONFIG.environment.horizonY+z.pitch*.022+(e.vista?.018:0)-.117*smoothstep(z.environmentWeight,.04,.67)-.366;
    const final=lerp(.272,.235,vertical),lift=(final+.048-base)*k;
    line=Math.max(0,base+lift-.048)*smoothstep(k,0,.17);
    const moon=e.companion&&e.params.get('sideLight')!=='off'?smoothstep(k,.53,.98):0;
    const approach = cue?.trail ?? 0;
    const viewYaw=(pan*.122-approach*.067)*aspect;
    const houseZoom=1+.21*k+.31*approach;
    const yaw=e.environment.shore(lift,reflection?line:-1,e.time,k,viewYaw,moon,approach,houseZoom);
    const hut=e.journey?.uniforms.uHut.value;
    const size=(hut?.z??Math.max(.05-.013*vertical,24/height))*houseZoom;
    const home=hut?.x??-aspect*lerp(.257,.398,vertical);
    const wx=.5+(home-.34*yaw-.162*size)/aspect;
    const wy=(hut?hut.y-.366:base-.02)+lift+.156*size;
    const light=e.evening.flags.cabin&&wx>0&&wx<1&&wy>line?smoothstep(Math.abs(wx-.5),.04,.22)*e.evening.uniforms.uDusk.value.w:0;
    project(sky.eye,u.uStar.value);project(sky.m45,u.uCluster.value);
    u.uLamp.value.set(wx,clamp(1-(wy-line)/Math.max(.05,line)*.73,.63,.86),light*(1+.44*approach));
    target.set(sky.eye.x,height*(1-line*u.uStar.value.y));
    u.uSize.value.set(width,height);u.uLine.value=line;u.uTime.value=e.time;u.uWind.value=e.wind.state.sky;
    u.uClock.value=clock;u.uSurprise.value=flash;u.uStill.value=Number(e.reducedMotion);u.uStrength.value=smoothstep(k,.02,.25);
    count=0;
    for(let i=0;i<N;i++){
      const w=pool[i];if(clock-w.z>(e.reducedMotion?.46:2.18))w.w=0;
      if(w.w)count++;u.uWaves.value[i].copy(w);
    }
    mesh.visible=line>.0005;
  }
  function region(px,py){
    const x=px/width,y=(1-py/height)/line;
    if(!(line>0&&x>=0&&x<=1&&y>=0&&y<=1))return 'sky';
    const margin=Math.max(.009,1.2/(height*line));
    const ledge=x+.39*u.uRoam.value;
    if(y<shelf(ledge)+margin||y>far(x+.05*u.uRoam.value)-margin)return 'ice';
    if(shore&&Math.min(rock(ledge,y,.087,.354,.067,.119),rock(ledge,y,.924,.235,.056,.095))<1.14)return 'rock';
    return 'water';
  }
  function touch(px,py,down,dx=0){
    const begin=performance.now();if(!ripple||region(px,py)!=='water')return false;
    const x=px/width,y=(1-py/height)/line;
    const aligned=reflection && Math.abs(px-target.x)<Math.max(16,.037*Math.min(width,height))&&Math.abs(y-u.uStar.value.y)<.26;
    if(aligned&&!response.played){flash=clock;response.played=true;}
    if(down)e.sound?.surface();
    const prev=pool[(head+N-1)%N];
    const moved=Math.hypot((prev.x-x)*width,(prev.y-y)*height*line);
    if(!down&&moved<12&&clock-last<.09)return true;
    if(!down&&clock-last<.036&&moved<28)return true;
    // Use distance since the last accepted contact, including coalesced moves.
    let strength=down ? .97 : .54;
    if(!down && !e.reducedMotion){
      const speed=moved/(Math.min(width,height)*Math.max(1/60,clock-last));
      strength=lerp(.39,.78,smoothstep(speed,.16,1.52));
    }
    const amp=strength*(aligned?1.23:1)*(dx<0?-1:1);
    pool[head].set(x,y,clock,amp);head=(head+1)%N;last=clock;inputs++;
    if(inputs===1){firstCost=performance.now()-begin;startInput=begin;}
    e.requestRender();return true;
  }
  return {update,region,touch,target,ripple,advance(dt){clock+=dt;},
    get alive(){return clock-last<(e.reducedMotion?.48:2.2);},
    snapshot(){return {line,clock:u.uClock.value,flash:u.uSurprise.value,target:target.toArray(),lamp:u.uLamp.value.toArray(),waves:u.uWaves.value.filter(w=>w.w!==0).map(w=>w.toArray())};},
    presented(){if(startInput!==null){firstFrameMs=performance.now()-startInput;startInput=null;}},
    diagnostics(){return {line,target:target.toArray(),lamp:u.uLamp.value.toArray(),clock,flash,count,inputs,firstCost,firstFrameMs,reflection,ripple,shore};},
    dispose(){
      if(spray){spray.removeFromParent();spray.geometry.dispose();spray.material.dispose();}
      mesh.removeFromParent();material.dispose();mesh.geometry.dispose();e.environment.shore();
    }};
}
