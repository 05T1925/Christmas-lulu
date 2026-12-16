import { CONFIG } from '../config.js';
import { smootherstep } from '../utils/random.js';

// Original time and actual presentation are separate. Never seek the story or
// reset NameReveal's historical flag. A guided trip owns at most one return.
export function createReturnLight() {
  let trip = null, outcome = 'idle', center = null, count = 0;
  function cancel(reason = 'interrupted') {
    if (trip) outcome = reason;
    trip = null;
  }
  return {
    enter(time, sweep) {
      if (outcome !== 'idle' || sweep >= .5) return;
      trip = { time, returning: false, start: null };
      outcome = 'watch';
    },
    input(kind) {
      if (!trip || kind === 'guided') return;
      if (trip.returning || kind === 'focus' || kind === 'reset') cancel();
      else if (kind === 'return') trip.returning = true;
    },
    cancel,
    sample(time, sweep, opacity, lockup) {
      if (outcome !== 'watch' || sweep < .5) return;
      const style = getComputedStyle(lockup);
      const title = style.visibility === 'visible' && lockup.getClientRects().length ? Number(style.opacity) : 0;
      center = { time, sweep, title, opacity };
      if (title < .5 && opacity < .5) outcome = 'missed';
      else cancel('presentable');
    },
    evaluate(time, sweep, zoom) {
      if (!trip) return sweep;
      if (time - trip.time > 15) { cancel('expired'); return sweep; }
      if (!trip.returning || outcome === 'watch') return sweep;
      // Only the original F snapshot can start the hold. The far zoom alone
      // is insufficient: the camera may still be settling, or already retaken.
      if (zoom.pointerCount) { cancel(); return sweep; }
      if (trip.start === null) {
        if (!zoom.settled || zoom.zoom > .18 || sweep < 1) return sweep;
        trip.start = time + .32;
        outcome = 'waiting';
      }
      if (time < trip.start) return 0;
      if (outcome === 'waiting') { count++; outcome = 'playing'; }
      const value = smootherstep((time - trip.start) / CONFIG.name.sweepDuration);
      if (value >= 1) cancel('complete');
      return value;
    },
    get diagnostics() { return { outcome, count, center }; },
  };
}

export function createLetterInvitation({ enabled, params, canvas, requestRender }) {
  const el = document.getElementById('invitation');
  const label = document.getElementById('invite-text');
  const lockup = document.getElementById('identity-lockup');
  const controls = document.querySelector('.controls');
  const hint = document.querySelector('.mobile-explore-tip');
  const mark = params.get('guide') === 'mark';
  const late = params.get('invite-at') === 'swept';
  const light = createReturnLight();
  let ended = !enabled, start = null, layout = null, inkSeen = false;
  let position = '', labelOffset = '', side = null, hintOpacity = '';
  const observer = new ResizeObserver(() => {
    layout = null;
    if (start !== null && !ended) requestRender();
  });
  if (enabled) for (const node of [label, controls, lockup]) observer.observe(node);
  function finish() {
    if (ended) return;
    ended = true;
    observer.disconnect();
    delete el.dataset.side;
    el.style.removeProperty('opacity');
    hint.style.removeProperty('opacity');
  }
  function measure() {
    const style = getComputedStyle(el);
    const inset = edge => (parseFloat(style.getPropertyValue(`--safe-${edge}`)) || 0) + 10;
    const { width, height } = label.getBoundingClientRect();
    return { width, height, left: inset('left'), top: inset('top'), right: inset('right'), bottom: inset('bottom'),
      obstacles: [controls,lockup].map(node => node.getBoundingClientRect()) };
  }
  function place(b) {
    layout ??= measure();
    const { width:w, height:h, obstacles } = layout;
    const x = Math.round(b.centerX), y = Math.round(b.centerY);
    const safe = (left,top,width,height) => left >= layout.left && top >= layout.top &&
      left+width <= b.viewportWidth-layout.right && top+height <= b.viewportHeight-layout.bottom &&
      obstacles.every(r => left+width < r.left-5 || left > r.right+5 || top+height < r.top-5 || top > r.bottom+5);
    if (!safe(x-22,y-22,44,44)) return false;
    const options = [[24,-h/2,'right'],[-w/2,-24-h,'above'],[-24-w,-h/2,'left']];
    const [dx,dy,next] = (!mark && options.find(([dx,dy]) => safe(x+dx,y+dy,w,h))) || [0,0,'arc'];
    const transform = `translate3d(${x-20}px,${y-20}px,0)`;
    if (position !== transform) { position = transform; el.style.transform = transform; }
    if (side !== next) { side = next; el.dataset.side = side; }
    const offset = `translate(${20+dx}px,${20+dy}px)`;
    if (labelOffset !== offset) { labelOffset = offset; label.style.transform = offset; }
    return true;
  }
  return {
    light,
    interrupt() { finish(); light.cancel(); },
    viewInput(kind) { finish(); light.input(kind); },
    guided(time, sweep, reduced) {
      if (!ended && start !== null && !late && !reduced) light.enter(time, sweep);
      finish();
    },
    // Read the displayed rectangle at down AND up. No duplicate hit-box geometry.
    hit(x,y) {
      if (ended || !side || side === 'arc' || getComputedStyle(label).visibility !== 'visible') return false;
      const r = label.getBoundingClientRect();
      return r.width > 0 && x >= r.left && x < r.right && y >= r.top && y < r.bottom;
    },
    update(time, zoom, b, name, sweep, reduced, blocked) {
      if (blocked) { finish(); light.cancel(); return; }
      if (ended) return;
      if (zoom.tapPending) return;
      if (zoom.gestureRevision || zoom.viewReturn.active || zoom.zoomTarget > .38) { finish(); return; }
      if (!reduced && time < 5) {
        const value = (.58*smootherstep(time/.6)*smootherstep((5-time)/1.6)).toFixed(3);
        if (value !== hintOpacity) { hintOpacity = value; hint.style.opacity = value; }
        return;
      }
      if (hintOpacity) { hint.style.removeProperty('opacity'); hintOpacity = ''; }
      if (!reduced && (late ? sweep : name) < 1) return;
      if (!b?.discoverable || b.cue < .90 || !place(b)) { if (start !== null) finish(); return; }
      if (start === null) {
        if (document.elementFromPoint(b.centerX,b.centerY) !== canvas) { delete el.dataset.side; side = null; return; }
        start = time;
      }
      const t = time - start;
      if (!reduced && t >= 3.6) { finish(); return; }
      el.style.opacity = reduced ? '1' : (.58 + .42*smootherstep(t/.36)*smootherstep((3.6-t)/.55)).toFixed(3);
    },
    reading(ink, allowed) {
      if (ink.strength > 0 && !inkSeen) {
        finish(); inkSeen = true; hint.classList.add('ink-seen');
        hint.textContent = '点晶尖单读 · 点晶芯重读';
      }
      if (!inkSeen) return;
      const show = allowed && ink.strength > .9 && ink.arm < 0 && ink.age > 1.55 && ink.age < 3;
      if (hint.classList.contains('ink-hint') !== show) {
        hint.classList.toggle('ink-hint',show);
        if (!show) hint.style.removeProperty('opacity');
      }
      if (show) hint.style.opacity = String(.78*smootherstep((ink.age-1.55)/.25)*smootherstep((3-ink.age)/.35));
    },
    resize() { layout = null; },
    sample(time,sweep,opacity) { light.sample(time,sweep,opacity,lockup); },
    get diagnostics() { return { start, ended, side: ended ? null : side, late, light: light.diagnostics }; },
    dispose() { observer.disconnect(); },
  };
}
