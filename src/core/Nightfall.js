import { MathUtils, Vector4 } from 'three';
import { CONFIG } from '../config.js';

// One reversible playhead. All materials share the same four linear-light cues:
// zenith, terrain/moon, starlight, and lastly the window and reflected warmth.
export function createNightfall(params) {
  const flags = Object.freeze({cabin:params.get('cabin')!=='off', forest:params.get('forest')!=='classic',
    aurora:params.get('aurora')!=='classic', meteor:params.get('meteor')!=='off'});
  let amount=Number(params.get('sky')==='night'), target=amount, distance=1;
  const cues=new Vector4(), horizon={value:1};
  const trail={value:-1};
  const uniforms={uDusk:{value:cues},uFarView:horizon,uTrail:trail};
  // Only a deliberate first arrival, not a direct night deep-link or replay.
  let seen=amount===1||!flags.meteor, settledAt=null;
  function glimpse(time,visible,still) {
    if(still)seen=seen||amount===1;
    if(!visible||amount<1||!target||still){
      settledAt=null;trail.value=-1;return;
    }
    if(seen&&settledAt===null)return;
    settledAt??=time;
    const age=time-settledAt-.42;
    if(age<0)return;
    seen=true;
    trail.value=age<.84?age/.84:-1;
    if(age>=.84)settledAt=null;
  }
  function advance(dt,zoom,instant) {
    amount=instant ? target : amount+Math.sign(target-amount)*Math.min(Math.abs(target-amount),dt/2);
    const t=2*amount, ramp=MathUtils.smootherstep;
    distance=1-ramp(zoom,CONFIG.camera.presets.tree,CONFIG.camera.presets.detail);
    horizon.value=distance;
    cues.set(ramp(t,0,.78),ramp(t,.36,1.52),ramp(t,.54,1.62),ramp(t,1.20,2));
  }
  advance(0,0,true);
  return { flags, uniforms, advance, glimpse,
    // Suspend the discovery clock only. A pending meteor must not expire while
    // another sky owns the camera. The user-selected night target is untouched.
    holdGlimpse(dt){if(settledAt!==null)settledAt+=dt;},
    get target(){return target;}, get amount(){return amount;},
    get warmth(){return cues.w*distance;},
    turn(){target=1-target;return target;},
    snapshot(){return {amount,flags,distance,meteor:trail.value};},
    diagnostics(){return {...this.snapshot(),target,changing:target!==amount,cues:cues.toArray(),lamp:flags.cabin?this.warmth:0};}
  };
}
