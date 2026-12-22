import * as T from 'three';
import {createRandom} from '../utils/random.js';
import {CONFIG} from '../config.js';
import {envelope} from './Envelope.js';
import {furnish} from './CabinInterior.js';
import {makeWindow,makeSpindrift} from './CabinWindow.js';

// All measurements are relative to the window, glass plane z=0, y=1.55.
// Batched surfaces share one palette and one draw each, including the whole woodlot.
export function batch(uniforms, order, empty=false) {
  // Preallocate the two local batches to avoid growing millions of boxed numbers on entry.
  const trees=order<-.3,cap=empty?0:trees?88000:26000;
  const xyz=new Float32Array(cap*3),normals=new Float32Array(cap*3),color=new Float32Array(cap*3),kinds=new Uint8Array(cap),ids=new Uint32Array(empty?0:trees?160000:90000);
  let vertices=0,count=0;
  const shape=(g,x,y,z,c,kind=0,angle=0,axis='z')=>{
    const base=vertices;
    if(angle)g[axis==='x'?'rotateX':axis==='y'?'rotateY':'rotateZ'](angle);
    g.translate(x,y,z);
    const pos=g.attributes.position.array,n=g.attributes.normal.array;
    const rgb=new T.Color(c);
    vertices+=pos.length/3;
    if(vertices>cap||count+(g.index?.count??pos.length/3)>ids.length)throw new Error('Cabin geometry capacity');
    xyz.set(pos,base*3);normals.set(n,base*3);kinds.fill(kind,base,vertices);
    if(g.userData.colors)color.set(g.userData.colors,base*3);else for(let j=base;j<vertices;j++)rgb.toArray(color,j*3);
    if(g.index)for(const j of g.index.array)ids[count++]=base+j;else for(let j=base;j<vertices;j++)ids[count++]=j;
    g.dispose();
  };
  const box=(x,y,z,w,h,d,c,k=0,a=0,axis='z')=>shape(new T.BoxGeometry(w,h,d),x,y,z,c,k,a,axis);
  const ell=(x,y,z,w,h,d,c,k=1,a=0)=>shape(new T.SphereGeometry(1,10,6).scale(w,h,d),x,y,z,c,k,a);
  const round=(x,y,z,r,R,h,c,k=0,seg=24)=>shape(new T.CylinderGeometry(r,R,h,seg),x,y,z,c,k);
  function mesh(){
    const g=new T.BufferGeometry();g.setIndex(new T.BufferAttribute(ids.subarray(0,count),1));
    for(const [key,data,n] of [['position',xyz,3],['normal',normals,3],['aPaint',color,3],['aKind',kinds,1]])g.setAttribute(key,new T.BufferAttribute(data.subarray(0,vertices*n),n));
    const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:true,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`attribute vec3 aPaint;attribute float aKind;varying vec3 vP,vN,vC;varying float kind,depth;
    uniform float uTime;
    void main(){vP=position;vN=normal;vC=aPaint;kind=aKind;
      if(aKind>7.5 && aKind<8.5)vP.x+=.012*sin(uTime*.54+position.y*3.)*(1.-smoothstep(1.,2.6,position.y));
      vec4 mv=modelViewMatrix*vec4(vP,1.);depth=-mv.z/.145;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying vec3 vP,vN,vC;varying float kind,depth;uniform vec4 uDusk;uniform float uNearMix,uPath,uTime,uOpen,uDesk,uHover,uBreath;uniform vec2 uSill;
    float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
    float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
    void main(){
      if(uSill.x>0. && gl_FragCoord.y*uSill.y>1.-uSill.x)discard;
      vec3 p=vP;vec3 n=normalize(vN);float night=uDusk.y;
      float moon=clamp(dot(n,normalize(vec3(-.54,.83,.33))),0.,1.);
      float nearLamp=exp(-length((p-vec3(-.43,1.39,-.59))*vec3(1.44,1.45,1.2)));
      float hearth=(1.-.65*uDesk)*(.038*sin(uTime*1.35)+.022*sin(uTime*2.9+1.1));
      vec3 light=vec3(1.,.51,.20)*mix(.74,1.04,uDusk.w)*(1.+hearth);
      vec3 sky=mix(vec3(.59,.69,.87),vec3(.152,.255,.454),night);
      vec3 c=vC*sky*(.34+.8*moon);
      vec2 q=abs(n.z)>.42?p.xy:p.zy;
      if(kind<.5 || (kind>3.5 && kind<4.5)){
        if(kind>3.5)q=q.yx;
        q.y+=.009*sin(3.*q.x+4.*q.y)+.014*noise(3.*q);
        float grain=noise(q*vec2(1.8,91.))+.38*noise(q*vec2(11.,338.));
        c*=.58+.65*grain;
        float frame=exp(-abs(abs(p.x)-1.02)*6.)*smoothstep(.5,1.1,p.y)*(1.-smoothstep(2.2,2.75,p.y));
        c+=light*(.05+.20*uDusk.w)*(.45+.8*grain)*(frame*.51+nearLamp*.5);
      }else if(kind<1.5){
        float powder=.85+.13*noise(14.*p.xz)+.04*noise(91.*p.xy);
        c*=powder*(.56+.44*max(n.y,0.));
        c+=light*(.11+.41*uDusk.w)*nearLamp*max(n.y,.24);
      }else if(kind<2.5){
        float lace=noise(p.xy*vec2(17.,25.));
        c*=.63+.36*lace;
        c+=vec3(.008,.015,.025)*(.38+moon)*(.32+.78*lace);
        if(vC.b>.055 && lace<.24)discard;
      }else if(kind<3.5){
        vec2 a=p.xz;float bend=.33*sin(.56*a.y)+.09*sin(a.y*1.3);
        float trail=abs(a.x-.48*a.y*smoothstep(3.,19.,a.y)-bend);
        float tracks=exp(-trail*trail*.49)*smoothstep(.12,3.6,a.y);
        vec2 across=vec2(.90*a.x-.43*a.y,.43*a.x+.90*a.y);
        float folds=noise(across*.32);
        float drift=noise(across*vec2(1.5,2.3)+folds*1.6)*.097+noise(across*vec2(5.1,9.2))*.048;
        float rim=exp(-abs(trail-1.35+folds*.31)*3.5);
        float shade=noise(across*vec2(.32,.6)+folds);
        c*=.50+.19*folds+drift-.11*tracks+.08*rim;
        c*=1.-.51*smoothstep(1.13,4.8,trail)*(.3+.7*shade);
        float brash=noise(a*vec2(37.,59.));
        c+=vec3(.019,.026,.044)*(brash-.45)*(1.-smoothstep(4.,24.,depth));
        c*=1.-.58*exp(-max(0.,p.z)*1.36);
        c+=light*(.054+.41*uDusk.w)*exp(-length(vec2(p.x+.13*p.z,p.z-1.)*vec2(.79,.68)))*(.58+drift);
      }else if(kind>4.5){
        vec3 toLamp=vec3(-.43,1.39,-.59)-p;
        float direct=max(dot(n,normalize(toLamp)),.0);
        float spot=exp(-length(toLamp)*1.27);
        c=vC*(vec3(.15,.108,.085)+light*(.42+spot*(1.5+direct*3.8)));
        if(kind<5.5)c*=.64+.57*noise(p.xy*vec2(5.,93.))+.14*noise(p.xz*vec2(31.,3.));
        if(kind>6.5&&kind<7.5){
          float pleat=.92+.08*cos(atan(p.z+.705,p.x+.635)*49.);
          c=vC*(1.29+.29*uOpen)*pleat*(1.04-.58*smoothstep(1.46,1.8,p.y));
        }
        if(kind>7.5 && kind<8.5)c*=.53+.47*abs(n.z);
        if(kind>8.5 && kind<12.5){
          float soft=clamp(.94-.55*(p.x-.37)+.18*(1.15-p.y),.66,1.);
          c=vC*vec3(1.15,.94,.78)*soft*(1.+.12*uHover);
          if(kind>9.5 && kind<10.5)c*=.90+.17*abs(n.y);
          if(kind>10.5 && kind<11.5)c=vec3(.84,.730,.562)*(.95+.05*soft);
          if(kind>11.5)c+=vec3(.21,.14,.092)*(.17+uHover*.34)*smoothstep(.53,.60,p.x);
        }
        if(kind>5.5&&kind<6.5)c+=vec3(.067,.052,.029)*pow(max(0.,n.y),6.);
        if(kind>12.5){
          // The grain follows each plank, never the lens. Shallow scratches
          // catch the left-hand lamp; broad occlusion grounds the props.
          vec2 a=p.xz;float row=(a.y+.28)/.219;float board=floor(row+.5);
          float seam=abs(fract(row)-.5);
          float wiggle=.012*noise(a*vec2(2.8,7.))+.004*sin(8.*a.x+board*2.);
          vec2 grainUV=vec2(a.x+board*1.45,a.y+wiggle);
          float fiber=noise(grainUV*vec2(3.,133.))+.36*noise(grainUV*vec2(16.,460.));
          float cut=pow(noise(vec2(a.x*12.,(a.y+.061*a.x)*350.)),14.);
          float groove=smoothstep(.0,.018,seam);
          float pool=exp(-1.75*length((a+vec2(.58,.63))*vec2(.89,1.27)));
          float v=.64+.42*fiber+.12*hash(vec2(board,7.));
          vec3 walnut=vec3(.139,.066,.038)*v*(.59+.41*groove);
          vec2 delta=abs(a-vec2(.59,-.59))-vec2(.325,.39);
          walnut*=1.-.46*exp(-length(max(delta,0.))*65.);
          if(kind>13.5&&kind<14.5){
            float skin=noise(a*495.);float hem=min(-delta.x,-delta.y);
            float thread=(1.-smoothstep(.0003,.0018,abs(hem-.013)))*smoothstep(.24,.53,fract((a.x+a.y)*105.));
            walnut=vec3(.165,.083,.046)*(.83+.31*skin+.53*thread+.06*noise(a*59.));
          }
          vec3 room=vec3(.115,.143,.221)+vec3(1.23,.89,.578)*(.245+pool*(1.96+.20*uBreath));
          vec3 desk=walnut*room+vec3(.024,.012,.004)*cut;
          vec2 tea=a+vec2(.033,.55);float D=length(tea);
          float shade=1.-.71*(1.-smoothstep(.154,.225,D));
          shade*=1.-.45*exp(-length((tea-vec2(.225,.05))*vec2(4.3,10.)));
          shade*=.29+.71*smoothstep(.145,.195,length(a+vec2(.635,.705)));
          shade*=.36+.64*smoothstep(.082,.163,length(a-vec2(.727,-1.16)));
          vec2 ed=abs(a-vec2(.604,-.383))-vec2(.202,.124);
          shade*=1.-.71*exp(-length(max(ed,0.))*35.);
          c=desk*shade+vec3(.006,.007,.011)+vec3(.064,.040,.016)*pool*pow(fiber*.74,4.);
        }
        if(kind>5.5 && kind<6.5 && uDesk>0.){
          vec2 rel=p.xz+vec2(.033,.55);float radius=length(rel);
          if(radius<.234 && p.y<1.272){
            float shine=pow(max(dot(n,normalize(vec3(-.68,.32,.67))),0.),12.);
            vec3 ceramic=vec3(.227,.315,.332)*(.50+.68*max(n.y,0.)+.52*direct)+vec3(.186,.104,.038)*direct;
            ceramic*=.56+.44*smoothstep(1.02,1.23,p.y);
            if(p.y<1.038)ceramic*=.62+.8*smoothstep(.10,.20,radius);
            if(p.y>1.245 && radius<.124){
              ceramic=vec3(.057,.018,.009)+vec3(.074,.028,.004)*smoothstep(.071,.124,radius);
              ceramic+=vec3(.39,.281,.156)*exp(-460.*abs(radius-.114))*smoothstep(.01,.09,-rel.x);
            }
            if(p.y>1.25&&radius>.124)ceramic+=vec3(.25,.19,.13);
            c=mix(c,ceramic+vec3(.48,.31,.19)*shine,uDesk);
          }else c*=1.-.51*uDesk;
        }
        if(kind>6.5 && kind<7.5)c*=1.+uBreath*.095;
        if(kind>4.5 && kind<5.5)c*=1.-.72*uDesk;
      }
      vec3 haze=mix(vec3(.163,.21,.312),vec3(.014,.038,.088),night);
      float fog=1.-exp(-.009*max(0.,depth-6.));
      float a=uNearMix;
      if(kind<1.5 || (kind>3.5&&kind<4.5) || (kind>7.5&&kind<8.5))a*=1.-smoothstep(.22,.64,uDesk);
      if(kind>14.5)a*=smoothstep(.39,.68,uDesk);
      if(kind>1.5 && kind<3.5){a=uPath;fog*=.83;}
      if(a<.002)discard;
      gl_FragColor=vec4(mix(c,haze,min(.70,fog)),a);
    }`});
    const m=new T.Mesh(g,mat);m.renderOrder=order;return m;
  }
  return {shape,box,ell,round,mesh};
}

// A curving corridor, measured in local metres. Side trees never occupy the path.
export function makeWoods(u) {
  const {shape,round,mesh}=batch(u,-.34),r=createRandom(CONFIG.seed^14097);
  // Non-uniform grid: beyond the pine belt it continues behind the starting eye.
  const land=new T.PlaneGeometry(116,118,101,138);land.rotateX(-Math.PI/2);land.translate(0,0,43);
  const h=(x,z)=>{
    const f=Math.abs(x-.48*z*T.MathUtils.smootherstep(z,3,19)-.33*Math.sin(z*.56));
    const ridges=.07*Math.cos(x*.57-z*.12)*Math.sin(x*.69+z*.71)+.046*Math.sin(x*1.7-z*.26);
    return -.11+(.32+.14*Math.cos(.42*z+x*.21))*T.MathUtils.smoothstep(f,.55,4.4)+ridges+.05*Math.cos(z*.58+x*.17);
  };
  const a=land.attributes.position;
  for(let j=0;j<a.count;j++){
    const v=a.getZ(j),z=v+Math.max(0,v-63)**2*.37,f=a.getX(j)/58;
    const x=.48*z+f*(16+Math.abs(z)*.9+42*f*f);
    a.setXYZ(j,x,h(x,z),z);
  }
  land.computeVertexNormals();shape(land,0,0,0,0xb8cde5,3);
  function spruce(x,z,H){
    const y=h(x,z);round(x,y+.24*H,z,.035,.026*H,H*.71,0x251e23,2,6);
    const verts=[],colors=[];
    for(let j=0;j<10;j++){
      const t=j/10,R=H*(.235-.191*t)*r.range(.77,1.17),base=H*(.13+t*.85),span=H*(.25-.145*t);
      const count=9;for(let k=0;k<count;k++){
        const theta=k*Math.PI*2/count+j*3.34,reach=R*r.range(.74,1.11);
        const vx=Math.cos(theta),vz=Math.sin(theta),dx=-vz*reach*.44,dz=vx*reach*.44;
        for(const snow of [false,true]){
          const len=reach*(snow?.91:1),px=vx*len,pz=vz*len,b=base+(snow?.025:-.008)*H+r.signed()*.012*H;
          const root=[0,base+span+(snow?.019*H:0),0],l=[px*.64+dx,b+.024*H,pz*.64+dz],m=[px,b,pz],s=[px*.64-dx,b+.019*H,pz*.64-dz];
          verts.push(...root,...l,...m,...root,...m,...s);
          const paint=new T.Color(snow?0x859cb2:0x122339).multiplyScalar(r.range(.52,1.19));for(let n=0;n<6;n++)colors.push(...paint.toArray());
        }
      }
    }
    const pine=new T.BufferGeometry();pine.setAttribute('position',new T.Float32BufferAttribute(verts,3));pine.computeVertexNormals();pine.userData.colors=colors;shape(pine,x,y,z,0x42576c,2);
  }
  for(const side of [-1,1])for(let i=0;i<31;i++){
    const z=i<4?-3-i*2:6.3+(i-4)*3.42+r.signed()*1.17+Math.max(i-24,0)**2*5.1;
    const offset=i<4?6+r()*6:(i%3===0?3.58+r()*.91:4.45+r()*7.2);
    const lane=.48*z;
    const gap=z<16?(side<0?2.9:1.15):T.MathUtils.smoothstep(z,81,149)*11;
    spruce(lane+side*(offset+gap),z,r.range(3.9,9.7)*(i%3===0?.91:1));
  }
  return mesh();
}

export function makeShell(u,interactive=false){
  const room=batch(u,-.28),{box,ell,shape,mesh}=room,snow=0xd6e6f3,r=createRandom(927512),timber=0x543b34;
  if(interactive)furnish(room,true);
  // Gable with a true opening; the interior is never a luminous decal.
  for(let i=0;i<22;i++){
    const y=.087+i*.174,half=Math.min(3.05,(5.78-y)*1.12);const c=new T.Color(i%4===0?0x785749:0x6a4c3e).multiplyScalar(r.range(.77,1.2));
    if(y>.60&&y<2.50){for(const side of [-1,1])box((half+1.025)*.5*side,y,-.16,half-1.025,.17,.25,c);}
    else box(0,y,-.16,half*2,.17,.25,c);
  }
  for(let j=0;j<10;j++)box(0,3.9+.174*j,-.17,Math.max(.14,(5.72-3.9-.174*j)*2.35),.172,.24,timber);
  for(const sign of [-1,1]){
    box(3.07*sign,1.43,-3.44,.21,3.34,6.9,timber);box(3*sign,1.45,.02,.26,3.18,.29,0x392c29,4);
    const angle=-sign*.688;
    box(sign*1.735,4.253,-3.12,4.58,.31,8.14,0x36282a,0,angle);
    box(sign*1.81,4.475,-3.12,4.66,.347,8.18,snow,1,angle);
    const g=new T.SphereGeometry(1,42,12),v=g.attributes.position;
    for(let k=0;k<v.count;k++){
      const x=v.getX(k),y=v.getY(k),z=v.getZ(k),t=(1+x)*.5;
      const depth=.19+.025*Math.sin(x*19.)+.017*Math.cos(x*33.+sign);
      const taper=Math.pow(Math.max(.003,1-x*x),-.34);
      v.setXYZ(k,sign*(t*3.72-.04),5.94-t*3.05+y*taper*depth,.922+z*taper*depth);
    }
    g.computeVertexNormals();shape(g,0,0,0,snow,1);
    for(let j=0;j<22;j++)box(3.196*sign,.09+.16*j,-3.42,.07,.155,6.91,timber);
    box(sign*1.05,1.55,.018,.156,1.976,.24,0x483127,4);
    box(sign*1.152,1.55,.095,.049,2.04,.08,0x725343,4);
    for(const anchor of [.745,2.36])ell(sign*1.055,anchor,.141,.014,.014,.008,0x282428,4);
    box(sign*.966,1.55,.042,.041,1.77,.091,0x916342,4);
    box(sign*.306,1.55,.026,.037,1.75,.086,0x39251d,4);
  }
  box(1.56,5.24,-2.61,.52,2.74,.62,0x4e4243);box(1.56,6.63,-2.61,.65,.15,.73,0x292b32);box(1.55,6.74,-2.61,.66,.09,.75,snow,1);
  box(0,2.51,.052,2.36,.165,.29,timber);box(0,.593,.087,2.41,.175,.407,0x50372e);
  box(0,2.055,.024,1.94,.035,.088,0x513729);box(0,.683,.045,2.12,.049,.18,0x815636);
  // One continuous wind-deposited section, not a row of snowballs.
  function drift(radius,center,height,front,thickness,seed){
    const g=new T.SphereGeometry(1,69,21),v=g.attributes.position;
    for(let i=0;i<v.count;i++){
      const x=v.getX(i)*radius,y=v.getY(i),z=v.getZ(i);
      const bank=.72+.15*Math.sin(3.6*x+seed)+.074*Math.cos(12.5*x)+.034*Math.sin(39*x+z*2.3);
      const lip=height*bank*(.93+.083*Math.sin(7*x-3*z));
      const end=Math.sqrt(Math.max(.0001,1-x*x/(radius*radius)));
      v.setXYZ(i,x,center+y*lip/Math.pow(end,.56)+.012*Math.sin(x*9.1+z),front+thickness*z/Math.pow(end,.47)*(.98+.10*Math.cos(x*8.22)));
    }
    g.computeVertexNormals();shape(g,0,0,0,snow,1);
  }
  drift(1.30,.685,.118,.186,.198,2.2);drift(4.26,-.076,.49,.32,.91,1.54);
  // A recessed weather seal prevents distant sky leaking between exterior boards.
  for(const sign of [-1,1])box(2.033*sign,1.43,-.32,2.027,3.04,.065,0x20181a);
  box(0,3.04,-.32,6.15,1.22,.062,0x231c20);
  box(0,.268,-.32,6.13,.692,.06,0x1d1513);
  if(!interactive)furnish(room);
  return mesh();
}

export function createCabin(e,worker){
  const root=new T.Object3D();root.name='snow-trail';root.scale.setScalar(.145);
  const u={...e.evening.uniforms,uOpen:{value:0},uBreeze:{value:0},uTime:{value:0},uNearMix:{value:0},uPath:{value:0}};
  Object.assign(u,{uSill:{value:new T.Vector2(-1,0)},uDesk:{value:0},uHover:{value:0},uBreath:{value:0}});
  const asyncShell=!!worker&&e.noteEnabled;
  const now=performance.now(),prep={shellWorker:false,shellMs:0,compile:[],fallback:false};
  const shell=asyncShell?batch(u,-.28,true).mesh():makeShell(u,e.noteEnabled);
  let filled=!asyncShell;
  if(filled)prep.shellMs=performance.now()-now;
  const glass=makeWindow(e,u),snow=makeSpindrift(u);
  const warm=asyncShell?[shell,glass.pane,snow,glass.vapor]:[];
  const packet=e.noteEnabled?envelope(e,root,shell,glass,u):null;
  let woods=null,woodsMs=0,workerWoods=false,closed=false;
  root.add(shell,glass.pane,glass.vapor,snow);e.scene.add(root);
  if(worker){
    worker.onmessage=({data})=>{
      if(closed)return;
      if(data.ice){glass.acceptIce(data.ice,data.ms);return;}
      if(data.shell?filled:woods)return;
      const g=new T.BufferGeometry();g.setIndex(new T.BufferAttribute(data.index,1));
      for(const [key,array] of Object.entries(data.attributes))g.setAttribute(key,new T.BufferAttribute(array,key==='aKind'?1:3));
      if(data.shell){
        shell.geometry.dispose();shell.geometry=g;filled=true;prep.shellWorker=true;prep.shellMs=data.ms;return;
      }
      woods=new T.Mesh(g,shell.material);woods.renderOrder=-.34;woods.visible=false;root.add(woods);
      woodsMs=data.ms;workerWoods=true;
    };
    worker.onerror=ev=>{ev.preventDefault();worker.terminate();};
    worker.postMessage({frost:glass.frost,shell:asyncShell});
  }
  return {root,glass,snow,packet,u,prep,get woodsMs(){return woodsMs;},get workerWoods(){return workerWoods;},update(t,fade,path){
    if(warm.length&&t>.001){
      const begin=performance.now();e.post.prepareLocal(warm.shift());prep.compile.push(performance.now()-begin);
    }
    if(!filled&&t>.075){
      const begin=performance.now(),local=makeShell(u,true);shell.geometry.dispose();shell.geometry=local.geometry;
      local.material.dispose();filled=true;prep.fallback=true;prep.shellMs=performance.now()-begin;
    }
    if(!woods&&t>.136){const begin=performance.now();woods=makeWoods(u);root.add(woods);woodsMs=performance.now()-begin;}
    u.uTime.value=e.time;u.uNearMix.value=fade;u.uPath.value=path;u.uBreeze.value=e.wind.state.air;
    // Stage first uses: wall, distant lit pane, trail, flakes, then interior vapour.
    // A transparent vapour shader is unnecessary while the cup is subpixel.
    shell.visible=filled&&t>.018;
    if(packet)packet.mesh.visible=t>.32;
    glass.pane.visible=t>.048;
    if(woods)woods.visible=path>.002;
    snow.visible=t>.21;
    glass.vapor.visible=glass.steam&&t>.45;
    glass.update(t);
  },dispose(){
    closed=true;worker?.terminate();root.removeFromParent();glass.dispose();
    const materials=new Set();root.traverse(m=>{m.geometry?.dispose();if(m.material)materials.add(m.material);});
    for(const material of materials)material.dispose();
  }};
}
