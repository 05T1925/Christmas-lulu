import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { smootherstep } from '../utils/random.js';

const { worldSize, focusScale, crystalExtent } = CONFIG.snow.signature;
const diameter = worldSize * focusScale * crystalExtent;
const duration = .46;

// Plane geometry and interpolation only. Interaction owns the pointers, camera,
// current offset, destination and return snapshot. Never schedule another frame.
export function createCrystalPan(camera, offset, target) {
  const size = new THREE.Vector2(), right = new THREE.Vector3(), up = right.clone();
  const direction = right.clone(), from = right.clone(), velocity = right.clone();
  const initialVelocity = right.clone(), displacement = right.clone();
  const planes = [];
  const slot = document.getElementById('crystal-actions');
  const controls = document.querySelector('.controls');
  let width = 1, height = 1, age = null, action = null;
  function resize(w = width, h = height) {
    width = w; height = h;
    if (document.body.classList.contains('is-pure') || controls.closest('#reading-panel')) return;
    planes.length = 0;
    // A supporting line normal to the nearest edge or corner of each obstacle.
    // Keep this measurement out of the animation loop. The empty slot is inert.
    for (const element of [...controls.querySelectorAll('button'),slot]) {
      const r = element.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const x = THREE.MathUtils.clamp(w/2,r.left,r.right)-w/2;
      const y = THREE.MathUtils.clamp(h/2,r.top,r.bottom)-h/2;
      const distance = Math.hypot(x,y);
      if (distance > 0) planes.push({ x:x/distance, y:y/distance, distance });
    }
  }
  function units(distance) {
    camera.getViewSize(distance,size);
    return size.y / height;
  }
  function constrain(v, zoom, distance, yaw, pitch, residual) {
    if (!v.lengthSq() || zoom < CONFIG.camera.panStart) return;
    right.set(Math.cos(yaw),0,-Math.sin(yaw));
    direction.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    up.crossVectors(direction,right);
    // The projected centre isn't necessarily the viewport centre during the
    // hand-off from orbit. The pre-pan displacement includes lift and focus.
    const depth = distance - residual.dot(direction);
    if (depth <= camera.near) { v.set(0,0,0); return; }
    const unit = units(depth);
    const reserve = Math.max(22, worldSize*focusScale*.058/unit) + 4;
    const ox = residual.dot(right)/unit, oy = -residual.dot(up)/unit;
    const dx = -v.dot(right)/unit, dy = v.dot(up)/unit;
    let ratio = Math.min(1,Math.max(.43*diameter/unit,60) / Math.max(.001,Math.hypot(dx,dy)));
    if (dx) ratio = Math.min(ratio,Math.max(0,width/2-reserve-Math.sign(dx)*ox)/Math.abs(dx));
    if (dy) ratio = Math.min(ratio,Math.max(0,height/2-reserve-Math.sign(dy)*oy)/Math.abs(dy));
    for (const p of planes) {
      const along = dx*p.x + dy*p.y;
      if (along > 0) ratio = Math.min(ratio,Math.max(0,p.distance-reserve-ox*p.x-oy*p.y)/along);
    }
    v.copy(right).multiplyScalar(-dx*ratio*unit).addScaledVector(up,dy*ratio*unit);
  }
  function interrupt() {
    if (age !== null) target.copy(offset);
    velocity.set(0,0,0); age = action = null;
  }
  function begin(kind, reduced) {
    from.copy(offset); initialVelocity.copy(velocity);
    age = reduced ? null : 0; action = reduced ? null : kind;
    if (reduced) offset.copy(target);
  }
  function advance(delta, damping, reduced) {
    if (age === null) { offset.lerp(target,damping); return; }
    age = reduced ? duration : Math.min(duration,age+delta);
    const t = age/duration;
    // Quintic endpoint easing. Carry the current derivative into a reversal;
    // its contribution and first two derivatives vanish at the new endpoint.
    displacement.subVectors(target,from);
    offset.copy(from).addScaledVector(displacement,smootherstep(t))
      .addScaledVector(initialVelocity,duration*t*(1-t)**4*(1+4*t));
    velocity.copy(displacement).multiplyScalar(30*t*t*(1-t)**2/duration)
      .addScaledVector(initialVelocity,(1-t)**3*(1+3*t-24*t*t));
    if (age === duration) { offset.copy(target); interrupt(); }
  }
  return { resize, units, constrain, begin, advance, interrupt,
    get action() { return action; }, get width() { return width; }, get height() { return height; } };
}
