import * as T from 'three';

// Draw the impressions, one broad body shadow and the four paws in a single batch.
export function createSnowTracks(e) {
  const plane = new T.PlaneGeometry(2,2);
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position',plane.attributes.position);
  const instances = new T.InstancedBufferAttribute(new Float32Array((68 + 5 + 4) * 4), 4);
  geometry.setAttribute('mark',instances);
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, depthTest:false, side:T.BackSide,
    uniforms:{frame:{value:new T.Vector4()},contactFrame:{value:new T.Vector4()},fade:{value:0}},
    vertexShader:`attribute vec4 mark; uniform vec4 frame,contactFrame; varying vec2 q; varying float shadow,seed;
    void main(){
      shadow=mark.w;
      seed=mark.z;
      vec2 scale=shadow>1. ? vec2(.58,.89) : vec2(shadow>0. ? .24 : .108);
      float c=cos(mark.z),s=sin(mark.z);
      vec2 local=mat2(c,-s,s,c)*(position.xy*scale);
      q=position.xy;
      vec2 pixel=frame.xy+(mark.xy+local)*frame.zw*vec2(1.,-.22);
      if(shadow>0.) pixel=contactFrame.xy+(mark.xy+local*vec2(1.,-.22))*contactFrame.zw;
      if(shadow<0.) {
        // Fresh powder lifts behind the toes, then settles into the impression.
        float age=1.+shadow;
        vec2 puff=vec2(.056+.097*age,-.028-.062*age)*q;
        puff+=vec2(.032+.104*age,(.21+.11*seed)*age*(1.-age));
        pixel=frame.xy+(mark.xy*vec2(1.,-.22)+puff)*frame.zw;
      }
      gl_Position=vec4(pixel*2.-1.,0.,1.);
    }`,
    fragmentShader:`uniform float fade; varying vec2 q; varying float shadow,seed;
    void main(){
      if(shadow<0.) {
        float age=1.+shadow;
        vec2 p=q*vec2(1.,1.24);
        float plume=exp(-3.7*dot(p,p));
        // Offset each grain in its cell. The event seed stays fixed as
        // the camera moves and when a photo redraws the same instant.
        vec2 cell=(q+vec2(-.16*age,.58*age))*vec2(4.6,2.7)+seed*8.;
        vec3 h=fract(floor(cell).xyx*vec3(.1031,.11369,.13787));
        h+=dot(h,h.yzx+19.19);
        vec2 offset=fract((h.xx+h.yz)*h.zy)-.5;
        vec2 flake=fract(cell)-.5-.74*offset;
        float grains=1.-smoothstep(.002,.076+.087*offset.x,dot(flake,flake));
        float alpha=plume*(.27+.72*grains)*smoothstep(0.,.12,age)*(1.-smoothstep(.22,.99,age));
        gl_FragColor=vec4(.51,.68,.87,alpha*fade);
        return;
      }
      if(shadow>0.) {
        float weight=shadow>1. ? .51 : shadow;
        float r=dot(q,q);
        float penumbra=exp(-3.6*r)*(1.-smoothstep(.72,1.,r));
        if(shadow<=1.) penumbra=.72*penumbra+.48*exp(-13.*r);
        gl_FragColor=vec4(.008,.018,.042,smoothstep(.08,.66,fade)*weight*penumbra);
        return;
      }
      vec2 p=vec2(abs(q.x),q.y);
      float d=length(vec2(p.x*(.82+.20*p.y),p.y+.27+.072*exp(-26.*p.x*p.x)))-.36;
      d=min(d,length((p-vec2(.215,.48))*vec2(1.,.83))-.187);
      d=min(d,length((p-vec2(.54,.20))*vec2(1.,.91))-.16);
      // Grazing light catches only the raised edge facing the lake.
      vec2 slope=vec2(dFdx(d),dFdy(d));
      float aa=clamp(length(slope)*.5,.03,.21);
      float sun=clamp(dot(slope,vec2(-.55,.82))/(2.*aa),0.,1.);
      float cavity=1.-smoothstep(-.08-aa,.01+aa,d);
      float rim=1.-smoothstep(.02,.14+aa,abs(d-.07));
      float alpha=.71*cavity+.43*sun*rim*(1.-cavity);
      vec3 color=mix(vec3(.026,.056,.101),vec3(.37,.49,.62),1.-cavity);
      gl_FragColor=vec4(color,fade*alpha);
    }`,
  });
  const mesh = new T.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=-884.5;
  e.scene.add(mesh);
  return {
    update(trail, puppy) {
      const {pose,prints,frame,blend} = trail;
      material.uniforms.frame.value.copy(frame);
      material.uniforms.contactFrame.value.copy(puppy.frame);
      material.uniforms.fade.value=blend;
      let count=0;
      for (const {point,yaw} of prints) {
        const x=point.x-pose.point.x, z=point.z-pose.point.z;
        instances.setXYZW(count++,x,z,yaw,0);
      }
      // A .69-phase window contains at most two diagonal pairs.
      if (!e.reducedMotion && pose.speed > .06 && trail.state !== 'Return') {
        for (let i = prints.length-1; i >= 0; i--) {
          const {point,phase} = prints[i];
          const age = (trail.phase-phase)/.69;
          if (age >= 1) break;
          const seed = (i * .618034) % 1;
          instances.setXYZW(count++,point.x-pose.point.x,point.z-pose.point.z,seed,age-1);
        }
      }
      // Paw joints already include the camera shear. Remove only the foot lift
      // so the contact patch stays on the ground throughout the sit/stand blend.
      const bodyIndex = count++;
      let centerX = 0, centerY = 0;
      for (let i = 0; i < puppy.pawJoints.length; i++) {
        const joint = puppy.pawJoints[i].elements;
        const lift = Math.max(0, pose.legs[i].paw.y) * blend;
        const x = joint[12] + .035 * joint[8];
        const y = joint[13] - lift - .009 - .0077 * joint[10];
        centerX += x;
        centerY += y;
        const strength = .81 - 6 * lift;
        if (strength > 0) instances.setXYZW(count++, x, y, pose.legs[i].yaw, strength);
      }
      instances.setXYZW(bodyIndex, centerX / 4 + .045, centerY / 4 - .008, pose.yaw, 2);
      geometry.instanceCount=count;
      instances.needsUpdate=true;
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}
