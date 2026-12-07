import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG } from '../config.js';

export function createInteraction({ canvas, camera, onToggle, disabled = false, reducedMotion = false }) {
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = CONFIG.camera.damping;
  controls.enablePan = false;
  controls.minDistance = CONFIG.camera.minDistance;
  controls.maxDistance = CONFIG.camera.maxDistance;
  controls.minPolarAngle = CONFIG.camera.minPolar;
  controls.maxPolarAngle = CONFIG.camera.maxPolar;
  controls.rotateSpeed = CONFIG.camera.rotateSpeed;
  controls.zoomSpeed = CONFIG.camera.zoomSpeed;
  controls.target.set(0, CONFIG.camera.targetY, 0);
  controls.enabled = !disabled;
  controls.update();

  if (disabled) return { controls, setReducedMotion() {}, dispose() { controls.dispose(); } };

  const pointers = new Map();
  let startX = 0, startY = 0, startTime = 0, moved = false;

  const onPointerDown = (event) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      startX = event.clientX;
      startY = event.clientY;
      startTime = performance.now();
      moved = false;
    } else {
      moved = true;
    }
  };
  const onPointerMove = (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size > 1 || Math.hypot(event.clientX - startX, event.clientY - startY) > CONFIG.interaction.tapSlop) {
      moved = true;
    }
  };
  const onPointerUp = (event) => {
    const isLastPointer = pointers.size === 1 && pointers.has(event.pointerId);
    pointers.delete(event.pointerId);
    if (!isLastPointer || moved) return;
    if (performance.now() - startTime <= CONFIG.interaction.tapDuration) onToggle();
  };
  const onPointerCancel = (event) => {
    pointers.delete(event.pointerId);
    moved = true;
  };
  const onKeyDown = (event) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      onToggle();
    }
  };

  canvas.tabIndex = 0;
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('keydown', onKeyDown);

  return {
    controls,
    setReducedMotion(value) {
      controls.enableDamping = !value;
    },
    dispose() {
      pointers.clear();
      controls.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('keydown', onKeyDown);
    },
  };
}
