// A shutter is a zero-step redraw of the last presented scene. The WebGL
// drawing buffer need not survive compositing: toBlob snapshots it here,
// before any async callback, change of layer or disposal of a water mesh.
export function createNightCamera(e,layer,on,subject){
  const button=document.createElement('button');button.id='night-photo';button.type='button';button.hidden=true;
  button.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></svg><span></span>';
  const status=document.createElement('span');status.id='night-photo-status';status.setAttribute('role','status');status.hidden=true;
  layer.append(button,status);
  let dead=false,token=0,serial=0,pending=null,latest=null,mode='',frame=0,detail=0,stable=1,painted=-1;
  const urls=new Map();
  function ui(kind){
    if(mode!==kind){token++;status.hidden=true;mode=kind;}
    button.hidden=!mode;button.disabled=!!pending;
    button.lastChild.textContent=kind==='shore'?'保存雪岸':kind==='lake'?'保存湖景':'保存星空';
  }
  function shot(){
    if(pending||dead||!mode||painted!==token||e.disposed||e.failed||e.sleeping||document.hidden||!frame)return;
    const start=performance.now(),{canvas,renderer,camera}=e;
    const now={id:++serial,kind:mode,token,frame,time:e.time,width:canvas.width,height:canvas.height,
      eye:camera.position.toArray(),rotation:camera.quaternion.toArray(),sky:e.evening.uniforms.uDusk.value.toArray(),wind:e.wind.state.sky,...subject()};
    pending=now;button.disabled=true;status.hidden=true;
    const finish=blob=>{
      if(dead||now!==pending)return;
      pending=null;button.disabled=false;
      try{
        if(!blob?.size)throw Error('encode');
        const url=URL.createObjectURL(blob),a=document.createElement('a');
        try{
          a.href=url;a.download=`winter-${now.kind}-${now.id}.png`;document.body.append(a);a.click();
          latest={...now,bytes:blob.size,elapsedMs:performance.now()-start};
        }finally{a.remove();urls.set(url,setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},2300));}
        if(token===now.token)e.announcer.textContent='已发起原图下载';
      }catch{
        if(token===now.token){status.textContent='未能保存，请重试';status.hidden=false;}
        else if(e.announcer)e.announcer.textContent='夜景未能保存，请重试';
      }
    };
    try{
      renderer.info.reset();e.post.render(now.time,0,{detail,nameStable:stable});
      canvas.toBlob(finish,'image/png');now.submitMs=performance.now()-start;
    }catch{finish(null);}
  }
  on(button,'click',shot);
  return {ui,presented(id,zoom,lock){painted=token;frame=id;detail=zoom;stable=lock;},
    diagnostics:()=>({mode,pending:!!pending,latest,urls:urls.size}),
    dispose(){dead=true;pending=null;latest=null;for(const [url,t] of urls){clearTimeout(t);URL.revokeObjectURL(url);}urls.clear();}};
}
