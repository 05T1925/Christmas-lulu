import {MathUtils} from 'three';
import {companion} from './Companion.js';
import {createBank} from '../scene/SnowBank.js';
import {createCopse} from '../scene/Copse.js';
import {createPuppy, prepareCoat} from '../scene/GoldenPuppy.js';
import {createForestAir} from '../scene/ForestAir.js';

export function createWalk(e, layer, refresh) {
  const bank = createBank(e);
  const show = e.params.get('puppy') !== 'off';
  const still = e.params.get('puppy') === 'still';
  let mode = 'Lake', pan = 0, start = 0, goal = 0, elapsed = 0, duration = 0, age = 0;
  let hold = null, trees = null, puppy = null, buildMs = 0;
  let air = null, act = null, prep = null, workerMs = null, forestMs = 0;
  let lastW = 0, lastH = 0;
  const focus = () => layer.focus({preventScroll: true});

  const ready = () => {
    if (show && !puppy && !prep && e.companion && e.params.get('coatWorker') !== 'off') {
      prep = prepareCoat();
    }
  };

  function clear() {
    prep?.dispose(); prep = null;
    puppy?.dispose();
    trees?.dispose();
    air?.dispose();
    air = puppy = trees = act = null;
    age = 0;
  }

  function arrive(end) {
    pan = end;
    mode = end ? 'Forest' : 'Lake';
    if (!end) clear();
    else {
      if (e.reducedMotion || still) age = 4.3;
      if (show && !still && e.companion) act = companion(e);
    }
    refresh();
    focus();
  }

  function move(end, fast = false) {
    start = pan;
    goal = end;
    elapsed = 0;
    mode = end ? 'ToForest' : 'FromForest';
    duration = (fast ? 1.28 : end ? 2.52 : 1.98) * Math.max(0.19, Math.abs(start - end));
    if (e.reducedMotion || e.paused || pan === end) arrive(end);
    else { refresh(); focus(); }
    if (e.paused) e.paintPausedReturn();
    else e.requestRender();
  }

  function drop() {
    const a = hold;
    hold = null;
    if (a && layer.hasPointerCapture(a.id)) layer.releasePointerCapture(a.id);
  }

  function cancel() {
    const id = act?.pointer;
    act?.cancel();
    if (id != null && layer.hasPointerCapture(id)) layer.releasePointerCapture(id);
    bank.over(false);
    layer.classList.remove('is-track');
    if (hold) {
      drop();
      if (mode === 'Dragging') move(0, true);
    }
  }

  function down(ev) {
    if (mode === 'Forest') {
      if (act?.busy) return true;
      const part = puppy?.part(ev.clientX, ev.clientY, ev.pointerType !== 'mouse');
      if (part) {
        if (act?.press(ev, part)) {
          layer.setPointerCapture(ev.pointerId);
          focus();
          e.requestRender();
        } else if (!act && !still && !e.reducedMotion) {
          puppy.attend();
        }
        return true;
      }
      return bank.snow(ev.clientX, ev.clientY);
    }
    if (mode !== 'Lake') return true;
    const touch = ev.pointerType !== 'mouse';
    if (bank.hit(ev.clientX, ev.clientY, touch)) {
      hold = {
        id: ev.pointerId,
        x: ev.clientX,
        y: ev.clientY,
        t: ev.timeStamp,
        last: ev.clientX,
        at: ev.timeStamp,
        speed: 0,
        touch,
        moved: false,
      };
      layer.setPointerCapture(ev.pointerId);
      focus();
      return true;
    }
    return bank.snow(ev.clientX, ev.clientY);
  }

  function drag(ev) {
    if (act?.move(ev, puppy)) return true;
    if (ev.pointerId !== hold?.id) return false;
    const a = hold;
    const dx = a.x - ev.clientX, dy = ev.clientY - a.y;
    if (Math.hypot(dx, dy) > 7) a.moved = true;
    if (mode !== 'Dragging' && dx > 7 && dx > Math.abs(dy) * 1.18) {
      mode = 'Dragging';
      refresh();
    }
    if (mode === 'Dragging') {
      pan = MathUtils.clamp(dx / (e.width * 0.62), 0, 1);
      const dt = ev.timeStamp - a.at;
      if (dt > 0 && ev.type !== 'pointerup') {
        a.speed = (a.last - ev.clientX) / dt;
        a.last = ev.clientX;
        a.at = ev.timeStamp;
      }
      e.requestRender();
    }
    if (ev.type === 'pointerup') {
      const tap = !a.moved && ev.timeStamp - a.t < 650 && bank.hit(ev.clientX, ev.clientY, a.touch);
      const commit = pan > 0.40 || (pan > 0.08 && a.speed > 0.37 && ev.timeStamp - a.at < 105);
      drop();
      if (tap) move(1);
      else if (mode === 'Dragging') move(commit ? 1 : 0, true);
    }
    return true;
  }

  function step(dt) {
    act?.step(dt, age, puppy, mode === 'Forest');
    if (mode === 'Forest') {
      if (e.reducedMotion || still) age = 4.3;
      else age += dt;
      return;
    }
    if (mode !== 'ToForest' && mode !== 'FromForest') return;
    elapsed += dt;
    const t = e.reducedMotion ? 1 : Math.min(1, elapsed / duration);
    pan = MathUtils.lerp(start, goal, MathUtils.smootherstep(t, 0, 1));
    if (t === 1) arrive(goal);
  }

  function paint(k, star, meteor = null) {
    // Release active pointer ownership cleanly on viewport rotation/resize
    if (lastW && (lastW !== e.width || lastH !== e.height)) {
      if (act?.busy || hold) cancel();
    }
    lastW = e.width;
    lastH = e.height;

    const view = act?.a.view || 0;
    const auroraGlow = act?.a.light || 0;
    if (k > 0.24 && pan === 0 && !buildMs) ready();
    if (pan > 0 && pan < 0.16) ready();
    if (!trees && pan > 0) {
      const begin = performance.now();
      trees = createCopse(e);
      forestMs = performance.now() - begin;
    }
    if (!air && pan > 0.08 && !e.reducedMotion && (e.params.get('depthsnow') !== 'off' || e.params.get('boughs') !== 'off')) {
      air = createForestAir(e);
    }
    if (!puppy && pan > 0.16 && show && mode !== 'FromForest') {
      const begin = performance.now();
      workerMs = prep?.ms ?? null;
      puppy = createPuppy(e, prep?.take());
      prep = null;
      buildMs = performance.now() - begin;
    }
    const quiet = e.reducedMotion || still;
    puppy?.update(pan, quiet ? 4.3 : age, quiet, act?.a, star, meteor);
    bank.update(pan, k, view, auroraGlow, puppy?.pawPress || 0);
    // Multi-point face/ear/nose bounds drive subtle 6–8% foreground bough dodge & real bough anchor projection
    const sight = puppy?.sightPoints?.();
    trees?.update(pan, view, sight);
    const crownPt = puppy?.crown ? [puppy.crown.x, puppy.crown.y] : null;
    air?.update(pan, puppy?.eye, star, view, age, trees?.boughAnchor?.(), act?.a?.boughImpulse || 0, puppy?.dustBurst || 0, crownPt);
  }

  return {
    get mode() { return mode; },
    get pan() { return pan; },
    step,
    paint,
    down,
    drag,
    cancel,
    get cue() { return act?.a; },
    get ticking() { return act?.ticking; },
    get canPlay() { return mode === 'Forest' && !!act; },
    get canGreet() { return mode === 'Forest' && show && !still; },
    pair(direct) {
      if (!this.canPlay) return false;
      if (direct) age = 4.3;
      return act.together(direct);
    },
    action(k) {
      if (k === 'h') act.strokeKey();
      if (k === 'n') act.startSnow();
      if (k === 'g') act.greetUser();
    },
    listen() {
      // Water ripple elicits a subtle look toward the water (never a full Greeting show)
      if (!this.canGreet || e.reducedMotion || e.paused || act?.busy) return;
      if (!act) puppy?.attend();
      else if (act.a.state === 'Idle') act.noticeUser(-0.65, -0.18, 'cheekL');
    },
    right(direct = false) {
      if (mode === 'Lake' && !hold && !e.paused) {
        bank.over(false);
        layer.classList.remove('is-track');
        if (direct) arrive(1);
        else move(1);
      }
      return true;
    },
    leave() {
      if (mode === 'Lake' && !hold) return false;
      cancel();
      act?.exit();
      drop();
      layer.classList.remove('is-track');
      if (mode !== 'FromForest' || e.paused) move(0);
      return true;
    },
    hover(ev) {
      if (ev.pointerType !== 'mouse') return;
      const hot = mode === 'Lake' && !e.paused && bank.hit(ev.clientX, ev.clientY, false);
      const greet = this.canGreet && !e.paused && puppy?.hit(ev.clientX, ev.clientY);
      bank.over(hot);
      layer.classList.toggle('is-track', !!(hot || greet));
    },
    snow: bank.snow,
    snapshot() {
      return {
        mode, pan, age, buildMs, workerMs, forestMs,
        action: act?.snapshot(),
        marks: bank.marks(),
        puppy: puppy?.snapshot(),
        bough: trees?.snapshot?.(),
        hold: !!hold,
      };
    },
    dispose() {
      const id = act?.pointer;
      if (id != null && layer.hasPointerCapture(id)) layer.releasePointerCapture(id);
      drop();
      clear();
      bank.dispose();
      layer.classList.remove('is-track');
    },
  };
}
