import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createCrystalPan } from './CrystalPan.js';
import { clamp01, smoothstep } from '../utils/random.js';

export function createInteraction({
  canvas, camera, onToggle, onPause, onInput, onViewInput, onCrystalTap, getSnowTarget, canTap,
  canReadInk, engravingAt, readInk, selectedArm, armOffset, onAlign, allowPanActions, cabin,
  disabled = false, reducedMotion = false, opening = false,
}) {
  // Bring the first snowfield tableau a little closer while it is still an
  // automatic opening. The user-controlled tree preset remains unchanged.
  const openingZoom = .092;
  let zoom = opening ? openingZoom : CONFIG.camera.presets.tree;
  let zoomTarget = zoom;
  let yaw = CONFIG.camera.defaultYaw;
  let pitch = CONFIG.camera.defaultPitch;
  let yawTarget = yaw;
  let pitchTarget = pitch;
  let baseDistance = CONFIG.camera.distance;
  let focusPosition = new THREE.Vector3();
  const anchor = new THREE.Vector3(0, CONFIG.camera.targetY, 0);
  const anchorTarget = anchor.clone();
  const panOffset = new THREE.Vector3();
  const panTarget = new THREE.Vector3();
  const target = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const planeNormal = new THREE.Vector3();
  const planeHit = new THREE.Vector3();
  const pointers = new Map();
  let startX = 0, startY = 0, startTime = 0, moved = false;
  let lastX = 0, lastY = 0;
  let pinchDistance = 0;
  let pinchZoom = 0;
  let gestureState = 'idle';
  let gestureRevision = 0;
  let lastGestureTransition = { from: 'idle', to: 'idle', pointerId: null };
  let isReduced = reducedMotion;
  let landscapeStrength = 0;
  let vistaStrength = 0;
  let previousView = null;
  let focusSession = false;
  let boundaryAnnouncement = null;
  let boundaryAnnouncementAt = -Infinity;
  const zoomInButton = document.getElementById('zoom-in');
  const zoomOutButton = document.getElementById('zoom-out');
  const focusButton = document.getElementById('focus-snowflake');
  const announcer = document.getElementById('announcer');
  const interactionStatus = document.getElementById('interaction-status');
  let interactionStatusTimer = null;

  const notify = () => onInput?.(performance.now());
  const pan = createCrystalPan(camera,panOffset,panTarget);
  const residual = new THREE.Vector3(), mark = new THREE.Vector2();
  const home = document.getElementById('crystal-home');
  const align = document.getElementById('tip-center');
  let preferTip = false;

  let recall = null;
  function currentView() {
    return { zoom, yaw, pitch, anchor:anchor.toArray(), pan:panOffset.toArray() };
  }
  function cutRecall() {
    if (!recall) return;
    recall = null;
    zoomTarget=zoom; yawTarget=yaw; pitchTarget=pitch;
    anchorTarget.copy(anchor);panTarget.copy(panOffset);
    syncZoomControls();
  }
  function advanceRecall(delta) {
    const shot = recall;
    if (!shot) return;
    shot.elapsed += delta;
    const t = isReduced ? 1 : THREE.MathUtils.smootherstep(shot.elapsed,0,.61);
    const {from,to}=shot;
    const mix=(a,b)=>a+(b-a)*t;
    zoomTarget=zoom=mix(from.zoom,to.zoom);
    yawTarget=yaw=from.yaw+shot.turn*t;
    pitchTarget=pitch=mix(from.pitch,to.pitch);
    anchor.fromArray(from.anchor).lerp(anchorTarget.fromArray(to.anchor),t);
    anchorTarget.copy(anchor);
    panOffset.fromArray(from.pan).lerp(panTarget.fromArray(to.pan),t);
    panTarget.copy(panOffset);
    if(t===1){
      zoom=zoomTarget=to.zoom; yaw=yawTarget=to.yaw; pitch=pitchTarget=to.pitch;
      anchor.fromArray(to.anchor); anchorTarget.copy(anchor); panOffset.fromArray(to.pan);panTarget.copy(panOffset);
      recall=null;
    }
    syncZoomControls();
  }
  function takeView(kind) {
    opening = false;
    cutRecall();
    pan.interrupt(); preferTip = false;
    onViewInput?.(kind);
  }
  function select(arm) {
    pan.interrupt();
    preferTip = arm >= 0;
    readInk(arm);
  }
  function bound(vector, z, angle, tilt, origin) {
    if (!vector.lengthSq() || z < CONFIG.camera.panStart) return;
    const distance = distanceAt(z);
    residual.subVectors(focusPosition,origin).multiplyScalar(1-focusWeight(z));
    residual.y += compositionOffset(distance,z);
    pan.constrain(vector,z,distance,angle,tilt,residual);
  }
  function limitTarget() { bound(panTarget,zoomTarget,yawTarget,pitchTarget,anchorTarget); }
  function macro() {
    return !disabled && allowPanActions() && Math.min(zoom,zoomTarget) >= CONFIG.camera.focusFull;
  }
  function shift(toTip) {
    if (!macro() || !canTap() || pointers.size) return;
    if (toTip) {
      if (align.hidden || !reading() || !armOffset(selectedArm(),mark)) return;
      right.setFromMatrixColumn(camera.matrixWorld,0);
      up.setFromMatrixColumn(camera.matrixWorld,1);
      panTarget.copy(right).multiplyScalar(mark.x).addScaledVector(up,mark.y);
      limitTarget();
      onAlign();
    } else {
      if (!panTarget.lengthSq() && !panOffset.lengthSq()) return;
      panTarget.set(0,0,0);
    }
    preferTip = !toTip;
    pan.begin(toTip ? 'align' : 'home',isReduced);
    if (document.activeElement === align || document.activeElement === home) canvas.focus({preventScroll:true});
    if (announcer) announcer.textContent = toTip ? `对准 ${'XSY'[selectedArm()%3]}，保留倍率` : '雪晶归中，保留倍率';
    notify();
  }
  function updateActions() {
    const arm = selectedArm();
    const available = macro();
    const displaced = available && panTarget.lengthSq() > (pan.units(distanceAt(zoomTarget))*10)**2;
    const aim = available && canReadInk() && arm >= 0 && (preferTip || !displaced) &&
      Math.abs(zoom-zoomTarget) < .001 && zoomTarget >= CONFIG.camera.presets.flake;
    const restore = !aim && displaced;
    if (aim && align.dataset.arm !== String(arm)) {
      align.dataset.arm = String(arm);
      align.textContent = `对准 ${'XSY'[arm%3]}`;
    }
    if (align.hidden === aim) align.hidden = !aim;
    if (home.hidden === restore) home.hidden = !restore;
  }

  function framedDistance(value) {
    const framing = CONFIG.camera.framing;
    const keys = [CONFIG.camera.presets.flake, CONFIG.camera.presets.glyph, CONFIG.camera.presets.max];
    let fraction = 0;
    let segment = 0;
    while (segment < keys.length - 2 && value > keys[segment + 1]) segment += 1;
    const local = clamp01((value - keys[segment]) / (keys[segment + 1] - keys[segment]));
    const names = ['flake', 'glyph', 'max'];
    const narrow = camera.aspect < 0.8;
    const table = narrow ? framing.mobileWidth : framing.desktopHeight;
    fraction = THREE.MathUtils.lerp(table[names[segment]], table[names[segment + 1]], local);
    const { width, height } = pan;
    const targetPixels = narrow ? width * fraction : height * fraction;
    const worldDiameter = CONFIG.snow.signature.worldSize * CONFIG.snow.signature.focusScale * CONFIG.snow.signature.crystalExtent;
    const fovScale = 1 / (2 * Math.tan(THREE.MathUtils.degToRad(CONFIG.camera.fov * 0.5)));
    return worldDiameter * height * fovScale / targetPixels;
  }

  function distanceForKey(key, nominal) {
    if (key >= CONFIG.camera.presets.flake) return framedDistance(key);
    return nominal === CONFIG.camera.distance ? baseDistance : nominal;
  }

  function vistaDistanceFactor(value) {
    if (vistaStrength <= 0 || value >= CONFIG.camera.presets.detail) return 1;
    const overviewToTree = smoothstep(value / CONFIG.camera.presets.tree);
    const exit = 1 - smoothstep((value - CONFIG.camera.presets.tree) / (CONFIG.camera.presets.detail - CONFIG.camera.presets.tree));
    return 1 - vistaStrength * 0.10 * (1 - overviewToTree) * exit;
  }

  function distanceAt(value) {
    const keys = CONFIG.camera.distanceKeys;
    for (let index = 0; index < keys.length - 1; index += 1) {
      const [aZoom, aDistance] = keys[index];
      const [bZoom, bDistance] = keys[index + 1];
      if (value <= bZoom) {
        const t = (value - aZoom) / (bZoom - aZoom);
        const from = index === 0 ? Math.max(CONFIG.camera.overviewDistance, baseDistance * 1.6) : distanceForKey(aZoom, aDistance);
        const to = index === 0 ? baseDistance : distanceForKey(bZoom, bDistance);
        return THREE.MathUtils.lerp(from, to, clamp01(t)) * vistaDistanceFactor(value);
      }
    }
    return framedDistance(1);
  }

  function focusWeight(value = zoom) {
    const weight = smoothstep((value - CONFIG.camera.focusStart) / (CONFIG.camera.focusFull - CONFIG.camera.focusStart));
    return weight * weight;
  }

  function microDetail() {
    const enter = smoothstep((zoom - CONFIG.tree.micro.startZoom) / (CONFIG.tree.micro.fullZoom - CONFIG.tree.micro.startZoom));
    const leave = 1 - smoothstep((zoom - 0.50) / 0.15);
    return enter * leave;
  }

  function panoramaCompositionWeight(value = zoom) {
    return 1 - smoothstep((value - CONFIG.camera.presets.detail) / (CONFIG.camera.presets.flake - CONFIG.camera.presets.detail));
  }

  function compositionOffset(distance, value = zoom) {
    return 0.90 * landscapeStrength * panoramaCompositionWeight(value) * (distance / Math.max(baseDistance, 0.001));
  }

  function environmentWeight() {
    const stops = CONFIG.environment.scaleWeights;
    for (let index = 0; index < stops.length - 1; index += 1) {
      const [fromZoom, fromWeight] = stops[index];
      const [toZoom, toWeight] = stops[index + 1];
      if (zoom <= toZoom) {
        const local = smoothstep((zoom - fromZoom) / (toZoom - fromZoom));
        return THREE.MathUtils.lerp(fromWeight, toWeight, local);
      }
    }
    return CONFIG.environment.macroFloor;
  }

  function setAnchorFromScreen(clientX, clientY) {
    if (zoomTarget >= CONFIG.camera.panStart || clientX === undefined) return;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    camera.getWorldDirection(planeNormal);
    plane.setFromNormalAndCoplanarPoint(planeNormal, target);
    if (raycaster.ray.intersectPlane(plane, planeHit)) {
      anchorTarget.copy(planeHit);
      anchorTarget.x = THREE.MathUtils.clamp(anchorTarget.x, -3.2, 3.2);
      anchorTarget.y = THREE.MathUtils.clamp(anchorTarget.y, -2.0, 2.8);
      anchorTarget.z = THREE.MathUtils.clamp(anchorTarget.z, -2.0, 2.0);
    }
  }

  function syncZoomControls() {
    const states = [
      [zoomInButton, zoomTarget >= 1, '放大（+）', '已到最近视角'],
      [zoomOutButton, zoomTarget <= 0, '缩小（−）', '已到最远视角'],
    ];
    for (const [button, atBoundary, title, boundaryTitle] of states) {
      if (!button) continue;
      button.disabled = atBoundary;
      button.setAttribute('aria-disabled', String(atBoundary));
      button.title = atBoundary ? boundaryTitle : title;
    }
  }

  function announceZoomBoundary(boundary) {
    if (!boundary) {
      if (zoomTarget > 0 && zoomTarget < 1) boundaryAnnouncement = null;
      return;
    }
    const now = performance.now();
    if (boundary !== boundaryAnnouncement || now - boundaryAnnouncementAt >= 1200) {
      if (announcer) announcer.textContent = boundary === 'max' ? '已到最近视角' : '已到最远视角';
      if (interactionStatus) {
        interactionStatus.textContent = boundary === 'max' ? '已到最近' : '已到最远';
        interactionStatus.classList.add('is-visible');
        window.clearTimeout(interactionStatusTimer);
        interactionStatusTimer = window.setTimeout(() => interactionStatus.classList.remove('is-visible'), 1600);
      }
      boundaryAnnouncement = boundary;
      boundaryAnnouncementAt = now;
    }
  }

  function setZoomTarget(requested, direction) {
    zoomTarget = clamp01(requested);
    if (zoomTarget < CONFIG.camera.panStart) panTarget.set(0, 0, 0);
    syncZoomControls();
    const boundary = zoomTarget === 1 && direction > 0 && requested >= 1 ? 'max'
      : zoomTarget === 0 && direction < 0 && requested <= 0 ? 'min' : null;
    announceZoomBoundary(boundary);
  }

  function syncFocusControl() {
    if (!focusButton) return;
    const canReturn = focusSession && Boolean(previousView);
    focusButton.classList.toggle('is-active', canReturn);
    focusButton.removeAttribute('aria-pressed');
    focusButton.setAttribute('aria-label', canReturn ? '返回先前视角' : '聚焦 XSY 签名雪花');
    focusButton.title = canReturn ? '返回先前视角（F）' : '聚焦签名雪（F）';
  }

  function rememberView() {
    previousView = {
      zoom: zoomTarget,
      yaw: yawTarget,
      pitch: pitchTarget,
      anchor: anchorTarget.clone(),
      pan: panTarget.clone(),
    };
  }

  function clearPreviousView() {
    previousView = null;
    focusSession = false;
    syncFocusControl();
  }

  function zoomBy(amount, clientX, clientY) {
    if (disabled) return;
    takeView('view');
    setAnchorFromScreen(clientX, clientY);
    setZoomTarget(zoomTarget + amount, Math.sign(amount));
    notify();
  }

  function reset() {
    takeView('reset');
    clearPreviousView();
    zoomTarget = CONFIG.camera.presets.tree;
    anchorTarget.set(0, CONFIG.camera.targetY, 0);
    panTarget.set(0, 0, 0);
    yawTarget = CONFIG.camera.defaultYaw;
    pitchTarget = CONFIG.camera.defaultPitch;
    announceZoomBoundary(null);
    syncZoomControls();
    notify();
  }

  function focusSignature(guided = false) {
    if (disabled) return;
    takeView(guided === true ? 'guided' : focusSession ? 'return' : 'focus');
    if (focusSession && previousView) {
      zoomTarget = previousView.zoom;
      yawTarget = previousView.yaw;
      pitchTarget = previousView.pitch;
      anchorTarget.copy(previousView.anchor);
      panTarget.copy(previousView.pan);
      previousView = null;
      focusSession = false;
      syncFocusControl();
      syncZoomControls();
      announceZoomBoundary(null);
      if (announcer) announcer.textContent = '已返回先前视角';
      notify();
      return;
    }
    rememberView();
    focusSession = true;
    anchorTarget.set(0, CONFIG.camera.targetY, 0);
    panTarget.set(0, 0, 0);
    yawTarget = CONFIG.camera.defaultYaw;
    pitchTarget = CONFIG.camera.defaultPitch;
    setZoomTarget(CONFIG.camera.presets.flake, Math.sign(CONFIG.camera.presets.flake - zoomTarget));
    syncFocusControl();
    if (announcer) announcer.textContent = '聚焦签名雪花，再次按下可返回先前视角';
    notify();
  }

  function pinchCenter() {
    const values = [...pointers.values()];
    return values.length >= 2 ? {
      x: (values[0].x + values[1].x) / 2,
      y: (values[0].y + values[1].y) / 2,
      distance: Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y),
    } : null;
  }

  function transitionGesture(to, event, basis = null) {
    lastGestureTransition = {
      from: gestureState,
      to,
      pointerId: event?.pointerId ?? null,
      revision: ++gestureRevision,
      basis,
      zoomTarget: Number(zoomTarget.toFixed(4)),
    };
    gestureState = to;
  }

  function resetSingleBasis(pointer, fresh, event) {
    startX = lastX = pointer.x;
    startY = lastY = pointer.y;
    startTime = performance.now();
    moved = !fresh;
    pinchDistance = 0;
    transitionGesture('single', event, { x: pointer.x, y: pointer.y });
  }

  function resetPinchBasis(event) {
    const pinch = pinchCenter();
    moved = true;
    pinchDistance = pinch?.distance || 0;
    pinchZoom = zoomTarget;
    transitionGesture('pinch', event, pinch ? { x: pinch.x, y: pinch.y, distance: pinch.distance } : null);
  }

  function rebuildGestureBasis(event) {
    if (pointers.size === 1) {
      const remaining = pointers.values().next().value;
      resetSingleBasis(remaining, false, event);
    } else if (pointers.size >= 2) {
      resetPinchBasis(event);
    } else {
      pinchDistance = 0;
      transitionGesture('idle', event);
    }
  }

  function releaseCapture(pointerId) {
    try {
      if (!canvas.hasPointerCapture || canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture?.(pointerId);
    } catch { /* Capture may already have been released by the browser. */ }
  }

  function backgroundEnabled() {
    return Math.max(zoom, zoomTarget) <= CONFIG.camera.presets.detail + 1e-6;
  }

  function reading() {
    return canReadInk() && canTap() && zoomTarget >= .62;
  }

  function tapTarget(event) {
    if (disabled || !canTap()) return null;
    if (reading()) {
      const { clientX: x, clientY: y } = event;
      if (document.elementFromPoint(x, y) !== canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const hit = engravingAt(x - rect.left, y - rect.top);
      if (!hit || document.elementFromPoint(rect.left + hit.x, rect.top + hit.y) !== canvas) return null;
      return `ink:${hit.arm}`;
    }
    if (zoomTarget >= CONFIG.camera.presets.flake) return null;
    const miss = backgroundEnabled() ? 'background' : null;
    // Pointer capture retargets up even if another element now covers the canvas.
    if (event.type === 'pointerup' && document.elementFromPoint(event.clientX, event.clientY) !== canvas) return null;
    const target = getSnowTarget();
    const r = canvas.getBoundingClientRect();
    const x = event.clientX - r.left, y = event.clientY - r.top;
    if (!target?.discoverable || Math.hypot(x - target.centerX, y - target.centerY) > target.hitRadius)
      return cabin?.hit(x,y) ? 'cabin' : miss;
    if (document.elementFromPoint(r.left + target.centerX, r.top + target.centerY) !== canvas) return null;
    return target.id;
  }

  function cancelPointers() {
    const ids = [...pointers.keys()];
    pointers.clear();
    for (const id of ids) releaseCapture(id);
    if (ids.length) { moved = true; rebuildGestureBasis(); }
  }

  const onPointerDown = (event) => {
    if(cabin?.active)return;
    opening = false;
    const wasRecalling=!!recall;
    cutRecall();
    pan.interrupt();
    const pressed = !pointers.size && event.button === 0 && !(wasRecalling && cabin) ? tapTarget(event) : null;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, pressed });
    try { canvas.setPointerCapture?.(event.pointerId); } catch { /* Synthetic events may not own capture. */ }
    if (pointers.size === 1) {
      const pointer = pointers.get(event.pointerId);
      resetSingleBasis(pointer, true, event);
    } else {
      resetPinchBasis(event);
    }
  };

  const onPointerMove = (event) => {
    if (!pointers.has(event.pointerId)) {
      if(cabin && event.pointerType==='mouse' && !cabin.active) cabin.hover(tapTarget(event)==='cabin');
      return;
    }
    cabin?.hover(false);
    const pointer = pointers.get(event.pointerId);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (pointers.size > 1) {
      if (gestureState !== 'pinch' || pinchDistance <= 0) {
        resetPinchBasis(event);
        return;
      }
      moved = true;
      const pinch = pinchCenter();
      if (pinch) {
        takeView('view');
        if (zoomTarget < CONFIG.camera.panStart) setAnchorFromScreen(pinch.x, pinch.y);
        setZoomTarget(pinchZoom + Math.log(pinch.distance / pinchDistance) * CONFIG.camera.pinchSpeed, Math.sign(pinch.distance - pinchDistance));
        notify();
      }
    } else if (pointers.size === 1) {
      if (gestureState !== 'single') {
        resetSingleBasis(pointers.get(event.pointerId), false, event);
        return;
      }
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      const first = !moved;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) > CONFIG.interaction.tapSlop) moved = true;
      if (moved) {
        takeView('view');
        if (zoomTarget < CONFIG.camera.panStart) {
          yawTarget -= dx * CONFIG.camera.orbitSpeed;
          pitchTarget = THREE.MathUtils.clamp(pitchTarget + dy * CONFIG.camera.orbitSpeed, CONFIG.camera.minPitch, CONFIG.camera.maxPitch);
        } else {
          right.setFromMatrixColumn(camera.matrixWorld, 0);
          up.setFromMatrixColumn(camera.matrixWorld, 1);
          const scale = pan.units(distanceAt(zoom));
          // Count the dead zone only once, after the gesture has committed.
          const x = first ? event.clientX-startX : dx, y = first ? event.clientY-startY : dy;
          panTarget.addScaledVector(right,-x*scale).addScaledVector(up,y*scale);
          limitTarget();
        }
        notify();
      }
      lastX = event.clientX;
      lastY = event.clientY;
    }
  };

  function finishPointer(event, cancelled) {
    if (!pointers.has(event.pointerId)) return;
    const isLastPointer = pointers.size === 1;
    const canToggle = !cancelled && isLastPointer && !moved && !disabled
      && performance.now() - startTime <= CONFIG.interaction.tapDuration;
    const { pressed } = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    releaseCapture(event.pointerId);
    rebuildGestureBasis(event);
    // A drifting or newly occluded crystal never falls through to scatter.
    if (!canToggle || !pressed || Math.hypot(event.clientX - startX, event.clientY - startY) > CONFIG.interaction.tapSlop
        || tapTarget(event) !== pressed) return;
    if (pressed === 'cabin') cabin.enter('tap');
    else if (pressed === 'background') onToggle();
    else if (pressed.startsWith('ink:')) select(Number(pressed.slice(4)));
    else {
      // A user can wheel all the way back without consuming the button's return slot.
      if (focusSession) clearPreviousView();
      onCrystalTap?.();
      focusSignature(true);
    }
  }

  const onPointerUp = (event) => finishPointer(event, false);
  const onPointerCancel = (event) => finishPointer(event, true);
  const onWheel = (event) => {
    if (cabin?.active) {event.preventDefault();return;}
    if (disabled || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    zoomBy(-event.deltaY * unit * CONFIG.camera.wheelSpeed, event.clientX, event.clientY);
  };
  const onKeyDown = (event) => {
    if(cabin?.active){
      if(event.target instanceof HTMLButtonElement && ['Enter',' '].includes(event.key))return;
      if(event.ctrlKey||event.altKey||event.metaKey||event.repeat)return;
      if(event.key.toLowerCase()==='p'||event.key===' '){event.preventDefault();onPause?.();}
      else if(event.target===canvas && event.key==='Enter'){event.preventDefault();cabin.brushKey();}
      return;
    }
    if (!event.metaKey && !event.ctrlKey && !event.altKey) cutRecall();
    if (disabled || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target?.isContentEditable) return;
    if (event.target instanceof HTMLButtonElement && (event.key === ' ' || event.key === 'Enter')) return;
    const canvasKey = event.target === canvas && !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat;
    if (canvasKey && event.key === 'Home' && macro() && canTap()) {
      event.preventDefault(); shift(false); return;
    }
    if (canvasKey && reading()) {
      const arm = 'xsy'.indexOf(event.key.toLowerCase());
      if (arm >= 0 || event.key === 'Enter') {
        event.preventDefault();
        select(arm);
        return;
      }
    }
    if (event.target === canvas && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      takeView('view');
      if (zoomTarget < CONFIG.camera.panStart) {
        if (event.key === 'ArrowLeft') yawTarget += CONFIG.interaction.keyboardOrbitStep;
        if (event.key === 'ArrowRight') yawTarget -= CONFIG.interaction.keyboardOrbitStep;
        if (event.key === 'ArrowUp') pitchTarget = THREE.MathUtils.clamp(pitchTarget + CONFIG.interaction.keyboardOrbitStep, CONFIG.camera.minPitch, CONFIG.camera.maxPitch);
        if (event.key === 'ArrowDown') pitchTarget = THREE.MathUtils.clamp(pitchTarget - CONFIG.interaction.keyboardOrbitStep, CONFIG.camera.minPitch, CONFIG.camera.maxPitch);
      } else {
        right.setFromMatrixColumn(camera.matrixWorld, 0);
        up.setFromMatrixColumn(camera.matrixWorld, 1);
        const step = distanceAt(zoomTarget) * CONFIG.interaction.keyboardPanFactor;
        if (event.key === 'ArrowLeft') panTarget.addScaledVector(right, -step);
        if (event.key === 'ArrowRight') panTarget.addScaledVector(right, step);
        if (event.key === 'ArrowUp') panTarget.addScaledVector(up, step);
        if (event.key === 'ArrowDown') panTarget.addScaledVector(up, -step);
        limitTarget();
      }
      notify();
      return;
    }
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      zoomBy(CONFIG.camera.buttonStep);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      zoomBy(-CONFIG.camera.buttonStep);
    } else if (event.key === '0') {
      event.preventDefault();
      reset();
    } else if (event.key.toLowerCase() === 'f') {
      event.preventDefault();
      focusSignature();
    } else if (event.key.toLowerCase() === 'p' || event.key === ' ') {
      event.preventDefault();
      onPause?.();
    } else if (event.key === 'Enter' && !event.repeat && event.target === canvas && canTap() && backgroundEnabled()) {
      event.preventDefault();
      onToggle();
    }
  };

  const bindings = [
    ['zoom-in', () => zoomBy(CONFIG.camera.buttonStep)],
    ['zoom-out', () => zoomBy(-CONFIG.camera.buttonStep)],
    ['zoom-reset', reset],
    ['focus-snowflake', () => focusSignature()],
    ['tip-center', () => shift(true)],
    ['crystal-home', () => shift(false)],
  ];
  const buttonHandlers = [];
  for (const [id, handler] of bindings) {
    const button = document.getElementById(id);
    if (button) {
      const action=event=>{if(!cabin?.active)handler(event);};
      button.addEventListener('click', action);
      buttonHandlers.push([button, action]);
    }
  }

  syncZoomControls();
  syncFocusControl();

  if (!disabled) {
    canvas.tabIndex = 0;
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('lostpointercapture', onPointerCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
  }

  return {
    target,
    cancelPointers, updateActions, resizePan: pan.resize,
    currentView, cutRecall,
    recall(view) {
      if (disabled || pointers.size || !view || focusWeight(view.zoom)>0) return false;
      takeView('recall');clearPreviousView();
      const from=currentView(),angle=view.yaw-from.yaw;
      recall={from,to:view,turn:Math.atan2(Math.sin(angle),Math.cos(angle)),elapsed:0};
      notify();return true;
    },
    update(delta, time, nextFocusPosition, resizing = false, storyProgress = 1) {
      focusPosition = nextFocusPosition;
      if(resizing)cutRecall();else advanceRecall(delta);
      if (opening && !resizing) {
        zoom = zoomTarget = THREE.MathUtils.lerp(openingZoom, CONFIG.camera.presets.tree, storyProgress);
        opening = storyProgress < 1;
      }
      const zoomEase = isReduced ? 1 : 1 - Math.exp(-CONFIG.camera.zoomDamping * delta);
      const orbitEase = isReduced ? 1 : 1 - Math.exp(-10 * delta);
      zoom += (zoomTarget - zoom) * zoomEase;
      yaw += (yawTarget - yaw) * orbitEase;
      pitch += (pitchTarget - pitch) * orbitEase;
      anchor.lerp(anchorTarget, orbitEase);
      limitTarget();
      pan.advance(resizing ? 0 : delta, resizing ? 0 : orbitEase, isReduced);
      bound(panOffset,zoom,yaw,pitch,anchor);
      // End damping at the actual target, including non-default orbit returns.
      if (Math.abs(zoom - zoomTarget) < 0.00005) zoom = zoomTarget;
      if (Math.abs(yaw - yawTarget) < 1e-6) yaw = yawTarget;
      if (Math.abs(pitch - pitchTarget) < 1e-6) pitch = pitchTarget;
      if (anchor.distanceToSquared(anchorTarget) < 1e-12) anchor.copy(anchorTarget);
      if (panOffset.distanceToSquared(panTarget) < 1e-12) panOffset.copy(panTarget);
      const focus = focusWeight();
      target.copy(anchor).lerp(focusPosition, focus).add(panOffset);
      const distance = distanceAt(zoom);
      target.y -= compositionOffset(distance);
      direction.set(
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch),
      );
      camera.position.copy(target).addScaledVector(direction, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
    },
    setBaseDistance(value) { baseDistance = value; },
    captureView() {
      return { zoom: zoomTarget, yaw: yawTarget, pitch: pitchTarget, anchor: anchorTarget.toArray(), pan: panTarget.toArray() };
    },
    applyTourTarget(view, immediate = false) {
      if (!view) return false;
      opening = false;
      cutRecall();
      pan.interrupt(); preferTip = false;
      zoomTarget = clamp01(view.zoom);
      yawTarget = view.yaw;
      pitchTarget = view.pitch;
      anchorTarget.fromArray(view.anchor);
      panTarget.fromArray(view.pan);
      if (immediate) {
        zoom = zoomTarget; yaw = yawTarget; pitch = pitchTarget;
        anchor.copy(anchorTarget); panOffset.copy(panTarget);
      }
      syncZoomControls();
      return true;
    },
    restoreView(view) {
      clearPreviousView();
      return this.applyTourTarget(view, isReduced);
    },
    setLandscapeComposition(value) { landscapeStrength = clamp01(value); },
    setVistaComposition(value) { vistaStrength = clamp01(value); },
    vistaDistanceFactor,
    compositionOffset,
    setReviewOrbit(value) {
      if (!Number.isFinite(value)) return false;
      yaw = yawTarget = CONFIG.camera.defaultYaw + value;
      pitch = pitchTarget = CONFIG.camera.defaultPitch;
      return true;
    },
    setReviewZoom(name) {
      if (!(name in CONFIG.camera.presets)) return false;
      pan.interrupt(); preferTip = false;
      clearPreviousView();
      zoom = zoomTarget = CONFIG.camera.presets[name];
      anchor.set(0, CONFIG.camera.targetY, 0);
      anchorTarget.copy(anchor);
      panOffset.set(0, 0, 0);
      panTarget.set(0, 0, 0);
      yaw = yawTarget = CONFIG.camera.defaultYaw;
      pitch = pitchTarget = CONFIG.camera.defaultPitch;
      announceZoomBoundary(null);
      syncZoomControls();
      return true;
    },
    setReducedMotion(value) {
      isReduced = value;
      if (value) opening = false;
    },
    getDiagnostics() {
      const focus = focusWeight();
      const distance = distanceAt(zoom);
      const mode = zoom < 0.07 ? 'overview' : zoom < 0.25 ? 'tree' : zoom < 0.52 ? 'tree-detail' : zoom < 0.80 ? 'flake' : 'glyph';
      return {
        zoom: Number(zoom.toFixed(4)),
        zoomTarget: Number(zoomTarget.toFixed(4)),
        mode,
        distance: Number(distance.toFixed(4)),
        vistaDistanceFactor: Number(vistaDistanceFactor(zoom).toFixed(4)),
        approximateMagnification: Number((baseDistance / distance * (1 + focus * (CONFIG.snow.signature.focusScale - 1))).toFixed(2)),
        focusWeight: Number(focus.toFixed(4)),
        microDetail: Number(microDetail().toFixed(4)),
        detailPost: Number(smoothstep((zoom - 0.40) / 0.24).toFixed(4)),
        lockupDetail: Number(smoothstep((zoom - 0.18) / 0.24).toFixed(4)),
        environmentWeight: Number(environmentWeight().toFixed(4)),
        composition: {
          landscapeStrength: Number(landscapeStrength.toFixed(4)),
          panoramaWeight: Number(panoramaCompositionWeight().toFixed(4)),
          liftWorld: Number(compositionOffset(distance).toFixed(4)),
        },
        yaw: Number(yaw.toFixed(4)),
        pitch: Number(pitch.toFixed(4)),
        yawTarget: Number(yawTarget.toFixed(4)),
        pitchTarget: Number(pitchTarget.toFixed(4)),
        anchor: anchor.toArray().map((value) => Number(value.toFixed(4))),
        anchorTarget: anchorTarget.toArray().map((value) => Number(value.toFixed(4))),
        pan: panOffset.toArray().map((value) => Number(value.toFixed(4))),
        panTarget: panTarget.toArray().map((value) => Number(value.toFixed(4))),
        pointerCount: pointers.size,
        pointerState: gestureState,
        tapPending: pointers.size === 1 && !moved,
        shift: pan.action,
        recalling: !!recall,
        settled: !recall && zoom === zoomTarget && yaw === yawTarget && pitch === pitchTarget && anchor.equals(anchorTarget) && panOffset.equals(panTarget),
        gestureRevision,
        lastGestureTransition,
        zoomBoundary: zoomTarget >= 1 ? 'max' : zoomTarget <= 0 ? 'min' : null,
        zoomControls: {
          zoomInDisabled: Boolean(zoomInButton?.disabled),
          zoomOutDisabled: Boolean(zoomOutButton?.disabled),
        },
        viewReturn: {
          active: focusSession,
          available: Boolean(previousView),
          saved: previousView ? {
            zoom: Number(previousView.zoom.toFixed(4)),
            yaw: Number(previousView.yaw.toFixed(4)),
            pitch: Number(previousView.pitch.toFixed(4)),
            anchor: previousView.anchor.toArray().map((value) => Number(value.toFixed(4))),
            pan: previousView.pan.toArray().map((value) => Number(value.toFixed(4))),
          } : null,
        },
      };
    },
    dispose() {
      pointers.clear();
      window.clearTimeout(interactionStatusTimer);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('lostpointercapture', onPointerCancel);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      for (const [button, handler] of buttonHandlers) button.removeEventListener('click', handler);
    },
  };
}
