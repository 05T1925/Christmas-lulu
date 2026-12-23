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
    vertexShader:`attribute vec4 mark; uniform vec4 frame,contactFrame; varying vec2 q; varying float shadow;
    void main(){
      shadow=mark.w;
      vec2 scale=shadow>1. ? vec2(.52,.83) : vec2(shadow>0. ? .21 : .10);
      float c=cos(mark.z),s=sin(mark.z);
      vec2 local=mat2(c,-s,s,c)*(position.xy*scale);
      q=position.xy;
      vec2 pixel=frame.xy+(mark.xy+local)*frame.zw*vec2(1.,-.22);
      if(shadow>0.) pixel=contactFrame.xy+(mark.xy+local*vec2(1.,-.22))*contactFrame.zw;
      if(shadow<0.) {
        // Fresh powder lifts behind the toes, then settles into the impression.
        float age=1.+shadow;
        vec2 puff=vec2(.052+.121*age,-.024-.051*age)*q;
        puff+=vec2(.064+.089*age,.19*age*(1.-age));
        pixel=frame.xy+(mark.xy*vec2(1.,-.22)+puff)*frame.zw;
      }
      gl_Position=vec4(pixel*2.-1.,0.,1.);
    }`,
    fragmentShader:`uniform float fade; varying vec2 q; varying float shadow;
    void main(){
      if(shadow<0.) {
        float age=1.+shadow;
        vec2 p=q*vec2(1.,1.24);
        float plume=exp(-3.7*dot(p,p));
        vec2 flake=fract((q+vec2(.0,.65*age))*vec2(3.75,1.8))-.5;
        float grains=1.-smoothstep(.018,.14,dot(flake,flake));
        float alpha=plume*(.26+.48*grains)*smoothstep(0.,.12,age)*(1.-smoothstep(.22,.99,age));
        gl_FragColor=vec4(.51,.68,.87,alpha*fade);
        return;
      }
      if(shadow>0.) {
        float weight=shadow>1. ? .43 : shadow;
        float penumbra=exp(-3.6*dot(q,q))*(1.-smoothstep(.72,1.,dot(q,q)));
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
          instances.setXYZW(count++,point.x-pose.point.x,point.z-pose.point.z,0,age-1);
        }
      }
      // Paw joints already include the camera shear. Remove only the foot lift
      // so the contact patch stays on the ground throughout the sit/stand blend.
      const bodyIndex = count++;
      let centerX = 0, centerY = 0;
      for (let i = 0; i < puppy.pawJoints.length; i++) {
        const joint = puppy.pawJoints[i].elements;
        const lift = Math.max(0, pose.legs[i].paw.y) * blend;
        const x = joint[12], y = joint[13] - lift - .009;
        centerX += x;
        centerY += y;
        const strength = .81 - 6 * lift;
        if (strength > 0) instances.setXYZW(count++, x, y, pose.yaw, strength);
      }
      instances.setXYZW(bodyIndex, centerX / 4 + .045, centerY / 4 - .008, pose.yaw, 2);
      geometry.instanceCount=count;
      instances.needsUpdate=true;
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}
