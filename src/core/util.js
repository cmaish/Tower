// Shared math, RNG and noise helpers.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const TAU = Math.PI * 2;

/** True on touch-first devices (no hover), where hints should talk about taps instead of keys. */
export const touchUI = () => typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;

/** Whether this page may go fullscreen (false on iPhone Safari and in frames that disallow it). */
export const fullscreenSupported = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

/** Short vibration on touch devices that support it (Android); silently ignored elsewhere. */
export function haptic(ms = 10) {
  if (!touchUI()) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* blocked in some embedded views */
  }
}

/** Shortest signed angle from a to b. */
export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
/** Rotate angle `a` toward `b` by at most `step`. */
export function approachAngle(a, b, step) {
  const d = angleDiff(a, b);
  if (Math.abs(d) <= step) return b;
  return a + Math.sign(d) * step;
}
export function damp(a, b, lambda, dt) {
  return lerp(a, b, 1 - Math.exp(-lambda * dt));
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RNG {
  constructor(seed = 1) {
    this.next = mulberry32(seed);
  }
  float(a = 0, b = 1) {
    return a + (b - a) * this.next();
  }
  int(a, b) {
    return Math.floor(this.float(a, b + 1));
  }
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }
  chance(p) {
    return this.next() < p;
  }
}

export const rand = (a = 0, b = 1) => a + (b - a) * Math.random();
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------------------------------------------------------------------------
// Value / gradient noise. Periodic variants are used for seamless textures.
// ---------------------------------------------------------------------------
function hash2(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function grad2(ix, iy, seed) {
  const a = hash2(ix, iy, seed) * TAU;
  return [Math.cos(a), Math.sin(a)];
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** Gradient (Perlin-style) noise in [-1,1]. Optional period for tiling. */
export function perlin2(x, y, seed = 0, period = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const wrap = (v) => (period ? ((v % period) + period) % period : v);
  const xa = wrap(x0), xb = wrap(x0 + 1), ya = wrap(y0), yb = wrap(y0 + 1);
  const g00 = grad2(xa, ya, seed), g10 = grad2(xb, ya, seed);
  const g01 = grad2(xa, yb, seed), g11 = grad2(xb, yb, seed);
  const n00 = g00[0] * fx + g00[1] * fy;
  const n10 = g10[0] * (fx - 1) + g10[1] * fy;
  const n01 = g01[0] * fx + g01[1] * (fy - 1);
  const n11 = g11[0] * (fx - 1) + g11[1] * (fy - 1);
  const u = fade(fx), v = fade(fy);
  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v) * 1.414;
}

export function fbm2(x, y, { octaves = 5, lacunarity = 2, gain = 0.5, seed = 0, period = 0 } = {}) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * perlin2(x * freq, y * freq, seed + i * 17, period ? period * freq : 0);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

/** Ridged fbm in [0,1] (good for cracks / veins). */
export function ridged2(x, y, { octaves = 4, seed = 0, period = 0 } = {}) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(perlin2(x * freq, y * freq, seed + i * 31, period ? period * freq : 0));
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/** Worley/cellular distance (F1, F2) with optional period. */
export function worley2(x, y, seed = 0, period = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      let cx = xi + dx, cy = yi + dy;
      let hx = cx, hy = cy;
      if (period) {
        hx = ((cx % period) + period) % period;
        hy = ((cy % period) + period) % period;
      }
      const px = cx + hash2(hx, hy, seed);
      const py = cy + hash2(hx, hy, seed + 99);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) f2 = d;
    }
  }
  return [f1, f2];
}

export function formatCredits(n) {
  return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function isTouchDevice() {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}
