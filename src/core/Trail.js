import { CatmullRomCurve3, MathUtils, Vector3, Vector4 } from 'three';

const { smootherstep: ease, lerp } = MathUtils;
const path = new CatmullRomCurve3([
  [0,0,0], [-.8,0,-.13], [-1.6,0,-.56], [-2.55,0,-.71],
  [-3.42,0,-.67], [-4.48,0,-.84], [-5.42,0,-1.28], [-6.4,0,-1.52],
].map(p => new Vector3(...p)));
path.arcLengthDivisions = 512;
const cycles = 16;
const halt = 10;
const gatherBeats = 5;
const gatherLength = (gatherBeats - 1) / 2;
const feet = ['LF', 'RF', 'LH', 'RH'];
const firstBeat = [2, 1, 1, 2];
const up = new Vector3(0,1,0);
export const segment = .275;

function position(phase) {
  const u = phase / cycles;
  const tangent = path.getTangentAt(u);
  return {point: path.getPointAt(u), yaw: Math.atan2(tangent.x, tangent.z)};
}

function ground(phase, i) {
  const {point, yaw} = position(phase);
  const paw = new Vector3(i % 2 ? .15 : -.15, 0, i < 2 ? .32 : -.33)
    .applyAxisAngle(up, yaw).add(point);
  return {point: paw, yaw};
}

// One diagonal pair per beat. Shorten the last five beats to fit the gathering
// step, so the first pair already carries weight when the other pair comes in.
function contacts(i) {
  const steps = [{phase: 0, ...ground(0, i)}];
  for (const [from, to] of [[0,halt],[halt,cycles]]) {
    const lastBeat = 2 * (to - from) + 1;
    // The gathering step adds one beat. Push off with the opposite diagonal.
    const first = from === 0 ? firstBeat[i] : 3 - firstBeat[i];
    for (let beat = first; beat <= lastBeat; beat += 2) {
      const remaining = lastBeat - beat;
      const gathering = remaining < gatherBeats;
      const spacing = gathering ? gatherLength / gatherBeats : .5;
      const touchdown = gathering ? to - remaining * spacing : from + beat * spacing;
      const phase = touchdown - (i < 2 ? 0 : .05);
      const lift = phase - spacing * .85;
      const placement = remaining < 2 ? to : phase + .57 * spacing;
      const contact = ground(placement, i);
      const stride = contact.point.distanceTo(steps.at(-1).point);
      const height = (i < 2 ? .073 : .061) * Math.min(2 * spacing, stride / .39);
      steps.push({phase, lift, height, ...contact});
    }
  }
  return steps;
}
const tracks = feet.map((_, i) => contacts(i));
const events = tracks.flatMap((steps, i) => steps.slice(1).map(({phase, point, yaw}) => ({
  foot: feet[i], phase, point, yaw,
}))).sort((a,b) => a.phase - b.phase);

export function gait(phase, bow = 0) {
  const {point, yaw} = position(phase);
  const departure = phase < halt ? phase : phase - halt;
  const remaining = (phase < halt ? halt : cycles) - phase;
  const speed = ease(Math.min(departure, remaining), 0, .85);
  // One full turn per front contact, including both shorter gathering steps.
  const gathered = MathUtils.clamp(1 - (halt - phase) / gatherLength, 0, 1)
    + Math.max(0, 1 - (cycles - phase) / gatherLength);
  const beat = 2 * Math.PI * (2 * phase + gathered);
  // Sink into the haunches on departure and catch the last short step on
  // the forelegs. Both envelopes settle to zero with all four paws planted.
  const push = ease(departure, 0, .22) * (1 - ease(departure, .22, .7));
  const brake = ease(remaining, 0, .19) * (1 - ease(remaining, .19, .75));
  const load = beat - .34 * Math.PI;
  const bob = .083 - speed * (.019 + .015 * Math.cos(load)) - .017 * push - .013 * brake;
  const transfer = speed * Math.sin(load);
  const hip = .006 * transfer - .012 * push + .004 * brake;
  // On a play bow, keep the planted contacts and solve the elbow again
  // as the shoulder drops behind the toes.
  const shoulder = -.007 * transfer + .004 * push - .012 * brake - .175 * bow;
  const sway = -.013 * speed * Math.sin(.5 * beat);
  const legs = tracks.map((steps, i) => {
    const next = steps.findIndex(step => step.phase > phase);
    const last = next < 0 ? steps.at(-1) : steps[next-1];
    const paw = last.point.clone();
    let swing = 0, pitch = 0, pawYaw = last.yaw;
    if (next >= 0 && phase > steps[next].lift) {
      const target = steps[next];
      const t = (phase - target.lift) / (target.phase - target.lift);
      // Keep horizontal acceleration at zero when entering and leaving stance.
      swing = ease(t, 0, 1);
      paw.lerp(target.point, swing);
      pawYaw = lerp(last.yaw, target.yaw, swing);
      // Release the toes, swing under the body and uncurl before touchdown.
      const peak = i < 2 ? .43 : .47;
      const lift = t < peak ? t / peak : (1 - t) / (1 - peak);
      paw.y = target.height * MathUtils.smoothstep(lift, 0, 1);
      pitch = paw.y * (4.7 - 8.5 * swing);
    }
    const ankle = paw.clone().sub(point).applyAxisAngle(up,-yaw);
    ankle.y += .085;
    const front = i < 2;
    const upper = new Vector3(
      (i % 2 ? .15 : -.15) + sway,
      (front ? .538 + shoulder : .517 + hip) + bob,
      lerp(front ? .348 : -.325, ankle.z, front ? .32 : .22)
    );
    if (front) {
      // The loaded shoulder yields locally while the opposite blade glides
      // forward. The shortest stance lasts .46 cycles during gathering.
      const age = phase - last.phase;
      const compression = ease(age, 0, .12) * (1 - ease(age, .12, .44));
      upper.y += .16 * paw.y - .014 * speed * compression;
      upper.z += .24 * paw.y - .069 * bow;
    }
    // Allow a little scapular descent on long steps while keeping a bend in
    // the limb. The world-space contact target stays fixed even on turns.
    const lateral = (upper.x - ankle.x) ** 2 + (upper.z - ankle.z) ** 2;
    const reach = Math.sqrt((2 * segment - .008) ** 2 - lateral);
    const excess = Math.max(0, upper.y - ankle.y - reach + .018);
    upper.y -= excess < .036 ? excess ** 2 / .072 : excess - .018;
    const axis = ankle.clone().sub(upper);
    const distance = axis.length();
    axis.normalize();
    const bend = new Vector3(0,0,i<2 ? -1 : 1);
    bend.addScaledVector(axis, -bend.dot(axis)).normalize();
    const knee = upper.clone().lerp(ankle,.5).addScaledVector(bend,Math.sqrt(Math.max(0,segment**2-distance**2/4)));
    return {paw, yaw: pawYaw, pitch, upper, knee, ankle, swing, distance};
  });
  return {point, yaw, legs, bob, sway, speed, beat, shoulder, hip};
}

export function createTrail(generation) {
  let state = 'Rise', elapsed = 0, phase = 0, nextEvent = 0;
  let blend = 0, prepare = 0, look = 0, lookEye = 0, lookNeck = 0;
  let departure;
  let pose = gait(0);
  const prints = [];
  function change(next) { state = next; elapsed = 0; }
  function advance(to) {
    while (nextEvent < events.length && events[nextEvent].phase <= to) {
      prints.push({...events[nextEvent++], generation});
    }
    phase = to;
    pose = gait(phase);
  }
  return {
    frame: new Vector4(),
    unit: 1,
    compose(width, height) {
      this.unit = Math.min(width*.365,height*.345);
      const follow = ease(phase,0,3);
      this.frame.set(.666-.159*follow, .205-.034*follow, this.unit/width, this.unit/height);
    },
    get state() { return state; },
    get blend() { return blend; },
    get phase() { return phase; },
    get look() { return look; },
    get lookEye() { return lookEye; },
    get lookNeck() { return lookNeck; },
    get pose() { return pose; },
    get prepare() { return prepare; },
    prints,
    resume() { if (state === 'Wait') change('Continue'); },
    leave() {
      if (state === 'Return') return;
      departure = {blend, prepare, look, lookEye, lookNeck};
      change('Return');
    },
    step(dt, reduced) {
      elapsed += dt;
      if (state === 'Return') {
        const weight = reduced ? 0 : 1-ease(elapsed, 0, lerp(.42, 1.18, departure.blend));
        blend = departure.blend * weight;
        prepare = departure.prepare * weight;
        look = departure.look * weight;
        lookEye = departure.lookEye * weight;
        lookNeck = departure.lookNeck * weight;
        if (!weight) change('Done');
        return;
      }
      if (state === 'Wait' || state === 'Arrival' || state === 'Done') return;
      const first = state === 'Rise' || state === 'Run';
      const start = first ? 0 : halt, end = first ? halt : cycles;
      const delay = first ? 1.32 : .82;
      const duration = (end-start)*.51;
      const t = reduced ? 1 : MathUtils.clamp((elapsed-delay)/duration,0,1);
      prepare = first && !reduced && elapsed < .48 ? Math.sin(Math.PI*ease(elapsed,0,.48)) : 0;
      blend = reduced || !first ? 1 : ease(elapsed,.21,delay);
      if (t > 0 && first) state = 'Run';
      // Linear cruise with smooth acceleration and braking at the ends.
      const ramp = .17;
      const edge = Math.min(t,1-t);
      const distance = (edge < ramp ? edge*edge/(2*ramp) : edge-ramp/2)/(1-ramp);
      const nextPhase = lerp(start,end,t<.5 ? distance : 1-distance);
      if (nextPhase !== phase) advance(nextPhase);
      const settle = elapsed-delay-duration;
      lookEye = reduced ? 1 : ease(settle,-.06,.35) + (first ? 0 : 1-ease(elapsed,0,.34));
      look = reduced ? 1 : ease(settle,.06,.96) + (first ? 0 : 1-ease(elapsed,.08,.69));
      lookNeck = reduced ? 1 : ease(settle,.17,1.1) + (first ? 0 : 1-ease(elapsed,.14,.8));
      if (reduced || settle >= 1.1) change(first ? 'Wait' : 'Arrival');
    },
    snapshot() {
      return {generation,state,phase,blend,look,lookEye,lookNeck,prepare,prints:prints.length,position:pose.point.toArray(),
        feet:pose.legs.map(({paw,swing,yaw,pitch},i)=>({id:feet[i],point:paw.toArray(),swing,yaw,pitch}))};
    },
  };
}
