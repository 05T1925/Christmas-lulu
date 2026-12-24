import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';
import { decorateSpruce, lightSweep, sway } from './Garland.js';

// One mesh, shared physical anchors for the old particle population and the new boughs.
// Nested, drooping sprays carry irregular snow pillows on top of a dark evergreen underside.
export function makeSpruce(group, quality, evening) {
  const rng = createRandom(CONFIG.seed ^ 0x17cf13), range = rng.range;
  const positions=[], tint=[], indices=[], shoots=[], tips=[], bases=[], fans=[];
  const V=THREE.Vector3, TAU=Math.PI*2, {baseY,height}=CONFIG.tree;
  const small=quality.tier==='mobile';
  function vertex(p,snow,light,flex) {
    positions.push(p.x,p.y,p.z);tint.push(snow,light,flex);return positions.length/3-1;
  }
  function blade(a,b,w,h,load,exposure,flex,phase,sub) {
    const dir=b.clone().sub(a),len=dir.length();
    const side=new V(-dir.z,0,dir.x).normalize();
    const seg=sub?4:7;
    const base=positions.length/3;
    // Asymmetric cross section: the snowy lip breaks above the tips of the needles.
    for(let j=0;j<=seg;j++) {
      const u=j/seg;
      const p=a.clone().addScaledVector(dir,u);
      p.y += len*(-.071*Math.sin(Math.PI*u)+.025*u**5);
      p.addScaledVector(side,w*.13*Math.sin(phase+u*4.));
      const envelope=(.23+.89*Math.sin(Math.pow(u,.76)*Math.PI))* (1.-.34*u);
      const width=w*envelope*range(.86,1.12), z=h*envelope*range(.82,1.12);
      const f=flex*(.6+.4*u),l=exposure*(.67+.33*u);
      const drift=load*(.86+.14*Math.cos(phase+u*6.6));
      const v=(cross,up,s,c)=>vertex(p.clone().addScaledVector(side,width*cross).add(new V(0,z*up,0)),s,c*l,f);
      v(-1,-.38,0,.61);v(-.86,.16,0,.85);v(-.82,.25,drift,.84);
      v(-.38,.88,drift,1.02);v(.14,1.06,drift,1.12);v(.77,.61,drift,.96);
      v(.88,.05,drift,.82);v(1,-.18,0,.8);v(.20,-.92,0,.45);
      if(j){for(let k=0;k<9;k++){const l=base+(j-1)*9+k,n=base+(j-1)*9+(k+1)%9;indices.push(l,l+9,n,n,l+9,n+9);}}
      if(j>0 && j<seg){
        const top=p.clone();top.y+=z*.97;
        shoots.push({p:top,w:width,side,dir,flex:f});
      }
    }
    // Needle fans under the cap: serrated silhouettes, with the same sag and curl as their parent.
    const count=sub?(small?5:8):(small?13:19);
    for(let j=0;j<count;j++){
      const u=range(.12,.99), sign=j%2?1:-1, span=w*(.34+.72*Math.sin(Math.PI*u));
      const root=a.clone().addScaledVector(dir,u).addScaledVector(side,sign*span*.4);
      root.y+=len*(-.071*Math.sin(Math.PI*u)+.025*u**5)-h*.17;
      const tip=root.clone().addScaledVector(dir,range(.025,.145)).addScaledVector(side,sign*span*range(.44,.98));
      tip.y-=h*range(.09,1.08);
      const id=positions.length/3;
      vertex(root,0,exposure*.77,flex);vertex(root.clone().addScaledVector(dir,.11),0,exposure*.73,flex);
      vertex(tip,rng()<.12?.38:0,exposure*range(.6,1.15),flex);indices.push(id,id+1,id+2);
    }
  }
  // A tapering trunk continues up through the crown and reaches the snow surface.
  for(let j=0;j<=12;j++)for(let k=0;k<7;k++){
    const y=j/12,r=.09*(1.-y)+.009,a=k*TAU/7;
    const id=vertex(new V(r*Math.cos(a),CONFIG.ground.y-.14+y*(height+.58),r*Math.sin(a)),0,.33,0);
    const n=id+(k===6?-6:1);if(j) indices.push(id-7,id,n,n-7,id-7,n);
  }
  const levels=[.069,.154,.246,.315,.405,.49,.565,.637,.709,.782,.835,.892,.944,.98,1.014];
  const whorls = levels.map(() => []);
  let bearing=.48;
  for(const [tier,t] of levels.entries()){
    bearing+=range(.43,1.17);
    const arms=Math.round(10.7-5.5*t)+Math.floor(rng()*2);
    const radius=1.87*Math.pow(Math.max(.006,1-t),.82)+.049;
    for(let arm=0;arm<arms;arm++){
      const angle=bearing+TAU*(arm+range(-.21,.21))/arms;
      const forward=new V(Math.cos(angle),0,Math.sin(angle)),side=new V(-forward.z,0,forward.x);
      const length=radius*range(.71,1.11)*(1+.049*Math.sin(angle*3.2+t*8));
      const origin=new V(.024*Math.sin(t*7),baseY+t*height+range(-.094,.094)+.118*(1.-t),.036*Math.cos(t*9));
      const hang=length*range(.16,.268), lift=range(.028,.086)+.018*t, curve=range(-.13,.13);
      const along=u=>{
        const p=origin.clone().addScaledVector(forward,length*u).addScaledVector(side,curve*length*u*u);
        p.y+= -hang*(.68*u+.32*Math.sin(2.45*u))+lift*u**4+.067*t*u;
        return p;
      };
      const sun=range(.73,1.1), tip=along(1), width=.038+length*.049;
      blade(origin,tip,width*.85,width*1.07,range(.35,.78),sun*.78,1,angle,false);
      tips.push(tip);
      whorls[tier].push(tip);
      if(t>.25&&t<.82)bases.push({p:tip,angle,tier});
      const count=Math.max(2,Math.floor(3.1+length*3.36));
      for(let k=0;k<count;k++){
        const u=.20+.72*(k+range(-.21,.21))/count;
        for(const sign of [-1,1]){
          if (rng()<.074)continue;
          const start=along(u);start.y-=length*.072*Math.sin(Math.PI*u);
          const l=(.095+length*range(.18,.33))*(1.16-.67*u);
          const end=start.clone().addScaledVector(forward,l*.79).addScaledVector(side,sign*l*range(.45,.85));
          end.y+=range(-.113,.035)+.064*t+.046*u;
          const w=(.055+length*.061)*range(.71,1.08)*(1.08-.39*u);
          const cap=rng()<.10?range(.12,.38):range(.67,1.05);
          blade(start,end,w,w*range(.74,1.22),cap,sun*(.54+.51*u),u,angle+k*.83,true);
          if(k%2===1)fans.push({start,end,side,forward,w,u,cap,sun,sign,angle});
          if(rng()<.39)tips.push(end);
        }
      }
    }
  }
  // Downward sprays break the dark spaces between whorls. Short hanging shoots
  // follow the tangent of the actual limb, not a second conical envelope.
  for(const {start,end,side,forward,w,u,cap,sun,sign,angle} of fans){
    if(rng()<.26)continue;
    const a=start.clone().lerp(end,.46);a.y-=w*.48;
    const b=end.clone().addScaledVector(side,w*sign*range(-.4,1.2)).addScaledVector(forward,w*range(-.21,.93));
    b.y-=w*range(.78,2.02);
    blade(a,b,w*.48,w*.46,cap*range(.26,.87),sun*.86,u,angle+1.21,true);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('aSpray',new THREE.Float32BufferAttribute(tint,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const garland = decorateSpruce(group, whorls, geometry, evening);
  const mat=new THREE.ShaderMaterial({
    uniforms:{...evening?.uniforms,...garland.uniforms,uShow:{value:1},uDetach:{value:new THREE.Vector4(0,0,0,-1)}},
    vertexShader:`${evening ? 'uniform vec4 uDusk; uniform float uFarView;\n' : ''}attribute vec3 aSpray; uniform vec4 uDetach; varying vec3 vTint; varying float vCoverage; varying vec3 vLocal;
    ${sway}
    attribute vec2 aLamplight;
    ${lightSweep}
    void main(){
      vec3 p=position;
      float h=clamp((p.y+2.08)/4.85,0.,1.);
      float r=length(p.xz);
      float tip=aSpray.z*min(1.,r*1.65);
      p=onBranch(p,aSpray.z);
      vec3 N=normalize(mat3(modelMatrix)*normal+vec3(.0001));
      if(N.y<0.)N=-N;
      vec3 radial=normalize(mat3(modelMatrix)*vec3(p.x,.13,p.z));
      float sun=.49+.51*dot(N,normalize(vec3(-.76,.51,.35)));
      float key=.44+.56*dot(radial,normalize(vec3(-.76,.18,.6)));
      float ao=mix(.27,1.,smoothstep(.09,.73,r/(.15+1.9*(1.-h))));
      float energy=(.35+.53*sun+.41*key)*ao*aSpray.y;
      energy *= .95+.10*sin(p.y*40.+p.z*18.);
      float load=smoothstep(.04,.86,aSpray.x);
      float event=step(0.,uDetach.w)*(1.-smoothstep(.09,.32,distance(position,uDetach.xyz)));
      load*=1.-event*smoothstep(.02,.33,uDetach.w)*(1.-smoothstep(1.4,2.5,uDetach.w));
      vec3 wood=mix(vec3(.005,.011,.022),vec3(.027,.061,.084),max(0.,energy));
      vec3 powder=mix(vec3(.052,.089,.154),vec3(.71,.844,.98),pow(clamp(energy,0.,1.),1.7));
      vTint=mix(wood,powder,load)+vec3(.17,.104,.041)*smoothstep(.907,1.,h)*load;
      ${evening ? `
      float lunar = smoothstep(.35,1.04,key*.48+sun*.62)*ao;
      vec3 blue=mix(wood*vec3(.46,.59,.71),powder*vec3(.46,.59,.79),load);
      blue+=vec3(.126,.168,.205)*lunar*load*(.52+.46*tip);
      float auroraFlow = .5+.5*sin(p.y*2.3-uAir.x*.34+p.x*.9+p.z*.7);
      float auroraRim = smoothstep(.26,.94,lunar)*load*(.38+.62*tip)*auroraFlow;
      blue += vec3(.082,.208,.238)*auroraRim;
      vTint=mix(vTint,blue,uDusk.y*uFarView);
      float tipLight=smoothstep(.845,1.,h)*load*(.46+.60*sun);
      float crownBreath=.90+.10*sin(uAir.x*.62-h*5.2+p.x*1.4);
      vTint+=vec3(.33,.188,.070)*uDusk.w*uFarView*tipLight*crownBreath;
      float warmRim = smoothstep(.14,.90,h)*smoothstep(.52,.94,tip)*load*(.45+.55*sin(p.y*4.8-uAir.x*.48+p.z*2.6));
      vTint+=vec3(.125,.078,.034)*uDusk.w*uFarView*warmRim;
      ` : ''}vTint+=vec3(.34,.208,.113)*event*smoothstep(.16,.52,uDetach.w)*(1.-smoothstep(.64,1.81,uDetach.w));
      vec3 view = normalize(cameraPosition-(modelMatrix*vec4(p,1.)).xyz);
      float grazing = 1.-abs(dot(N,view));
      vTint += vec3(.16,.28,.35)*load*tip*ao*grazing*grazing;
      if (aLamplight.x > 0.) {
        float heat = twinkle(aLamplight.y);
        float silver = silverWave(p,h);
        vec3 bounce = mix(vec3(.7,.25,.056),vec3(.26,.56,.76),silver);
        vTint += bounce*aLamplight.x*(.32+.68*load)*(lampEnergy(h,heat)+silver);
      }
      p.y=max(p.y,-2.255+.017*sin(p.x*5.+p.z));
      vLocal=position;vCoverage=h;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`varying vec3 vTint;varying float vCoverage;varying vec3 vLocal;uniform float uShow;
    float rimeHash(vec2 q){vec3 h=fract(q.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
    void main(){
      float coverage=smoothstep(.0,.83,uShow-.17*vCoverage);if(coverage<.008)discard;
      vec2 axis=vec2(vLocal.y*49.+vLocal.x*11.,vLocal.z*21.-vLocal.x*32.);
      float grain=sin(axis.x+sin(axis.y*1.3))*cos(axis.y+.65*sin(axis.x*1.9));
      float soft=1.-smoothstep(.42,2.2,fwidth(axis.x)+fwidth(axis.y));
      vec2 cell=floor(vec2(vLocal.x*26.+vLocal.z*19.,vLocal.y*34.));
      float glint=smoothstep(.935,.995,rimeHash(cell))*soft*smoothstep(.12,.52,vTint.b);
      vec3 frost = vTint*(1.+.152*grain*soft) + vec3(.19,.28,.36)*glint;
      gl_FragColor=vec4(frost,coverage);}`,
    side:THREE.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:true,depthTest:true,
  });
  const tree=new THREE.Mesh(geometry,mat);tree.renderOrder=-.15;tree.frustumCulled=false;group.add(tree);
  // Remap existing volume, silk and glint points; their scatter paths and phases are retained.
  function fit(data,layer){
    const dust=createRandom(CONFIG.seed ^ (layer*1451+93));
    if(layer===0)data.microCandidates=[];
    for(let i=0;i<data.sizes.length;i++){
      const spr=shoots[Math.floor(dust()*shoots.length)],p=spr.p.clone();
      p.addScaledVector(spr.side,dust.signed()*spr.w*.71);p.y+=dust.gaussian()*.021;
      const warm=layer===3&&i%3===0;
      if(warm){p.copy(tips[Math.floor(dust()*tips.length)]);p.y+=.069;}
      p.toArray(data.positions,i*3);
      if(layer===0&&spr.flex>.46)data.microCandidates.push(i);
      if(warm){data.colors[i*3]=1.55;data.colors[i*3+1]=.87;data.colors[i*3+2]=.42;data.sizes[i]=dust.range(3.7,6.4);data.alphas[i]=.98;}
    }
  }
  return {
    fit, bases, mat, setResolution: garland.setResolution,
    update(time, gather, zoom, motion, remaining, options) {
      const fade = THREE.MathUtils.smootherstep;
      const opacity = remaining * fade(gather, .69, .998) * (1 - fade(zoom, .29, .57));
      tree.visible = opacity > .004;
      mat.uniforms.uShow.value = opacity;
      mat.uniforms.uAir.value.set(time * motion, (options?.wind?.air || 0) * motion);
      // The automatic opening gives the existing silver wave one short, readable
      // pass from the crown to the lower boughs before returning to its idle phase.
      mat.uniforms.uSweep.value = Number.isFinite(options?.openingSweep)
        ? options.openingSweep
        : motion ? 1.34 - 1.68*fade(gather,.838,.998) : -1;
      const gatheredAt = Number.isFinite(options?.openingGatheredAt)
        ? options.openingGatheredAt
        : options?.gatheredAt;
      // Opening arrival is a temporary cue. User-driven gather keeps its own clock.
      garland.update(opacity, time, gatheredAt);
    },
  };
}
