// Compose exactly once per explicit click. Reuse the already decoded preview images.
export async function makeDiptych(cards, images, current, album = false) {
  const {width:w,height:h} = cards[0];
  const wide = w > h, edge = album ? 48 : 32, gap = album ? 32 : 28;
  const width = 2*edge + (wide ? w : 2*w+gap);
  const height = 2*edge + (wide ? 2*h+gap : h);
  const memory = navigator.deviceMemory;
  const estimate = (2*w*h+2*width*height)*4;
  if (!Number.isSafeInteger(estimate) || w<=0 || h<=0 || width>4096 || height>4096 || width*height>5500000 ||
      estimate>68*1024*1024 || (memory && memory<=2 && estimate>24*1024*1024)) throw Error('memory');
  await Promise.all(images.map(img=>img.decode?.()));
  if (!current()) return null;
  if (!images.every(img=>img.complete && img.naturalWidth===w && img.naturalHeight===h)) throw Error('size');
  const canvas = document.createElement('canvas');
  try {
    canvas.width=width; canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false});
    if (!ctx) throw Error('canvas');
    const paper=ctx.createLinearGradient(0,0,width,height);
    paper.addColorStop(0,'#162f43'); paper.addColorStop(.6,'#0a1c2c'); paper.addColorStop(1,'#13293b');
    ctx.fillStyle=album ? '#f3f0e9' : paper;ctx.fillRect(0,0,width,height);
    if (!album) {ctx.strokeStyle='#728999';ctx.strokeRect(12.5,12.5,width-25,height-25);}
    for (const [i,img] of images.entries()) {
      const x=edge+(wide?0:i*(w+gap)),y=edge+(wide?i*(h+gap):0);
      if(!album){ctx.strokeStyle='#a4b6be';ctx.strokeRect(x-2.5,y-2.5,w+5,h+5);}
      ctx.drawImage(img,x,y);
    }
    if (!album) {
    ctx.strokeStyle='#e0c89d';ctx.lineWidth=2;
    for (const dx of [-1,1]) for (const dy of [-1,1]) {
      const x=dx>0?13:width-13,y=dy>0?13:height-13;
      ctx.beginPath();ctx.moveTo(x+dx*54,y);ctx.lineTo(x,y);ctx.lineTo(x,y+dy*54);ctx.stroke();
    }
    ctx.translate(width/2,height/2);ctx.rotate(Math.PI/4);ctx.strokeRect(-5,-5,10,10);
    ctx.fillStyle='#e0c89d';ctx.fillRect(-1.5,-1.5,3,3);
    }
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if (!current()) return null;
    if (!blob?.size || blob.type!=='image/png') throw Error('encode');
    return {blob,filename:'XSY-two-views.png'};
  } finally { canvas.width=canvas.height=0; }
}
