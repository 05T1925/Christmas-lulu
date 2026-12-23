import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';

// The lake samples the same fold as the sky, displaced by its local wave slope.
export const coastFold = /* glsl */ `
  vec2 coastFold(float x, float clock, float wind) {
    float phase = clock * .074;
    float u = x + .014*wind + .026*sin(x*12. - phase) + .014*sin(x*25. + 1.4*phase);
    float hem = .76 - .10*sin(u*6.2+phase*.43) + .039*cos(u*13.4-.82*phase);
    return vec2(u,hem);
  }
`;

function createStarField(scene, quality, valley, evening) {
  const random = createRandom(CONFIG.seed ^ 0x3c6ef372);
  const positions = [], sizes = [], alphas = [], phases = [], colors = [];
  const starPalette = ['#9db3c3', '#c6d3d8', '#acbdd0'].map((hex) => new THREE.Color(hex));
  for (let index = 0; index < quality.stars; index += 1) {
    positions.push(random.range(-13, 13), random.range(-1.5, 11), random.range(-29, -14));
    const bright = random() < 0.075;
    sizes.push(bright ? random.range(1.05, 1.65) : random.range(...CONFIG.aurora.starSize));
    alphas.push(bright ? random.range(0.18, 0.32) : random.range(...CONFIG.aurora.starAlpha));
    if (valley) {
      const cluster = .58+.21*Math.cos(positions.at(-3)*1.42)+.21*Math.sin(positions.at(-2)*1.14);
      alphas[index] *= cluster*(bright?1.81:1.26);
      sizes[index] *= bright?1.18:.91;
    }
    phases.push(random());
    const color = random.pick(starPalette).multiplyScalar(random.range(0.78, 1.02));
    colors.push(color.r, color.g, color.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geometry.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alphas, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { ...evening?.uniforms, uTime: { value: 0 }, uPixelRatio: { value: 1 }, uEnvironmentWeight: { value: 1 } },
    vertexShader: /* glsl */ `
      ${evening ? 'uniform vec4 uDusk; uniform float uFarView;\n      ' : ''}attribute float aSize;
      attribute float aAlpha;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uEnvironmentWeight;
      varying float vAlpha;
      varying vec3 vColor;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uPixelRatio;
        float horizonExtinction = mix(0.18, 1.0, smoothstep(-1.0, 2.4, position.y));
        float twinkle = 0.90 + 0.10 * sin(uTime * (0.13 + aPhase * 0.11) + aPhase * 19.0);
        vAlpha = aAlpha * twinkle * horizonExtinction * mix(0.12, 1.0, uEnvironmentWeight);
        vColor = aColor;${evening ? `
        vec2 screen=.5+.5*gl_Position.xy/max(.001,gl_Position.w);
        float breathing=.9+.10*cos(aPhase*51.+uTime*(.24+.23*aPhase));
        float sky=smoothstep(.485,.69,screen.y)*(.26+.74*smoothstep(.02,.158,abs(screen.x-.5)));
        float night=uDusk.z*uFarView;
        float calm=1.-.43*exp(-pow(abs(screen.x-.23)*4.7,2.));
        vAlpha*=mix(1.,(.75+sky*(2.3+1.52*aPhase)*calm)*breathing,night);
        gl_PointSize*=1.+.47*night*sky;
        ` : ''}
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float alpha = (1.0 - smoothstep(0.08, 0.5, d)) * vAlpha;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const stars = new THREE.Points(geometry, material);
  stars.renderOrder = -2;
  scene.add(stars);
  return { stars, material };
}

export function createAurora(scene, quality, { structureEnabled = true, veil, folds = false, valley = false, evening } = {}) {
  // Independent layers: only veil=off removes the added panel. The original
  // structure flag continues to control FBM envelopes and their camera shear.
  const panel = veil === 'off' ? 0 : veil === 'wash' ? 1 : 2;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      ...evening?.uniforms,
      uAspect: { value: 1 },
      uIntensity: { value: CONFIG.aurora.intensity },
      uSpeed: { value: CONFIG.aurora.speed },
      uScale: { value: CONFIG.aurora.scale },
      uEnvironmentWeight: { value: 1 },
      uLookUp: {value:0}, uAwake: {value:0},uCoast:{value:0},uGlowWave:{value:0},
      uWindShear: { value: 0 },
      uStructureEnabled: { value: structureEnabled ? 1 : 0 },
      uVeil: { value: panel },
      uValley: { value: valley ? 1 : 0 },
      uViewDirection: { value: new THREE.Vector2() },
      uCyan: { value: new THREE.Color(CONFIG.palette.auroraCyan) },
      uIce: { value: new THREE.Color(CONFIG.palette.auroraIce) },
      uViolet: { value: new THREE.Color(CONFIG.palette.auroraViolet) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAspect;${evening ? '\n      uniform vec4 uDusk; uniform float uFarView; uniform float uTrail;' : ''}
      uniform float uIntensity;
      uniform float uSpeed;
      uniform float uScale;
      uniform float uEnvironmentWeight;
      uniform float uLookUp,uAwake,uCoast,uGlowWave;
      uniform float uWindShear;
      uniform float uStructureEnabled;
      uniform float uVeil;
      uniform float uValley;
      uniform vec2 uViewDirection;
      uniform vec3 uCyan;
      uniform vec3 uIce;
      uniform vec3 uViolet;
      varying vec2 vUv;

      ${coastFold}

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float value = 0.0;
        float amplitude = 0.52;
        for (int octave = 0; octave < 4; octave++) {
          value += noise(p) * amplitude;
          p = p * 2.03 + vec2(4.7, 2.9);
          amplitude *= 0.48;
        }
        return value;
      }
      float curtain(vec2 uv, float x, float offset, float seed) {
        float time = uTime * uSpeed;
        float center = offset + sin(x * 2.4 + seed + time) * 0.064
                     + (fbm(vec2(x * 1.8 + seed, time * 0.7)) - 0.5) * 0.07;
        float height = uv.y - center;
        float envelope = exp(-height * height * 27.0);
        float verticalTexture = fbm(vec2(x * 17.0 + seed + time * 0.5, uv.y * 0.62));
        float horizontalFlow = fbm(vec2(x * 2.15 - time * 1.6, uv.y * 3.4 + seed));
        float breaks = smoothstep(0.24, 0.70, horizontalFlow);
        float rays = 0.12 + 0.58 * verticalTexture + 0.30 * horizontalFlow;
        float fine = 0.82 + 0.18 * noise(vec2(x * 28.0 - time, seed));
        if (uStructureEnabled > 0.5) {
          float spread = height < 0.0 ? 36.0 : 18.0;
          envelope = exp(-height * height * spread) * 0.90;
          float longRay = fbm(vec2(x * 9.5 + seed + time * 0.32, uv.y * 0.28));
          float rayMix = mix(verticalTexture, longRay, 0.38);
          rays = 0.08 + 0.42 * rayMix + 0.24 * horizontalFlow + 0.18 * longRay;
          fine = 0.84 + 0.16 * noise(vec2(x * 23.0 - time * 0.7, seed));
        }
        return envelope * rays * mix(0.30, 1.0, breaks) * fine;
      }
      void main() {
        vec2 uv = vUv + vec2(0.,uLookUp*(.42-.19*pow(abs(2.*vUv.x-1.),2.))-.218*uCoast);
        vec2 curtainUv = uv + vec2(uViewDirection.x * 0.045, uViewDirection.y * 0.028) * uStructureEnabled;
        float x = (curtainUv.x - 0.5) * uAspect * uScale + uWindShear * 0.018;
        vec3 lowerNight = vec3(0.0010, 0.0027, 0.0065);
        vec3 upperNight = vec3(0.0020, 0.0060, 0.0130);
        vec3 color = mix(lowerNight, upperNight, smoothstep(0.0, 1.0, uv.y));
        float atmosphere = exp(-length((uv - vec2(0.5, 0.32)) * vec2(1.25, 1.0)) * 3.4);
        color += vec3(0.0035, 0.0070, 0.0120) * atmosphere;

        vec3 originalNight = color;
        float edge = smoothstep(0.0, 0.16, uv.x) * (1.0 - smoothstep(0.84, 1.0, uv.x));
        float first = curtain(curtainUv, x, 0.71, 1.7);
        float second = curtain(curtainUv, x * 0.83, 0.85, 4.3) * 0.45;
        float shimmer = 0.93 + 0.07 * sin(uTime * 0.05 + x * 3.0);
        vec3 aurora = mix(uCyan, uIce, uv.y) * first + uViolet * second;
        color += aurora * uIntensity * edge * shimmer * mix(0.10, 1.0, uEnvironmentWeight);
        // A bowed, narrow lower hem and broader plumes fade before the ice closeup.
        float farSky = smoothstep(0.18, 0.85, uEnvironmentWeight);
        if (uVeil > 0.5 && farSky > 0.0 && uv.y > 0.49) {
          float t = uTime * 0.047;
          vec2 view = uv + uViewDirection * vec2(0.045,0.028);
          float u = (view.x-0.5)*clamp(uAspect,0.79,1.48) + 0.025*uWindShear;${evening?.flags.aurora ? `
          float spreadOut = uDusk.z*uFarView;
          u-=spreadOut*(.083*u+.047*tanh(u*8.));
          view.y+=spreadOut*(.019-.079*u-.019*noise(vec2(u*5.,.43*t)));` : ''}
          float fold = u + 0.038*sin(13.0*u-t) + 0.014*sin(27.0*u+1.8*t);
          float hem = 0.681-0.165*fold + 0.060*sin(6.5*fold-0.75+t) + 0.026*cos(15.0*fold+0.68*t);
          float h = view.y - hem;
          float column = u - h*(0.12+0.32*u) - t*0.042;
          float density = noise(vec2(26.0*column,2.0+t*0.28));
          float fine = noise(vec2(93.0*column+2.5*density,4.9+t*0.44));
          float rays = uVeil < 1.5 ? 0.68 : 0.21 + 0.57*density + 0.28*fine;
          float width = uVeil < 1.5 ? 0.075 : mix(0.014,0.120+0.08*density,smoothstep(-0.008,0.027,h));
          float light = exp(-h*h/(width*width))*rays + 0.24*exp(-abs(h)*42.0);
          float quiet = 0.17 + 0.83*smoothstep(0.022,0.23,abs(uv.x-0.5));
          float falloff = smoothstep(0.49,0.61,uv.y)*(1.0-smoothstep(0.87,1.0,uv.y));
          falloff *= smoothstep(-0.025,0.115,min(uv.x,1.0-uv.x));
          float emphasis = (0.69+0.31*cos(fold*7.0+1.36))*quiet*falloff;
          vec3 skyTint = mix(vec3(0.006,0.058,0.055),vec3(0.024,0.025,0.061),smoothstep(0.011,0.146,h));
          color += skyTint*light*emphasis*farSky;
          ${folds ? /* glsl */ `
          // A second sheet: its foot turns in the wind while the upper rays fan out.
          float wing = smoothstep(.075,.26,abs(uv.x-.5))*falloff*farSky;
          if (wing > .001) {
            float sweep = u + .027*uWindShear - .067*t;
            float eddy = noise(vec2(5.7*sweep+7.4,.43*t+5.1));
            float turn = sweep + .057*(eddy-.5) + .019*sin(16.*u+1.16*t+eddy*3.);
            float bend = noise(vec2(11.*turn-2.5, .67*t+2.));
            float root = mix(hem,.733-.065*turn,.34) + .063 + .102*(eddy-.5) + .050*(bend-.45)
                       + .028*cos(12.*fold+.63*t+2.7*bend);
            float rise = view.y-root;
            float spread = .12 + .092*bend + .052*density;
            float tilted = turn - rise*(.10+.34*u+.12*(eddy-.5)) + .053*rise*rise;
            float flute = noise(vec2(tilted*42.+2.1*bend,7.+1.23*t));
            float silk = noise(vec2(tilted*125.+1.8*flute+.74*t,3.4+rise*.8));
            float plume = smoothstep(-.016,.012,rise)*(1.-smoothstep(.008,spread,rise));
            float stream = (.15+.61*flute+.33*silk)*(.39+.61*smoothstep(.1,.85,eddy+.27*fine));
            stream += .24*smoothstep(.49,.84,flute)*smoothstep(.34,.79,silk);
            float hemLight = exp(-abs(rise)*105.)*(.25+.34*bend);
            float breath = .89+.11*sin(1.72*t+turn*11.+flute*1.2);
            vec3 ribbon = mix(vec3(.011,.102,.076),vec3(.021,.058,.084),smoothstep(.008,.115,rise));
            ribbon = mix(ribbon,vec3(.042,.029,.082),smoothstep(.065,.18,rise)*(.48+.45*bend));
            color += (ribbon * plume * stream + vec3(.018,.138,.105) * hemLight) * wing * breath;
          }` : ''}
        }
        if (uValley > .5) {
          float horizon = 1.-smoothstep(.37,1.05,uv.y);
          vec3 dusk = mix(vec3(.009,.015,.041),vec3(.054,.087,.175),horizon);
          dusk += vec3(.079,.075,.092)*exp(-pow(abs(uv.y-.442)*5.,2.));
          vec2 moon = (uv-vec2(.21,.68))*vec2(clamp(uAspect,.74,1.6),1.);
          dusk += vec3(.044,.047,.057)*exp(-dot(moon,moon)*13.);
          vec3 light = max(color-originalNight,vec3(0.));
          float sweep = .15+.97*exp(-pow(abs(uv.x-.25)*3.7,2.));
          float veil = dot(light,vec3(.26,.62,.32));
          vec3 dye = mix(vec3(.21,1.16,1.29),vec3(.92,.76,1.31),smoothstep(.66,.92,uv.y+.09*uv.x));
          vec3 glow = dye*veil*sweep*(.89+.12*sin(x*1.82+uTime*.12));${evening ? `
          float heightMix=smoothstep(.43,.91,uv.y);
          float cooling=mix(uDusk.y,uDusk.x,heightMix);
          vec3 indigo=mix(vec3(.021,.043,.104),vec3(.0016,.0034,.0135),heightMix);
          indigo+=vec3(.026,.033,.046)*exp(-pow(abs(uv.y-.458)*8.,2.));
          dusk+=vec3(.066,.023,.003)*exp(-pow(abs(uv.y-.47)*7.6,2.))*(1.-.65*uv.x);
          dusk=mix(dusk,indigo,cooling);
          `:''}${evening?.flags.aurora ? `
          float silkNight=uDusk.z*uFarView;
          float bank=smoothstep(.055,.27,abs(uv.x-.50));
          float purples=smoothstep(.67,.9,uv.y+.123*uv.x+.04*sin(x*4.7-uTime*.057));
          vec3 pure=mix(vec3(.18,1.20,1.19),vec3(.79,.60,1.29),purples);
          vec3 blueFire=veil*pure*(.23+bank*(1.21+1.38*sweep));
          vec3 twilight = mix(vec3(.09,1.30,1.15),vec3(1.02,.50,1.42),purples);
          vec3 curtains = twilight * veil * bank * (1.25 + .77*sweep);
          glow=mix(.64*glow + curtains*(1.-uLookUp),blueFire,silkNight);
          // Delicate winter Milky Way dust arch tucked into the dark upper sky between aurora curtains
          if(uLookUp<.99 && silkNight>.01 && uv.y>.50){
            vec2 mp=(uv-vec2(.54,.78))*vec2(clamp(uAspect,.65,1.65),1.);
            float archLine=mp.y+.36*mp.x-.04+.075*noise(mp*3.2+vec2(4.1,1.7));
            float mwDust=exp(-22.*archLine*archLine)*fbm(mp*7.4+vec2(19.3,8.6));
            float mwClear=smoothstep(.52,.70,uv.y)*(1.-smoothstep(.88,1.,uv.y))*smoothstep(.06,.22,abs(uv.x-.50));
            glow+=vec3(.015,.024,.044)*mwDust*mwClear*silkNight*(1.-uLookUp)*(.78+.22*sin(uTime*.14+mp.x*4.));
          }` : ''}
          if(uLookUp>0.){
            vec2 p=(vUv-.5)*vec2(uAspect,1.);
            float haze=exp(-4.9*vUv.y);
            vec3 noon=mix(vec3(.0026,.0048,.016),vec3(.014,.031,.071),1.-smoothstep(.01,.83,vUv.y));
            noon+=vec3(.024,.042,.068)*haze;
            float band=p.y-.31*p.x-.13+.106*noise(p*3.);
            float dust=exp(-18.*band*band)*fbm(p*6.34+vec2(34.,18.));
            noon+=vec3(.009,.012,.028)*dust;
            float air=exp(-max(0.,vUv.y-.35)*4.8);
            noon+=uCoast*(vec3(.003,.006,.019)+vec3(.039,.086,.132)*air);
            dusk=mix(dusk,noon,uLookUp);
            glow*=mix(1.,(.026+.56*smoothstep(.21,.48,abs(vUv.x-.5)))*(1.-.27*uAwake),uLookUp);
            float silkWave=.64+.36*cos(8.*vUv.x-uTime*.48+.9*noise(vec2(vUv.x*14.,uTime*.18)));
            glow*=1.+vec3(.09,.58,.39)*uGlowWave*silkWave;
            if (uCoast > .001 && uVeil > .5 && vUv.y > .46) {
              vec2 fold=coastFold(vUv.x,uTime,uWindShear);
              float altitude=vUv.y-fold.y;
              float axis=fold.x+altitude*(.22-.39*vUv.x);
              float clump=noise(vec2(15.*axis,.027*uTime));
              float filament=noise(vec2(75.*axis+clump*1.6,.053*uTime));
              float thread=noise(vec2(177.*axis+filament,.089*uTime));
              float silk=uVeil<1.5?.65:.15+.45*clump+.33*filament+.18*thread;
              float fan=smoothstep(-.034,.014,altitude)*(1.-smoothstep(.02,.135+.14*clump,altitude));
              float trim=exp(-abs(altitude)*89.)*(.31+.69*filament);
              float outer=exp(-abs(altitude-.021)*13.5);
              float gap=smoothstep(.03,.29,abs(vUv.x-.51));
              float strength=(.23+.77*gap)*(1.-.53*vUv.x)*(.83+.17*silkWave);
              strength*=smoothstep(.46,.55,vUv.y)*(1.-smoothstep(.91,1.05,vUv.y));
              vec3 jade=mix(vec3(.012,.177,.134),vec3(.048,.063,.183),smoothstep(-.008,.13,altitude));
              glow+=jade*(.18*outer+1.23*fan*silk+.47*trim)*strength*uCoast*(1.+.32*uGlowWave);
            }
            // Subtle vertical polar-curtain shimmer high above the constellation during shared stargazing
            if(uGlowWave>.005){
              float vFil=noise(vec2(vUv.x*34.-uTime*.16,vUv.y*2.4))*noise(vec2(vUv.x*68.+uTime*.22,vUv.y*1.2));
              float arch=exp(-pow((vUv.y-.72-.06*sin(vUv.x*4.2+uTime*.11))*5.2,2.))*smoothstep(.08,.32,abs(vUv.x-.52));
              vec3 polarTint=mix(vec3(.018,.085,.088),vec3(.048,.032,.092),smoothstep(.64,.92,vUv.y));
              glow+=polarTint*vFil*arch*uGlowWave*1.35;
            }
          }
          color = mix(color,dusk+glow,smoothstep(.025,.59,uEnvironmentWeight));
        }${evening?.flags.meteor ? `
        // A single distant streak in the dark break between curtains.
        if(uTrail>=0.) {
          vec2 path=vec2(.127*clamp(uAspect,.55,1.),-.057);
          vec2 d=(uv-vec2(.661,.874))*vec2(uAspect,1.)-path*uTrail;
          vec2 dir=normalize(path);
          float behind=-dot(d,dir),side=abs(dot(d,vec2(-dir.y,dir.x)));
          float w=max(.00052, .59*dFdy(vUv.y));
          float tail=exp(-side*side/(w*w))*smoothstep(-w,w,behind)*(1.-smoothstep(.0,.045,behind));
          float glint=exp(-dot(d,d)/(3.2*w*w));
          color+=vec3(.72,.83,.96)*(.57*glint+.22*tail)*smoothstep(0.,.17,uTrail)*(1.-smoothstep(.52,.99,uTrail));
        }` : ''}
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    depthWrite: false,
    depthTest: false,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  scene.add(sky);
  const starField = createStarField(scene, quality, valley, evening);
  const viewDirection = new THREE.Vector3();

  return {
    lookUp(value,awake,coast=0,wave=0){material.uniforms.uGlowWave.value=wave;material.uniforms.uCoast.value=coast;material.uniforms.uLookUp.value=value;material.uniforms.uAwake.value=awake;starField.stars.visible=value<.96;},
    update(time, environmentWeight = 1, wind, camera) {
      if (camera) {
        camera.getWorldDirection(viewDirection);
        material.uniforms.uViewDirection.value.set(viewDirection.x, viewDirection.y);
      }
      material.uniforms.uTime.value = time;
      material.uniforms.uEnvironmentWeight.value = environmentWeight;
      material.uniforms.uWindShear.value = wind ? wind.sky : 0;
      starField.material.uniforms.uTime.value = time;
      starField.material.uniforms.uEnvironmentWeight.value = environmentWeight;
    },
    resize(width, height, pixelRatio) {
      material.uniforms.uAspect.value = width / height;
      starField.material.uniforms.uPixelRatio.value = pixelRatio;
    },
    get windReceiver() {
      return { sky: material.uniforms.uWindShear.value };
    },
    getDiagnostics() {
      return {
        structureEnabled,
        folds,
        veil: ['off','wash','fold'][panel],
        veilWeight: panel ? THREE.MathUtils.smoothstep(material.uniforms.uEnvironmentWeight.value,.18,.85) : 0,
        intensity: material.uniforms.uIntensity.value,
        viewDirection: material.uniforms.uViewDirection.value.toArray(),
        responseUv: [0.045, 0.028],
        envelopeSpread: { lower: 36, upper: 18, gain: 0.90 },
        drawCalls: 1,
        starDrawCalls: 1,
        geometryCount: 2,
        textureCount: 0,
        renderTargetCount: 0,
      };
    },
    dispose() {
      sky.geometry.dispose();
      material.dispose();
      starField.stars.geometry.dispose();
      starField.material.dispose();
      scene.remove(sky, starField.stars);
    },
  };
}
