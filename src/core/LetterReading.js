import { smoothstep } from '../utils/random.js';
import { signatureLetters } from '../scene/CrystalVariants.js';

// An encounter starts on approach and is only rearmed well outside the reading range.
// Time is the scene clock. A tap replaces the current event rather than queuing it.
export function createLetterReading({ mode, hold }) {
  const levels = new Float32Array(signatureLetters.length);
  const from = levels.slice();
  const stages = levels.slice();
  const frame = { strength: 0, arm: -1, age: 0, levels, stages };
  let start = null, manualAge = null, settled = false, serial = 0, renewing = false;
  const home = i => mode === 'all' || i < 3 ? .83 : 0;
  const arrivals = [.04, .50, 1.00];
  function reset() {
    start = null; manualAge = null; settled = false;
    frame.arm = -1; frame.strength = 0; frame.age = 0;
    levels.fill(0); from.fill(0); stages.fill(-1);
  }
  function begin(arm, time) {
    from.set(levels);
    start = time; manualAge = null; settled = false;
    frame.arm = arm; renewing = false; serial++;
  }
  return {
    get ready() { return start !== null && frame.strength >= .60; },
    get diagnostics() { return { mode, hold, serial, arm: frame.arm, age: frame.age, strength: frame.strength, ready: this.ready }; },
    get arm() { return frame.arm; },
    begin,
    // Selecting a target is a read. Only a committed late alignment can renew
    // the light; extend the bright plateau without replaying the attack.
    align(time, frozen) {
      if (frame.arm < 0 || hold || settled || frozen || manualAge !== null) return;
      const age = time - start;
      if (age >= 1.64) { begin(frame.arm, time); renewing = true; }
      else if (age > 1.15) start = time - 1.15;
    },
    seek(age) {
      if (start === null || !Number.isFinite(age)) return false;
      manualAge = Math.max(0, Math.min(3, age));
      return true;
    },
    update(time, zoom, reduced, frozen, directed) {
      if (mode === 'off' || directed || zoom <= .48) {
        if (start !== null) reset();
        return frame;
      }
      // Do not spend the reading time while the letter is still invisible.
      if (start === null && zoom >= .62) begin(-1, time);
      if (start === null) return frame;
      // A dead band separates the first approach and rearming. The
      // visible mask, unlike the event latch, is continuous on both paths.
      frame.strength = smoothstep((zoom - .62) / .035);
      if (reduced) settled = true;
      const t = settled ? 3 : manualAge ?? (frozen ? (frame.arm < 0 ? 3 : .8) : Math.max(0, Math.min(3, time - start)));
      frame.age = t;
      const single = frame.arm >= 0;
      const restore = single && !hold && !settled ? smoothstep((t - 1.64) / 1.26) : 0;
      const replace = smoothstep(t / .28);
      for (let i = 0; i < levels.length; ++i) {
        const active = single ? i === frame.arm : mode === 'all' || i < 3;
        const phase = t - (single || mode === 'all' ? 0 : arrivals[i % 3]);
        const arrival = renewing ? 1 : smoothstep((phase - .23) / .25);
        const rest = single ? 1 : 1 - .17 * smoothstep((phase - .57) / .59);
        const value = active ? arrival * rest : 0;
        levels[i] = (from[i] * (1 - replace) + value * replace) * (1 - restore) + home(i) * restore;
        stages[i] = active && phase > 0 && phase < .61 ? phase : -1;
      }
      return frame;
    },
  };
}
