import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { glade, trees } from './Glade.js';

export function createWinterEnvironment(scene, { enabled = true, worldSnow = false, vista = false, moonlit = false, valley = false, evening, journey } = {}) {
  const settings = CONFIG.environment;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...evening?.uniforms,
      ...journey?.uniforms,
      uHouseZoom: {value: 1},
      uSideLight:{value:0},uApproach:{value:0},uLookUp: {value:0},uEcho:{value:0},uShore:{value:new THREE.Vector4(0,-1,0,0)},
      uCssHeight: {value: 1},
      uAspect: { value: 1 },
      uMoon: { value: 0 },
      uValley: { value: valley ? 1 : 0 },
      uYaw: { value: 0 },
      uPitch: { value: CONFIG.camera.defaultPitch },
      uWeight: { value: 1 },
      uContact: { value: new THREE.Vector2(0.5, 0.28) },
      uGather: { value: 1 },
      uHorizon: { value: settings.horizonY },
      uHorizonGlow: { value: settings.horizonGlow },
      uSnowOpacity: { value: settings.snowOpacity * (worldSnow ? 0.58 : 1) },
      uMountainOpacity: { value: settings.mountainOpacity },
      uForestOpacity: { value: settings.forestOpacity },
      uHorizonColor: { value: new THREE.Color(settings.colors.horizon) },
      uSnowNear: { value: new THREE.Color(settings.colors.snowNear) },
      uMountainFar: { value: new THREE.Color(settings.colors.mountainFar) },
      uMountainNear: { value: new THREE.Color(settings.colors.mountainNear) },
      uForest: { value: new THREE.Color(settings.colors.forest) },
      uVista: { value: vista ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAspect;
      uniform float uCssHeight;
      uniform float uMoon;
      uniform float uValley;
      uniform float uYaw;
      uniform float uPitch;
      uniform float uWeight;
      uniform vec2 uContact;
      uniform float uGather;
      uniform float uLookUp,uEcho,uSideLight,uApproach,uHouseZoom;
      uniform vec4 uShore;
      uniform float uHorizon;
      uniform float uHorizonGlow;
      uniform float uSnowOpacity;
      uniform float uMountainOpacity;
      uniform float uForestOpacity;
      uniform vec3 uHorizonColor;
      uniform vec3 uSnowNear;
      uniform vec3 uMountainFar;
      uniform vec3 uMountainNear;
      uniform vec3 uForest;
      uniform float uVista;
      varying vec2 vUv;

      float hash(float p) {
        return fract(sin(p * 127.1) * 43758.5453123);
      }
      float noise(float p) {
        float i = floor(p);
        float f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(hash(i), hash(i + 1.0), f);
      }
      float ridge(float x, float seed) {
        return noise(x * 1.35 + seed) * 0.56
          + noise(x * 3.1 + seed * 2.7) * 0.28
          + noise(x * 7.3 + seed * 4.1) * 0.12
          + sin(x * 1.7 + seed) * 0.04;
      }
      float softBelow(float value, float edge, float softness) {
        return 1.0 - smoothstep(edge - softness, edge + softness, value);
      }
      vec3 composite(vec3 under, float underAlpha, vec3 layer, float alpha, out float outAlpha) {
        outAlpha = alpha + underAlpha * (1.0 - alpha);
        return (layer * alpha + under * underAlpha * (1.0 - alpha)) / max(outAlpha, 0.0001);
      }
      // Crease ridges kept in the coordinates of each existing mountain range.
      float crag(float x) {
        float i = floor(x);
        return mix(hash(i), hash(i + 1.), fract(x));
      }
      float snowLight(float x, float depth, float slope, float scale) {
        float shelf = noise(13.*x+6.7);
        // Only use the exact facet normal at the crest. Deeper snow drifts
        // along continuous, inclined gullies rather than vertical polygon seams.
        float face = noise(x*17.+4.2);
        float lee = mix(face,smoothstep(-.36,.41,slope),.64*exp(-max(depth,0.)*180.));
        float chute = x + depth*(.36 + .82*face) + .003*noise(x*38.+depth*37.);
        float cuts = crag(chute*53.+shelf*1.6) * .60 + crag(chute*119.-depth*22.) * .40;
        float shape = .06 + .60*shelf + .63*cuts + .29*lee;
        float reach = scale*(.003+.039*smoothstep(.52,1.25,shape));
        float cap = 1.-smoothstep(reach*.26,reach+.003,depth);
        float powder = smoothstep(.42,.84,shape) * (.21+.49*lee+.30*cuts);
        float facet = smoothstep(.38,.78,cuts)*exp(-max(depth,0.)*36.);
        return cap*powder + facet*.25;
      }
      float firTree(vec2 p, float height, float seed) {
        float y = p.y / height;
        if (y <= 0.0 || y >= 1.0) return 0.0;
        float x = abs(p.x - 0.5);
        float lower = softBelow(x, (1.0 - y) * 0.34, 0.022) * softBelow(y, 0.76, 0.025);
        float middle = softBelow(x, (1.0 - y) * 0.25, 0.018) * smoothstep(0.20, 0.27, y) * softBelow(y, 0.90, 0.022);
        float upper = softBelow(x, (1.0 - y) * 0.15, 0.014) * smoothstep(0.45, 0.52, y);
        float trunk = softBelow(x, 0.022, 0.012) * softBelow(y, 0.30, 0.02);
        return max(max(lower, middle), max(upper, trunk)) * (0.88 + hash(seed) * 0.12);
      }
      // Two overlapping scales of tree groups. Width breaks at the branch tiers,
      // leaving small pockets of snow and air instead of a sawtooth silhouette.
      vec2 timber(float x,float y,float freq,float height,float seed) {
        float f = x*freq+seed, id=floor(f), hsh=hash(id+seed);
        float bank=noise(id*.097+seed);
        float H=height*(.29+.81*hsh)*(.52+.74*bank);
        float t=y/H;
        float bend=.045*(hash(id+1.)-.5)*t;
        float u=abs((fract(f)-.5-.12*(hash(id+2.)-.5)+bend)*2.);
        float twig=fract(t*(6.+floor(hsh*4.))+.35*noise(f*13.)+.18*hash(id));
        float tip=.033+.91*max(0.,1.-t)*(.56+.51*twig);
        float shape=(1.-smoothstep(tip-.07,tip+.07,u))*(1.-smoothstep(.92,1.03,t));
        shape*=smoothstep(-.32,.07,t)*smoothstep(.11,.39,bank+.36*hsh);
        return vec2(shape,shape*smoothstep(.58,.9,twig)*(.36+.64*hsh));
      }
      ${journey ? 'uniform vec4 uHut; uniform float uWalk;' : ''}
      ${evening ? glade : ''}void main() {
        float horizon = uHorizon + uPitch * 0.022 + uVista * 0.018;
        float valley = uValley*smoothstep(.04,.67,uWeight);
        horizon -= .117*valley;
        // Re-evaluate the same analytic relief across the waterline, not a
        // screen copy. Stars, labels, foreground and post never enter this fold.
        vec2 uv = vUv + vec2(0.,uLookUp*.366-uShore.x);
        float mirror=uShore.y-vUv.y;
        if(mirror>0.){
          float chop=noise(vUv.y*417.+uShore.z*.38)-.5;
          uv.y+=mirror*1.94+(.001+mirror*.09)*chop;
          uv.x+=chop*(.002+mirror*.067)/uAspect;
        }
        float x = (uv.x - 0.5) * uAspect;

        // L0：地平线光。所有远景最终回到同一个低饱和冷色。
        float horizonBand = exp(-pow((uv.y - horizon) * 7.2, 2.0));
        float alpha = horizonBand * uHorizonGlow;
        vec3 color = uHorizonColor;

        // L1：三条山脊。越远越淡、越软，视差也越小。
        float farX = x + uYaw * 0.18;
        float farHeight = horizon + 0.032 + ridge(farX, 2.1) * 0.092;
        float portrait = 1.-smoothstep(.59,1.2,uAspect);
        float wing = smoothstep(mix(.098,.16,portrait),mix(.264,.32,portrait),abs(uv.x-uContact.x));
        float moon = wing * uVista * uMoon;
        float crown = mix(1.,.70,smoothstep(1.86,2.45,uAspect));
        // Both the silhouette and its snow use the same displaced height.
        if (moon > 0.) {
          float p = farX * (1.+.63*portrait);
          farHeight += moon*crown*(.049*(crag(p*7.2+4.6)-.30) + .016*(crag(p*22.+9.)-.5) + .004*(crag(p*81.)-.5));
        }
        float valleyWing = smoothstep(.07,.49,abs(uv.x-.46));
        farHeight += valley*(.114*valleyWing-.032+.042*(crag(farX*5.9+8.4)-.5));
        // Broad shoulders split into offset saddles, then much smaller rock cuts.
        // Keep the pass beneath the star cluster lower than the outer peaks.
        float relief = valley*(.32+.68*smoothstep(.09,.34,abs(uv.x-.5)));
        float distant = 0.;
        if (valley > .001) {
          float p = farX*(1.+.72*portrait);
          float shoulder = crag(7.7*p+17.46);
          float saddle = crag(24.8*p+1.1*shoulder);
          float notch = crag(69.5*p+.72*saddle);
          farHeight += relief*crown*(.069*(shoulder-.38)+.039*(.31-abs(saddle-.64))+.011*(notch-.48));
          // A paler range is visible only through gaps in the main skyline.
          float skyline = horizon+.033+.106*valleyWing+.052*crag(farX*6.15-2.1)+.021*crag(farX*26.8)+.007*notch;
          distant = .55*softBelow(uv.y,skyline,.0043);
        }
        float softCrest = mix(mix(.007,.0021,moon),max(.0012,.86/uCssHeight),valley);
        float ridgeCover = softBelow(uv.y, farHeight, softCrest);
        float farMask = ridgeCover * smoothstep(horizon - 0.14, horizon - 0.012, uv.y);
        color = composite(color, alpha, mix(uHorizonColor, uMountainFar, 0.64), farMask * uMountainOpacity * 0.46, alpha);

        float midX = x + uYaw * 0.34;
        float midHeight = horizon + 0.012 + ridge(midX, 7.4) * 0.070;
        if (moon > 0.) {
          float p = midX * (1.+.44*portrait);
          midHeight += moon*crown*(.038*(crag(p*9.3-3.7)-.38) + .011*(crag(p*34.+13.)-.5));
        }
        midHeight += valley*(.084*valleyWing-.047+.018*(crag(midX*8.4)-.34));
        float midMask = softBelow(uv.y, midHeight, mix(.005,.0016,moon)) * smoothstep(horizon - 0.10, horizon - 0.006, uv.y);
        color = composite(color, alpha, mix(uHorizonColor, uMountainFar, 0.82), midMask * uMountainOpacity * 0.64, alpha);

        float nearX = x + uYaw * 0.53;
        float nearHeight = horizon - 0.006 + ridge(nearX, 12.8) * 0.046;
        nearHeight += valley*(.053*valleyWing-.055);
        float nearMask = softBelow(uv.y, nearHeight, 0.0035) * smoothstep(horizon - 0.072, horizon - 0.002, uv.y);
        color = composite(color, alpha, uMountainNear, nearMask * uMountainOpacity * 0.62, alpha);

        // Derivatives stay outside the spatial branch. Near slopes cut off the lit gullies.
        float dx = max(.00001,dFdx(x));
        vec2 slopes = dFdx(vec2(farHeight,midHeight))/dx;
        float air = max(ridgeCover,distant);
        // Keep derivatives valid above. A fully revealed valley has no snow
        // or terrain contribution above either skyline.
        if (valley == 1. && air == 0.) {
          gl_FragColor = vec4(0.);
          return;
        }
        if (valley < 1. && moon > 0. && uv.y > horizon-.055 && uv.y < horizon+.20) {
          float farOpen = farMask*(1.-midMask)*(1.-nearMask);
          float midOpen = midMask*(1.-nearMask);
          float farD = farHeight-uv.y, midD = midHeight-uv.y;
          float farIce = snowLight(farX,farD,slopes.x,.97*crown);
          float midIce = snowLight(midX+7.2,midD,slopes.y,1.2*crown);
          float shoulder = smoothstep(.14,.85,noise(farX*8.+17.));
          float cornice = exp(-max(farD,0.)*155.) * (.24+.76*shoulder);
          vec3 farFace = vec3(.013,.026,.043) + vec3(.071,.112,.149)*(farIce+.36*cornice);
          vec3 midFace = vec3(.004,.010,.017) + vec3(.083,.137,.174)*midIce;
          // Dissolve the lower rock faces into irregular banks above the treeline.
          farFace *= 1.-smoothstep(.018,.115,farD);
          midFace *= 1.-smoothstep(.010,.068,midD);
          float valley = (uv.y-midHeight+.013+.012*(noise(midX*6.)-.5)) / .026;
          float haze = exp(-valley*valley)*(.32+.68*noise(farX*6.1+2.3))*(1.-nearMask);
          float foot = smoothstep(horizon-.046,horizon-.004,uv.y);
          color += moon*foot*(farOpen*farFace+midOpen*midFace+haze*vec3(.012,.022,.032));
        }
        // 中景薄雾只在地平线下方断续出现，近景和阅读区保持清晰。
        float mistNoise = noise(x * 3.4 + uv.y * 18.0 + uYaw * 0.15);
        float mistBand = exp(-pow((uv.y - horizon + 0.035) / 0.030, 2.0));
        float mist = mistBand * smoothstep(0.34, 0.76, mistNoise) * 0.14;
        color = composite(color, alpha, uHorizonColor * 1.04, mist, alpha);

        // L3：连续雪面位于山脊之后、林线之前；风向纹理保持静态，避免爬行。
        float ground = softBelow(uv.y, horizon + 0.003, 0.016);
        float depth = clamp((horizon - uv.y) / max(horizon, 0.001), 0.0, 1.0);
        float groundOpacity = ground * smoothstep(0.0, 0.150, depth) * mix(uSnowOpacity, 0.94, uVista);
        float drift = noise((x + uYaw * 0.06) * 5.0 + uv.y * 10.0) - 0.5;
        float wind = pow(max(0.0, sin(x * 19.0 + uv.y * 73.0 + drift * 2.4)), 10.0);
        float undulation = noise(x * 3.2 + uv.y * 7.5) - 0.5;
        float broadDrift = noise(x * 1.7 + uv.y * 3.6 + 8.0);
        vec3 snow = mix(uHorizonColor, uSnowNear, pow(depth, 0.74));
        snow *= 0.84 + broadDrift * 0.28;
        float ridgeAHeight = horizon - 0.115 + sin(x * 1.65 + 0.4) * 0.017;
        float ridgeBHeight = horizon - 0.265 + sin(x * 1.18 - 0.7) * 0.024;
        float ridgeA = exp(-pow((uv.y - ridgeAHeight) / 0.007, 2.0));
        float ridgeB = exp(-pow((uv.y - ridgeBHeight) / 0.010, 2.0));
        float shadowA = exp(-pow((uv.y - ridgeAHeight + 0.009) / 0.012, 2.0));
        float shadowB = exp(-pow((uv.y - ridgeBHeight + 0.012) / 0.016, 2.0));
        snow += vec3(0.0032, 0.0038, 0.0044) * (ridgeA * 0.68 + ridgeB * 0.52);
        snow -= vec3(0.0022, 0.0026, 0.0030) * (shadowA * 0.42 + shadowB * 0.34);
        snow += (drift * 0.0022 + wind * 0.0022 + undulation * 0.0024) * smoothstep(0.02, 0.48, depth);
        snow += vec3(0.0050, 0.0065, 0.0080) * uVista * smoothstep(0.20, 0.72, depth) * (0.35 + broadDrift * 0.65);
        snow *= 1.0 + uVista * (ridgeA * 0.11 + ridgeB * 0.08 - shadowA * 0.08 - shadowB * 0.06);

        // Wind-packed lanes catch a thin cold return from the moon. The same
        // screen-space snow stays fixed while the narrow bands break up the
        // otherwise uniform foreground without another texture or pass.
        float lanePhase = x * 19.0 + uv.y * 83.0 + drift * 4.0;
        float lane = smoothstep(0.57, 0.93, 0.5 + 0.5 * sin(lanePhase));
        float laneEdge = smoothstep(0.34, 0.86, 0.5 + 0.5 * cos(x * 11.0 + uv.y * 37.0));
        float laneDepth = smoothstep(0.08, 0.68, depth) * uMoon;
        snow += vec3(0.0045, 0.010, 0.022) * lane * laneDepth * (0.34 + 0.66 * laneEdge);
        snow -= vec3(0.0012, 0.0024, 0.0050) * (1.0 - lane) * laneDepth * 0.18;

        // 树底接触：宽而淡的动机光配合柔和暗部，聚合时收拢、散开时变宽变淡。
        vec2 contactDelta = (uv - uContact) * vec2(uAspect, 1.0);
        float contactSpread = mix(1.35, 1.0, uGather);
        vec2 contactP = contactDelta * vec2(3.0 / contactSpread, 7.5);
        contactP.x += (noise(uv.x * 17.0 + uv.y * 8.0) - 0.5) * 0.30;
        float contactShadow = exp(-dot(contactP, contactP) * 1.35) * ground;
        float contactHalo = exp(-dot(contactP * vec2(0.62, 0.68), contactP * vec2(0.62, 0.68)) * 1.15) * ground;
        float contactTexture = 0.68 + noise(uv.x * 24.0 + uv.y * 13.0) * 0.32;
        snow *= 1.0 - contactShadow * (0.055 + uGather * 0.065);
        snow += vec3(0.0060, 0.0080, 0.0095) * contactHalo * (1.0 - contactShadow * 0.72)
          * (0.25 + uGather * 0.75) * contactTexture;

        vec2 grainGrid = vec2((uv.x + uYaw * 0.008) * 220.0, uv.y * 150.0);
        vec2 grainId = floor(grainGrid);
        vec2 grainPoint = vec2(hash(grainId.x + grainId.y * 31.0), hash(grainId.x * 2.0 + grainId.y * 17.0));
        vec2 grainDelta = fract(grainGrid) - grainPoint;
        float grain = (1.0 - smoothstep(0.0008, 0.0050, dot(grainDelta, grainDelta)))
          * step(0.994, hash(grainId.x + grainId.y * 73.7)) * ground * smoothstep(0.08, 0.35, depth);
        float grainDirection = 0.68 + 0.32 * cos((grainId.x + grainId.y) * 0.7 + uYaw);
        snow += vec3(0.15, 0.19, 0.21) * grain * 0.16 * grainDirection;
        color = composite(color, alpha, snow, groundOpacity, alpha);

        // L2：稀疏远林只在天际线附近出现，大小和对比度服从主树。
        float forestX = (uv.x + uYaw * 0.042) * 19.0;
        float cell = floor(forestX);
        float present = step(0.38, hash(cell + 18.0));
        float treeHeight = mix(0.026, 0.058, hash(cell + 4.0));
        float tree = firTree(vec2(fract(forestX), uv.y - horizon + 0.004), treeHeight, cell);
        float forest = tree * present * softBelow(uv.y, horizon + treeHeight, 0.004) * smoothstep(horizon - 0.014, horizon - 0.002, uv.y);
        color = composite(color, alpha, mix(uHorizonColor, uForest, 0.78), forest * uForestOpacity * mix(1.0, 0.68, uVista), alpha);

        if(valley>.001){
          float y=uv.y-horizon;
          float bank=.47+.53*valleyWing;
          vec3 ice=vec3(.143,.184,.255);
          vec3 fog=vec3(.27,.304,.397);
          float depthBelow=farHeight-uv.y;
          float crest=exp(-abs(depthBelow)*24.);
          float filigree=snowLight(farX,depthBelow,slopes.x,1.41);
          // At the crest use the real slope. Downhill, snow follows the broken
          // faces around each buttress without projecting the edge straight down.
          float spur=noise(farX*9.+4.7);
          float chute=farX+max(depthBelow,0.)*(.35+.58*spur);
          float gullies=crag(chute*26.+.86*spur);
          float flutes=crag(chute*92.+1.47*gullies-depthBelow*16.);
          float sunward=mix(.13+.77*gullies,smoothstep(-.64,.55,slopes.x),crest*crest*.47);
          float faces=sunward*(.18+.45*gullies+.35*flutes);
          float ledge=smoothstep(.47,.82,.63*gullies+.37*flutes);
          float powder=ledge*sunward*(1.-smoothstep(.012,.092,depthBelow));
          filigree+=relief*(.46*powder+.17*sunward*crest);
          vec3 high = mix(ice*.67, fog, .12+.18*crest+.36*faces)+vec3(.155,.174,.19)*filigree;
          vec3 middle=vec3(.057,.083,.143)+vec3(.128,.156,.201)*snowLight(midX+7.2,midHeight-uv.y,slopes.y,1.4);
          ${evening?`
          float night=uDusk.y;
          ice=mix(ice,vec3(.027,.058,.113),night);
          fog=mix(fog,vec3(.047,.080,.146),night);
          high=mix(high,vec3(.016,.033,.067)+vec3(.019,.033,.052)*faces+vec3(.072,.106,.154)*filigree,night);
          middle*=mix(vec3(1.),vec3(.215,.325,.47),night);
          if (uShore.w > .001) {
            float coast=uShore.w*night;
            float facet=smoothstep(.22,.77,gullies+.21*faces);
            float cornice=exp(-abs(uv.y-farHeight)*140.)*(.37+.63*facet);
            high+=coast*(vec3(.023,.043,.074)*faces+vec3(.078,.122,.159)*(filigree+.46*cornice));
            middle+=coast*vec3(.012,.022,.035)*(.52+.48*facet);
            fog+=coast*vec3(.031,.062,.104);
          }
          `:''}vec3 mountain=mix(fog,high,farMask);
          mountain=mix(mountain,middle,midMask);
          mountain=mix(mountain,vec3(.025,.047,.088),nearMask);
          float haze=exp(-pow(abs(y-.018+.017*noise(midX*4.))*16.,2.));
          mountain=mix(mountain,fog,haze*(.28+.23*noise(farX*14.4+uv.y*4.)));
          float floorEdge=horizon-.021+.021*noise(nearX*4.1)+.016*valleyWing;
          float groundLevel = softBelow(uv.y,floorEdge,.024);
          vec3 twilight=mix(vec3(.009,.016,.035),vec3(.147,.202,.295),smoothstep(.045,.48,uv.y));
          twilight+=vec3(.014,.022,.034)*(drift+undulation+wind*.21+ridgeA*.36+ridgeB*.29);
          vec2 baseContact = (uv-uContact)*vec2(uAspect,1.);
          vec2 footing = (baseContact+vec2(-.018,.014))*vec2(5.35,29.);
          float shadeBelow=exp(-dot(footing,footing));
          vec2 bankFoot=(baseContact-vec2(.012,-.031+.004*drift))*vec2(5.9,47.);
          float snowShadow=exp(-dot(bankFoot,bankFoot));
          twilight*=1.-clamp(.85*shadeBelow+.64*snowShadow,0.,.94)*uGather*(1.-smoothstep(.01,.30,uLookUp));
          twilight+=vec3(.030,.044,.055)*smoothstep(.14,.88,noise(nearX*9.+7.))
            *exp(-pow(abs(baseContact.y+.056+.012*noise(nearX*8.))*72.,2.));
          ${evening?`
          float depthY=max(0.,floorEdge-uv.y);
          float trough=midX+uAspect*mix(.257,.398,portrait)-depthY*(.63+.27*noise(nearX*7.))+.015*sin(depthY*32.);
          float bankLight=exp(-pow(abs(trough)/(.026+depthY*.64),2.))*(1.-smoothstep(.028,.205,depthY));
          twilight+=vec3(.028,.031,.052)*bankLight*(.45+.36*wind+.38*broadDrift);
          twilight=mix(twilight,twilight*vec3(.171,.231,.348)+vec3(.004,.009,.017)*bankLight,night);
          mountain*=1.-.44*nearMask*night;
          `:''}mountain=mix(mountain,twilight,groundLevel);
          if(y>-.14 && y<.245){${evening ? trees(evening.flags,journey) : `
            float quiet=.56+.44*valleyWing;
            float rowY=floorEdge+.006+.012*noise(midX*12.7);
            vec2 distant=timber(midX,uv.y-rowY,66.,.062*bank,37.);
            vec2 pines=timber(nearX,uv.y-floorEdge,32.,.117*bank,12.);
            float line=floorEdge-.026+.013*noise(nearX*9.);
            vec2 groups=timber(nearX+.375,uv.y-line,20.,.159*bank,8.4);
            mountain=mix(mountain,vec3(.082,.118,.189)+.044*distant.y,quiet*distant.x*.78);
            mountain=mix(mountain,vec3(.03,.054,.104)+.039*pines.y,pines.x*quiet);
            mountain=mix(mountain,vec3(.009,.02,.045)+vec3(.035,.045,.068)*groups.y,groups.x*quiet*.96);
            float lowMist=exp(-pow(abs(uv.y-floorEdge+.025)*34.,2.));
            mountain=mix(mountain,ice,.36*lowMist);`}
          }
          // The output alpha already fades to sky. Applying it again to the
          // RGB channels would leave a dark fringe above every cornice.
          color=mix(color,mountain,valley);
          alpha=mix(alpha,.98*air,valley);
        }
        vec2 backdropP = (uv - vec2(0.5, uContact.y + 0.24)) * vec2(uAspect * 2.0, 2.25);
        float subjectBackdrop = exp(-dot(backdropP, backdropP) * 1.35);
        color *= 1.0 - subjectBackdrop * uVista * 0.22;

        // 纹理与轮廓不随时间重排；缩放只改变统一环境权重。
        float edgeFade = smoothstep(0.0, 0.055, uv.x) * (1.0 - smoothstep(0.945, 1.0, uv.x));
        gl_FragColor = vec4(color, clamp(alpha * uWeight * mix(edgeFade,1.,valley), 0.0, 0.96));
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -900;
  mesh.visible = enabled;
  scene.add(mesh);
  let weight = 1;
  const contactPoint = new THREE.Vector3();

  return {
    lookUp(value,echo=0){material.uniforms.uLookUp.value=value;material.uniforms.uEcho.value=echo;},
    shore(lift=0,line=-1,time=0,t=0,pan=0,moon=0,approach=0,houseZoom=1){
      material.uniforms.uSideLight.value=moon;
      material.uniforms.uApproach.value=approach;
      material.uniforms.uHouseZoom.value=houseZoom;
      material.uniforms.uShore.value.set(lift,line,time,t);
      material.uniforms.uYaw.value=material.uniforms.uYaw.value*(1-t)+pan;
      return material.uniforms.uYaw.value;
    },
    get enabled() { return enabled; },
    get weight() { return weight; },
    getDiagnostics() {
      return {
        enabled,
        vista,
        worldSnow,
        visible: mesh.visible,
        weight: Number(weight.toFixed(4)),
        moonlight: material.uniforms.uMoon.value,
        layers: ['horizon-light', 'three-mountain-ridges', 'sparse-fir-line', 'continuous-snowfield', 'contact-light-and-shadow', 'broken-depth-mist', 'sparse-snow-glints', 'existing-near-dust-and-snow'],
        sharedDrawCalls: mesh.visible ? 1 : 0,
        contact: {
          x: Number(material.uniforms.uContact.value.x.toFixed(4)),
          y: Number(material.uniforms.uContact.value.y.toFixed(4)),
          gather: Number(material.uniforms.uGather.value.toFixed(4)),
        },
        horizonY: Number(material.uniforms.uHorizon.value.toFixed(4)),
        parallaxYaw: Number(material.uniforms.uYaw.value.toFixed(4)),
        parallaxPitch: Number(material.uniforms.uPitch.value.toFixed(4)),
        rendering: 'screen-space analytic depth with layered yaw parallax; no volumetric fog or terrain mesh',
      };
    },
    update(zoom, camera, gather = 1) {
      weight = zoom.environmentWeight;
      mesh.visible = enabled && weight > 0.002;
      material.uniforms.uWeight.value = weight;
      const { tree, detail } = CONFIG.camera.presets;
      material.uniforms.uMoon.value = moonlit ? 1 - THREE.MathUtils.smootherstep(zoom.zoom, tree, detail) : 0;
      material.uniforms.uYaw.value = zoom.yaw - (journey?.pan || 0);
      material.uniforms.uPitch.value = zoom.pitch;
      journey?.place(zoom,weight);
      material.uniforms.uGather.value = gather;
      contactPoint.set(0, CONFIG.ground.y, 0).project(camera);
      material.uniforms.uContact.value.set(contactPoint.x * 0.5 + 0.5, contactPoint.y * 0.5 + 0.5);
    },
    resize(width, height) {
      material.uniforms.uAspect.value = width / height;
      material.uniforms.uCssHeight.value = height;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      scene.remove(mesh);
    },
  };
}
