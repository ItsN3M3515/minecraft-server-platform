// Small sums and random numbers used all over the scene.
export function wrap(value, size) {
  return ((value % size) + size) % size;
}

export function blend(from, to, part) {
  return from + (to - from) * part;
}

export function clamp(value, low = 0, high = 1) {
  return Math.min(high, Math.max(low, value));
}

export function randomBetween(low, high) {
  return low + Math.random() * (high - low);
}

export function pickRandom(list) {
  return pickWith(Math.random, list);
}

export function pickWith(random, list) {
  return list[Math.floor(random() * list.length)];
}

// The same seed always gives the same series, so the land looks the same on every visit.
export function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
