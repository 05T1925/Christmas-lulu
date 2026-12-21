import * as THREE from 'three';

export function windGustAt(time, offset = 0) {
  const t = time - offset;
  const broad = 0.5 + 0.5 * Math.sin(t / 7.5 + 0.4);
  const detail = 0.5 + 0.5 * Math.sin(t / 18.0 - 0.7);
  return broad * broad * (0.72 + detail * 0.28);
}

export function createWind(valley = false) {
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
  return {
    state,
    update(time) {
      state.time = time;
      state.gust = windGustAt(time);
      state.near = windGustAt(time, 0);
      state.air = windGustAt(time, 0.32);
      state.sky = windGustAt(time, 1.15);
      if (valley) {
        state.distant = windGustAt(time,1.64);
        state.foreground = windGustAt(time,.13);
        const angle=.349+.032*Math.sin(time*.114)+.018*Math.sin(time*.193+1.4);
        direction.set(Math.cos(angle),Math.sin(angle));
      }
    },
  };
}
