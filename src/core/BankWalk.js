import {MathUtils, Vector3} from 'three';
import {companion} from './Companion.js';
import {createTrail} from './Trail.js';
import {createSnowTracks} from '../scene/SnowTracks.js';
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
  let trail = null, tracks = null, generation = 0;
  let passedBough = false;
  const follow = document.createElement('button');
  follow.id = 'follow-puppy';
  follow.type = 'button';
  follow.setAttribute('aria-keyshortcuts', 'ArrowRight');
  follow.hidden = true;
  layer.append(follow);

  const stopped = () => trail?.state === 'Wait' || trail?.state === 'Arrival';
  const palm = new Vector3();

  function offeredPaw() {
    if (!act?.canHighFive || trail || !puppy) return null;
    const {frame, pawJoints} = puppy;
    palm.set(0, .015, .087).applyMatrix4(pawJoints[0]);
    return palm.set((frame.x + frame.z * palm.x) * e.width, (1 - frame.y - frame.w * palm.y) * e.height, 0);
  }

  function hitPaw(ev) {
    const pt = offeredPaw();
    if (!pt) return false;
    const radius = Math.max(ev.pointerType === 'mouse' ? 12 : 22, puppy.unit * .124);
    return Math.hypot(ev.clientX - pt.x, ev.clientY - pt.y) <= radius;
  }

  function canFollow() {
    if (mode !== 'Forest') return false;
    return trail ? trail.state === 'Wait' : act?.a.paired && act.a.star >= 5.6;
  }

  function syncTrail() {
    const hidden = !canFollow();
    if (follow.hidden !== hidden) {
      follow.hidden = hidden;
      if (!hidden) e.announcer.textContent = trail ? '小金毛停下等你，按右方向键继续走' : '小金毛望向林间，按右方向键跟上它';
    }
    if (follow.disabled !== e.paused) follow.disabled = e.paused;
    const title = trail ? '继续走' : '跟上它';
    if (follow.textContent !== title) follow.textContent = title;
  }

  function followPuppy() {
    if (e.paused || e.sleeping || !canFollow() || (!trail && act.busy)) return;
    if (trail) {
      cancel();
      act.exit();
      trail.resume();
    } else {
      act.exit();
      trail = createTrail(++generation);
      passedBough = false;
      tracks = createSnowTracks(e);
    }
    syncTrail();
    refresh();
    focus();
    e.requestRender();
  }
  follow.onclick = followPuppy;

  function releaseTrail() {
    if (act) act.a.trail = 0;
    tracks?.dispose();
    tracks = trail = null;
    follow.hidden = true;
  }
  const focus = () => layer.focus({preventScroll: true});

  const ready = () => {
    if (show && !puppy && !prep && e.companion && e.params.get('coatWorker') !== 'off') {
      prep = prepareCoat();
    }
  };

  function clear() {
    releaseTrail();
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

  function cancel(event) {
    const id = act?.pointer;
    act?.cancel(event);
    if (id != null && layer.hasPointerCapture(id)) layer.releasePointerCapture(id);
    bank.over(false);
    layer.classList.remove('is-track');
    if (hold) {
      drop();
      if (mode === 'Dragging') move(0, true);
    }
  }

  function down(ev) {
    if (trail && !stopped()) return true;
    if (mode === 'Forest') {
      if (act?.busy) return true;
      if (hitPaw(ev)) {
        act.highFive();
        focus();
        return true;
      }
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
      return !!trail || bank.snow(ev.clientX, ev.clientY);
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
    if (act?.move(ev, puppy, !!trail)) return true;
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
    const rising = trail?.state === 'Rise' && !e.reducedMotion;
    const pathFocus = rising ? 1 - MathUtils.smootherstep(trail.blend, .26, .78) : 0;
    act?.step(dt, age, puppy, mode === 'Forest' && !trail, pathFocus, stopped());
    if (trail) {
      const previous = trail.state;
      trail.step(dt, e.reducedMotion);
      act.a.trail = trail.blend * MathUtils.smootherstep(trail.phase, 4, 10);
      if (trail.state === 'Done') {
        releaseTrail();
        refresh();
      } else if (previous !== trail.state && (trail.state === 'Wait' || trail.state === 'Arrival')) {
        refresh();
        if (trail.state === 'Arrival') e.announcer.textContent = '小金毛在暖窗前停下，按 Escape 回到雪岸';
      }
    }
    syncTrail();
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
    trail?.compose(e.width,e.height);
    puppy?.update(pan, quiet ? 4.3 : age, quiet, act?.a, star, meteor, trail);
    bank.update(pan, k, view, auroraGlow, puppy?.pawPress || 0, trail, act?.a.offerPaw);
    tracks?.update(trail, puppy);
    // Multi-point face/ear/nose bounds drive subtle 6–8% foreground bough dodge & real bough anchor projection
    const sight = puppy?.sightPoints?.();
    trees?.update(pan, view, sight, trail);
    const crownPt = puppy?.crown ? [puppy.crown.x, puppy.crown.y] : null;
    const pass = trail?.state === 'Run' && trail.phase > 3 && !passedBough;
    if (pass) passedBough = true;
    const impulse = trail ? Number(pass) : act?.a?.boughImpulse || 0;
    air?.update(pan, puppy?.eye, star, age, trees.boughAnchor(), impulse, puppy?.dustBurst || 0, crownPt, trail, sight);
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
    get onTrail() { return !!trail; },
    get trailState() { return trail?.state; },
    syncTrail,
    get canPlay() { return mode === 'Forest' && !!act && !trail; },
    get canPet() { return this.canPlay || stopped(); },
    get canPair() { return this.canPlay && !act.a.paired && act.pairReady; },
    get canGreet() { return mode === 'Forest' && show && !still && !trail; },
    pair(direct) {
      if (!this.canPlay) return false;
      if (direct) age = 4.3;
      return act.together(direct);
    },
    action(k) {
      if (k === 'h') act.strokeKey();
      if (k === 'n') act.startSnow();
      if (k === 'g') {
        if (act.canHighFive) act.highFive();
        else act.greetUser();
      }
    },
    listen() {
      // Water ripple elicits a subtle look toward the water (never a full Greeting show)
      if (!this.canGreet || e.reducedMotion || e.paused || act?.busy) return;
      if (!act) puppy?.attend();
      else if (act.a.state === 'Idle') act.noticeUser(-0.65, -0.18, 'cheekL');
    },
    right(direct = false) {
      if (!direct && canFollow()) { followPuppy(); return true; }
      if (mode === 'Lake' && !hold && !e.paused) {
        bank.over(false);
        layer.classList.remove('is-track');
        if (direct) arrive(1);
        else move(1);
      }
      return true;
    },
    leave() {
      if (trail) {
        cancel();
        act.exit();
        trail.leave();
        if (e.reducedMotion || e.paused) releaseTrail();
        syncTrail();
        refresh();
        focus();
        if (e.paused) e.paintPausedReturn();
        else e.requestRender();
        return true;
      }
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
      const interactive = (this.canGreet || stopped()) && !e.paused;
      const greet = interactive && (puppy?.hit(ev.clientX, ev.clientY) || hitPaw(ev));
      if (interactive && puppy && !ev.buttons) act?.followHand(ev.clientX,ev.clientY,puppy);
      bank.over(hot);
      layer.classList.toggle('is-track', !!(hot || greet));
    },
    snow: bank.snow,
    snapshot() {
      return {
        mode, pan, age, buildMs, workerMs, forestMs,
        trail: trail?.snapshot(),
        action: act?.snapshot(),
        marks: bank.marks(),
        puppy: puppy?.snapshot(),
        pawTarget: offeredPaw()?.toArray().slice(0,2),
        bough: trees?.snapshot?.(),
        shed: air?.snapshot(),
        hold: !!hold,
      };
    },
    dispose() {
      follow.remove();
      const id = act?.pointer;
      if (id != null && layer.hasPointerCapture(id)) layer.releasePointerCapture(id);
      drop();
      clear();
      bank.dispose();
      layer.classList.remove('is-track');
    },
  };
}
