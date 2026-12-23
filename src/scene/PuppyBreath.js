import * as T from 'three';

// Match the falling half of the ribcage motion in GoldenPuppy.
const BREATH_PERIOD = 2 * Math.PI / 1.94;
const START = (Math.PI / 2 + .85) / 1.94 + .54;

export function createBreath(e) {
  const u = {
    source: {value: new T.Vector2()},
    muzzle: {value: new T.Vector2()},
    eyes: {value: new T.Vector4()},
    axis: {value: new T.Vector2()},
    scale: {value: new T.Vector2()},
    life: {value: 0},
    drift: {value: new T.Vector2()},
    strength: {value: 0},
    seed: {value: 0},
  };
  const g = new T.PlaneGeometry(2, 2);
  const mat = new T.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: `uniform vec2 source,axis,scale;varying vec2 q,relative;
    void main(){
      q=vec2(uv.x*.98-.032,(uv.y-.5)*.72);
      relative=axis*q.x+vec2(-axis.y,axis.x)*q.y;
      gl_Position=vec4((source+relative*scale)*2.-1.,0.,1.);
    }`,
    fragmentShader: `uniform float life,strength,seed;
    uniform vec2 muzzle,drift;
    uniform vec4 eyes;
    varying vec2 q,relative;
    float hash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
    float noise(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);}
    void main(){
      // The outer edge rolls along the plume as the dense core slows.
      vec2 v=(q-drift*life*life)*vec2(7.,9.)-vec2(life*3.2,seed);
      vec2 curl=vec2(noise(v),noise(v.yx+4.2))-.5;
      float n=noise(2.4*v+1.45*curl);
      float a=0.;
      for(int j=0;j<3;j++){
        float t=life-.117*float(j);
        if(t<0.)continue;
        vec2 c=vec2(.054+.97*t-.38*t*t,.035*sin(11.*t+float(j))*t)+drift*t*t;
        vec2 size=vec2(.058+.21*t,.025+.17*t);
        vec2 d=(q-c+(.017+.177*t)*curl)/size;
        float fade=smoothstep(0.,.063,t)*(1.-smoothstep(.11,.77,t));
        a+=exp(-dot(d,d)*1.26)*fade*(.082+.216*n);
      }
      float eyeDistance=min(length(relative-eyes.xy),length(relative-eyes.zw));
      a*=smoothstep(.16,.28,eyeDistance)*smoothstep(.052,.139,length(relative-muzzle));
      a*=1.-smoothstep(.30,.36,abs(q.y));
      a*=smoothstep(-.032,.01,q.x)*(1.-smoothstep(.80,.94,q.x));
      gl_FragColor=vec4(mix(vec3(.78,.81,.87),vec3(.51,.72,.95),life),a*strength);
    }`,
  });
  const m = new T.Mesh(g, mat);
  m.renderOrder = -882;
  m.frustumCulled = false;
  e.scene.add(m);

  let phase = -1, cycle = -1, width = 0, height = 0;
  const origin = new T.Vector2();
  const projected = new T.Vector2();
  const direction = new T.Vector2();
  const initialDirection = new T.Vector2();

  return {
    get phase() { return phase; },
    update(nose, aim, unit, t, still, walking = 0, eyeL, eyeR) {
      // A lighter puff on the intervening breaths while trotting.
      const previous = phase;
      const index = Math.floor((t - START) / BREATH_PERIOD);
      const age = (t - START) % BREATH_PERIOD;
      const extra = index % 2 !== 0;
      const duration = extra ? .94 : 1.26;
      const strength = extra ? .72 * walking : .94 + .14 * walking;
      phase = !still && strength > .001 && age >= 0 && age < duration ? age / duration : -1;
      m.visible = phase >= 0;
      if (!m.visible) return;
      // The snow anchor is at the upper rim of the nose. Air leaves just below.
      projected.set(nose.x / e.width, 1 - (nose.y + .045 * unit) / e.height);
      direction.set(aim.x - nose.x, (nose.y - aim.y) * .63).normalize();
      if (previous < 0 || phase < previous || index !== cycle || width !== e.width || height !== e.height) {
        origin.copy(projected);
        initialDirection.copy(direction);
        cycle = index;
        width = e.width;
        height = e.height;
      }
      // Limit the screen-space lag while the tracking camera catches up.
      const release = T.MathUtils.smoothstep(phase, .12, .58);
      const axis = u.axis.value.lerpVectors(direction, initialDirection, release).normalize();
      const size = .61 * unit;
      u.scale.value.set(size / width, size / height);
      const lag = u.muzzle.value.subVectors(projected, origin).divide(u.scale.value);
      lag.clampLength(0, .18).multiplyScalar(release);
      const source = u.source.value.set(projected.x - lag.x * size / width, projected.y - lag.y * size / height);
      if (eyeL && eyeR) {
        const x = source.x * width, y = (1 - source.y) * height;
        u.eyes.value.set((eyeL.x - x) / size, (y - eyeL.y) / size, (eyeR.x - x) / size, (y - eyeR.y) / size);
      } else u.eyes.value.setScalar(2);
      // Project wind and buoyancy into the plume's local frame so it always rises.
      const wind = .11 * (e.wind?.state?.air ?? 0) + .09 * walking;
      u.drift.value.set(wind * axis.x + .31 * axis.y, .31 * axis.x - wind * axis.y);
      u.life.value = phase;
      u.strength.value = strength;
      u.seed.value = (index * 7.91) % 97;
    },
    get period() { return BREATH_PERIOD; },
    dispose() { m.removeFromParent(); g.dispose(); mat.dispose(); },
  };
}
