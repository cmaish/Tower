// Shared, context-agnostic DSP helpers for the Iron Perimeter audio engine.
// Everything here works with AudioContext and OfflineAudioContext alike.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** Small fast seeded PRNG (returns 0..1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Cached buffers / curves. AudioBuffers are not bound to a context, so the
// cache is keyed by sample rate and shared between live + offline contexts.
// ---------------------------------------------------------------------------
const CACHES = new Map();

export function getCache(ctx) {
  const sr = ctx.sampleRate;
  let c = CACHES.get(sr);
  if (!c) {
    c = buildCache(ctx);
    CACHES.set(sr, c);
  }
  return c;
}

function rmsNormalize(data, target) {
  let s = 0;
  for (let i = 0; i < data.length; i++) s += data[i] * data[i];
  const rms = Math.sqrt(s / data.length) || 1;
  const k = target / rms;
  for (let i = 0; i < data.length; i++) data[i] *= k;
}

function peakNormalize(data, target) {
  let p = 0;
  for (let i = 0; i < data.length; i++) {
    const a = Math.abs(data[i]);
    if (a > p) p = a;
  }
  const k = p > 0 ? target / p : 1;
  for (let i = 0; i < data.length; i++) data[i] *= k;
}

/** Generates `len` samples that loop seamlessly by cross-fading the overrun. */
function loopable(len, xf, gen, linear) {
  const raw = new Float32Array(len + xf);
  gen(raw);
  const out = raw.subarray(0, len).slice();
  for (let i = 0; i < xf; i++) {
    const w = i / xf;
    const a = linear ? w : Math.sin((w * Math.PI) / 2);
    const b = linear ? 1 - w : Math.cos((w * Math.PI) / 2);
    out[i] = raw[i] * a + raw[len + i] * b;
  }
  return out;
}

function monoBuffer(ctx, data) {
  const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
  b.getChannelData(0).set(data);
  return b;
}

function buildCache(ctx) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 3);
  const xf = Math.floor(sr * 0.05);

  const white = loopable(len, xf, (d) => {
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  });
  rmsNormalize(white, 0.3);

  const pink = loopable(len, xf, (d) => {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }
  });
  rmsNormalize(pink, 0.3);

  const brown = loopable(len, xf, (d) => {
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last;
    }
  }, true);
  rmsNormalize(brown, 0.3);

  // Sparse random pops: fire crackle, electrical arcing, debris.
  const crackle = new Float32Array(Math.floor(sr * 4));
  {
    let i = 0;
    const meanGap = sr * 0.0055;
    while (i < crackle.length) {
      i += 1 + Math.floor(-Math.log(1 - Math.random()) * meanGap);
      if (i >= crackle.length) break;
      const amp = (Math.random() < 0.5 ? -1 : 1) * (0.15 + 0.85 * Math.pow(Math.random(), 2.2));
      const L = 6 + Math.floor(Math.random() * 70);
      const tau = L / 3;
      for (let k = 0; k < L && i + k < crackle.length; k++) {
        crackle[i + k] += amp * Math.exp(-k / tau) * (k & 1 ? -0.7 : 1);
      }
    }
    peakNormalize(crackle, 0.95);
  }

  const curves = new Map();
  const cache = {
    sampleRate: sr,
    white: monoBuffer(ctx, white),
    pink: monoBuffer(ctx, pink),
    brown: monoBuffer(ctx, brown),
    crackle: monoBuffer(ctx, crackle),
    _ir: new Map(),
    /** Soft-clip curve: drive k (0 = linear). Cached. */
    curve(k) {
      const key = Math.round(k * 100);
      let c = curves.get(key);
      if (!c) {
        const n = 1024;
        c = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const x = (i / (n - 1)) * 2 - 1;
          c[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
        }
        curves.set(key, c);
      }
      return c;
    },
    /** Procedural stereo reverb impulse response, cached by parameters. */
    ir(ctxArg, dur = 2.4, bright = 0.85, dark = 0.12, gated = false) {
      const key = `${dur}|${bright}|${dark}|${gated}`;
      let b = this._ir.get(key);
      if (!b) {
        b = makeIR(ctxArg, dur, bright, dark, gated);
        this._ir.set(key, b);
      }
      return b;
    },
  };
  return cache;
}

function makeIR(ctx, dur, bright, dark, gated) {
  const sr = ctx.sampleRate;
  const len = Math.max(64, Math.floor(sr * dur));
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let y = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      let env;
      if (gated) {
        // Flat-ish body that is chopped off: classic gated reverb.
        env = p < 0.7 ? 1 - p * 0.35 : Math.max(0, (1 - p) / 0.3) * 0.75;
      } else {
        env = Math.exp(-6.9 * p) * (p < 0.004 ? p / 0.004 : 1);
      }
      const c = bright + (dark - bright) * p; // progressively darker tail
      y += c * (Math.random() * 2 - 1 - y);
      d[i] = y * env;
    }
    if (!gated) {
      // A few early reflections, decorrelated between channels.
      for (let k = 0; k < 7; k++) {
        const at = Math.floor(sr * (0.007 + Math.random() * 0.07));
        if (at < len) d[at] += (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.45) * (1 - k / 9);
      }
    }
  }
  return buf;
}

/** Switch an AudioParam to k-rate automation where supported (no-op otherwise). */
export function krate(param) {
  try {
    if (param && 'automationRate' in param) param.automationRate = 'k-rate';
  } catch (e) {
    /* not allowed for this param */
  }
  return param;
}

// ---------------------------------------------------------------------------
// Synth: a tiny node-graph builder that tracks everything it creates so a
// one-shot voice can be cleaned up (disconnected) when its last source ends.
// ---------------------------------------------------------------------------
export class Synth {
  constructor(ctx, out, t, cache) {
    this.ctx = ctx;
    this.out = out;
    this.t = t;
    this.c = cache || getCache(ctx);
    this.nodes = [];
    this.srcs = [];
    this.end = t;
    this.last = null;
    this._done = false;
  }

  _n(n) {
    this.nodes.push(n);
    return n;
  }

  _stop(s, t1) {
    s.stop(t1);
    if (t1 >= this.end) {
      this.end = t1;
      this.last = s;
    }
  }

  /** Oscillator started at t0; stopped after dur seconds (omit dur = runs until stopAll). */
  osc(type, f, t0 = this.t, dur) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.start(t0);
    if (dur != null) this._stop(o, t0 + dur);
    this.srcs.push(o);
    return this._n(o);
  }

  /** Looping cached noise buffer ('white' | 'pink' | 'brown' | 'crackle'). */
  noise(kind = 'white', t0 = this.t, dur, rate = 1) {
    const s = this.ctx.createBufferSource();
    const b = this.c[kind] || this.c.white;
    s.buffer = b;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(t0, Math.random() * (b.duration - 0.1));
    if (dur != null) this._stop(s, t0 + dur);
    this.srcs.push(s);
    return this._n(s);
  }

  g(v = 0) {
    const n = this.ctx.createGain();
    n.gain.value = v;
    return this._n(n);
  }

  f(type, freq, q = 0.707) {
    const n = this.ctx.createBiquadFilter();
    n.type = type;
    // Coefficients once per render quantum: half the CPU of a-rate sweeps, inaudible here.
    krate(n.frequency);
    krate(n.Q);
    n.frequency.value = freq;
    n.Q.value = q;
    return this._n(n);
  }

  /** One-shot playback of a cached AudioBuffer into `to` (default S.out). */
  buf(buffer, t0 = this.t, rate = 1, to = this.out) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    s.connect(to);
    s.start(t0);
    this._stop(s, t0 + buffer.duration / rate + 0.01);
    this.srcs.push(s);
    return this._n(s);
  }

  ws(k = 2, os = 'none') {
    const n = this.ctx.createWaveShaper();
    n.curve = this.c.curve(k);
    n.oversample = os;
    return this._n(n);
  }

  pan(v = 0) {
    if (!this.ctx.createStereoPanner) return this.g(1);
    const n = this.ctx.createStereoPanner();
    n.pan.value = v;
    return this._n(n);
  }

  dl(time, max = 1) {
    const n = this.ctx.createDelay(max);
    n.delayTime.value = time;
    return this._n(n);
  }

  /** Connect nodes in series; returns the last one. */
  ch(...ns) {
    for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]);
    return ns[ns.length - 1];
  }

  /** 0 -> peak (linear, a sec) -> ~silence (exponential, d sec). */
  perc(param, t, peak, a, d) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + a);
    param.exponentialRampToValueAtTime(Math.max(Math.abs(peak) * 1e-4, 1e-6), t + a + d);
  }

  exp(param, t0, v0, t1, v1) {
    param.setValueAtTime(Math.max(v0, 1e-5), t0);
    param.exponentialRampToValueAtTime(Math.max(v1, 1e-5), t1);
  }

  lin(param, t0, v0, t1, v1) {
    param.setValueAtTime(v0, t0);
    param.linearRampToValueAtTime(v1, t1);
  }

  /** Oscillator -> depth gain -> target AudioParam. */
  lfo(type, rate, depth, target, t0 = this.t, dur) {
    const o = this.osc(type, rate, t0, dur);
    const g = this.g(depth);
    o.connect(g);
    g.connect(target);
    return { o, g };
  }

  /** Registers cleanup when the last-ending source finishes. */
  onEnd(cb) {
    const fire = () => {
      if (this._done) return;
      this._done = true;
      this.dispose();
      if (cb) cb();
    };
    const s = this.last || this.srcs[this.srcs.length - 1];
    if (s) s.onended = fire;
    else setTimeout(fire, 50);
    return fire;
  }

  /** Stop every source at time t (used for voice stealing / loop release). */
  stopAll(t) {
    for (const s of this.srcs) {
      try {
        s.stop(t);
      } catch (e) {
        /* already stopped */
      }
    }
    this.end = Math.min(this.end, t);
  }

  dispose() {
    for (const s of this.srcs) s.onended = null;
    for (const n of this.nodes) {
      try {
        n.disconnect();
      } catch (e) {
        /* ignore */
      }
    }
    this.nodes.length = 0;
    this.srcs.length = 0;
  }
}

/** Helper: filtered noise burst with a percussive envelope. */
export function nz(S, o) {
  const t = o.t ?? S.t;
  const a = o.a ?? 0.002;
  const d = o.d ?? 0.2;
  const src = S.noise(o.k || 'white', t, a + d * 0.85 + 0.01, o.rate || 1);
  let node = src;
  if (o.ft) {
    const fl = S.f(o.ft, o.f, o.q ?? 0.707);
    if (o.f1) S.exp(fl.frequency, t, o.f, t + (o.fs ?? a + d), o.f1);
    src.connect(fl);
    node = fl;
  }
  const g = S.g(0);
  S.perc(g.gain, t, o.pk ?? 0.5, a, d);
  node.connect(g);
  g.connect(o.to || S.out);
  return g;
}

/** Helper: oscillator tone with optional exponential pitch sweep + percussive envelope. */
export function tone(S, o) {
  const t = o.t ?? S.t;
  const a = o.a ?? 0.002;
  const d = o.d ?? 0.2;
  const os = S.osc(o.type || 'sine', o.f, t, a + d * 0.85 + 0.01);
  if (o.f1) {
    krate(os.frequency);
    S.exp(os.frequency, t, o.f, t + (o.fs ?? a + d), o.f1);
  }
  if (o.detune) os.detune.value = o.detune;
  const g = S.g(0);
  S.perc(g.gain, t, o.pk ?? 0.5, a, d);
  let node = os;
  if (o.ft) {
    const fl = S.f(o.ft, o.ff, o.q ?? 0.707);
    os.connect(fl);
    node = fl;
  }
  node.connect(g);
  g.connect(o.to || S.out);
  return { os, g };
}

/** Helper: inharmonic sine partials (metal, bells). */
export function metal(S, o) {
  const t = o.t ?? S.t;
  const ratios = o.ratios || [1, 1.47, 2.09, 2.76, 3.52];
  const dec = o.d ?? 0.3;
  const g = S.g(1);
  g.connect(o.to || S.out);
  for (let i = 0; i < ratios.length; i++) {
    const d = Array.isArray(dec) ? dec[i] ?? dec[dec.length - 1] : dec / (1 + i * 0.35);
    const amp = (o.pk ?? 0.3) / (1 + i * (o.tilt ?? 0.4));
    tone(S, { t, f: o.f * ratios[i], pk: amp, a: o.a ?? 0.001, d, to: g });
  }
  return g;
}

/** Helper: two-operator FM tone. */
export function fm(S, o) {
  const t = o.t ?? S.t;
  const a = o.a ?? 0.002;
  const d = o.d ?? 0.3;
  const dur = a + d + 0.02;
  const car = S.osc(o.type || 'sine', o.fc, t, dur);
  const mod = S.osc('sine', o.fm, t, dur);
  const mg = S.g(0);
  mg.gain.setValueAtTime(o.idx, t);
  mg.gain.exponentialRampToValueAtTime(Math.max(o.idx1 ?? 1, 1e-3), t + (o.is ?? a + d));
  if (o.fc1) S.exp(car.frequency, t, o.fc, t + (o.fs ?? a + d), o.fc1);
  if (o.fm1) S.exp(mod.frequency, t, o.fm, t + (o.fs ?? a + d), o.fm1);
  mod.connect(mg);
  mg.connect(car.frequency);
  const g = S.g(0);
  S.perc(g.gain, t, o.pk ?? 0.4, a, d);
  car.connect(g);
  g.connect(o.to || S.out);
  return { car, mod, g };
}
