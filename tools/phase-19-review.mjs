import { chromium } from 'playwright';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { preview } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { CONFIG } from '../src/config.js';

export const baseline19 = '4fc9b109b03f3ca394c9ae8020b5ad6afdcc7d13';
const root = fileURLToPath(new URL('../', import.meta.url));
export const baseline20 = '35ea9fcea0c9558adc26120ccec9cc0c8e8402e2';
// Each review process owns one route. Never fall back to 19 for a later phase.
export function reviewRoute(phase) {
  const ref = {19:baseline19,20:baseline20,21:'ea33c03b40e1ef75a5ef147fa483f10850ca4da0',22:'8671a038e90771a4c3fcd777a134358cabda8731',
    // Published baseline. Keep the earlier source-only handoff read-only.
    23:'399e7fd8ae090d5e4b62d29a1db9b9fc986116c4',
    24:'1dba8376912e3f8101a32d0ba334f06de87a3f57'}[phase];
  if (!ref) throw Error(`No review route for phase ${phase}`);
  const attempt = phase>=21 ? process.env.REVIEW_ATTEMPT : null;
  if (attempt && !/^[a-z0-9][a-z0-9_-]*$/i.test(attempt)) throw Error('Invalid attempt id');
  const outputRoot = `artifacts/reviews/phase-${phase}` + (phase===24 ? '/24a' : phase===23 ? `-${ref.slice(0,7)}` : '');
  const dir = outputRoot + (attempt ? `/attempts/${attempt}` : '');
  const archive = `phase${phase}-${ref.slice(0,7)}`;
  return Object.freeze({phase, ref, dir, outputRoot, oldRoot: path.join(root, '.workbuddy', archive),
    prior:phase===24 ? 'artifacts/reviews/phase-23-399e7fd' : `artifacts/reviews/phase-${phase-1}`});
}
const {phase,ref,oldRoot,dir,prior} = reviewRoute(Math.max(19, Number(process.env.REVIEW_OUTPUT_PHASE || 19)));
const json = async (file, data) => writeFile(path.join(root, dir, file), JSON.stringify(data, null, 2));
const load = async file => JSON.parse(await readFile(path.join(root, dir, file), 'utf8'));
const diag = p => p.evaluate(() => window.__AURORA__.getDiagnostics());
const fixed = 'zoom=tree&freeze=1&seek=1';
const sizes = [[390,844],[360,800],[320,640],[844,390],[740,360],[568,320],[1440,900]];
const artStyle = '.controls,.hint,.mobile-explore-tip,.tour-live {visibility:hidden!important}';
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const waitPaint = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
async function settle(p, z) {
  await p.waitForFunction(value => Math.abs(window.__AURORA__.getDiagnostics().zoom.zoom - value) < .0001, z, {timeout:6500, polling:80});
  await waitPaint(p);
}
async function seek(p, state, angle=0, time=7.5) {
  await p.evaluate(([s,a,t]) => {
    const api = window.__AURORA__;
    if (!api.seekZoom(s) || !api.seekOrbit(a*Math.PI/180) || !api.seekTime(t)) throw Error('seek refused');
  }, [state,angle,time]);
  await settle(p,CONFIG.camera.presets[state]);
  return diag(p);
}
async function open(ctx, w,h,low=false, query=fixed, options={}) {
  const p = await ctx.browser.newPage({viewport:{width:w,height:h}, deviceScaleFactor:w<1000?2:1,isMobile:w<1000,hasTouch:w<1000,reducedMotion:low?'reduce':'no-preference', ...options});
  p.on('pageerror', e=>ctx.errors.push(e.message));
  p.on('console', m=>{if(m.type()==='error')ctx.errors.push(m.text())});
  await p.goto(`${ctx.url}/?${query}`);
  await p.waitForFunction(()=>window.__AURORA_READY__ || window.__AURORA_FAILED__);
  await p.locator('#loading').waitFor({state:'hidden'});
  await p.evaluate(()=>document.fonts.ready); await waitPaint(p);
  if((await diag(p)).failed) throw Error('unexpected fallback');
  return p;
}
async function photo(p, name, art=false) {
  const bytes=await p.screenshot({path:path.join(root,dir,`${name}.png`),scale:'css',style:art?artStyle:undefined});
  return PNG.sync.read(bytes);
}
function mae(a,b) {
  if(a.width!==b.width || a.height!==b.height) throw Error('image size mismatch');
  let delta=0;
  for(let i=0;i<a.data.length;i++)if(i%4!==3) delta+=Math.abs(a.data[i]-b.data[i]);
  return delta/(3*a.width*a.height);
}
async function panel(name, images) {
  const gap=6, out=new PNG({width:images.reduce((v,i)=>v+i.width+gap,-gap),height:images[0].height});
  let x=0;
  for(const image of images){PNG.bitblt(image,out,0,0,image.width,image.height,x,0);x+=image.width+gap;}
  await writeFile(path.join(root,dir,`${name}.png`),PNG.sync.write(out));
}
async function caption(p, png) {
  const d=await diag(p);
  const dom=await p.evaluate(()=>{
    const box=document.querySelector('#identity-lockup'), rect=document.querySelector('#xsy-target').getBoundingClientRect();
    const lines=[...box.querySelectorAll('.identity-kicker,.identity-script')].map(el=>({text:el.innerText,visible:el.checkVisibility({opacityProperty:true,visibilityProperty:true}) && el.getBoundingClientRect().bottom<=innerHeight+1}));
    return {opacity:Number(getComputedStyle(box).opacity),stable:box.classList.contains('is-stable'),lines,rect:[rect.left,rect.top,rect.right,rect.bottom],command:document.querySelector('#focus-snowflake').getAttribute('aria-label'),keyboardFocus:document.activeElement.id};
  });
  const [l,t,r,b]=dom.rect.map(Math.round), thirds=[0,0,0];
  for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(png.data[4*(y*png.width+x)+1]>78)thirds[Math.floor((x-l)*3/(r-l))]++;
  return {...dom,xsyBrightPixelsByThird:thirds,particles:d.nameParticles,letterCounts:d.nameLetterCounts,shaderOpacity:d.nameOpacity,camera:d.camera,focus:d.zoom.focusWeight,snapshot:d.zoom.viewReturn.available,zoom:d.zoom.zoom,raf:d.activeLoopCount};
}
export async function returns(ctx, label, direct=false) {
  const rows=[];
  for(const [w,h,low] of (direct?[...sizes.map(v=>[...v,false]),[390,844,true],[320,640,true]]:[[390,844,true],[320,640,true],[390,844,false]])){
    for(const mode of direct?['crystal']:['button','F','cut']){
      const p=await open(ctx,w,h,low);
      if(mode==='F'){await p.keyboard.press('Tab');await p.locator('#scene').focus();}
      const id=`${label}/${w}-${low?'low':'motion'}-${mode}`;
      const button=p.locator('#focus-snowflake');
      const press=()=>w<1000?button.tap():button.click();
      const a=await photo(p,`${id}-before`,true), before=await caption(p,a);
      const b=(await diag(p)).focusBounds;
      if(mode==='crystal') {
        await photo(p,`${id}-tree`);
        if(w<1000) await p.touchscreen.tap(b.centerX,b.centerY); else await p.mouse.click(b.centerX,b.centerY);
      } else if(mode==='cut') await seek(p,'max');
      else if(mode==='F'){await p.locator('#scene').focus();await p.keyboard.press('f');} else await press();
      await settle(p, mode==='cut'?1:.66);
      const middle=await caption(p,await photo(p,`${id}-focus`));
      if(mode==='cut')await p.evaluate(()=>window.__AURORA__.seekZoom('tree'));
      else if(mode==='F')await p.keyboard.press('f');else await press();
      await photo(p,`${id}-immediate`);
      await settle(p,.14); await p.waitForTimeout(450);
      await photo(p,`${id}-settled`);
      const c=await photo(p,`${id}-art`,true), after=await caption(p,c);
      const opacity=[before,middle,after].map(s=>s.opacity);
      const restored=after.lines.every(x=>x.visible) && same(after.lines.map(x=>x.text),['A WINTER LETTER','Merry Christmas']) && after.stable && after.xsyBrightPixelsByThird.every(x=>x>15) && same(before.camera,after.camera) && !after.snapshot && after.focus===0 && middle.focus===1 && (mode==='cut'||(middle.snapshot && middle.command==='返回先前视角')) && after.command===before.command && (!low||after.raf===0);
      const diff=mae(a,c);
      const pass=same(opacity,[1,0,1])&&restored&&diff<.06 && (label==='red'||(after.shaderOpacity===1 && middle.shaderOpacity===0));
      rows.push({id,opacity,diff,pass,before,middle,after,diameter:b.diameter});
      if(!pass)ctx.errors.push(`${id}: ${opacity} MAE=${diff}`);
      await p.close();
    }
  }
  await json(`${label}.json`,rows);return rows;
}
async function withPreview(folder, run) {
  const server=await preview({root:folder,preview:{host:'127.0.0.1',port:0,open:false}});
  try{return await run(`http://127.0.0.1:${server.httpServer.address().port}`);}finally{await server.close();}
}
async function cli() {
  const mode=process.argv[2];
  if (phase>=21 && !process.env.REVIEW_ATTEMPT) throw Error('Name a separate REVIEW_ATTEMPT for local runs');
  if(phase>=20 && ['red','isolate'].includes(mode))throw Error('Use stage 20 independent/firstInputs fixtures');
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
  try {await withPreview(mode==='red'?oldRoot:root,async url=>{
    const ctx={url,browser,errors:[]};
    if(['red','green','direct'].includes(mode)) {
      const rows=await returns(ctx,mode,mode==='direct');
      console.log(rows.map(({id,opacity,pass,diff,diameter})=>({id,opacity,pass,diff,diameter})));
    } else await stageCheck(ctx,mode);
    if(ctx.errors.length){console.error(ctx.errors);process.exitCode=1;}
  });}finally{await browser.close();}
}
function assert19(ctx,ok,why){if(!ok)ctx.errors.push(why);}
async function tap(p,x,y){
  if(p.viewportSize().width<1000)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
}
async function point(p){const b=(await diag(p)).focusBounds;return [b.centerX,b.centerY];}
async function hitAndReturn(ctx,p,id){
  const d=await diag(p), b=d.focusBounds;
  const exposed=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id==='scene',[b.centerX,b.centerY]);
  assert19(ctx,exposed && b.discoverable && b.hitRadius>=22,`${id}: hidden target`);
  if(!exposed||!b.discoverable)return;
  await tap(p,b.centerX,b.centerY);await settle(p,.66);
  const focused=await diag(p);
  assert19(ctx,focused.gather===1 && focused.zoom.viewReturn.available && !focused.focusBounds.fullyOffscreen,`${id}: direct focus`);
  await p.locator('#focus-snowflake').click();await settle(p,d.zoom.zoom);await p.waitForTimeout(500);
  const result=await diag(p);
  assert19(ctx,same(d.camera,result.camera)&&!result.zoom.viewReturn.available,`${id}: camera return`);
}
// Independently project the 24 local anchors using the GLSL column order, not the reported anchor matrices.
function projection(ctx,d,id){
  const b=d.focusBounds, px=b.scale*d.viewport.height/(2*Math.tan(CONFIG.camera.fov*Math.PI/360)*b.viewZ);
  const phi=b.instanceRoll*(1-d.zoom.focusWeight), c=Math.cos(phi),s=Math.sin(phi);
  const residuals=d.actors.actors.map(a=>{
    const [x,y]=a.sourceLocal;
    const expected=[b.centerX+px*(x*c+y*s),b.centerY-px*(-x*s+y*c)];
    return Math.hypot(expected[0]-a.sourceScreen[0],expected[1]-a.sourceScreen[1]);
  });
  const error=Math.max(...residuals);
  assert19(ctx,residuals.length===24 && error<.01 && Math.abs(b.roll+phi)<1e-6 && Math.abs(px*CONFIG.snow.signature.crystalExtent-b.diameter)<.005 && d.actors.actors.every(a=>a.sourceFlakeId===b.id && a.finite),`${id}: anchor error ${error}`);
  return {time:d.time,center:[b.centerX,b.centerY],world:b.world,roll:b.roll,scale:b.scale,diameter:b.diameter,hitRadius:b.hitRadius,discoverable:b.discoverable,offscreen:b.fullyOffscreen,anchors:residuals.length,error};
}
async function projectionChecks(ctx){
  const rows=[];
  for(const [w,h] of sizes){
    const p=await open(ctx,w,h), samples=[];
    for(const t of [0,7.49,7.5,7.51,9.3,33.74,33.75,33.76,60,300,900,3600,14400]){
      const d=await seek(p,'tree',0,t);samples.push(projection(ctx,d,`${w} t${t}`));
      assert19(ctx,d.focusBounds.discoverable && Math.abs(d.focusBounds.diameter-26)<.01 && !d.failed,`${w} t${t}: entry projection`);
    }
    for(const i of [2,6]){
      const y=j=>samples[j].world[1];
      assert19(ctx,Math.abs(y(i+1)-y(i-1))<.004 && Math.abs(y(i+1)+y(i-1)-2*y(i))<.0001,`${w} continuity ${i}`);
    }
    const orbits=[];
    for(const a of [0,90,180,270]){
      const d=await seek(p,'tree',a,33.75), r=projection(ctx,d,`${w} angle ${a}`);
      const png=await photo(p,`entry/${w}-orbit-${a}`);
      if(r.discoverable){
        const [x,y]=r.center.map(Math.round);let warm=0;
        for(let i=y-4;i<=y+4;i++)for(let j=x-4;j<=x+4;j++){
          const k=4*(i*w+j);if(png.data[k]>115 && png.data[k]>png.data[k+2]+10)warm++;
        }
        r.warmCore=warm;assert19(ctx,warm>0,`${w}/${a}: projected core absent`);
        await hitAndReturn(ctx,p,`${w}/${a}`);
      }else{
        await tap(p,w/2,h/2);
        await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().gather<.35);
        assert19(ctx,(await diag(p)).zoom.zoomTarget===.14,`${w}/${a}: ghost focus`);
        await tap(p,w/2,h/2);await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().gather===1);
      }
      orbits.push({angle:a,...r});
    }
    for(const state of ['detail','flake','glyph','max'])samples.push(projection(ctx,await seek(p,state),`${w} ${state}`));
    rows.push({w,h,samples,orbits});await p.close();
  }
  await json('projection.json',rows);return rows;
}
async function gestureChecks(ctx){
  const p=await open(ctx,390,844), cases=[];
  async function check(id,z=.14,gather=1){
    await waitPaint(p);const d=await diag(p);
    const pass=d.zoom.zoomTarget===z && d.gather===gather && d.zoom.pointerCount===0 && !d.failed && d.activeLoopCount<=1;
    cases.push({id,pass,zoom:d.zoom.zoomTarget,gather:d.gather,raf:d.activeLoopCount,pointers:d.zoom.pointerCount,tour:d.tour.status});assert19(ctx,pass,id);
  }
  const [x,y]=await point(p);
  const pointer=async (type,id=1,cx=x,cy=y)=>p.locator('#scene').dispatchEvent(`pointer${type}`,{pointerId:id,pointerType:'touch',clientX:cx,clientY:cy,button:0});
  await pointer('down');await p.evaluate(()=>window.__AURORA__.seekTime(13));await pointer('up');await check('drift-out');
  await seek(p,'tree');await pointer('down',1,x+24);await pointer('up',1,x+19);await check('outside-in');
  await pointer('down',1,x+19);await pointer('up',1,x+24);await check('inside-out');
  await pointer('down');await pointer('cancel');await pointer('up');await check('cancel');
  // Put an actual button over the center between down and up. Pointer capture must not bypass it.
  await pointer('down');
  const cover=await p.addStyleTag({content:`.controls {position:fixed!important;top:${y-22}px!important;left:${x-22}px!important;right:auto!important;}`});
  const obscured=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('button')?.id,[x,y]);
  assert19(ctx,Boolean(obscured),'occlusion fixture');await pointer('up');await check('occluded-up');
  await cover.evaluate(el=>el.remove());await waitPaint(p);
  await pointer('down');await pointer('down',2,x+55);await pointer('up',2,x+55);await pointer('up');await check('pinch-lift');
  await pointer('down');await pointer('down',2,x+55);await pointer('cancel');await pointer('up',2,x+55);await check('pinch-cancel');
  await pointer('down');
  for(const hidden of [true,false])await p.evaluate(h=>{Object.defineProperty(document,'hidden',{configurable:true,value:h});document.dispatchEvent(new Event('visibilitychange'));},hidden);
  await pointer('up');await check('background-release');
  await p.locator('#pause-toggle').tap();await tap(p,x,y);await check('paused');await p.locator('#pause-toggle').tap();await check('resumed');
  await p.locator('#reading-toggle').tap();await pointer('down');await pointer('up');await check('reading-card');await p.locator('#reading-toggle').tap();
  await pointer('down');await p.evaluate(()=>window.__AURORA__.seekTime(7.70));const q=await point(p);await pointer('up',1,...q);await check('follow-moving',.66);
  await tap(p,...q);await tap(p,...q);await settle(p,.66);await check('rapid-repeat',.66);
  await seek(p,'max');await tap(p,100,360);await check('no-near-scatter',1);
  await p.mouse.move(175,390);await p.mouse.down();await p.mouse.move(230,428,{steps:5});await p.mouse.up();await p.waitForTimeout(700);
  const pan=await diag(p);projection(ctx,pan,'pan');assert19(ctx,pan.zoom.pan.some(v=>v!==0),'pan motion');await check('panned-near',1);
  await seek(p,'tree');await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-48,y+55,{steps:5});await p.mouse.up();await p.waitForTimeout(1600);
  const drag=await diag(p);assert19(ctx,drag.zoom.pitch>.2 && drag.zoom.yaw>.1,'pitch/yaw');await check('drag');await hitAndReturn(ctx,p,'pitch');
  await seek(p,'tree'); await p.setViewportSize({width:844,height:390});await waitPaint(p);await hitAndReturn(ctx,p,'rotate');
  await p.setViewportSize({width:390,height:844});await waitPaint(p);await seek(p,'tree');
  await tap(p,x-63,y);await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().gather<.38);assert19(ctx,(await diag(p)).zoom.zoomTarget===.14,'miss scatter');
  await tap(p,x-63,y);await p.waitForFunction(()=>window.__AURORA__.getDiagnostics().gather===1);await check('miss-regather');
  await p.locator('#reading-toggle').tap();const save=p.waitForEvent('download');await p.locator('#save-postcard').tap();await (await save).saveAs(path.join(root,dir,'entry/export.png'));
  await check('export');await p.locator('#tour-toggle').tap();await p.locator('#focus-snowflake').tap();await settle(p,.66);await check('tour-takeover',.66);
  assert19(ctx,(await diag(p)).tour.status==='takeover','tour authority');await p.locator('#tour-live-exit').tap();await settle(p,.14);await check('tour-exit');
  await p.close();
  const live=await open(ctx,390,844,false,'');
  await live.waitForFunction(()=>{const d=window.__AURORA__.getDiagnostics();return d.nameStable && d.focusBounds.discoverable;},null,{timeout:20000,polling:200});
  await photo(live,'entry/live');await tap(live,...await point(live));await settle(live,.66);await live.locator('#focus-snowflake').tap();await settle(live,.14);
  assert19(ctx,(await diag(live)).gather===1 && await live.locator('#identity-lockup').evaluate(e=>getComputedStyle(e).opacity)==='1','live return');await live.close();
  await json('gestures.json',cases);return cases;
}
async function crystalChecks(ctx){
  const result=[];
  for(const [w,h] of [sizes[0],sizes[1],sizes.at(-1)]){
    const sets={};
    for(const variant of ['native','entry','full']){
      const p=await open(ctx,w,h,false,`${fixed}&snow-entry=${variant==='native'?'off':'on'}&crystal-loop=${variant}`);
      sets[variant]={};
      for(const state of ['overview','tree','detail','flake','glyph','max']){
        const d=await seek(p,state);assert19(ctx,!d.failed && d.focusBounds.fullShader===(variant==='full'),`${w} shader path`);
        if(state==='tree' && variant==='entry')assert19(ctx,d.focusBounds.entry && d.focusBounds.discoverable && d.renderTargets>0,`${w}: visible cue and compositor targets`);
        // The +/- plate animates for 180ms. Capture the full artwork (including both lines), not UI transitions.
        const image=await photo(p,`snow-art/${w}-${state}-${variant}`,true);
        sets[variant][state]={image,d};
        if(variant==='full'){
          const a=sets.native[state],b=sets.entry[state],diff=mae(b.image,image);
          assert19(ctx,diff===0 && same(a.d.camera,b.d.camera) && a.d.time===b.d.time && a.d.dpr===b.d.dpr,`${w} ${state} shader equivalence ${diff}`);
          if(state==='tree')await panel(`snow-${w}`,[a.image,b.image]);
          result.push({w,state,fullLoopMAE:diff,entryMAE:mae(a.image,b.image),diameters:[a.d.focusBounds.diameter,b.d.focusBounds.diameter]});
        }
      }
      await p.close();
    }
  }
  await json('snow.json',result);return result;
}
export function treeProof(a,b){
  const equalFields=(x,y,keys)=>keys.every(k=>x[k]===y[k]);
  return {
    camera:same(a.camera,b.camera)&&a.dpr===b.dpr&&a.time===b.time,
    isolation:a.visualSelection.crystalStyle===b.visualSelection.crystalStyle && a.visualSelection.vista===b.visualSelection.vista && a.visualSelection.controls===b.visualSelection.controls && same(a.focusBounds,b.focusBounds),
    resources:same(a.resources,b.resources)&&a.drawCalls===b.drawCalls&&a.microCapacity===b.microCapacity&&a.treeParticles===b.treeParticles && a.renderTargets>0 && a.renderTargets===b.renderTargets,
    identity:same(a.focusIdentity,b.focusIdentity)&&same(a.actors,b.actors)&&a.actors.actors.length===24,
    volumeChanged:a.tree.layers[0].fingerprints.position!==b.tree.layers[0].fingerprints.position,
    random:a.tree.layers.every((layer,i)=>layer.count===b.tree.layers[i].count && layer.alphaWeightedSum===b.tree.layers[i].alphaWeightedSum && equalFields(layer.fingerprints,b.tree.layers[i].fingerprints,['scatter','size','phase'])) && equalFields(a.tree.microdetail.fingerprints,b.tree.microdetail.fingerprints,['scatter','size','alpha','phase']),
    colors:a.tree.visualStyle.baseColorHash===b.tree.visualStyle.baseColorHash && a.tree.layers[0].fingerprints.color!==b.tree.layers[0].fingerprints.color && a.tree.layers.slice(1).every((l,i)=>l.fingerprints.color===b.tree.layers[i+1].fingerprints.color),
    mesh:a.tree.meshes.length===3&&a.tree.meshes.every((m,i)=>{
      const v=b.tree.meshes[i];return m.triangles===1360&&v.triangles===1250&&m.vertices===v.vertices&&m.topology.connectedCrossings===55&&v.topology.removedCrossings===55&&v.topology.connectedCrossings===0 && v.topology.maxConnected<v.topology.maxRemoved && equalFields(m.fingerprints,v.fingerprints,['scatter','delay','color']);
    }),
    lod:b.tree.visualStyle.parentFullPixel===b.tree.microdetail.semanticFullPixel,
  };
}
function localLight(png,box){
  let n=0,luma=0,hf=0,lit=0,over=0;
  const [left,top,right,bottom]=box.map(Math.floor);
  const light=k=>png.data[k]*.2126+png.data[k+1]*.7152+png.data[k+2]*.0722;
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const k=4*(y*png.width+x),v=light(k);n++;luma+=v;lit+=v>110;over+=v>200;
    hf+=Math.abs(v-light(k-4))+Math.abs(v-light(k-png.width*4));
  }
  return {mean:luma/n,hf:hf/(2*n),lit:lit/n,over:over/n};
}
async function layout(ctx,p,id,d){
  const buttons=await p.locator('.controls button').evaluateAll(items=>items.map(el=>{
    const r=el.getBoundingClientRect(),plate=getComputedStyle(el,'::before'),x=r.left+r.width/2,y=r.top+r.height/2;
    return {id:el.id,x,y,w:r.width,h:r.height,radius:r.width/2-parseFloat(plate.left),shown:el.checkVisibility({opacityProperty:true,visibilityProperty:true}),hit:el.contains(document.elementFromPoint(x,y)),safe:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight};
  }));
  // Conservative capsules around the actual six arm axes: 54 atlas units bound the plate half-width.
  const b=d.focusBounds, px=d.signatureSemanticDetail.pixelSize/1024;
  for(const button of buttons){
    const dx=button.x-b.centerX,dy=button.y-b.centerY;
    button.armGaps=Array.from({length:6},(_,i)=>{
      const theta=-Math.PI/2+i*Math.PI/3-b.roll, c=Math.cos(theta),s=Math.sin(theta);
      const t=Math.min(420*px,Math.max(0,dx*c+dy*s));
      return Math.hypot(dx-t*c,dy-t*s)-54*px-button.radius;
    });
  }
  const minGap=Math.min(...buttons.flatMap(x=>x.armGaps));
  const pauseS=buttons.find(x=>x.id==='pause-toggle').armGaps[1];
  assert19(ctx,buttons.length===6&&buttons.every(v=>v.w>=44&&v.h>=44&&v.shown&&v.hit&&v.safe&&v.radius>0),`${id}: buttons`);
  assert19(ctx,minGap>=12,`${id}: arm clearance ${minGap}`);
  return {buttons,minGap,pauseS};
}
async function variants(ctx){
  const trees=[],layouts=[];
  for(const [w,h] of [sizes[0],sizes[1],sizes.at(-1)]){
    const pages=[];
    for(const form of ['frost','stagger','fan'])pages.push(await open(ctx,w,h,false,`${fixed}&branch-form=${form}`));
    for(const [state,angle] of [['overview',0],['tree',0],['tree',90],['tree',180],['tree',270],['detail',0],['scatter',0]]){
      const images=[],states=[],id=`tree/${w}-${state}-${angle}`;
      for(const p of pages){
        if(state==='scatter'){
          await p.goto(`${ctx.url}/?state=scatter&freeze=1&seek=1&branch-form=${new URL(p.url()).searchParams.get('branch-form')}`);
          await p.waitForFunction(()=>window.__AURORA_READY__);await p.locator('#loading').waitFor({state:'hidden'});
        }else await seek(p,state,angle);
        await p.waitForTimeout(250);const d=await diag(p),form=d.visualSelection.branchForm;
        const image=await photo(p,`${id}-${form}`);
        images.push(image);states.push(d);
        if(form!=='frost'){
          const proof=treeProof(states[0],d);assert19(ctx,Object.values(proof).every(Boolean),`${id}-${form}: ${JSON.stringify(proof)}`);
          if(state==='detail'){
            const n=d.effectiveMicroParticles;
            assert19(ctx,w===1440?n>=.95*472.39:n>=580&&n<=850&&(w!==390||n>=.95*786.14),`${id} ${form} micro ${n}`);
          }
        }
      }
      await panel(id,images);
      const span=Math.min(w*.42,h*.225),summary=states.map((d,i)=>({form:d.visualSelection.branchForm,micro:d.effectiveMicroParticles,drawCalls:d.drawCalls,resources:d.resources,renderTargets:d.renderTargets,treeParticles:d.treeParticles,capacity:d.microCapacity,mesh:d.tree.meshes,volume:d.tree.layers[0].fingerprints,proof:i?treeProof(states[0],d):null,light:localLight(images[i],[w/2-span,h*.16,w/2+span,h*.74]),foot:localLight(images[i],[w/2-span,h*.60,w/2+span,h*.74])}));
      trees.push({id,state,w,angle,summary});
    }
    for(const p of pages)await p.close();
  }
  for(const [w,h] of [...sizes,[320,568]]){
    const images=[],values=[];
    for(const mode of (w<h?['split','compact']:['compact'])){
      const p=await open(ctx,w,h,false,`${fixed}&controls-layout=${mode}`);
      const order=[];
      await p.locator('#scene').focus();
      for(let i=0;i<6;i++){await p.keyboard.press('Tab');order.push(await p.evaluate(()=>document.activeElement.id));}
      assert19(ctx,same(order,['zoom-in','zoom-out','zoom-reset','focus-snowflake','pause-toggle','reading-toggle']),`${w}: keyboard order ${order}`);
      await p.evaluate(()=>document.activeElement.blur());
      const id=`controls/${w}x${h}-${mode}`, initial=await diag(p);
      await photo(p,`${id}-tree`);
      const d=await seek(p,'max');await p.waitForTimeout(330);images.push(await photo(p,id));
      const metrics=await layout(ctx,p,id,d);
      const openSpace=await p.evaluate(()=>{
        const r=document.querySelector('.controls').getBoundingClientRect();
        const buttons=[...document.querySelectorAll('.controls button')].map(b=>b.getBoundingClientRect());
        const x=buttons[0].left+22,y=(buttons[0].bottom+buttons[1].top)/2;
        return {x,y,inside:r.left<=x&&r.right>=x,hit:document.elementFromPoint(x,y)?.id,center:document.elementFromPoint(innerWidth/2,innerHeight/2)?.id};
      });
      assert19(ctx,openSpace.hit==='scene'&&openSpace.center==='scene',`${id}: gap interception`);
      values.push({mode,order,openSpace,...metrics,camera:d.camera,diameter:d.focusBounds.diameter,initial:initial.camera});
      await p.close();
    }
    if(images.length===2){await panel(`controls-${w}x${h}`,images);assert19(ctx,same(values[0].camera,values[1].camera)&&same(values[0].initial,values[1].initial),'layout camera isolation');}
    layouts.push({w,h,values});
  }
  const result={trees,layouts};await json('variants.json',result);
  console.log(trees.filter(t=>t.state==='detail').map(t=>[t.w,...t.summary.map(s=>s.micro)]),layouts.map(r=>[r.w,r.h,...r.values.map(v=>[v.minGap,v.pauseS])]));return result;
}
export async function installTimeline(page){
  // This hook lives only in the review context. It wraps the existing frame callback;
  // there is no observer RAF and no per-frame diagnostics, DOM readback or screenshot.
  await page.addInitScript(()=>{
    const now=()=>performance.now();
    const rawRAF=window.requestAnimationFrame.bind(window);
    const rows=[],events=[],longTasks=[],loaf=[],inputs=[],observers=[];
    let recording=false,start=0,previous=null;
    const log=(kind,detail)=>{if(recording)events.push({at:now(),kind,detail});};
    for(const type of ['pointerdown','pointerup','pointercancel','keydown','wheel','click']){
      document.addEventListener(type,e=>log(type,{target:e.target.closest?.('button,canvas')?.id || '',pointer:e.pointerType,key:['f','0','p','F','ArrowRight','Enter','Tab'].includes(e.key)?e.key:undefined}),true);
    }
    document.addEventListener('visibilitychange',()=>log('hidden',document.hidden));
    // Observe the application state transition, not the input timestamp as a proxy.
    document.addEventListener('DOMContentLoaded',()=>{
      let paused=document.body.classList.contains('is-paused');
      new MutationObserver(()=>{
        const state=document.body.classList.contains('is-paused');
        if(state!==paused){paused=state;log('paused',paused);}
      }).observe(document.body,{attributes:true,attributeFilter:['class']});
    });
    window.requestAnimationFrame=fn=>{
      if(!/this\.frame\(/.test(String(fn)))return rawRAF(fn);
      return rawRAF(t=>{
        if(!recording)return fn(t);
        const before=now(),gap=previous===null?null:t-previous;previous=t;
        try{return fn(t);}finally{
          const row=[t,gap,before,now()-before];
          if(window.__recordMorph)row.push(window.__AURORA__.getMorphState());
          rows.push(row);
        }
      });
    };
    const supported=PerformanceObserver.supportedEntryTypes;
    for(const type of ['longtask','long-animation-frame']){
      if(!supported.includes(type))continue;
      const accept=items=>{for(const e of items){
        if(!recording||e.startTime<start)continue;
        const entry={at:e.startTime,duration:e.duration};
        if(type==='longtask')longTasks.push(entry);
        else loaf.push({...entry,blocking:e.blockingDuration,renderStart:e.renderStart,styleStart:e.styleAndLayoutStart,
          scripts:(e.scripts||[]).map(s=>({at:s.startTime,duration:s.duration,forced:s.forcedStyleAndLayoutDuration,source:s.sourceURL?.match(/index-[\w-]+\.js/)?.[0]||'other',kind:s.invokerType,offset:s.sourceCharPosition}))});
      }};
      const o=new PerformanceObserver(list=>accept(list.getEntries()));o.observe({type});observers.push(()=>accept(o.takeRecords()));
    }
    if(supported.includes('event')){
      const process=entries=>{for(const e of entries)if(recording&&e.startTime>=start)inputs.push({type:e.name,at:e.startTime,processingStart:e.processingStart,processingEnd:e.processingEnd,duration:e.duration});};
      const observer=new PerformanceObserver(list=>process(list.getEntries()));
      observer.observe({type:'event',durationThreshold:16});observers.push(()=>process(observer.takeRecords()));
    }
    let initialFrame;
    window.__stageTiming={log,start(){
      initialFrame=window.__AURORA__.getDiagnostics().renderedFrameCount;
      start=now();recording=true;log('start');
    },stop(){
      observers.forEach(flush=>flush());const stop=now();recording=false;
      const rendered=window.__AURORA__.getDiagnostics().renderedFrameCount-initialFrame;
      const coverage={rendered,captured:rows.length,ratio:rows.length/rendered};
      return {clock:'performance.now() / ms; RAF timestamp, raw interval, callback entry, callback CPU wall time',start,stop,coverage,rows,events,longTasks,loaf,inputs,eventTimingSupported:supported.includes('event'),loafSupported:supported.includes('long-animation-frame'),longTaskSupported:supported.includes('longtask')};
    }};
  });
}
export async function startTimeline(page){await page.evaluate(()=>window.__stageTiming.start());}
export async function finishTimeline(page,name){
  const data=await page.evaluate(()=>window.__stageTiming.stop());
  const gaps=[],active=[],callbackGaps=[];
  let previousEntry;
  for(const [t,gap,at,callback] of data.rows){
    const entryInterval=at-previousEntry;
    const previous=previousEntry;previousEntry=at;
    if(gap===null)continue;
    const a=t-gap;
    if(entryInterval>50){
      const nearby=data.events.filter(e=>e.at>=previous&&e.at<=at);
      const overlap=e=>e.at<at && e.at+e.duration>=previous;
      callbackGaps.push({at,entryInterval,rafInterval:gap,callback,nearby,
        interrupted:nearby.some(e=>e.kind==='paused'||e.kind==='hidden'),
        inputs:data.inputs.filter(overlap),loaf:data.loaf.filter(overlap),longTasks:data.longTasks.filter(overlap)});
    }
    const events=data.events.filter(e=>e.at>=a&&e.at<=at);
    const paused=events.some(e=>e.kind==='paused'||e.kind==='hidden');
    const audit=events.some(e=>e.kind==='audit');
    if(!paused&&!audit)active.push(gap);
    if(gap<=50)continue;
    const overlaps=xs=>xs.map((e,i)=>e.at<at&&e.at+e.duration>a?i:-1).filter(i=>i!==-1);
    gaps.push({t,gap,at,callback,category:paused?'pause-or-visibility':audit?'audit-overlap':'foreground',events,taskIndices:overlaps(data.longTasks),loafIndices:overlaps(data.loaf)});
  }
  if(active.length<30)throw Error(`no application RAF trace: ${name}`);
  const foreground=gaps.filter(g=>g.category==='foreground');
  const summary={path:`${dir}/timing/${name}.json`,duration:data.stop-data.start,samples:data.rows.length,activeIntervals:active.length,foregroundFps:1000*active.length/active.reduce((a,b)=>a+b,0),rawOver50:gaps.length,foregroundOver50:foreground.length,foregroundMax:Math.max(...active),pauseOrHiddenOver50:gaps.filter(g=>g.category==='pause-or-visibility').length,auditOverlapOver50:gaps.filter(g=>g.category==='audit-overlap').length,longTasks:data.longTasks.length,longestTask:Math.max(0,...data.longTasks.map(x=>x.duration)),loafSupported:data.loafSupported,loaf:data.loaf.length,foregroundWithTask:foreground.filter(g=>g.taskIndices.length).length};
  summary.coverage=data.coverage;
  if (phase>=20 && data.coverage.captured !== data.coverage.rendered) throw Error(`RAF coverage ${name}: ${JSON.stringify(data.coverage)}`);
  const stalls=callbackGaps.filter(g=>!g.interrupted);
  summary.callbackOver50=stalls.length;
  summary.callbackMaxOver50=stalls.length?Math.max(...stalls.map(g=>g.entryInterval)):null;
  summary.inputProcessingMaxMs=data.inputs.length?Math.max(...data.inputs.map(e=>e.processingEnd-e.processingStart)):null;
  summary.capturePolicy='Initial and final diagnostics, PNG and serialization outside recording. Audit input dispatch is timestamped; event timing entries use a 16 ms threshold.';
  await mkdir(path.join(root,dir,'timing'),{recursive:true});await json(`timing/${name}.json`,{summary,gaps,callbackGaps,...data});return summary;
}
async function abba(ctx){
  const old=JSON.parse(await readFile(path.join(root,prior,'delivery.json'),'utf8'));
  const manifest=[];
  for(const file of old.build.files){
    const bytes=await readFile(path.join(oldRoot,'dist',file.path));
    assert19(ctx,bytes.length===file.bytes,`old build ${file.path}`);
    manifest.push({path:file.path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }
  const runs=[];
  await withPreview(oldRoot,async before=>{
    for(const [i,version] of [phase-1,phase,phase,phase-1,phase-1,phase,phase,phase-1].entries()){
      const touch=i<4;
      const p=await ctx.browser.newPage({viewport:{width:1200,height:800},hasTouch:touch,deviceScaleFactor:1});
      const url=version===phase-1?before:ctx.url;
      await installTimeline(p);await p.goto(`${url}/?state=tree`);await p.waitForFunction(()=>window.__AURORA_READY__);
      await p.locator('#loading').waitFor({state:'hidden'});
      const js=await p.evaluate(()=>document.querySelector('script[type=module][src]').src.split('/').pop());
      const expected=version===phase-1 ? oldRoot : root;
      if(phase===24 && version===23)assert19(ctx,js==='index-BQ0CaSa7.js','released 23 bundle');
      if(phase===23 && version===22)assert19(ctx,js==='index-DF3uvaut.js','verified 22 handoff');
      if(phase===22 && version===21)assert19(ctx,js==='index-6qv5Wm5o.js','independent 21 bundle');
      if(phase===21 && version===20)assert19(ctx,js==='index-DMlHZdjQ.js','independent 20 bundle');
      const disk=await readFile(path.join(expected,'dist','assets',js));
      const served=await (await p.request.get(`${url}/assets/${js}`)).body();
      assert19(ctx,disk.equals(served),`served JS differs from build ${i}`);
      const d=await diag(p);await startTimeline(p);
      await p.waitForTimeout(2400);await p.keyboard.press('f');await p.waitForTimeout(1800);await p.keyboard.press('0');await p.waitForTimeout(1800);
      const action=()=>touch?p.touchscreen.tap(580,360):p.mouse.click(580,360);
      await action();await p.waitForTimeout(1100);await action();await p.waitForTimeout(2200);
      await p.keyboard.press('p');await p.waitForTimeout(180);await p.keyboard.press('p');await p.waitForTimeout(1800);
      const stats=await finishTimeline(p,`abba-${i}-phase${version}`);
      const final=await diag(p);
      runs.push({version,js,sha256:createHash('sha256').update(disk).digest('hex'),touch,tier:d.qualityTier,resources:d.resources,tree:d.treeParticles,draw:d.drawCalls,rt:d.renderTargets,stats});
      assert19(ctx,!final.failed&&final.activeLoopCount===1&&stats.samples>100,`timing ${i}`);
      await p.close();
    }
  });
  assert19(ctx,runs[0].js===runs[3].js && runs[1].js===runs[2].js && runs[0].js!==runs[1].js && manifest.some(f=>f.path===`assets/${runs[0].js}`),'independent JS mismatch');
  const result={ref,manifest,runs,method:'Independent Vite builds; 1200x800, touch and desktop separately with identical inputs within tier; ABBA, no captures inside measured windows. Not a GPU timer.'};
  await json('build-comparison.json',result);
  console.log('ABBA: tier,version,foreground>50,callback>50,long tasks,LoAF',runs.map(r=>[r.tier,r.version,r.stats.foregroundOver50,r.stats.callbackOver50,r.stats.longTasks,r.stats.loaf]));
  return result;
}
export async function posters19(browser,url,write=false){
  const result=[];await mkdir(path.join(root,dir,'opening-posters'),{recursive:true});
  for(const low of [false,true])for(const [kind,width,height] of [['desktop',1440,900],['portrait',390,844],['landscape',844,390]]){
    const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:low?'reduce':'no-preference'});
    await p.goto(`${url}/?poster-audit=1`);await p.waitForFunction(()=>window.__AURORA_READY__);
    const {frame,chosen}=await p.evaluate(()=>({frame:window.__AURORA__.getFirstCompositeFrame(),chosen:document.querySelector('#opening-poster img').currentSrc.split('/').pop()}));
    const name=`opening-${low?'reduced-':''}${kind}.png`;
    const png=PNG.sync.read(Buffer.from(frame.split(',')[1],'base64'));
    const file=`public/assets/${name}`;
    if(write)await writeFile(path.join(root,file),PNG.sync.write(png,{colorType:2,deflateStrategy:0}));
    const bytes=await readFile(path.join(root,file));
    const matches=PNG.sync.read(bytes).data.equals(png.data);
    if(!matches || chosen!==name || png.width!==width || png.height!==height)throw Error(`poster mismatch: ${name} vs ${chosen}`);
    const evidence=`${dir}/opening-posters/${name}`;await writeFile(path.join(root,evidence),bytes);
    result.push({path:file,evidence,bytes:bytes.length,matches,chosen,state:low?'gather=1/name=1/story=1/time=7.5':'gather=1/name=0/story=0/time=0'});
    await p.close();
  }
  return result;
}
export async function selection19(){
  const selection={phase:19,baseline:baseline19,selection:{tree:'frost',form:'fan',crystal:'window',entry:'signature-0',vista:true,controls:'compact'},
    selectedReasons:{tree:'错层短枝接续金星下方空隙，扇面下垂并抬起底层，保留暗面。不把落款或环境算作树形差异。',crystal:'保留原银刻冰窗和六端刻字；只在远处放大同一签名雪并显暖芯，近看仍按原投影分级。',controls:'同侧两列各三枚，减少对左上方的占用；44px 热区和可穿透间隙。'},
    unselected:{stagger:'相对十八阶段更连贯，中段仍有横带。',split:'两侧留出的晶臂空间充足，但左右均占位；窄屏阅读卡左侧与入口冲突。',innerLayer:'本轮未新增内晶层，不将原有放大、刻字或晶脊列作新材质。'},
    contactSheets:['tree/390-tree-0','tree/360-tree-0','tree/390-detail-0',...[0,90,180,270].map(a=>`tree/1440-tree-${a}`),'controls-360x800','controls-390x844','snow-390','snow-360'].map(n=>`${dir}/${n}.png`),
    order:'树：十八霜枝 / 错层 / 垂枝扇面；按钮：双侧 / 紧凑；晶体：原尺寸 / 真实入口。每组仅切对应变量。',humanBlindReview:false};
  await json('candidate-selection.json',selection);return selection;
}
async function boundaryChecks(ctx){
  const results=[];
  for(const [w,h,top,right] of [[320,568,24,0],[390,844,59,0],[844,390,0,44]]){
    const p=await open(ctx,w,h);
    const cdp=await p.context().newCDPSession(p);
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,right,bottom:h>700?34:0,left:right}});
    const d=await seek(p,'max');await p.waitForTimeout(280);
    const id=`controls/safe-${w}`, measurements=await layout(ctx,p,id,d);
    await photo(p,id);
    const inside=measurements.buttons.every(v=>v.y-v.h/2>=top && v.x+v.w/2<=w-right);
    assert19(ctx,inside,`${id}: safe inset`);
    const aa=p.locator('#reading-toggle');await aa.tap();
    const title=async()=>p.locator('#reading-panel > strong').evaluate(el=>({text:el.innerText,aria:el.getAttribute('aria-label'),font:getComputedStyle(el).fontFamily,size:getComputedStyle(el).fontSize,transform:getComputedStyle(el).textTransform,fits:el.parentElement.scrollWidth<=el.parentElement.clientWidth+1}));
    const normal=await title();await photo(p,`${id}-card`);await aa.tap();
    await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2});await waitPaint(p);
    const enlarged=await title();await photo(p,`${id}-200`);
    assert19(ctx,[normal,enlarged].every(x=>x.text==='FOR TreeTree'&&x.aria===x.text&&x.fits&&x.transform==='none') && normal.size==='30px',`${id}: reading ${JSON.stringify({normal,enlarged})}`);
    results.push({w,h,top,right,inside,normal,enlarged,gap:measurements.minGap});await p.close();
  }
  const p=await open(ctx,390,844);
  const cdp=await p.context().newCDPSession(p);
  const [cx,cy]=await p.locator('.controls').evaluate(el=>{const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+22]});
  const touch=async(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],i)=>({x,y,id:i+1}))});
  await touch('touchStart',[[cx,cy]]);await touch('touchMove',[[cx-36,cy+90]]);await touch('touchEnd',[]);await waitPaint(p);
  const drag=await diag(p);assert19(ctx,Math.abs(drag.zoom.yawTarget)>.05,'gap drag');await seek(p,'tree');
  await touch('touchStart',[[cx,cy],[155,350]]);await touch('touchMove',[[cx,cy],[110,490]]);await touch('touchEnd',[]);await waitPaint(p);
  const pinch=await diag(p);assert19(ctx,pinch.zoom.zoomTarget>.15&&pinch.gather===1&&pinch.zoom.pointerCount===0,'gap pinch');
  await p.close();
  const out={results,gapGesture:{drag:drag.zoom.yawTarget,pinch:pinch.zoom.zoomTarget}};await json('boundary.json',out);return out;
}
export async function phase19Evidence(browser,url,check,route){
  if (route.phase !== phase || route.dir !== dir || route.ref !== ref || route.oldRoot !== oldRoot) throw Error('Unsafe stage route');
  const ctx={url,browser,errors:[]};
  // Historical 18 → 19 failure fixture only. Stage 20 red cases have their own report.
  const red=JSON.parse(await readFile(path.join(root,'artifacts/reviews/phase-19/red.json'),'utf8'));
  assert19(ctx,red.length===9 && red.every(v=>!v.pass)&&red.filter(v=>v.id.includes('low')).every(v=>same(v.opacity,[1,0,0])),'historical 18 red fixture, not a current run');
  const green=await returns(ctx,'green'),direct=await returns(ctx,'direct',true);
  const projection=await projectionChecks(ctx),gestures=await gestureChecks(ctx),crystals=await crystalChecks(ctx);
  const visual=await variants(ctx),boundary=await boundaryChecks(ctx);
  const timing=await abba(ctx);
  timing.firstInput=phase>=20 ? await (await import('./phase-20-review.mjs')).firstInputs(ctx,reviewRoute(phase)) : await isolateFirstInput(ctx);
  timing.previousAnomaly=phase>=20 ? '18 的 1216.7ms 原因未知。19 的三次超长间隔跨暂停，首次鼠标释放相邻 LoAF 单独复测，重叠不等于因果。' : '第十八阶段只留汇总，无法回溯归因。首轮预检两次约 53–56ms LoAF 与首次鼠标按下重叠，脚本列表为空。后续记录输入处理与回调实际到达间隔，不把时间重叠判定为因果。';
  const journey=[];
  for(const name of ['tree','focus','settled'])journey.push(PNG.sync.read(await readFile(path.join(root,dir,`direct/390-motion-crystal-${name}.png`))));
  await panel('snow-journey-390',journey);
  check(ctx.errors.length===0,'落款、雪晶命中、投影、控件、树形与独立构建', 'snow-entry',ctx.errors);
  return {historicalRedSource:'artifacts/reviews/phase-19/red.json (4fc9b10, read-only)',red,green,direct,projection,gestures,crystals,visual,boundary,timing,errors:ctx.errors,limits:'移动、触摸和安全区均为 Chrome 模拟。部分取消与漂移注入指针事件；时刻为固定 seek 取样。净距按实际 CSS 可见圆与六臂薄板保守包络计算，非所有手动平移的证明。'};
}
async function isolateFirstInput(ctx){
  // Split hover, button down, release, and programmatic gather without a hardware cursor.
  const rows=[];
  await withPreview(oldRoot,async before=>{
    for(const version of [18,19])for(const mode of ['separate','keyboard','separate','combined','long-hold']){
      const p=await ctx.browser.newPage({viewport:{width:1200,height:800}});
      await installTimeline(p);await p.goto(`${version===phase-1?before:ctx.url}/?state=tree`);
      await p.waitForFunction(()=>window.__AURORA_READY__);await p.locator('#loading').waitFor({state:'hidden'});
      await startTimeline(p);
      await p.waitForTimeout(2400);await p.keyboard.press('f');await p.waitForTimeout(1800);await p.keyboard.press('0');await p.waitForTimeout(1800);
      const mark=detail=>p.evaluate(d=>window.__stageTiming.log('driver',d),detail);
      if(mode==='separate'||mode==='long-hold'){
        await mark('cursor entry');await p.mouse.move(580,360);await p.waitForTimeout(800);
        await mark('down');await p.mouse.down();await p.waitForTimeout(mode==='long-hold'?720:260);await mark('up');await p.mouse.up();
      }else if(mode==='keyboard'){
        await mark('focus');await p.locator('#scene').focus();await p.waitForTimeout(800);await mark('Enter');await p.keyboard.press('Enter');
      }else{await mark('click');await p.mouse.click(580,360);}
      await p.waitForTimeout(1300);
      const stats=await finishTimeline(p,`isolate-${rows.length}-phase${version}`);
      const data=await load(stats.path.slice(dir.length+1));
      const markers=data.events.filter(x=>x.kind==='driver');
      const observed=data.loaf.map(e=>({at:e.at,duration:e.duration,blocking:e.blocking,renderStart:e.renderStart,styleStart:e.styleStart,scripts:e.scripts,
        actions:markers.filter(m=>m.at>=e.at-25&&m.at<=e.at+e.duration).map(m=>m.detail)}));
      const after=await diag(p);
      assert19(ctx,(mode==='long-hold'?after.gather===1:after.gather<.5)&&!after.failed,`first input ${version} ${mode}`);
      rows.push({version,mode,stats,observed});await p.close();
    }
  });
  await json('first-input.json',rows);
  console.log(JSON.stringify(rows.map(r=>[r.version,r.mode,r.stats.foregroundOver50,r.stats.callbackOver50,r.stats.inputProcessingMaxMs,r.observed])));
  return rows;
}
async function stageCheck(ctx,mode){
  if(mode==='entry'){await projectionChecks(ctx);await gestureChecks(ctx);await crystalChecks(ctx);}
  else if(mode==='crystal')await crystalChecks(ctx);
  else if(mode==='variants')await variants(ctx);
  else if(mode==='boundary')console.log(await boundaryChecks(ctx));
  else if(mode==='perf')await abba(ctx);
  else if(mode==='isolate')await isolateFirstInput(ctx);
  else if(mode==='posters')console.log(await posters19(ctx.browser,ctx.url,true));
  else throw Error(`unknown mode ${mode}`);
  console.log({mode,errors:ctx.errors.length});
}
export { withPreview, open, diag, seek, settle, photo, panel, mae, waitPaint, tap, projection };
if(process.argv[1]===fileURLToPath(import.meta.url)) await cli();
