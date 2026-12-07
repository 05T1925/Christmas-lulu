export function createRandom(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (min, max) => min + (max - min) * next();
  next.pick = (items) => items[Math.floor(next() * items.length)];
  next.signed = () => next() * 2 - 1;
  next.gaussian = () => (next() + next() + next() - 1.5) / 1.5;
  return next;
}

export const clamp01 = (value) => Math.min(1, Math.max(0, value));
export const smoothstep = (value) => {
  const x = clamp01(value);
  return x * x * (3 - 2 * x);
};
export const smootherstep = (value) => {
  const x = clamp01(value);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
