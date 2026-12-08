import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp01, smoothstep } from '../utils/random.js';

export function createInteraction({
  canvas, camera, onToggle, onPause, onInput,
  disabled = false, reducedMotion = false,
}) {
  let zoom = CONFIG.camera.presets.tree;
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
  let isReduced = reducedMotion;

  const notify = () => onInput?.(performance.now());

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
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const targetPixels = narrow ? width * fraction : height * fraction;
    const worldDiameter = CONFIG.snow.signature.worldSize * CONFIG.snow.signature.focusScale * CONFIG.snow.signature.crystalExtent;
    const fovScale = 1 / (2 * Math.tan(THREE.MathUtils.degToRad(CONFIG.camera.fov * 0.5)));
    return worldDiameter * height * fovScale / targetPixels;
  }

  function distanceForKey(key, nominal) {
    if (key >= CONFIG.camera.presets.flake) return framedDistance(key);
    return nominal === CONFIG.camera.distance ? baseDistance : nominal;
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
        return THREE.MathUtils.lerp(from, to, clamp01(t));
      }
    }
    return framedDistance(1);
  }

  function focusWeight() {
    const weight = smoothstep((zoom - CONFIG.camera.focusStart) / (CONFIG.camera.focusFull - CONFIG.camera.focusStart));
    return weight * weight;
  }

  function microDetail() {
    const enter = smoothstep((zoom - CONFIG.tree.micro.startZoom) / (CONFIG.tree.micro.fullZoom - CONFIG.tree.micro.startZoom));
    const leave = 1 - smoothstep((zoom - 0.50) / 0.15);
    return enter * leave;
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

  function zoomBy(amount, clientX, clientY) {
    if (disabled) return;
    setAnchorFromScreen(clientX, clientY);
    zoomTarget = clamp01(zoomTarget + amount);
    if (zoomTarget < CONFIG.camera.panStart) {
      panTarget.set(0, 0, 0);
    }
    notify();
  }

  function reset() {
    zoomTarget = CONFIG.camera.presets.tree;
    anchorTarget.set(0, CONFIG.camera.targetY, 0);
    panTarget.set(0, 0, 0);
    yawTarget = CONFIG.camera.defaultYaw;
    pitchTarget = CONFIG.camera.defaultPitch;
    notify();
  }

  function focusSignature() {
    if (disabled) return;
    anchorTarget.set(0, CONFIG.camera.targetY, 0);
    panTarget.set(0, 0, 0);
    yawTarget = CONFIG.camera.defaultYaw;
    pitchTarget = CONFIG.camera.defaultPitch;
    zoomTarget = CONFIG.camera.presets.flake;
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

  const onPointerDown = (event) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture?.(event.pointerId);
    if (pointers.size === 1) {
      startX = lastX = event.clientX;
      startY = lastY = event.clientY;
      startTime = performance.now();
      moved = false;
    } else {
      moved = true;
      const pinch = pinchCenter();
      if (pinch) {
        pinchDistance = pinch.distance;
        pinchZoom = zoomTarget;
      }
    }
  };

  const onPointerMove = (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size > 1) {
      moved = true;
      const pinch = pinchCenter();
      if (pinch && pinchDistance > 0) {
        if (zoomTarget < CONFIG.camera.panStart) setAnchorFromScreen(pinch.x, pinch.y);
        zoomTarget = clamp01(pinchZoom + Math.log(pinch.distance / pinchDistance) * CONFIG.camera.pinchSpeed);
        notify();
      }
    } else {
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) > CONFIG.interaction.tapSlop) moved = true;
      if (moved) {
        if (zoomTarget < CONFIG.camera.panStart) {
          yawTarget -= dx * CONFIG.camera.orbitSpeed;
          pitchTarget = THREE.MathUtils.clamp(pitchTarget + dy * CONFIG.camera.orbitSpeed, CONFIG.camera.minPitch, CONFIG.camera.maxPitch);
        } else {
          right.setFromMatrixColumn(camera.matrixWorld, 0);
          up.setFromMatrixColumn(camera.matrixWorld, 1);
          const scale = distanceAt(zoomTarget) * CONFIG.camera.panSpeed;
          panTarget.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
          panTarget.clampLength(0, 0.55);
        }
        notify();
      }
    }
    lastX = event.clientX;
    lastY = event.clientY;
  };

  const onPointerUp = (event) => {
    const isLastPointer = pointers.size === 1 && pointers.has(event.pointerId);
    pointers.delete(event.pointerId);
    canvas.releasePointerCapture?.(event.pointerId);
    if (pointers.size < 2) pinchDistance = 0;
    if (!isLastPointer || moved || disabled) return;
    if (performance.now() - startTime <= CONFIG.interaction.tapDuration) onToggle();
  };
  const onPointerCancel = (event) => {
    pointers.delete(event.pointerId);
    pinchDistance = 0;
    moved = true;
  };
  const onWheel = (event) => {
    if (disabled || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    zoomBy(-event.deltaY * unit * CONFIG.camera.wheelSpeed, event.clientX, event.clientY);
  };
  const onKeyDown = (event) => {
    if (disabled || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target?.isContentEditable) return;
    if (event.target instanceof HTMLButtonElement && (event.key === ' ' || event.key === 'Enter')) return;
    if (event.target === canvas && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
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
        panTarget.clampLength(0, 0.55);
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
    } else if (event.key === 'Enter' && event.target === canvas) {
      event.preventDefault();
      onToggle();
    }
  };

  const bindings = [
    ['zoom-in', () => zoomBy(CONFIG.camera.buttonStep)],
    ['zoom-out', () => zoomBy(-CONFIG.camera.buttonStep)],
    ['zoom-reset', reset],
    ['focus-snowflake', focusSignature],
  ];
  const buttonHandlers = [];
  for (const [id, handler] of bindings) {
    const button = document.getElementById(id);
    if (button) {
      button.addEventListener('click', handler);
      buttonHandlers.push([button, handler]);
    }
  }

  if (!disabled) {
    canvas.tabIndex = 0;
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
  }

  return {
    target,
    update(delta, time, nextFocusPosition) {
      focusPosition = nextFocusPosition;
      const zoomEase = isReduced ? 1 : 1 - Math.exp(-CONFIG.camera.zoomDamping * delta);
      const orbitEase = isReduced ? 1 : 1 - Math.exp(-10 * delta);
      zoom += (zoomTarget - zoom) * zoomEase;
      yaw += (yawTarget - yaw) * orbitEase;
      pitch += (pitchTarget - pitch) * orbitEase;
      anchor.lerp(anchorTarget, orbitEase);
      panOffset.lerp(panTarget, orbitEase);
      const focus = focusWeight();
      target.copy(anchor).lerp(focusPosition, focus).add(panOffset);
      const distance = distanceAt(zoom);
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
    setReviewZoom(name) {
      if (!(name in CONFIG.camera.presets)) return false;
      zoom = zoomTarget = CONFIG.camera.presets[name];
      anchor.set(0, CONFIG.camera.targetY, 0);
      anchorTarget.copy(anchor);
      panOffset.set(0, 0, 0);
      panTarget.set(0, 0, 0);
      yaw = yawTarget = CONFIG.camera.defaultYaw;
      pitch = pitchTarget = CONFIG.camera.defaultPitch;
      return true;
    },
    setReducedMotion(value) { isReduced = value; },
    getDiagnostics() {
      const focus = focusWeight();
      const distance = distanceAt(zoom);
      const mode = zoom < 0.07 ? 'overview' : zoom < 0.25 ? 'tree' : zoom < 0.52 ? 'tree-detail' : zoom < 0.80 ? 'flake' : 'glyph';
      return {
        zoom: Number(zoom.toFixed(4)),
        zoomTarget: Number(zoomTarget.toFixed(4)),
        mode,
        distance: Number(distance.toFixed(4)),
        approximateMagnification: Number((baseDistance / distance * (1 + focus * (CONFIG.snow.signature.focusScale - 1))).toFixed(2)),
        focusWeight: Number(focus.toFixed(4)),
        microDetail: Number(microDetail().toFixed(4)),
        detailPost: Number(smoothstep((zoom - 0.40) / 0.24).toFixed(4)),
        lockupDetail: Number(smoothstep((zoom - 0.18) / 0.24).toFixed(4)),
        environmentWeight: Number(environmentWeight().toFixed(4)),
        yaw: Number(yaw.toFixed(4)),
        pitch: Number(pitch.toFixed(4)),
        pointerCount: pointers.size,
      };
    },
    dispose() {
      pointers.clear();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      for (const [button, handler] of buttonHandlers) button.removeEventListener('click', handler);
    },
  };
}
