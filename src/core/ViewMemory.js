import { CONFIG } from '../config.js';

// A page-local receipt is bound to the Blob itself, not to the last resolved promise.
export function createViewMemory(scene) {
  const receipts = new WeakMap();
  const projection = () => {
    const c = scene.camera;
    return [scene.width,scene.height,scene.pixelRatio,c.fov,c.aspect,c.near,c.far,c.zoom,
      ...c.up.toArray(),...c.projectionMatrix.elements];
  };
  function safe() {
    const d=scene.interaction.getDiagnostics();
    return !scene.journey?.active && !scene.failed && !scene.disposed && !scene.record && !scene.paused && !document.hidden &&
      !scene.pureMode && !scene.tour.active && !d.pointerCount && !d.recalling && !d.shift &&
      scene.gather>.995 && scene.targetGather===1 && scene.storyProgress>=.999 &&
      scene.camera.isPerspectiveCamera && scene.width===innerWidth && scene.height===innerHeight &&
      (window.visualViewport?.scale??1)<1.05 && !scene.readingQuery?.matches;
  }
  function available(card) {
    if (card?.kind!=='tree' || !card.blob || !safe()) return false;
    const mark=receipts.get(card.blob);
    return !!mark && mark.width===card.width && mark.height===card.height && projection().every((x,i)=>x===mark.projection[i]);
  }
  return {
    snapshot(kind) {
      if (kind!=='tree'||!safe())return null;
      const view=scene.interaction.currentView();
      if(view.zoom>CONFIG.camera.focusStart||view.pan.some(x=>Math.abs(x)>1e-6))return null;
      const {topStar,treeBase} = scene.compositionDiagnostics();
      if(!topStar.visible || !treeBase.visible || treeBase.y >= scene.height-8 || topStar.y < 5) return null;
      const eye=scene.camera.position.toArray(),target=scene.interaction.target.toArray(),matrix=projection();
      if(![...eye,...target,...matrix,...view.anchor,view.zoom,view.yaw,view.pitch].every(Number.isFinite))return null;
      return {projection:matrix,view,eye,target};
    },
    bind(result,mark) {
      if(mark)receipts.set(result.blob,{...mark,width:result.width,height:result.height});
    },
    available,
    recall(card) {
      if(!available(card))return false;
      return scene.interaction.recall(receipts.get(card.blob).view);
    },
  };
}
