import * as T from 'three';
import {createRandom} from '../utils/random.js';

// Local axes: the muzzle points down +Z, up is +Y. Section rows are
// [height, centre X, centre Z, half-width, half-depth, optional muzzle].
export const J={body:0,head:1,leftEar:2,rightEar:3,leftEye:4,rightEye:5,leftPaw:6,rightPaw:7,tail:8,tip:9};
const {smoothstep:s}=T.MathUtils;
const mix=(a,b,t)=>a+(b-a)*t;
const spot=(x,y)=>Math.exp(-x*x-y*y);
const honey=0xe7b16a,cream=0xffe2b0,flax=0xf3c67e;
const skull=[
  [-.305,0,.152,.006,.015,0],[-.286,0,.142,.117,.149,.034],
  [-.251,0,.089,.180,.199,.106],[-.226,0,.052,.218,.222,.158],
  [-.207,0,.043,.231,.238,.166],[-.164,0,.028,.263,.244,.201],
  [-.108,0,.016,.293,.237,.191],[-.066,0,.001,.305,.240,.137],
  [-.012,0,-.011,.309,.251,.042],[.038,0,-.015,.308,.263,.006],
  [.092,0,-.018,.308,.282,0],[.170,0,-.035,.287,.269,0],
  [.255,0,-.04,.216,.219,0],[.301,0,-.04,.134,.146,0],
  [.321,0,-.037,.066,.067,0],[.327,0,-.035,.002,.002,0]
];
function front(x,y,z,f,extra){
  if(f<=0)return z;
  const side=Math.abs(x);
  const bridge=.108+.067*(1-s(y,-.147,-.006));
  const socket=spot((side-.142)/.078,(y-.028)/.061);
  const lip=-.222+.035*(side/.19)**3+.010*spot(x/.028,0);
  return z+extra*Math.exp(-((side/bridge)**3.3))*f**.45
    -.018*socket+.009*spot((side-.119)/.063,(y-.086+.18*(side-.126))/.048)
    -.011*spot((y-lip)/.009,0)*(1-s(side,.152,.20))
    +.012*spot((side-.074)/.074,(y+.171)/.052);
}
// Uniform cubic interpolation keeps the edges of ears and mouth smooth.
function sample(rows,t){
  const i=Math.min(rows.length-2,Math.floor(t)),v=t-i;
  return rows[i].map((b,k)=>{
    const a=rows[Math.max(0,i-1)][k],c=rows[i+1][k],d=rows[Math.min(rows.length-1,i+2)][k];
    return b+.5*v*(c-a+v*(2*a-5*b+4*c-d+v*(3*(b-c)+d-a)));
  });
}
function faceColor(x,y,z){
  const a=Math.abs(x),face=s(z,.07,.205);
  const light=face*(.64*s(-y,.066,.16)+.25*spot(x/.075,(y-.03)/.16));
  const shade=face*(.47*spot((a-.143)/.078,(y-.018)/.063)+.13*spot((a-.12)/.078,(y+.034)/.082));
  const lip=-.222+.035*(a/.19)**3+.010*spot(x/.028,0);
  const line=.92*spot((y-lip)/.005,0)*(1-s(a,.158,.196))+.55*spot(x/.006,(y+.186)/.048);
  return new T.Color(flax).lerp(new T.Color(cream),light).multiplyScalar((1-shade)*(1-Math.min(.95,line)*face));
}
export function goldenGeometry(){
  const pos=[],norm=[],col=[],bone=[],kind=[],indices=[],rng=createRandom(0x70aa12);
  const tint=new T.Color();
  function vertex(x,y,z,nx,ny,nz,color,j,k){
    pos.push(x,y,z);norm.push(nx,ny,nz);col.push(color.r,color.g,color.b);bone.push(j);kind.push(k);
  }
  function append(g,j,paint,k,down=0){
    const {position:p,normal:n}=g.attributes,offset=bone.length;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
      tint.set(typeof paint==='function'?paint(x,y,z):paint);
      vertex(x,y,z,nx,ny,nz,tint,j,k);
    }
    for(const i of g.index.array)indices.push(i+offset);
    // Very short tapered locks follow the coat. Seeded in bind space, not
    // screen space; no alpha cards, history buffer or per-frame allocations.
    if(down)for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i);
      if(nz<-.36||rng()>.75||(j===J.head&&z>.095&&y<.16))continue;
      const a=bone.length,b=offset+i,m=down*(.34+.74*rng()),w=.003+rng()*.004;
      const dir=ny>.48 ? .63 : -1.05;
      const dx=m*(nx*.77+rng.signed()*.27),dy=m*(ny*.66+dir+.19*rng.signed());
      const tx=-dy*w/m,ty=dx*w/m;
      tint.fromArray(col,3*b).multiplyScalar(rng.range(.85,1.16));
      vertex(x-tx,y-ty,z-.002,nx,ny,nz,tint,j,k);
      vertex(x+tx,y+ty,z-.002,nx,ny,nz,tint,j,k);
      vertex(x+dx,y+dy,z+m*nz*.82,nx,ny,nz,tint,j,k);
      indices.push(a,a+2,a+1);
    }
    g.dispose();
  }
  function section(j,rows,paint,{sides=36,steps=4,warp,down=.016,k=0}={}){
    const p=[],ix=[];
    for(let i=0;i<=(rows.length-1)*steps;i++){
      const [y,cx,cz,w,d,e=0]=sample(rows,i/steps);
      for(let a=0;a<sides;a++){
        const theta=2*Math.PI*a/sides,f=Math.cos(theta),x=cx+Math.sin(theta)*w;
        const z=cz+f*d;
        p.push(x,y,warp?warp(x,y,z,f,e):z);
        if(!i)continue;
        const b=(i-1)*sides+a,c=(i-1)*sides+(a+1)%sides;
        ix.push(b,c,b+sides,c,c+sides,b+sides);
      }
    }
    const g=new T.BufferGeometry();g.setIndex(ix);g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();append(g,j,paint,k,down);
  }
  function oval(j,x,y,z,rx,ry,rz,c,k=0,roll=0,yaw=0){
    const fine=rx>.015||ry>.03;
    const g=new T.SphereGeometry(1,fine?18:9,fine?12:6);
    g.scale(rx,ry,rz).rotateZ(roll).rotateY(yaw).translate(x,y,z);append(g,j,c,k);
  }
  section(J.body,[[-.29,.21,-.13,.15,.18],[-.19,.216,-.19,.395,.36],[-.03,.199,-.183,.485,.466],
    [.131,.173,-.137,.468,.46],[.245,.121,-.118,.428,.395],[.326,.075,-.099,.377,.343],
    [.417,.035,-.093,.303,.302],[.52,.006,-.055,.262,.258],[.61,-.006,-.04,.187,.19],[.668,-.018,-.02,.018,.02]],
    (x,y,z)=>new T.Color(honey).lerp(new T.Color(cream),.88*s(z,-.02,.271)).multiplyScalar(1-.23*s(y,.17,.41)),{sides:54,down:.031});
  section(J.head,skull,faceColor,{sides:84,steps:6,warp:front,down:.012});
  // A broad triangular nose with an inset at each nostril; not a round bead.
  section(J.head,[[-.178,0,.468,.007,.012],[-.169,0,.465,.036,.033],[-.146,0,.462,.069,.049],
    [-.11,0,.449,.093,.064],[-.081,0,.444,.084,.060],[-.065,0,.442,.055,.038],[-.061,0,.438,.004,.004]],
    0x241c1a,{k:2,down:0,warp:(x,y,z,f)=>z-.013*spot((Math.abs(x)-.052)/.018,(y+.115)/.013)*Math.max(0,f)});
  for(const side of [-1,1]){
    const eye=side<0?J.leftEye:J.rightEye,ear=side<0?J.leftEar:J.rightEar,paw=side<0?J.leftPaw:J.rightPaw;
    oval(J.head,.054*side,-.116,.497,.021,.011,.007,0x090709,4,.34*side,.4*side);
    // Eye geometry is local to each lid so the catchlight closes with the blink.
    oval(eye,0,0,0,.053,.036,.015,0x38231b,4,-.075*side);
    oval(eye,-.002*side,-.002,.006,.040,.031,.016,0x663820,2);
    oval(eye,-.005*side,.003,.011,.031,.028,.013,0x1a1010,2);
    oval(eye,-.014,.014,.023,.007,.0055,.003,0xd8effe,3);
    oval(eye,.012,-.010,.022,.0035,.002,.002,0x7997aa,3);
    section(ear,[[-.404,.034*side,.112,.003,.004],[-.39,.042*side,.111,.042,.048],
      [-.354,.059*side,.086,.072,.087],[-.271,.082*side,.04,.098,.118],
      [-.145,.095*side,-.003,.107,.134],[-.037,.081*side,-.011,.104,.136],
      [.052,.035*side,-.015,.102,.098],[.083,.011*side,-.028,.057,.058],[.087,0,-.035,.004,.003]],
      (x,y,z)=>new T.Color(0xc78643).lerp(new T.Color(0xefba72),s(y,-.29,.08)*.7).multiplyScalar(.73+.27*s(side*x,-.03,.09)),
      {k:1,down:.022,warp:(x,y,z,f)=>z+.019*Math.sin(x*49+side*y*6)*Math.max(0,f)});
    section(paw,[[-.098,0,.021,.004,.007],[-.038,0,.02,.112,.125],[.052,0,0,.125,.141],
      [.116,.006*side,-.034,.113,.123],[.202,.016*side,-.142,.106,.135],[.278,.032*side,-.218,.111,.121],[.33,.028*side,-.261,.036,.054]],
      (x,y)=>new T.Color(cream).lerp(new T.Color(honey),s(y,.074,.23)),{sides:30,steps:3,down:.011});
    for(let i=-1;i<=1;i++)oval(paw,.060*i,.034,.106-.017*i*i,.049,.052-.007*i*i,.057,0xf9d79f,0,-.10*i);
    // Tiny follicles on the muzzle only; avoid dark dots near the eyes.
    for(let i=0;i<9;i++){
      const r=sample(skull,4.5+rng()*.96),x=side*rng.range(.054,.154),f=Math.sqrt(1-(x/r[3])**2);
      oval(J.head,x,r[0],front(x,r[0],r[2]+r[4]*f,f,r[5]),.003,.002,.003,0xb28a64);
    }
  }
  section(J.tail,[[-.08,0,0,.045,.048],[.024,.011,0,.092,.077],[.109,.022,0,.087,.08],[.23,.013,0,.065,.06],[.271,.006,0,.045,.042]],honey,{sides:24,down:.017});
  section(J.tip,[[-.048,0,0,.077,.073],[.028,0,0,.078,.068],[.108,-.014,0,.065,.049],[.180,-.038,0,.033,.028],[.22,-.062,0,.002,.003]],
    (x,y)=>new T.Color(honey).lerp(new T.Color(cream),mix(.05,.75,s(y,.074,.21))),{sides:24,down:.017});
  const g=new T.BufferGeometry();g.setIndex(indices);
  for(const [key,arr,n] of [['position',pos,3],['normal',norm,3],['color',col,3],['bone',bone,1],['kind',kind,1]])g.setAttribute(key,new T.Float32BufferAttribute(arr,n));
  return g;
}
