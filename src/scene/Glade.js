// Coordinates are in units of viewport height, displaced by the same three
// depth planes as the ridges. No per-frame planting or texture uploads.
export const glade = /* glsl */ `
  uniform vec4 uDusk;
  uniform float uFarView;
  float woodline(float x){return -.020+.016*noise(5.8*x+4.1)+.008*noise(13.7*x);}
  vec2 grove(float x,float y,float density,float height,float seed,float aa) {
    if(y<-.034 || y>1.6*height) return vec2(0.);
    float f=x*density+seed, i=floor(f);
    float stand=noise(i*.133+seed*2.3);
    float h=hash(i+seed), gap=hash(i+17.1*seed);
    float thickets=smoothstep(.19,.66,stand+.33*gap);
    if(gap>.12+.86*thickets)return vec2(0.);
    float tall=height*(.31+.72*h)*(.55+.52*stand);
    float t=(y-.009*(hash(i*3.+seed)-.45))/tall;
    if(t>1.08||t<-.32)return vec2(0.);
    float offset=(hash(i+3.77*seed)-.5)*.26;
    float side=fract(f)-.5-offset+.19*t*(gap-.5);
    float width=hash(i+seed*5.6);
    float rough=noise(t*31.+i*13.+side*4.);
    float tiers=t*(6.+floor(h*7.))+.86*abs(side)+.35*rough+gap;
    float tier=fract(tiers+.27*side+gap*.55*sign(side));
    float radius=(.28+.14*width+.088*h)*pow(max(0.,1.-t),.64+.36*gap);
    float reach=min(.491-abs(offset),.012+radius*(.47+.38*tier+.39*rough));
    float coverage=softBelow(abs(side),reach,max(.018,aa*density*.76))*smoothstep(-.30,.08,t)*softBelow(t,1.,.05);
    float snow=smoothstep(.59,.95,tier)*(.26+.68*rough)*softBelow(side,.06,.24);
    return vec2(coverage,coverage*snow);
  }
  float snowBox(vec2 p,vec2 halfSize,float aa){
    vec2 d=abs(p)-halfSize;return softBelow(max(d.x,d.y),0.,aa);
  }
  // The front gable, slanting roof, eaves, window and light on the drift all
  // use the same local origin. Their scale never changes with the dimmer.
  vec3 cottage(vec3 snow,vec2 p,float aa,float moon,float lamp){
    if(abs(p.x)>1.45 || p.y<-.68 || p.y>1.95)return snow;
    float gable=.585-.86*abs(p.x+.17);
    float peak=.585-.08*(p.x+.17);
    float flank=.303-.085*(p.x-.11);
    float wall=snowBox(p-vec2(-.035,.136),vec2(.432,.151),aa);
    float face=softBelow(p.x,.114,aa);
    float logs=.93+.07*sin(p.y*94.);
    vec3 wood=mix(vec3(.041,.038,.050),vec3(.011,.015,.028),moon)*logs*(.7+.51*face);
    float drift= smoothstep(-.04,.028,p.y+.014*sin(p.x*9.));
    snow=mix(snow,wood,wall*drift);
    float outline=softBelow(abs(p.x+.17),.337,aa)*smoothstep(.277-aa,.277+aa,p.y)*softBelow(p.y,gable,aa);
    snow=mix(snow,wood*.84,outline);
    // Oblique projection of the long roof plane.
    float mantle=flank+.033*(noise(p.x*11.)-.5);
    float cut=softBelow(p.y,peak,aa)*smoothstep(mantle-aa,mantle+aa,p.y);
    float run=p.x-(peak-p.y)*1.05;
    float eaves=softBelow(abs(run-.054),.236,aa);
    vec3 ice=mix(vec3(.38,.46,.59),vec3(.115,.18,.285),moon);
    float edge=softBelow(abs(p.y-mantle+.016),.035,aa);
    snow=mix(snow,wood*.38,eaves*edge);
    snow=mix(snow,ice*(.67+.39*smoothstep(.26,.53,p.y)+.12*noise(run*27.)),eaves*cut);
    float lip=softBelow(abs(p.y-gable),.033,aa)*softBelow(abs(p.x+.17),.362,aa);
    snow=mix(snow,ice*1.18,lip);
    // Small stone chimney & gentle moonlit hearth smoke curling softly in the winter breeze
    float chimney=snowBox(p-vec2(.045,.595),vec2(.055,.110),aa);
    snow=mix(snow,wood*.58,chimney);
    float cap=snowBox(p-vec2(.045,.702),vec2(.070,.017),aa);
    snow=mix(snow,ice*.94,cap);
    if(lamp>.08){
      float sy=p.y-.695;
      if(sy>0. && sy<1.22){
        float driftX=.14*sy+.058*sin(sy*4.5-uShore.z*.55)+.030*sin(sy*9.0-uShore.z*.92);
        float wSmoke=.058+.195*sy;
        float plume=exp(-pow(abs(p.x-.045-driftX)/wSmoke,2.))*smoothstep(0.,.09,sy)*(1.-smoothstep(.35,1.18,sy));
        float wisp=.58+.42*noise(sy*6.5-uShore.z*.38+(p.x-.045)*5.);
        vec3 smokeCol=mix(vec3(.30,.36,.46),vec3(.22,.30,.42),moon);
        snow=mix(snow,smokeCol,plume*wisp*lamp*.44);
      }
    }
    vec2 w=p-vec2(-.162,.156);
    float recess=snowBox(w,vec2(.121,.114),aa);
    float glass=snowBox(w,vec2(.095,.082),aa);
    float mullion=1.-.61*softBelow(min(abs(w.x+.012),abs(w.y-.023)),.010,aa);
    snow=mix(snow,wood*.34,recess);
    vec3 ember=vec3(1.0,.466,.162)*lamp;
    if(uShore.w>0.) {
      float flicker=.97+.03*noise(uShore.z*2.6);
      ember*=mix(1.,flicker,uShore.w);
      vec2 sidePane=p-vec2(.239,.156);
      float pane=snowBox(sidePane,vec2(.038,.061),aa);
      snow+=ember*uShore.w*(.33+.47*uApproach)*pane;
    }
    snow+=ember*(1.6*glass*mullion+.18*exp(-dot(w,w)*22.)*wall);
    float bank=.009*sin(19.*p.x)+.034*smoothstep(-.15,.55,p.x)+.012;
    vec3 driftSnow=mix(vec3(.188,.239,.323),vec3(.035,.065,.115),moon);
    float slope=p.y-bank;
    float mound=softBelow(slope,0.,.024)*smoothstep(-.48,-.06,slope)*softBelow(abs(p.x),.88,.38);
    float shelf=.74+.39*smoothstep(-.23,-.075,slope)+.16*noise(p.x*15.+slope*28.);
    snow=mix(snow,driftSnow*shelf,.89*mound);
    if(lamp>0.){
      // The two panes throw longer patches onto uneven snow, broadening
      // away from the wall. Only the scattered glow reaches across the sill.
      float beam=(w.x+.72*max(0.,-slope))/(1.+1.72*max(0.,-slope));
      float spill=snowBox(vec2(abs(beam)-.078,slope+.146),vec2(.055,.096),aa+.026);
      vec2 pool=vec2(beam*4.3,(slope+.154)*6.8);
      float glow=.13*exp(-dot(pool,pool))+.32*spill;
      snow+=ember*(.77+uApproach)*glow*mound;
      snow+=ember*uApproach*.28*exp(-dot(w,w)*11.);
    }
    return snow;
  }
`;

export function trees({forest,cabin}, journey) {
  return /* glsl */ `
    float shade=uDusk.y;
    float size=uHouseZoom*${journey?'uHut.z':'clamp(.050-.013*portrait,24./uCssHeight,max(.054,24./uCssHeight))'};
    float home=${journey?'uHut.x':'-uAspect*mix(.257,.398,portrait)'};
    float fromHome=midX-home;
    float slope=horizon+woodline(midX);
    float sill=${journey?'uHut.y':'horizon+woodline(home)-.012'}; // 05 shares this precise bank with the hit test.
    float access=smoothstep(.04,.22,abs(uv.x-.5));
    vec2 local=vec2(fromHome,uv.y-sill)/size;
    float bed=floorEdge-.027+.014*noise(nearX*8.3+1.1);
    ${forest?`
    vec2 farPine=grove(farX,uv.y-(horizon+.006+.012*noise(farX*8.1)),81.,.062*bank,14.6,dx);
    vec2 midPine=grove(midX,uv.y-slope,42.,.12*bank,7.26,dx);
    vec2 closePine=grove(nearX,uv.y-bed,18.1,.181*bank,41.7,dx);
    vec2 sprigs=grove(nearX,uv.y-bed+.009,29.7,.102*bank,1.1,dx);
    closePine=max(closePine,sprigs*.88);
    // A pair of irregular young firs at the edge of the clearing, on the near plane.
    float fringe=nearX-home;
    if(abs(fringe)<1.48*size){
      vec2 sapling=grove(fringe,uv.y-bed,1.8/size,1.95*size,26.9,dx);
      closePine=max(closePine,sapling*.95);
    }
    midPine*=smoothstep(.36,1.05,abs(local.x));
    closePine*=smoothstep(.32,.82,abs(nearX-home)/size);
    `:`
    vec2 farPine=timber(midX,uv.y-floorEdge-.006-.012*noise(midX*12.7),66.,.062*bank,37.);
    vec2 midPine=timber(nearX,uv.y-floorEdge,32.,.117*bank,12.);
    vec2 closePine=timber(nearX+.375,uv.y-floorEdge+.026-.013*noise(nearX*9.),20.,.159*bank,8.4);
    `}
    vec3 lineA=mix(vec3(.086,.128,.201),vec3(.016,.035,.069),shade);
    vec3 lineB=mix(vec3(.026,.048,.094),vec3(.006,.015,.036),shade);
    vec3 lineC=mix(vec3(.008,.018,.042),vec3(.002,.006,.017),shade);
    float hazeDepth=uShore.w*shade*exp(-max(0.,uv.y-bed)*12.);
    lineA+=vec3(.023,.043,.071)*hazeDepth;
    lineB+=vec3(.010,.022,.036)*hazeDepth;
    lineC+=vec3(.004,.007,.013)*hazeDepth;
    float quiet=.5+.5*access;
    mountain=mix(mountain,lineA+.047*farPine.y,farPine.x*quiet*.75);
    // Pools of cold air lie behind the middle trees, following the valley floor.
    float hollow=noise(midX*8.6+1.7);
    float mistHeight=(uv.y-slope-.014-.023*hollow)*49.;
    float veil=exp(-mistHeight*mistHeight)*smoothstep(.16,.73,hollow)*quiet;
    mountain=mix(mountain,mix(vec3(.27,.31,.42),vec3(.090,.158,.239),shade),.36*veil);
    ${forest?`
    // One opening behind the middle pines. The existing trees below occlude it.
    if(mirror<=0. && uSideLight>.001){
      float zGap=uv.y-slope;
      float path=fromHome-1.25*size-.41*zGap;
      float mask=exp(-pow(abs(zGap-.059)*22.,2.))*smoothstep(.003,.032,zGap);
      float ray=.68*exp(-pow(abs(path-.015)*54.,2.))+.31*exp(-pow(abs(path+.016)*107.,2.))+.24*exp(-pow(abs(path-.049)*86.,2.));
      float dust=mask*(.42+.58*noise(13.*farX+17.))*(ray+.13*exp(-pow(abs(path)*18.,2.)));
      mountain+=vec3(.064,.131,.156)*uSideLight*dust;
    }`:''}
    mountain=mix(mountain,lineB+vec3(.064,.091,.124)*midPine.y,midPine.x*quiet);
    float clearing=exp(-pow(abs(uv.y-slope+.017)*62.,2.))*(.46+.54*noise(midX*14.));
    mountain+=mix(vec3(.027,.035,.045),vec3(.008,.014,.025),shade)*clearing;
    ${cabin?`
    if(uFarView>0. && abs(local.x)<1.5){
      vec3 house=cottage(mountain,local,dx/size*.82,shade,mirror>0.?0.:uDusk.w);
      ${journey ? 'house+=vec3(.21,.125,.048)*uHut.w*snowBox(local-vec2(-.162,.156),vec2(.106,.089),dx/size);':''}
      mountain=mix(mountain,house,uFarView*access*.965${journey?'*(1.-uWalk*(1.-uLookUp))':''});
    }`:''}
    ${journey?`
    // Near boughs can mask the ends of the house; the common aperture is
    // intentionally smaller than the whole width of the roof.
    closePine*=mix(1.,smoothstep(.53,.94,abs(nearX-home)/size),
      softBelow(abs(local.x),.77,.14)*softBelow(abs(local.y-.3),.54,.12));`:''}
    float vapour=exp(-pow(abs(uv.y-floorEdge+.019+.012*noise(midX*11.))*42.,2.));
    float valleyBreath=.55+.45*noise(midX*6.2-uShore.z*.085+uv.y*9.);
    mountain=mix(mountain,ice*vec3(.92,1.04,1.12),(.24+.10*uLookUp)*vapour*valleyBreath);
    float echo=uEcho*exp(-pow(abs(uv.x-.372)*9.,2.))*closePine.y;
    mountain=mix(mountain,lineC+vec3(.055,.087,.136)*closePine.y+vec3(.086,.043,.013)*echo,quiet*closePine.x*.98);
    float forestMist=(1.-exp(-.33*hazeDepth))*vapour*valleyBreath;
    mountain=mix(mountain,vec3(.072,.139,.207),forestMist);
    mountain=mix(mountain,ice,.15*exp(-pow(abs(uv.y-bed+.006)*53.,2.)));
  `;
}
