import * as T from 'three';

// Breath wisps synchronized directly to the puppy's chest exhalation phase
// (inhale = sin(t * 1.94 - 0.85)): exhales gently every second breath as the ribcage falls.
export function createBreath(e) {
  const u = {
    source: {value: new T.Vector2()},
    axis: {value: new T.Vector2()},
    scale: {value: new T.Vector2()},
    life: {value: 0},
    wind: {value: 0},
  };
  const g = new T.PlaneGeometry(2, 2);
  const mat = new T.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: `uniform vec2 source,axis,scale;varying vec2 q;
    void main(){q=vec2(uv.x*.98-.032,(uv.y-.5)*.72);vec2 d=axis*q.x+vec2(-axis.y,axis.x)*q.y;
    gl_Position=vec4((source+d*scale)*2.-1.,0.,1.);}`,
    fragmentShader: `uniform float life,wind;varying vec2 q;
    float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
    float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
    void main(){
      vec2 v=q*vec2(10.,12.)-vec2(life*4.,life*1.5);
      float n=.55*noise(v)+.29*noise(v*2.7)+.16*noise(v*6.);
      float a=0.;
      for(int j=0;j<3;j++){
        float t=life-.107*float(j);if(t<0.)continue;
        vec2 c=vec2(.028+.57*t-.056*t*t,-.145*t*t+.018*sin(12.*t+float(j))+.058*wind*t);
        vec2 d=(q-c+vec2(.12,.16)*(n-.5)*(.31+t))/vec2(.046+.19*t,.024+.139*t);
        a+=exp(-dot(d,d)*1.32)*smoothstep(0.,.065,t)*(1.-smoothstep(.12,.79,t))*(.064+.205*n);
      }
      a*=smoothstep(0.,.034,q.x)*(1.-smoothstep(.76,1.,life));
      gl_FragColor=vec4(vec3(.63,.76,.93),a);
    }`,
  });
  const m = new T.Mesh(g, mat);
  m.renderOrder = -882;
  m.frustumCulled = false;
  e.scene.add(m);

  let phase = -1;
  const BREATH_PERIOD = (Math.PI * 2) / 1.94; // matches GoldenPuppy chest rhythm (~3.2387s)

  return {
    get phase() { return phase; },
    update(nose, aim, unit, t, still) {
      phase = -1;
      if (!still && t > 1.8) {
        // Peak inhale occurs at (t * 1.94 - 0.85) = PI/2 + 2k*PI -> exhalation follows immediately.
        const cyclePos = (t * 1.94 - 0.85 - Math.PI * 0.5) / (Math.PI * 2);
        const cycleIdx = Math.floor(cyclePos);
        const frac = cyclePos - cycleIdx;
        // Exhale visible vapor on alternating calm breaths (every ~6.48s) during falling ribcage window
        if (cycleIdx >= 0 && cycleIdx % 2 === 0 && frac >= 0.02 && frac < 0.48) {
          phase = (frac - 0.02) / 0.46;
        }
      }
      m.visible = phase >= 0;
      if (!m.visible) return;
      u.source.value.set(nose.x / e.width, 1 - nose.y / e.height);
      u.scale.value.set((0.61 * unit) / e.width, (0.61 * unit) / e.height);
      // Follows actual elevated muzzle axis naturally when looking up at Taurus
      u.axis.value
        .set(
          Math.min(-0.046 * unit, aim.x - nose.x),
          T.MathUtils.clamp((nose.y - aim.y) * 0.52, -0.045 * unit, 0.145 * unit)
        )
        .normalize();
      u.life.value = phase;
      u.wind.value = e.wind.state.air;
    },
    get period() { return BREATH_PERIOD; },
    dispose() { m.removeFromParent(); g.dispose(); mat.dispose(); },
  };
}
