import {lines} from '../content/WinterNote.js';
import {MathUtils} from 'three';
import {createRandom} from '../utils/random.js';
import {handover} from '../scene/Envelope.js';

const inkTimes=[[0,.6],[.5,1.2],[1.1,1.8],[2.2,2.9],[2.7,3.5]];
const hand='"Kaiti SC", KaiTi, STKaiti, "Songti SC", serif';
const script='Georgia, "Times New Roman", serif';
export const loadHand=()=>document.fonts.ready;

function layout(w,h){
  const horizontal=w/h>.95;
  const unit=Math.min(w,h*.84);
  const zh=horizontal?Math.max(23,unit*.091):unit*.091;
  const en=horizontal?Math.max(17,unit*.068):unit*.068;
  return [
    [.197,.182,zh],[.197,.31,zh],[.197,.438,zh],
    [.835,.696,en],[.835,.793,en*.94]
  ];
}
function write(ctx,w,h,age){
  const plan=layout(w,h);ctx.textBaseline='middle';
  lines.forEach((word,i)=>{
    const [x,y,size]=plan[i],latin=i>2;
    ctx.globalAlpha=MathUtils.smootherstep(age,...inkTimes[i]);
    ctx.fillStyle=latin?'#594335':'#392d28';
    ctx.font=latin?`italic ${size}px ${script}`:`${size}px ${hand}`;
    ctx.textAlign=latin?'right':'left';
    if('letterSpacing' in ctx)ctx.letterSpacing=(latin?.012:.127)*size+'px';
    ctx.fillText(word,w*x,h*y,w*.74);
  });ctx.globalAlpha=1;
}

// One surface painter for both physical halves and the independent print.
// The low-contrast tile is generated locally and never sent to the GPU scene.
function fibers(){
  const tile=document.createElement('canvas');tile.width=251;tile.height=233;
  const ctx=tile.getContext('2d'),r=createRandom(290871),image=ctx.createImageData(tile.width,tile.height);
  for(let i=0;i<image.data.length;i+=4){
    const white=r()>.47?255:42;image.data[i]=white;image.data[i+1]=white-5;image.data[i+2]=white-9;image.data[i+3]=r()*13;
  }
  ctx.putImageData(image,0,0);ctx.lineWidth=.8;
  for(let i=0;i<640;i++){
    const x=r()*251,y=r()*233;ctx.beginPath();ctx.moveTo(x,y);
    ctx.lineTo(x+r.signed()*7,y+r.signed()*5);ctx.strokeStyle=i%2?'#fffef322':'#73543410';ctx.stroke();
  }
  return tile;
}
function paint(ctx,w,h,tile){
  const light=ctx.createLinearGradient(0,0,w,h);
  for(const [n,c] of [[0,'#fffaf0'],[.49,'#f3ede1'],[1,'#e5d8c5']])light.addColorStop(n,c);
  ctx.fillStyle=light;ctx.fillRect(0,0,w,h);if(!tile)return;
  ctx.save();ctx.scale(w/1200,h/1600);ctx.fillStyle=ctx.createPattern(tile,'repeat');ctx.fillRect(0,0,1200,1600);
  const fold=ctx.createLinearGradient(0,770,0,836);
  for(const [n,c] of [[0,'#755a3800'],[.424,'#6f4f3110'],[.449,'#7156371a'],[.466,'#fffeeed0'],[.54,'#fffffe37'],[1,'#ffffff00']])fold.addColorStop(n,c);
  ctx.fillStyle=fold;ctx.fillRect(0,770,1200,66);
  // Blind emboss: two short offsets of the very same six-armed die.
  ctx.translate(147,1416);ctx.rotate(-.14);ctx.lineWidth=2.4;ctx.lineCap='round';
  for(const [dy,color] of [[1.7,'#fffdf4bf'],[-1.3,'#896c442e']]){
    ctx.save();ctx.translate(0,dy);ctx.beginPath();
    for(let j=0;j<6;j++){
      ctx.moveTo(0,0);ctx.lineTo(0,38);
      for(const sign of [-1,1]){ctx.moveTo(0,20);ctx.lineTo(sign*10,29);ctx.moveTo(0,10);ctx.lineTo(sign*7,16);}
      ctx.rotate(Math.PI/3);
    }
    ctx.strokeStyle=color;ctx.stroke();ctx.restore();
  }
  ctx.restore();
}
export async function printSheet(classic){
  await loadHand();await document.fonts.ready;
  const page=document.createElement('canvas');page.width=1200;page.height=1600;
  try{
    const ctx=page.getContext('2d',{alpha:false});paint(ctx,1200,1600,classic?null:fibers());write(ctx,1200,1600,3.5);
    const blob=await new Promise(resolve=>page.toBlob(resolve,'image/png'));
    if(!blob?.size)throw Error('encoding');return blob;
  }finally{page.width=page.height=0;}
}

// Project a folded rectangle in clip space to a CSS plane. Keeping W for each
// basis vector matters when the bottom edge is much closer than the crease.
function plane(corners,w,h,W,H,cx,cy,t){
  const [a,b,d]=corners.map(p=>[(p.x+p.w)*W*.5,(p.w-p.y)*H*.5,p.w]);
  const r=(1-t)/a[2],delta=(p,i,m)=>r*(p[i]-a[i])/m;
  const xx=delta(b,0,w)+t,xy=delta(b,1,w),xw=delta(b,2,w);
  const yx=delta(d,0,h/2),yy=delta(d,1,h/2)+t,yw=delta(d,2,h/2);
  const px=a[0]*r+t*(cx-w/2)-yx*h/2,py=a[1]*r+t*cy-yy*h/2;
  return `matrix3d(${[xx,xy,0,xw,yx,yy,0,yw,0,0,1,0,px,py,0,1-yw*h/2].join(',')})`;
}
export function createSheet(e,stage){
  const sheet=document.createElement('article');sheet.id='stationery';sheet.hidden=true;
  sheet.innerHTML='<canvas aria-hidden="true" class="note-half lower"></canvas><canvas aria-hidden="true" class="note-half upper"></canvas><canvas class="ink" aria-hidden="true"></canvas><span class="note-access"></span>';
  const [bottom,top,ink]=sheet.querySelectorAll('canvas'),access=sheet.querySelector('span');
  access.textContent=lines.join('\n');access.lang='zh-CN';access.hidden=true;
  stage.append(sheet);
  let w,h,cx,cy,key='',lastAge=-1,lastMotion=-1,loaded=false;
  function resize(){
    const W=e.width,H=e.height,k=W+'/'+H;if(k===key)return;
    key=k;lastMotion=lastAge=-1;
    const low=H<=520&&W>H*1.23;
    w=Math.round(low?Math.min(Math.max(218,W-224),H*.967):Math.min(W*.876,Math.max(210,H-135)*.75,530));
    h=Math.round(low?H*.89:4*w/3);
    cx=Math.round(W*(low?Math.min(.608,1-(w/2+110)/W):W/H>1.26?.61:.5));cy=Math.round(H*(low?.50:.503));
    sheet.style.width=w+'px';sheet.style.height=h+'px';
    const ratio=Math.min(2.5,Math.max(2,devicePixelRatio));
    ink.width=Math.round(w*ratio);ink.height=Math.round(h*ratio);
    const tile=e.params.get('paper')==='classic'?null:fibers();
    for(const half of [top,bottom]){
      half.width=ink.width;half.height=Math.ceil(ink.height/2);
      const ctx=half.getContext('2d',{alpha:false});if(half===bottom)ctx.translate(0,-half.height);
      paint(ctx,half.width,half.height*2,tile);
    }
  }
  function prepare(){
    resize();if(loaded)return;loaded=true;
    loadHand().then(()=>{lastAge=-1;if(!sheet.hidden&&sheet.isConnected)e.requestRender();});
  }
  function pose(seconds,packet,closingAge){
    if(seconds<handover){sheet.hidden=true;lastMotion=-1;return;}
    prepare();sheet.hidden=false;
    const t=Math.min(2,seconds),age=closingAge??Math.min(3.5,Math.max(0,seconds-2));
    if(closingAge!==null)ink.style.opacity=String(MathUtils.smootherstep(seconds,1.985,2+Math.min(.42,closingAge)));
    else if(ink.style.opacity!=='1')ink.style.opacity='1';
    if(t!==lastMotion){
      const a=MathUtils.smootherstep(t,1.12,1.93),b=MathUtils.smootherstep(t,1.24,1.90);
      const transform=t>=1.93?`translate(${cx-w/2}px,${cy-h/2}px)`:plane(packet.corners(),w,h,e.width,e.height,cx,cy,a);
      sheet.style.transform=transform+` translate(${w/2}px,${h/2}px) rotate(${-1.05*a}deg) translate(${-w/2}px,${-h/2}px)`;
      top.style.transform=`perspective(${h*2.25}px) rotateX(${-180*(1-b)+1.8*Math.sin(Math.PI*MathUtils.smootherstep(t,1.87,2))}deg)`;
      top.style.filter=b===1?'none':`brightness(${.868+.132*b-.14*Math.sin(b*Math.PI)})`;
      sheet.style.setProperty('--land',String(MathUtils.smootherstep(t,1.34,2)));lastMotion=t;
    }
    if(age!==lastAge){
      lastAge=age;access.hidden=age<3.5;
      const ctx=ink.getContext('2d');ctx.setTransform(ink.width/w,0,0,ink.height/h,0,0);ctx.clearRect(0,0,w,h);
      if(age>0)write(ctx,w,h,age);
    }
  }
  return {prepare,pose,release(){for(const c of [ink,top,bottom])c.width=c.height=0;key='';sheet.hidden=true;lastAge=lastMotion=-1;access.hidden=true;}};
}
