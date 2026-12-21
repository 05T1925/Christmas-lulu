import * as T from 'three';

const V=T.Vector3, ease=T.MathUtils.smootherstep;
const c=Math.cos(.44),s=Math.sin(.44);
// x across the desk, y down the paper, z out of its face. All folds use the
// same crease coordinate system as the original .409 x .274 packet.
const local=(x,y,z)=>new V(.573+x,1.075-s*y+c*z,-.401+c*y+s*z);
export const handover=1.12;
export function envelope(e,root,shell,glass,u){
  const xyz=[],colors=[],part=[],idx=[];
  function patch(points,color,id){
    const rgb=new T.Color(color),a=part.length;
    for(const p of points){xyz.push(...p);part.push(id);colors.push(rgb.r,rgb.g,rgb.b);}
    for(let i=2;i<points.length;i++)idx.push(a,a+i-1,a+i);
  }
  const x=.2045,y=.137;
  function rect(w,h,z,col,id){patch([[-w,-h,z],[w,-h,z],[w,h,z],[-w,h,z]],col,id);}
  rect(x,y,-.005,0x99785a,9);
  patch([[-x,-y,0],[x,-y,0],[0,.046,.002]],0xab8968,9);
  patch([[-x,-y,.008],[.022,.031,.008],[-x,y,.008]],0xe4cdae,9);
  patch([[x,-y,.008],[x,y,.008],[-.022,.031,.008]],0xd7bda1,9);
  patch([[-x,y,.010],[0,-.012,.010],[x,y,.010]],0xf1dab8,9);
  patch([[-x,y,-.005],[x,y,-.005],[x,y,.01],[-x,y,.01]],0xa88b68,9);
  for(const side of [-x,x])patch([[side,-y,-.005],[side,-y,.008],[side,y,.01],[side,y,-.005]],0xb49777,9);
  patch([[-x,-y,0],[x,-y,0],[x,-y,.012],[-x,-y,.012]],0xc3a37a,9);
  patch([[-x,-y,.012],[x,-y,.012],[0,.048,.012]],0x9a795c,10);
  patch([[-x,-y,.013],[x,-y,.013],[0,.044,.013]],0xe0c4a0,10);
  const rim=[],seal=[];
  for(let i=0;i<36;i++){
    const a=i*Math.PI/18,r=.028+.001*Math.cos(7*a)+.0006*Math.sin(5*a);
    rim.push([r*Math.cos(a),.032+r*Math.sin(a),.018]);
    seal.push([.84*r*Math.cos(a),.032+.84*r*Math.sin(a),.019]);
  }
  patch(rim,0x99472e,12);patch(seal,0x702f26,12);
  const pocketEnd=idx.length;
  rect(.181,.119,.003,0x9f8668,11);rect(.181,.118,.005,0xf3ede1,11);
  const g=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',pos);g.setAttribute('aKind',new T.Float32BufferAttribute(part,1));
  g.setAttribute('aPaint',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);
  const mesh=new T.Mesh(g,shell.material);mesh.renderOrder=-.22;mesh.frustumCulled=false;root.add(mesh);
  let previous=-1;
  function animate(seconds){
    const t=Math.min(handover,seconds);if(previous===t)return;previous=t;
    const swing=ease(t,.18,.70)*Math.PI*.982,cos=Math.cos(swing),sin=Math.sin(swing);
    const slide=ease(t,.56,1.13),lift=ease(t,.87,1.12),curl=.007*Math.sin(Math.PI*ease(t,0,.36));
    for(let i=0;i<part.length;i++){
      const px=xyz[3*i];let py=xyz[3*i+1],pz=xyz[3*i+2];
      if(part[i]===10||part[i]===12){
        if(part[i]===12)pz+=.006*Math.sin(Math.PI*ease(t,.07,.42));
        const dy=py+y,dz=pz-.012;py=-y+dy*cos-dz*sin;pz=.012+dy*sin+dz*cos;
      }else if(part[i]===11){py-=.279*slide;pz+=.103*lift;}
      pz+=curl*Math.pow((px+x)/(2*x),3);
      pos.setXYZ(i,.573+px,1.075-s*py+c*pz,-.401+c*py+s*pz);
    }
    g.setDrawRange(0,t>=handover?pocketEnd:idx.length);
    pos.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
  }
  animate(0);
  const ray=new T.Raycaster(),ndc=new T.Vector2();
  function project(a,b){
    const p=local(a,b,.014).applyMatrix4(root.matrixWorld).project(e.camera);
    return {x:(p.x+1)*e.width/2,y:(1-p.y)*e.height/2};
  }
  function visibleUV(x,y){
    const uv=glass.point(x,y);if(!glass.valid(uv))return null;
    ray.setFromCamera(ndc.set(2*x/e.width-1,1-2*y/e.height),e.camera);
    const face=ray.intersectObject(mesh,false)[0];if(!face)return false;
    // Reject occlusion by the real frame, curtain, table or other furniture.
    ray.far=face.distance-.00002;const blocked=ray.intersectObject(shell,false).length>0;ray.far=Infinity;
    return blocked?null:uv;
  }
  const hit=(x,y)=>glass.clearAt(visibleUV(x,y));
  let sampleKey='',center,samples=[];
  function inspect(){
    // The Window pose is fixed. Cache geometrically visible UVs only, never
    // the mask result: a reset takes effect before the next upload.
    const key=e.width+'/'+e.height;
    if(key!==sampleKey){
      sampleKey=key;center=project(0,.02);samples=[];
      for(const a of [-.135,0,.135])for(const b of [-.065,.065]){
        const p=project(a,b),uv=visibleUV(p.x,p.y);if(uv)samples.push(uv);
      }
    }
    let count=0;for(const uv of samples)if(glass.clearAt(uv)&&++count>=2)return true;
    return false;
  }
  function corners(){
    const p=pos.count-4;
    return [p,p+1,p+3].map(i=>new T.Vector4(pos.getX(i),pos.getY(i),pos.getZ(i),1)
      .applyMatrix4(root.matrixWorld).applyMatrix4(e.camera.matrixWorldInverse).applyMatrix4(e.camera.projectionMatrix));
  }
  return {mesh,inspect,hit,animate,corners,get center(){return center;},hover(v){u.uHover.value=Number(v);}};
}
