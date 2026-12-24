import {MathUtils} from 'three';

const {clamp, smootherstep: s} = MathUtils;
const gate = (x, a, b, c, d) => s(x, a, b) * (1 - s(x, c, d));

// Critically damped spring channel driven by the single scene clock.
// Retains velocity cleanly on reversal; zero timers own any joint or the lens.
function channel(rate) {
  let speed = 0, value = 0;
  return (goal, dt, instant = false) => {
    if (instant) {
      speed = 0;
      return (value = goal);
    }
    const displacement = value - goal;
    const k = speed + rate * displacement;
    const decay = Math.exp(-rate * dt);
    speed = (speed - k * rate * dt) * decay;
    return (value = goal + (displacement + k * dt) * decay);
  };
}

export function companion(e) {
  // Tiered response rates (approx settling ~2.5/rate):
  // Eyes:   0.08–0.16s (rate 18–26)
  // Ears:   0.10–0.30s (rate 9–14, left/right staggered by gesture direction)
  // Head:   0.22–0.45s (rate 6.5–8.8)
  // Neck/Chest weight: 0.35–0.70s (rate 4.0–5.4)
  // Tail chain: root -> mid -> tip cascaded damping
  const camera = channel(5.0);
  const leadEye = channel(20);
  const lookNeckCh = channel(7.4);
  const lookHeadCh = channel(6.2);
  const lookChestCh = channel(4.4);
  const glanceBack = channel(24);
  const turnBack = channel(10);

  const lookX = channel(24);
  const lookY = channel(24);
  const petEyeCh = channel(19);     // ~0.13s: eyes softly squint first
  const petHeadCh = channel(7.2);   // ~0.35s: head gently leans toward hand
  const petBodyCh = channel(4.6);   // ~0.54s: chest & shoulders quietly shift weight
  const headXCh = channel(7.6);
  const headYCh = channel(7.6);
  const bodyXCh = channel(4.5);
  const bodyYCh = channel(4.5);

  const earDropLCh = channel(10.5); // ~0.24s: ear roots relax half a beat behind eyes
  const earDropRCh = channel(8.8);
  const earPerkLCh = channel(13.5);
  const earPerkRCh = channel(11.5);
  // Secondary ear-tip channels: distinctly lag behind ear roots for velvety floppy weight
  const earTipDropLCh = channel(6.4);
  const earTipDropRCh = channel(5.8);
  const earTipPerkLCh = channel(7.2);
  const earTipPerkRCh = channel(6.6);
  const earTipSwingCh = channel(14.5);

  const noticeCh = channel(12);
  const softSmileCh = channel(4.8);
  const nuzzleCh = channel(10);
  const greetCh = channel(7.5);
  const bowCh = channel(14);
  const offerPawCh = channel(16);
  const joyCh = channel(5.2);
  const snowAimCh = channel(10.5);
  const tossCh = channel(28);

  // Cascaded 3-stage tail channels: root leads, mid follows, tip settles last
  const tailRootCh = channel(6.4);
  const tailMidCh = channel(4.8);
  const tailTipCh = channel(3.6);

  const a = {
    state: 'Sniff',
    time: 0,
    paired: false,
    view: 0,
    star: 0,
    look: 0,
    lookNeck: 0,
    lookChest: 0,
    glanceBack: 0,
    turnBack: 0,
    light: 0,
    lead: 0,
    snow: -1,
    shake: 0,
    reach: 0,
    pet: 0,
    petEye: 0,
    petHead: 0,
    petBody: 0,
    x: 0,
    y: 0,
    headX: 0,
    headY: 0,
    bodyX: 0,
    bodyY: 0,
    eyeX: 0,
    eyeY: 0,
    earDropL: 0,
    earDropR: 0,
    earPerkL: 0,
    earPerkR: 0,
    earTipDropL: 0,
    earTipDropR: 0,
    earTipPerkL: 0,
    earTipPerkR: 0,
    earTipSwing: 0,
    notice: 0,
    softSmile: 0,
    nuzzle: 0,
    joy: 0,
    hello: 0,
    bow: 0,
    offerPaw: 0,
    highFive: 0,
    ear: 0,
    tailDrive: 0,
    tailLag1: 0,
    tailLag2: 0,
    petting: false,
    fire: false,
    boughImpulse: 0,
  };

  let shared = -1;
  let snow = -1;
  let keyUntil = -1;
  let lastSnow = -20;
  let lastHello = -20;
  let lastPair = -20;
  let lastTap = null;
  let contact = null;
  let auto = false;
  const turnToPath = channel(6);
  const glanceToPath = channel(11);
  const windowEye = channel(16);
  const windowHead = channel(6);
  const windowNeck = channel(4);
  let waiting = 0;
  let handAt = -20, handX = 0, handY = 0;
  let release = -20;
  const neutral = {x: 0, y: 0, pet: 0, seek: 0};
  let releasePose = neutral;
  let hello = -20;
  let fiveAt = -20;
  // Subtle light-tap notice state (replaces automatic full Greeting on tap)
  let noticeAt = -20;
  let noticeGoal = {x: 0, y: 0, side: 0, part: ''};

  const quiet = () => e.reducedMotion;

  function interrupt() {
    handAt = -20;
    releasePose = neutral;
    lastTap = null;
    shared = -1;
    a.paired = false;
    snow = -1;
    hello = -20;
    fiveAt = -20;
    keyUntil = -1;
    noticeAt = -20;
    auto = true;
  }

  function cancel(event) {
    handAt = -20;
    // A normal tap is followed by implicit capture loss. Other interruptions
    // end the tap sequence even if the first finger has already lifted.
    if (contact || (event?.type !== 'pointerup' && event?.type !== 'lostpointercapture')) {
      lastTap = null;
      releasePose = neutral;
      if (contact) release = a.time;
    }
    contact = null;
    keyUntil = -1;
    a.petting = false;
  }

  function startSnow() {
    if (contact || (!quiet() && a.time - lastSnow < 5.0) || e.params.get('snowcatch') === 'off') return;
    interrupt();
    snow = quiet() ? 2 : 0;
    lastSnow = a.time;
    e.requestRender();
  }

  // Deliberate greeting (G key or deliberate double-tap), with cooldown and gentle layered response
  function greetUser() {
    if (contact || (!quiet() && a.time - lastHello < 2.6)) return;
    interrupt();
    lastHello = hello = a.time;
    e.requestRender();
  }

  const canHighFive = () => !contact && !quiet() && fiveAt < 0 && hello >= 0 && a.offerPaw > .45;

  function highFive() {
    if (!canHighFive()) return;
    fiveAt = a.time;
    e.requestRender();
  }

  // Soft, restrained response to a single light tap on forehead/cheek/ear (no full Greeting show!)
  function noticeUser(xNorm, yNorm, part) {
    if (contact) return;
    // Do not disrupt active snowcatch or stargazing with a stray tap unless idle/notice
    if (snow >= 0 || shared >= 0) return;
    auto = true;
    releasePose = neutral;
    noticeAt = a.time;
    noticeGoal = {
      x: clamp(xNorm, -1, 1),
      y: clamp(yNorm, -1, 1),
      side: part === 'cheekL' || part === 'earL' ? -1 : part === 'cheekR' || part === 'earR' ? 1 : Math.sign(xNorm || 0),
      part,
    };
    e.requestRender();
  }

  const pairReady = () => (quiet() || a.time - lastPair >= 2.2) && (shared < 0 || shared >= 8.8);

  function together(direct = false) {
    if (contact || !pairReady()) return false;
    interrupt();
    lastPair = a.time;
    shared = direct || quiet() ? 6.07 : 0;
    a.paired = true;
    if (direct || quiet()) {
      a.star = shared;
      a.lead = leadEye(1, 0, true);
      a.lookNeck = lookNeckCh(1, 0, true);
      a.look = lookHeadCh(1, 0, true);
      a.lookChest = lookChestCh(1, 0, true);
      a.view = camera(1, 0, true);
      a.state = 'LookAtStars';
    }
    if (!direct) e.requestRender();
    return true;
  }

  function strokeKey() {
    if (contact) return;
    interrupt();
    keyUntil = a.time + 2.1;
    e.requestRender();
  }

  function press(ev, part) {
    if (contact) return false;
    contact = {
      id: ev.pointerId,
      part,
      startPart: part,
      x: ev.clientX,
      y: ev.clientY,
      travel: 0,
      start: a.time,
      last: ev.timeStamp,
      over: true,
      soft: 0,
      speedAvg: 0,
      committed: false,
      nuzzleSide: 0,
      nuzzleAt: 0,
      visitedEar: part === 'earL' || part === 'earR',
    };
    return true;
  }

  function move(ev, pup, onTrail = false) {
    if (!contact || contact.id !== ev.pointerId) return false;
    const c = contact;
    const dx = ev.clientX - c.x;
    const dy = ev.clientY - c.y;
    const dist = Math.hypot(dx, dy);
    const part = pup.part(ev.clientX, ev.clientY, ev.pointerType !== 'mouse');
    // Pointer samples can be delivered several times in a single render frame.
    const dtMove = Math.max(.001, (ev.timeStamp - c.last) / 1000);
    const speed = dist / dtMove / Math.max(1, pup.unit);

    if (part && c.over) {
      // Gentle slow strokes (forehead -> ear/cheek) build deeper trust & calm softness than frantic rubbing
      // Seed the filter with the first real motion. A fast first swipe can
      // cover the whole face in one sample, followed by a stationary press.
      const weight = c.travel > 0 ? 1 - Math.exp(-dtMove * 24) : 1;
      c.speedAvg = MathUtils.lerp(c.speedAvg, Math.min(8, speed), weight);
      const calmFactor = MathUtils.lerp(1.38, .22, s(c.speedAvg, 2.25, 5.25));
      const earBonus = (c.startPart === 'forehead' && (part === 'earL' || part === 'earR' || part === 'cheekL' || part === 'cheekR')) ? 1.25 : 1.0;
      c.soft = Math.min(1, c.soft + Math.min(0.14, dist / Math.max(1, pup.unit)) * calmFactor * earBonus);
    }
    if (part === 'earL' || part === 'earR') c.visitedEar = true;
    // Latch the near cheek once per stroke. The muzzle moves under the hand,
    // so using the current screen position for the side would flip the pose.
    const cheek = part === 'earL' || part === 'cheekL' || part === 'earR' || part === 'cheekR';
    const side = cheek ? (part.endsWith('L') ? -1 : 1) : 0;
    if (c.nuzzleSide && (side !== c.nuzzleSide || c.speedAvg > 4.5)) {
      c.nuzzleAt = Infinity;
    } else if (side && !c.nuzzleSide && c.soft > .2 && c.speedAvg < 2.25 && speed < 2.25 && c.over) {
      c.nuzzleSide = side;
      c.nuzzleAt = Math.max(c.start + .48, a.time);
    }
    c.x = ev.clientX;
    c.y = ev.clientY;
    c.part = part || c.part;
    c.over = !!part;
    c.travel += dist;
    c.last = ev.timeStamp;

    if (ev.type === 'pointerup') {
      const held = a.time - c.start;
      const wasCommitted = c.committed;
      const tapX = clamp((c.x - pup.eye.x) / (0.34 * Math.max(1, pup.unit)), -1, 1);
      const tapY = clamp((pup.eye.y - c.y) / (0.24 * Math.max(1, pup.unit)), -1, 1);
      contact = null;
      release = a.time;

      if (wasCommitted) {
        // Follow a gently withdrawn hand once. A quick flick or a release
        // outside the face only settles the existing pose.
        const seek = part && !quiet()
          ? s(held, .52, 1.1) * s(c.soft, .18, .52) * (1 - s(c.speedAvg, 2.25, 5.25))
          : 0;
        releasePose = {x: a.eyeX, y: a.eyeY, pet: a.pet * .72, seek};
      } else {
        releasePose = neutral;
        const previous = lastTap;
        lastTap = null;
        if (c.travel < 8 && held < .31 && part) {
          if (!onTrail && part === 'nose' && c.startPart === 'nose') {
            startSnow();
          } else {
            // Scene time can stop between taps in reduced motion.
            const twice = previous && ev.timeStamp - previous.at < 480 &&
              Math.hypot(c.x - previous.x, c.y - previous.y) < Math.max(16, .16 * pup.unit);
            if (twice) greetUser();
            else {
              lastTap = {at: ev.timeStamp, x: c.x, y: c.y};
              noticeUser(tapX, tapY, part);
            }
          }
        }
      }
    }
    e.requestRender();
    return true;
  }

  function followHand(x, y, pup) {
    if (contact || quiet() || a.state !== 'Idle') return;
    const dx = (x - pup.eye.x) / pup.unit;
    const dy = (pup.eye.y - y) / pup.unit;
    if (Math.hypot(dx,dy) > .58) {
      handAt = -20;
      return;
    }
    handAt = a.time;
    handX = clamp(dx * 2.35, -1, 1);
    handY = clamp(dy * 2.7, -1, 1);
  }

  function step(dt, age, pup, inland, pathFocus = 0, stopped = false) {
    const fixed = quiet();
    a.time += dt;
    const t = a.time;

    // Commit continuous petting once finger glides (>=6px) or rests gently (>0.17s) on the puppy
    if (contact?.over && !contact.committed && (contact.travel >= 6 || t - contact.start > 0.17)) {
      interrupt();
      contact.committed = true;
    }

    // Keep automatic snowcatch disabled during interaction; allow gentle ambient snowcatch only if untouched & enabled
    if (inland && !auto && age > 9.5 && !fixed && !contact && e.params.get('autoSnow') !== 'off') {
      auto = true;
      startSnow();
    }

    if (snow >= 0 && !fixed) {
      snow += dt;
      if (snow > 4.6) snow = -1;
    }
    const prev = shared;
    if (shared >= 0) shared = fixed ? 6.07 : Math.min(11, shared + dt);
    if (fixed && snow >= 0 && t - lastSnow > 0.62) snow = -1;

    a.fire = prev >= 0 && prev < 2.32 && shared >= 2.32;
    a.snow = snow;
    a.star = shared;
    // Let the eyes drop from the star while the head stays turned toward the path.
    a.pathTurn = turnToPath(Math.max(pathFocus, s(shared, 5.1, 6.45)), dt, fixed);
    a.pathGlance = glanceToPath(Math.max(pathFocus, s(shared, 4.78, 5.22)), dt, fixed);
    a.trail = 0;

    // Layered stargazing sequence: eyes lock -> neck extends -> head tilts -> chest shifts -> lens lifts
    a.lead = leadEye(Math.max(.5 * pathFocus, s(shared, 0.34, 0.96)), dt, fixed);
    a.lookNeck = lookNeckCh(Math.max(pathFocus, s(shared, 0.62, 1.85)), dt, fixed);
    a.look = lookHeadCh(Math.max(pathFocus, s(shared, 0.80, 2.32)), dt, fixed);
    a.lookChest = lookChestCh(s(shared, 1.05, 2.75), dt, fixed);
    a.view = camera(s(shared, 0.98, 3.35), dt, fixed);
    a.light = fixed ? 0 : gate(shared, 1.38, 4.3, 5.21, 8.54);
    // A single glance back between the star lighting up and the trail cue.
    const reunion = fixed ? 0 : gate(shared, 3.12, 3.47, 4.01, 4.44);
    a.glanceBack = glanceBack(reunion, dt, fixed);
    a.turnBack = turnBack(a.glanceBack, dt, fixed);

    // Continuous petting vs release linger vs keyboard stroke vs subtle light-tap notice
    const c = contact;
    const held = c ? t - c.start : 0;
    const key = t < keyUntil;
    const pressing = !!c?.over && (c.travel >= 6 || held > 0.17);
    const released = !c && !key && !fixed;
    const lingerAmt = released ? (1 - s(t - release, .04, .42)) * releasePose.pet : 0;
    const seek = released ? releasePose.seek * gate(t - release, .06, .31, .46, .88) : 0;
    const tracking = lingerAmt > .01 ? 1 : seek;

    // Gradual warmth curve during petting: smooth onset, grows with gentle glide & duration
    const strokeIntensity = pressing
      ? clamp(0.28 + 0.34 * s(held, 0.14, 1.25) + 0.38 * c.soft, 0, 1)
      : key
        ? (fixed ? 0.65 : 0.88)
        : lingerAmt;

    // Light tap notice envelope (eyes first ~0.12s, gentle fade by 1.35s)
    const noticeAge = t - noticeAt;
    const noticeEnv = noticeAt >= 0 && noticeAge < 1.45
      ? (fixed ? (noticeAge < 0.7 ? 0.75 : 0) : gate(noticeAge, 0, 0.14, 0.65, 1.38))
      : 0;

    const hover = !fixed && !c && !key && snow < 0 && shared < 0 && t - hello > 2.08
      ? 1 - s(t - handAt, .66, 1.56) : 0;
    // The cabin is to the left. Return to the player before the next glance.
    const resting = stopped && released && !tracking && !hover && !noticeEnv && t - hello > 2.08;
    waiting = resting ? waiting + dt : 0;
    const glance = gate(waiting % 13.6, 3.1, 3.52, 4.68, 5.19);
    a.windowEye = windowEye(glance, dt, fixed);
    a.windowHead = windowHead(a.windowEye, dt, fixed);
    a.windowNeck = windowNeck(a.windowHead, dt, fixed);

    // Immediate pointer gaze target even before petting commits (eyes always notice finger first!)
    const rawX = c
      ? clamp((c.x - pup.eye.x) / (0.34 * Math.max(1, pup.unit)), -1, 1)
      : key
        ? (fixed ? 0.25 : .77 * gate(keyUntil - t, .08, .55, 1.14, 1.93))
        : tracking
          ? releasePose.x * tracking
          : noticeEnv > 0.01
            ? noticeGoal.x
            : handX * hover;
    const rawY = c
      ? clamp((pup.eye.y - c.y) / (0.24 * Math.max(1, pup.unit)), -1, 1)
      : key
        ? (fixed ? 0.35 : 0.58)
        : tracking
          ? MathUtils.lerp(releasePose.y * tracking, .78, seek)
          : noticeEnv > 0.01
            ? noticeGoal.y
            : handY * hover;

    // Eyes lead (0.08–0.16s)
    a.eyeX = lookX(rawX, dt, fixed);
    a.eyeY = lookY(rawY, dt, fixed);
    // A slow stroke reaching the ear gets one longer blink, then the puppy
    // reopens its eyes even if the hand is still resting there.
    const comfort = pressing && c.visitedEar && !fixed
      ? gate(held, .75, 1.21, 1.48, 2.06) * s(c.soft, .25, .62)
      : 0;
    const fiveAge = t - fiveAt;
    a.highFive = fixed ? 0 : gate(fiveAge, 0, .15, .23, .69);
    a.petEye = petEyeCh(Math.max(strokeIntensity, 1.2 * comfort, .87 * a.highFive), dt, fixed);
    a.notice = noticeCh(noticeEnv, dt, fixed);

    const greeting = t - hello < (fixed ? .7 : 2.08);
    const helloEnv = fixed ? (greeting ? .45 : 0) : gate(t - hello, 0, .34, 1.08, 2.08);
    a.hello = greetCh(helloEnv, dt, fixed);
    const playBow = stopped && !fixed ? gate(t - hello, .14, .59, .91, 1.48) : 0;
    a.bow = bowCh(playBow, dt, fixed);
    // Shift attention before lifting a paw. On the trail all four stay planted.
    const offer = inland && !fixed ? gate(t - hello, .19, .63, 1.04, 1.56) : 0;
    a.offerPaw = offerPawCh(offer * (1 - .5 * a.highFive), dt, fixed || !inland);

    // Ears follow half a beat behind eyes (0.10–0.30s), staggered by touch side
    const touchBiasL = rawX < -0.1 ? 1.15 : rawX > 0.1 ? 0.78 : 1.0;
    const touchBiasR = rawX > 0.1 ? 1.15 : rawX < -0.1 ? 0.78 : 1.0;
    const earRelaxTarget = strokeIntensity * (c?.visitedEar ? 1.12 : 0.96);
    a.earDropL = earDropLCh(clamp(earRelaxTarget * touchBiasL, 0, 1.15), dt, fixed);
    a.earDropR = earDropRCh(clamp(earRelaxTarget * touchBiasR, 0, 1.15), dt, fixed);

    const listen = .45 * a.hello + .28 * seek + .42 * gate(snow, .29, .8, 1.53, 2.2) + .34 * gate(shared, .54, 1.29, 2.27, 3.6);
    const perkTargetL = listen + noticeEnv * (noticeGoal.side <= 0 ? .85 : .35);
    const perkTargetR = .8 * listen + .61 * a.turnBack + noticeEnv * (noticeGoal.side >= 0 ? .85 : .35);
    a.earPerkL = earPerkLCh(clamp(perkTargetL, 0, 1), dt, fixed);
    a.earPerkR = earPerkRCh(clamp(perkTargetR, 0, 1), dt, fixed);

    // Ear tips follow ear roots with a distinct secondary phase lag
    a.earTipDropL = earTipDropLCh(a.earDropL, dt, fixed);
    a.earTipDropR = earTipDropRCh(a.earDropR, dt, fixed);
    a.earTipPerkL = earTipPerkLCh(a.earPerkL, dt, fixed);
    a.earTipPerkR = earTipPerkRCh(a.earPerkR, dt, fixed);

    // Head follows (0.22–0.45s): small response for light tap, warm leaning for petting
    const headFollowGain = pressing || key
      ? strokeIntensity
      : Math.max(lingerAmt, seek * .68, noticeEnv * .32, hover * .31);
    // Absorb contact with a quick dip, then lift the muzzle as the paw lowers.
    const nod = fixed ? 0 : gate(fiveAge, 0, .09, .17, .37) - .43 * gate(fiveAge, .2, .42, .48, .74);
    a.petHead = petHeadCh(strokeIntensity, dt, fixed);
    a.headX = headXCh(rawX * headFollowGain, dt, fixed);
    a.headY = headYCh(rawY * headFollowGain - nod, dt, fixed);
    a.x = a.headX;
    a.y = a.headY;

    // Neck & chest weight follows slowest (0.35–0.70s): quietly leans slightly closer when petted
    const bodyTarget = fixed ? 0 : (pressing || key ? strokeIntensity * 0.92 : lingerAmt * 0.85);
    a.petBody = petBodyCh(bodyTarget, dt, fixed);
    a.bodyX = bodyXCh(fixed ? 0 : rawX * bodyTarget * 0.75, dt, fixed);
    a.bodyY = bodyYCh(fixed ? 0 : rawY * bodyTarget * 0.55, dt, fixed);

    // Overall pet level reflects natural layered progression
    a.pet = a.petHead;
    a.petting = !!pressing || key;

    // Subtle relaxed mouth corner & affectionate head nuzzle only after sustained gentle petting
    const smileGoal = fixed
      ? 0
      : clamp((a.petBody - 0.36) * .86 + a.hello * 0.24, 0, 0.48);
    a.softSmile = softSmileCh(smileGoal, dt, fixed);
    let rub = 0;
    if (!fixed && pressing && c.nuzzleSide) {
      const gentle = s(c.soft, .18, .57) * (1 - s(c.speedAvg, 2.25, 4.5));
      rub = c.nuzzleSide * gentle * gate(t - c.nuzzleAt, 0, .32, .56, 1.04);
    } else if (!fixed && key) {
      rub = .88 * gate(keyUntil - t, .38, .83, 1.18, 1.54);
    }
    a.nuzzle = nuzzleCh(rub, dt, fixed);

    // Joy & gradual speed/duration-aware tail chain (root -> mid -> tip)
    const petTailGoal = pressing
      ? clamp(0.18 + 0.45 * s(held, 0.45, 2.4) + 0.25 * (c?.soft ?? 0), 0, 0.85)
      : key
        ? 0.68
        : lingerAmt * 0.55;
    const noticeTailGoal = noticeEnv * 0.16; // light tap keeps tail low-amplitude!
    const snowJoyGoal = gate(snow, 2.85, 3.45, 3.75, 4.45) * 0.55;
    const rawJoy = Math.max(petTailGoal, noticeTailGoal, a.hello * 0.78, snowJoyGoal, a.highFive, .32 * a.glanceBack, .78 * Math.abs(a.nuzzle));
    a.joy = joyCh(rawJoy, dt, fixed);

    a.tailDrive = tailRootCh(fixed ? 0 : rawJoy, dt, fixed);
    a.tailLag1 = tailMidCh(a.tailDrive, dt, fixed);
    a.tailLag2 = tailTipCh(a.tailLag1, dt, fixed);

    // Snowcatch 3-step & shake
    a.reach = snowAimCh(gate(snow, 0.38, 1.48, 2.28, 3.00), dt, fixed);
    const shakeEnv = gate(snow, 2.42, 2.58, 3.04, 3.36);
    a.shake = tossCh(fixed ? 0 : shakeEnv * Math.sin((snow - 2.45) * 22.8), dt, fixed);
    a.ear = fixed ? 0 : gate(snow, 2.52, 2.68, 3.16, 3.55) * Math.sin((snow - 2.55) * 22.8);
    a.earTipSwing = earTipSwingCh(a.ear, dt, fixed);

    // Motion impulse passed to ForestAir bough shedding (only when shake or lively move nears low bough)
    a.boughImpulse = fixed ? 0 : clamp(Math.abs(a.shake) * 1.15 + Math.max(0, a.tailDrive - 0.65) * 0.45, 0, 1);

    a.state = pressing || key || a.pet > 0.12
      ? 'Petting'
      : snow >= 0
        ? (snow >= 2.46 && snow < 3.45 ? 'Shake' : 'CatchSnow')
        : shared >= 0
          ? 'LookAtStars'
          : greeting
            ? 'Greeting'
            : noticeEnv > 0.05
              ? 'Notice'
              : age < 1.92
                ? 'Sniff'
                : 'Idle';
  }

  return {
    a,
    step,
    together,
    startSnow,
    greetUser,
    get canHighFive() { return canHighFive(); },
    highFive,
    noticeUser,
    followHand,
    press,
    move,
    cancel,
    strokeKey,
    get pointer() { return contact?.id; },
    get busy() { return !!contact; },
    get pairReady() { return pairReady(); },
    get ticking() {
      return quiet() && (
        snow >= 0 ||
        keyUntil > a.time ||
        contact !== null ||
        a.time - hello < 0.85 ||
        a.time - noticeAt < 0.85 ||
        a.time - release < 0.12
      );
    },
    exit() {
      cancel();
      interrupt();
    },
    snapshot: () => ({...a, pointer: !!contact}),
  };
}
