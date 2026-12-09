import * as THREE from 'three';

export function createWind() {
  const direction = new THREE.Vector2(0.94, 0.342).normalize();
  const state = {
    time: 0,
    direction,
    strength: 0.10,
    gust: 0,
    near: 0,
    air: 0,
    sky: 0,
  };
  const envelope = (time, offset = 0) => {
    const t = time - offset;
    const broad = 0.5 + 0.5 * Math.sin(t / 7.5 + 0.4);
    const detail = 0.5 + 0.5 * Math.sin(t / 18.0 - 0.7);
    return broad * broad * (0.72 + detail * 0.28);
  };
  return {
    state,
    update(time) {
      state.time = time;
      state.gust = envelope(time);
      state.near = envelope(time, 0);
      state.air = envelope(time, 0.32);
      state.sky = envelope(time, 1.15);
    },
  };
}
