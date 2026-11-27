// Procedural sound-effect library for Iron Perimeter.
// Every entry is a context-agnostic synth function `fn(S, p)` that builds a
// node graph with a Synth builder `S` (see dsp.js) into `S.out`, starting at
// `S.t`. `p.pitch` is the (randomized) pitch multiplier, `p.r()` a random fn.
//
// Per-sound config fields:
//   gain   – output level            max    – max concurrent instances
//   minInt – min ms between starts   pri    – priority 0..3 (stealing)
//   reverb – send to shared reverb   range  – distance-cull multiplier
//   cat    – 'game' | 'ui' (ui is unaffected by pause)
//   pv     – random pitch variance   group  – shared limit group
//   bus    – 'sfx' | 'voice'         dur    – nominal length (s)
//   burst  – starts allowed per minInt window
//   bake   – N: pre-render N variants to cached buffers at unlock (cheap playback for
//            frequently spammed sounds; live synthesis is used until baking finishes)

import { nz, tone, metal, fm } from './dsp.js';

const BASE = {
  gain: 0.7, max: 4, minInt: 30, pri: 1, reverb: 0, range: 1, cat: 'game',
  pv: 0.06, group: null, bus: 'sfx', dur: 1, burst: 1, bake: 0,
};

export const SFX = Object.create(null);
export const GROUP_LIMITS = { expl: 8, impact: 7, weapon_small: 9 };

function def(name, cfg, fn) {
  SFX[name] = Object.assign({ name }, BASE, cfg, { fn });
}

/** Rectangular-ish gain pulses: items = [[time, dur, amp], ...]. */
function pulses(param, items, atk = 0.004, rel = 0.02) {
  for (const [t0, d, a] of items) {
    param.setValueAtTime(0, t0);
    param.linearRampToValueAtTime(a, t0 + atk);
    param.setValueAtTime(a, t0 + Math.max(atk, d - rel));
    param.linearRampToValueAtTime(0, t0 + d);
  }
}

/** Short bell / chime note (sine partials). */
function chime(S, t, f, pk, d, to) {
  metal(S, { t, f, ratios: [1, 2, 3.01, 4.2], pk, d: [d, d * 0.6, d * 0.4, d * 0.25], tilt: 1.2, to });
}

/** Brass-like synth note: detuned saws through an enveloped lowpass. */
function brass(S, t, f, len, pk, to, bright = 1) {
  const lp = S.f('lowpass', 400, 2.2);
  lp.frequency.setValueAtTime(350, t);
  lp.frequency.linearRampToValueAtTime(3800 * bright, t + 0.035);
  lp.frequency.exponentialRampToValueAtTime(1500 * bright, t + Math.min(len, 0.25));
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pk, t + 0.02);
  g.gain.setValueAtTime(pk * 0.8, t + len);
  g.gain.exponentialRampToValueAtTime(0.0005, t + len + 0.18);
  for (const dt of [-7, 6]) {
    const o = S.osc('sawtooth', f, t, len + 0.2);
    o.detune.value = dt;
    o.connect(lp);
  }
  S.ch(lp, g, to || S.out);
}

// ===========================================================================
// TOWER WEAPONS
// ===========================================================================

def('mg', { gain: 0.42, max: 6, minInt: 35, pri: 0, reverb: 0.05, pv: 0.07, dur: 0.2, group: 'weapon_small', bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const n = 3 + (r() < 0.5 ? 1 : 0);
  const gap = 0.021 / Math.sqrt(P);
  const len = n * gap + 0.05;
  const sh = S.ws(3);
  sh.connect(S.out);
  const src = S.noise('white', t, len);
  const bp = S.f('bandpass', 1900 * P, 0.8);
  const hp = S.f('highpass', 5500, 0.7);
  const ng = S.g(0);
  src.connect(bp); src.connect(hp); bp.connect(ng); hp.connect(ng); ng.connect(sh);
  const o = S.osc('triangle', 170 * P, t, len);
  const og = S.g(0);
  o.connect(og); og.connect(sh);
  for (let i = 0; i < n; i++) {
    const tt = t + i * gap + (i ? (r() - 0.5) * 0.002 : 0);
    const amp = i === 0 ? 1 : 0.7 + 0.25 * r();
    ng.gain.setValueAtTime(0.0001, tt);
    ng.gain.linearRampToValueAtTime(amp * 1.3, tt + 0.0012);
    ng.gain.exponentialRampToValueAtTime(0.01, tt + gap * 0.82);
    og.gain.setValueAtTime(0.0001, tt);
    og.gain.linearRampToValueAtTime(amp * 1.0, tt + 0.0015);
    og.gain.exponentialRampToValueAtTime(0.004, tt + gap * 0.8);
    o.frequency.setValueAtTime(200 * P, tt);
    o.frequency.exponentialRampToValueAtTime(62 * P, tt + gap * 0.75);
  }
  nz(S, { t: t + (n - 1) * gap, k: 'pink', ft: 'bandpass', f: 1100, q: 0.6, pk: 0.18, a: 0.003, d: 0.09 });
});

def('cannon', { gain: 0.53, max: 5, minInt: 50, pri: 2, reverb: 0.22, range: 1.3, dur: 1.7, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(2.5);
  sh.connect(S.out);
  nz(S, { ft: 'highpass', f: 1500 * P, pk: 0.9, a: 0.0008, d: 0.05 });
  nz(S, { ft: 'lowpass', f: 4200 * P, f1: 280, fs: 0.3, pk: 1.0, a: 0.002, d: 0.35, to: sh });
  tone(S, { f: 135 * P, f1: 38 * P, fs: 0.28, pk: 1.1, a: 0.003, d: 0.9, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 1300 * P, f1: 140, fs: 0.6, pk: 1.0, a: 0.004, d: 1.2 });
  nz(S, { t: t + 0.04, k: 'pink', ft: 'lowpass', f: 650, f1: 180, fs: 1.2, pk: 0.3, a: 0.06, d: 1.4 });
  metal(S, { f: 210 * P, ratios: [1, 1.61, 2.37], pk: 0.08, d: [0.35, 0.25, 0.18] });
});

def('missile_launch', { gain: 0.77, max: 4, minInt: 60, reverb: 0.15, range: 1.2, dur: 1.2, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  nz(S, { ft: 'bandpass', f: 1300 * P, q: 1.0, pk: 0.8, a: 0.001, d: 0.06 });
  tone(S, { f: 240 * P, f1: 70 * P, fs: 0.09, pk: 0.6, a: 0.002, d: 0.14 });
  const src = S.noise('pink', t, 1.15, P);
  const bp = S.f('bandpass', 450 * P, 1.3);
  bp.frequency.setValueAtTime(450 * P, t);
  bp.frequency.exponentialRampToValueAtTime(3400 * P, t + 0.22);
  bp.frequency.exponentialRampToValueAtTime(800 * P, t + 1.1);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1.6, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.7, t + 0.3);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 1.12);
  S.ch(src, bp, g, S.out);
  nz(S, { k: 'brown', ft: 'lowpass', f: 1400 * P, f1: 250, fs: 0.9, pk: 0.8, a: 0.015, d: 0.9 });
  nz(S, { ft: 'highpass', f: 4500, pk: 0.25, a: 0.03, d: 0.7 });
  nz(S, { k: 'crackle', ft: 'bandpass', f: 2500, q: 0.7, pk: 0.35, a: 0.01, d: 0.6, rate: 1.4 });
});

def('tesla_charge', { gain: 0.42, max: 3, minInt: 80, pv: 0.04, dur: 0.6, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch, D = 0.5;
  const o1 = S.osc('sawtooth', 170 * P, t, D + 0.04);
  const o2 = S.osc('square', 172.5 * P, t, D + 0.04);
  S.exp(o1.frequency, t, 170 * P, t + D, 1250 * P);
  S.exp(o2.frequency, t, 172.5 * P, t + D, 1275 * P);
  const bp = S.f('bandpass', 900 * P, 1.6);
  S.exp(bp.frequency, t, 900 * P, t + D, 4200 * P);
  const am = S.g(0.55);
  const lf = S.lfo('square', 38, 0.45, am.gain, t, D + 0.04);
  S.exp(lf.o.frequency, t, 38, t + D, 140);
  const g = S.g(0);
  g.gain.setValueAtTime(0.02, t);
  g.gain.exponentialRampToValueAtTime(0.9, t + D);
  g.gain.linearRampToValueAtTime(0, t + D + 0.035);
  o1.connect(bp); o2.connect(bp);
  S.ch(bp, am, g, S.out);
  const c = S.noise('crackle', t, D + 0.04, 1.2);
  const hp = S.f('highpass', 2200, 0.7);
  const cg = S.g(0);
  cg.gain.setValueAtTime(0.01, t);
  cg.gain.exponentialRampToValueAtTime(0.6, t + D);
  cg.gain.linearRampToValueAtTime(0, t + D + 0.03);
  S.ch(c, hp, cg, S.out);
});

def('tesla_zap', { gain: 0.55, max: 4, minInt: 50, reverb: 0.12, range: 1.2, dur: 0.5, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const D = 0.3 + r() * 0.12;
  nz(S, { ft: 'highpass', f: 1600, pk: 1.2, a: 0.0005, d: 0.045 });
  tone(S, { f: 100, f1: 38, fs: 0.1, pk: 0.7, a: 0.002, d: 0.16 });
  const sh = S.ws(12);
  const pre = S.g(2.2);
  const o1 = S.osc('sawtooth', (88 + r() * 20) * P, t, D);
  const o2 = S.osc('square', (131 + r() * 25) * P, t, D);
  const cm = S.noise('crackle', t, D, 0.7);
  const cmg = S.g(900 * P);
  cm.connect(cmg); cmg.connect(o1.frequency); cmg.connect(o2.frequency);
  const bp = S.f('bandpass', 2300 * P, 0.7);
  const am = S.g(0.5);
  S.lfo('square', 27 + r() * 20, 0.5, am.gain, t, D);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.85, t + 0.003);
  g.gain.setValueAtTime(0.85, t + D * 0.35);
  g.gain.exponentialRampToValueAtTime(0.001, t + D);
  o1.connect(pre); o2.connect(pre);
  S.ch(pre, sh, bp, am, g, S.out);
  nz(S, { ft: 'highpass', f: 4500, pk: 0.5, a: 0.002, d: D, to: am });
  nz(S, { k: 'crackle', ft: 'highpass', f: 1500, pk: 0.9, a: 0.002, d: D + 0.05, rate: 1.3 });
});

def('laser_charge', { gain: 0.4, max: 3, minInt: 100, pv: 0.03, dur: 0.9, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch, D = 0.8;
  const g = S.g(0);
  g.connect(S.out);
  g.gain.setValueAtTime(0.01, t);
  g.gain.exponentialRampToValueAtTime(0.85, t + D);
  g.gain.linearRampToValueAtTime(0, t + D + 0.04);
  const o1 = S.osc('sine', 220 * P, t, D + 0.05);
  const o2 = S.osc('triangle', 331 * P, t, D + 0.05);
  S.exp(o1.frequency, t, 220 * P, t + D, 1760 * P);
  S.exp(o2.frequency, t, 331 * P, t + D, 2648 * P);
  const v = S.osc('sine', 5, t, D + 0.05);
  S.exp(v.frequency, t, 5, t + D, 24);
  const vg = S.g(0);
  vg.gain.setValueAtTime(0, t);
  vg.gain.linearRampToValueAtTime(70 * P, t + D);
  v.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency);
  const og1 = S.g(0.5), og2 = S.g(0.25);
  S.ch(o1, og1, g); S.ch(o2, og2, g);
  const n = S.noise('pink', t, D + 0.05);
  const bp = S.f('bandpass', 400, 3);
  S.exp(bp.frequency, t, 400, t + D, 6000);
  S.ch(n, bp, S.g(0.9), g);
  const sub = S.osc('sine', 55 * P, t, D + 0.05);
  S.exp(sub.frequency, t, 55 * P, t + D, 110 * P);
  S.ch(sub, S.g(0.5), g);
  const c = S.noise('crackle', t, D + 0.05, 1.5);
  const hp = S.f('highpass', 3500);
  const cg = S.g(0);
  cg.gain.setValueAtTime(0, t);
  cg.gain.linearRampToValueAtTime(0.5, t + D);
  S.ch(c, hp, cg, g);
});

def('laser_fire', { gain: 0.53, max: 4, minInt: 60, pri: 2, reverb: 0.25, range: 1.3, dur: 1.3, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(3);
  sh.connect(S.out);
  fm(S, { fc: 1700 * P, fc1: 160 * P, fm: 650 * P, fm1: 120 * P, idx: 2600, idx1: 40, fs: 0.14, is: 0.16, pk: 0.45, a: 0.001, d: 0.22 });
  const bg = S.g(0);
  S.perc(bg.gain, t, 0.45, 0.006, 0.85);
  const lp = S.f('lowpass', 2600 * P, 5);
  S.exp(lp.frequency, t, 2600 * P, t + 0.75, 260 * P);
  for (const [f, typ] of [[82, 'sawtooth'], [82.7, 'sawtooth'], [123.5, 'square']]) {
    const o = S.osc(typ, f * P, t, 0.9);
    S.exp(o.frequency, t, f * P * 1.5, t + 0.12, f * P);
    o.connect(lp);
  }
  S.ch(lp, bg, sh);
  tone(S, { f: 100 * P, f1: 34 * P, fs: 0.4, pk: 0.9, a: 0.003, d: 0.65, to: sh });
  nz(S, { ft: 'highpass', f: 5200, pk: 0.35, a: 0.01, d: 1.0 });
  nz(S, { k: 'crackle', ft: 'highpass', f: 2400, pk: 0.6, a: 0.02, d: 1.0, rate: 1.1 });
});

def('artillery_fire', { gain: 0.52, max: 4, minInt: 80, pri: 2, reverb: 0.4, range: 1.7, dur: 2.8 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(2);
  sh.connect(S.out);
  nz(S, { ft: 'lowpass', f: 2600 * P, f1: 500, fs: 0.12, pk: 1.1, a: 0.001, d: 0.14, to: sh });
  tone(S, { f: 88 * P, f1: 26 * P, fs: 0.5, pk: 1.2, a: 0.006, d: 1.6, to: sh });
  tone(S, { type: 'triangle', f: 176 * P, f1: 52 * P, fs: 0.3, pk: 0.35, a: 0.004, d: 0.6, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 520 * P, f1: 90, fs: 2.0, pk: 1.1, a: 0.01, d: 2.6 });
  // Echo off distant terrain.
  nz(S, { t: t + 0.34, k: 'brown', ft: 'lowpass', f: 700, f1: 150, fs: 1, pk: 0.4, a: 0.02, d: 1.3 });
  nz(S, { t: t + 0.05, k: 'pink', ft: 'lowpass', f: 1200, f1: 300, fs: 2, pk: 0.18, a: 0.05, d: 2.0 });
});

def('flame', { gain: 0.55, max: 4, minInt: 70, dur: 0.85, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch, D = 0.75;
  const src = S.noise('pink', t, D + 0.02, 0.9 * P);
  const lp = S.f('lowpass', 900 * P, 0.9);
  lp.frequency.setValueAtTime(900 * P, t);
  lp.frequency.exponentialRampToValueAtTime(2800 * P, t + 0.07);
  lp.frequency.exponentialRampToValueAtTime(1100 * P, t + D);
  const am = S.g(0.65);
  const m = S.noise('brown', t, D + 0.02, 3);
  const mg = S.g(0.9);
  m.connect(mg); mg.connect(am.gain);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1.3, t + 0.035);
  g.gain.exponentialRampToValueAtTime(0.7, t + 0.35);
  g.gain.exponentialRampToValueAtTime(0.001, t + D);
  S.ch(src, lp, am, g, S.out);
  nz(S, { k: 'brown', ft: 'lowpass', f: 350, pk: 1.0, a: 0.02, d: 0.5 });
  nz(S, { k: 'crackle', ft: 'highpass', f: 1600, pk: 0.6, a: 0.02, d: 0.6, rate: 1.6 });
  nz(S, { ft: 'bandpass', f: 3000, q: 0.8, pk: 0.4, a: 0.004, d: 0.12 });
});

// ===========================================================================
// ENEMY WEAPONS
// ===========================================================================

def('rifle', { gain: 0.38, max: 6, minInt: 40, pri: 0, reverb: 0.08, pv: 0.08, dur: 0.3, group: 'weapon_small', bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch;
  nz(S, { ft: 'bandpass', f: 1800 * P, q: 0.9, pk: 1.1, a: 0.0008, d: 0.07 });
  nz(S, { ft: 'highpass', f: 4500, pk: 0.45, a: 0.0005, d: 0.025 });
  tone(S, { type: 'triangle', f: 330 * P, f1: 90 * P, fs: 0.03, pk: 0.7, a: 0.001, d: 0.06 });
  nz(S, { t: t + 0.02, k: 'pink', ft: 'lowpass', f: 1500, pk: 0.14, a: 0.01, d: 0.25 });
});

def('enemy_cannon', { gain: 0.59, max: 4, minInt: 60, pri: 1, reverb: 0.2, range: 1.3, dur: 1.2, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(4);
  sh.connect(S.out);
  nz(S, { ft: 'bandpass', f: 2600 * P, q: 0.8, pk: 1.1, a: 0.0006, d: 0.08 });
  tone(S, { type: 'square', f: 170 * P, f1: 55 * P, fs: 0.15, pk: 0.4, a: 0.002, d: 0.35, ft: 'lowpass', ff: 1400, to: sh });
  tone(S, { f: 115 * P, f1: 44 * P, fs: 0.2, pk: 0.9, a: 0.002, d: 0.5, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 1700 * P, f1: 260, fs: 0.5, pk: 0.8, a: 0.003, d: 0.7 });
  metal(S, { f: 380 * P, ratios: [1, 1.42, 2.13], pk: 0.07, d: [0.2, 0.15, 0.1] });
});

def('enemy_rocket', { gain: 0.76, max: 4, minInt: 70, reverb: 0.1, range: 1.2, dur: 0.75, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  tone(S, { f: 320 * P, f1: 110 * P, fs: 0.07, pk: 0.45, a: 0.002, d: 0.09 });
  const src = S.noise('white', t, 0.7);
  const bp = S.f('bandpass', 1900 * P, 2);
  bp.frequency.setValueAtTime(1900 * P, t);
  bp.frequency.exponentialRampToValueAtTime(5200 * P, t + 0.12);
  bp.frequency.exponentialRampToValueAtTime(2300 * P, t + 0.65);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1.2, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.66);
  S.ch(src, bp, g, S.out);
  tone(S, { type: 'sawtooth', f: 700 * P, f1: 1150 * P, fs: 0.5, pk: 0.12, a: 0.02, d: 0.45, ft: 'lowpass', ff: 3000 });
  nz(S, { k: 'brown', ft: 'lowpass', f: 800, pk: 0.55, a: 0.01, d: 0.5 });
});

def('enemy_laser', { gain: 0.42, max: 4, minInt: 50, reverb: 0.1, dur: 0.35, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(3);
  const lp = S.f('lowpass', 4200, 1.5);
  const g = S.g(0);
  S.perc(g.gain, t, 0.7, 0.002, 0.22);
  const o1 = S.osc('sawtooth', 2200 * P, t, 0.26);
  const o2 = S.osc('square', 2212 * P, t, 0.26);
  S.exp(o1.frequency, t, 2200 * P, t + 0.18, 230 * P);
  S.exp(o2.frequency, t, 2212 * P, t + 0.18, 236 * P);
  const lf = S.lfo('sine', 63, 180 * P, o1.frequency, t, 0.26);
  lf.g.connect(o2.frequency);
  o1.connect(sh); o2.connect(sh);
  S.ch(sh, lp, g, S.out);
  nz(S, { ft: 'highpass', f: 6000, pk: 0.18, a: 0.001, d: 0.15 });
});

// ===========================================================================
// IMPACTS / EXPLOSIONS
// ===========================================================================

def('hit_metal', { gain: 0.4, max: 5, minInt: 25, pri: 0, pv: 0.1, dur: 0.35, group: 'impact', burst: 2, bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const base = 1900 * P * (0.85 + 0.3 * r());
  metal(S, { f: base, ratios: [1, 1.38, 2.11, 2.69, 3.4], pk: 0.4, d: [0.16, 0.12, 0.09, 0.07, 0.05] });
  nz(S, { ft: 'highpass', f: 3000, pk: 0.8, a: 0.0005, d: 0.02 });
  nz(S, { ft: 'bandpass', f: 700 * P, q: 3, pk: 0.45, a: 0.001, d: 0.06 });
  if (r() < 0.25) tone(S, { t: t + 0.01, f: 3300 * P, f1: 1700 * P, fs: 0.25, pk: 0.1, a: 0.01, d: 0.24 });
});

def('impact_small', { gain: 0.5, max: 5, minInt: 30, pri: 0, dur: 0.35, group: 'impact', burst: 2, bake: 3 }, (S, p) => {
  const P = p.pitch;
  nz(S, { k: 'brown', ft: 'lowpass', f: 1500 * P, f1: 400, fs: 0.15, pk: 1.0, a: 0.001, d: 0.18 });
  tone(S, { f: 150 * P, f1: 55 * P, fs: 0.08, pk: 0.8, a: 0.001, d: 0.12 });
  nz(S, { ft: 'bandpass', f: 2500 * P, q: 0.7, pk: 0.4, a: 0.0005, d: 0.04 });
  nz(S, { k: 'crackle', ft: 'bandpass', f: 3000, q: 0.8, pk: 0.3, a: 0.01, d: 0.22 });
});

def('explosion_small', { gain: 0.47, max: 6, minInt: 30, pri: 1, reverb: 0.22, range: 1.25, dur: 1.0, group: 'expl', burst: 3, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(3);
  sh.connect(S.out);
  nz(S, { ft: 'highpass', f: 1000 * P, pk: 0.8, a: 0.0006, d: 0.05 });
  tone(S, { f: 115 * P, f1: 38 * P, fs: 0.2, pk: 1.0, a: 0.002, d: 0.5, to: sh });
  nz(S, { ft: 'lowpass', f: 3600 * P, f1: 300, fs: 0.35, pk: 0.9, a: 0.002, d: 0.45, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 750 * P, f1: 150, fs: 0.7, pk: 0.9, a: 0.004, d: 0.8 });
  nz(S, { t: t + 0.03, k: 'crackle', ft: 'highpass', f: 1500, pk: 0.45, a: 0.02, d: 0.5 });
});

def('explosion_medium', { gain: 0.49, max: 6, minInt: 45, pri: 2, reverb: 0.3, range: 1.4, dur: 1.8, group: 'expl', burst: 3, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(2.5);
  sh.connect(S.out);
  nz(S, { ft: 'highpass', f: 900 * P, pk: 0.9, a: 0.0006, d: 0.07 });
  tone(S, { f: 92 * P, f1: 30 * P, fs: 0.35, pk: 1.2, a: 0.003, d: 0.9, to: sh });
  nz(S, { ft: 'lowpass', f: 4200 * P, f1: 240, fs: 0.6, pk: 1.0, a: 0.002, d: 0.8, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 620 * P, f1: 100, fs: 1.2, pk: 1.1, a: 0.006, d: 1.5 });
  nz(S, { t: t + 0.05, k: 'crackle', ft: 'bandpass', f: 2500, q: 0.6, pk: 0.6, a: 0.03, d: 1.0, rate: 0.9 });
  nz(S, { t: t + 0.08, k: 'pink', ft: 'lowpass', f: 1200, f1: 300, fs: 0.8, pk: 0.35, a: 0.03, d: 0.9 });
});

def('explosion_large', { gain: 0.49, max: 4, minInt: 80, pri: 2, reverb: 0.4, range: 1.7, dur: 2.8, group: 'expl', burst: 2, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(2);
  sh.connect(S.out);
  nz(S, { ft: 'highpass', f: 700 * P, pk: 1.0, a: 0.0006, d: 0.09 });
  tone(S, { f: 62 * P, f1: 20 * P, fs: 1.0, pk: 1.3, a: 0.008, d: 1.8, to: sh });
  tone(S, { type: 'triangle', f: 124 * P, f1: 40 * P, fs: 0.5, pk: 0.5, a: 0.004, d: 0.8, to: sh });
  nz(S, { ft: 'lowpass', f: 5000 * P, f1: 200, fs: 1.0, pk: 1.1, a: 0.002, d: 1.3, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 460 * P, f1: 70, fs: 2.2, pk: 1.3, a: 0.01, d: 2.6 });
  nz(S, { t: t + 0.02, k: 'pink', ft: 'bandpass', f: 420, q: 0.5, pk: 0.45, a: 0.05, d: 1.6 });
  nz(S, { t: t + 0.1, k: 'crackle', ft: 'bandpass', f: 3000, q: 0.5, pk: 0.75, a: 0.05, d: 2.0 });
  nz(S, { t: t + 0.3, k: 'crackle', ft: 'lowpass', f: 1300, pk: 0.5, a: 0.1, d: 1.8, rate: 0.6 });
});

def('explosion_huge', { gain: 0.53, max: 2, minInt: 250, pri: 3, reverb: 0.5, range: 3, dur: 4.2, pv: 0.04, group: 'expl' }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(2);
  sh.connect(S.out);
  nz(S, { ft: 'highpass', f: 500, pk: 1.1, a: 0.001, d: 0.16 });
  tone(S, { f: 50 * P, f1: 16 * P, fs: 2.5, pk: 1.4, a: 0.012, d: 3.6, to: sh });
  tone(S, { t: t + 0.18, f: 72 * P, f1: 24 * P, fs: 1.2, pk: 0.9, a: 0.01, d: 1.6, to: sh });
  nz(S, { ft: 'lowpass', f: 6000, f1: 150, fs: 2.0, pk: 1.1, a: 0.003, d: 2.2, to: sh });
  // Rumble with slow pulsing.
  const rb = S.noise('brown', t, 4.0);
  const rlp = S.f('lowpass', 380, 0.8);
  S.exp(rlp.frequency, t, 380, t + 3.6, 60);
  const ram = S.g(0.75);
  S.lfo('sine', 6.5, 0.25, ram.gain, t, 4.0);
  const rg = S.g(0);
  S.perc(rg.gain, t, 1.4, 0.06, 3.8);
  S.ch(rb, rlp, ram, rg, S.out);
  nz(S, { k: 'pink', ft: 'lowpass', f: 2600, f1: 200, fs: 3, pk: 0.6, a: 0.1, d: 3.2 });
  nz(S, { t: t + 0.2, k: 'crackle', ft: 'bandpass', f: 2000, q: 0.5, pk: 0.65, a: 0.2, d: 3.0 });
});

def('infantry_die', { gain: 0.4, max: 4, minInt: 60, pv: 0.12, dur: 0.5, burst: 2, bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const f0 = 165 * P;
  const D = 0.26 + r() * 0.08;
  const o = S.osc('sawtooth', f0, t, D + 0.03);
  o.frequency.setValueAtTime(f0 * 1.08, t);
  o.frequency.linearRampToValueAtTime(f0, t + 0.04);
  o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + D);
  S.lfo('sine', 7, f0 * 0.03, o.frequency, t, D + 0.03);
  const vowels = [[650, 1080, 2650], [730, 1090, 2440], [520, 920, 2400]];
  const v = vowels[Math.floor(r() * 3)];
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.9, t + 0.018);
  g.gain.setValueAtTime(0.9, t + 0.06);
  g.gain.exponentialRampToValueAtTime(0.001, t + D);
  const mix = S.g(1);
  for (const [f, q, a] of [[v[0], 6, 1], [v[1], 8, 0.6], [v[2], 10, 0.25]]) {
    const bp = S.f('bandpass', f * (0.95 + 0.1 * r()), q);
    o.connect(bp);
    S.ch(bp, S.g(a * 2.6), mix);
  }
  S.ch(mix, g, S.out);
  nz(S, { k: 'pink', ft: 'bandpass', f: 1400, q: 1, pk: 0.15, a: 0.01, d: 0.18, to: g });
  const tt = t + 0.1 + r() * 0.08;
  nz(S, { t: tt, k: 'brown', ft: 'lowpass', f: 500, pk: 0.7, a: 0.002, d: 0.18 });
  tone(S, { t: tt, f: 95, f1: 45, fs: 0.08, pk: 0.5, a: 0.002, d: 0.14 });
});

def('electrocute', { gain: 0.6, max: 4, minInt: 80, dur: 0.85, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r, D = 0.7;
  nz(S, { ft: 'highpass', f: 2000, pk: 0.8, a: 0.0005, d: 0.03 });
  const sh = S.ws(10);
  const pre = S.g(2);
  const o1 = S.osc('square', 58 * P, t, D + 0.02);
  const o2 = S.osc('sawtooth', 117 * P, t, D + 0.02);
  o1.connect(pre); o2.connect(pre);
  const bp = S.f('bandpass', 1400, 0.7);
  const am = S.g(0.4);
  S.lfo('square', 17 + r() * 6, 0.4, am.gain, t, D + 0.02);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.7, t + 0.01);
  g.gain.setValueAtTime(0.6, t + 0.4);
  g.gain.exponentialRampToValueAtTime(0.001, t + D);
  S.ch(pre, sh, bp, am, g, S.out);
  nz(S, { k: 'crackle', ft: 'highpass', f: 2000, pk: 0.8, a: 0.005, d: D, rate: 1.6 });
  nz(S, { ft: 'highpass', f: 6000, pk: 0.22, a: 0.01, d: 0.6 });
});

def('shield_hit', { gain: 0.45, max: 4, minInt: 50, reverb: 0.15, dur: 0.6, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  fm(S, { fc: 420 * P, fm: 420 * 2.71 * P, idx: 900, idx1: 20, is: 0.4, pk: 0.5, a: 0.002, d: 0.45 });
  const o = S.osc('sine', 1250 * P, t, 0.55);
  S.lfo('sine', 9, 30, o.frequency, t, 0.55);
  const og = S.g(0);
  S.perc(og.gain, t, 0.25, 0.004, 0.5);
  S.ch(o, og, S.out);
  nz(S, { ft: 'bandpass', f: 2600 * P, f1: 900, fs: 0.25, q: 3, pk: 0.7, a: 0.002, d: 0.25 });
  tone(S, { f: 160 * P, f1: 80 * P, fs: 0.1, pk: 0.4, a: 0.002, d: 0.12 });
});

// ===========================================================================
// BUILDING / UI
// ===========================================================================

def('build_place', { gain: 0.47, max: 3, minInt: 80, cat: 'ui', reverb: 0.12, dur: 0.9, pv: 0.04, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(2);
  sh.connect(S.out);
  tone(S, { f: 125 * P, f1: 50 * P, fs: 0.12, pk: 1.0, a: 0.002, d: 0.25, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 900, pk: 1.0, a: 0.001, d: 0.2 });
  metal(S, { f: 310 * P, ratios: [1, 1.53, 2.27, 2.9], pk: 0.28, d: [0.25, 0.18, 0.12, 0.09] });
  nz(S, { ft: 'bandpass', f: 3000, q: 1, pk: 0.6, a: 0.0005, d: 0.02 });
  // latch
  const tl = t + 0.13;
  nz(S, { t: tl, ft: 'highpass', f: 2500, pk: 0.45, a: 0.0005, d: 0.02 });
  metal(S, { t: tl, f: 900 * P, ratios: [1, 1.71], pk: 0.15, d: 0.08 });
  tone(S, { t: tl, f: 210 * P, f1: 100 * P, fs: 0.05, pk: 0.45, a: 0.001, d: 0.06 });
  // hydraulic hiss
  const th = t + 0.18;
  const hs = S.noise('white', th, 0.6);
  const hhp = S.f('highpass', 2500, 0.7);
  const hbp = S.f('bandpass', 6000, 0.7);
  S.exp(hbp.frequency, th, 6000, th + 0.5, 2800);
  const hg = S.g(0);
  hg.gain.setValueAtTime(0, th);
  hg.gain.linearRampToValueAtTime(0.55, th + 0.04);
  hg.gain.exponentialRampToValueAtTime(0.001, th + 0.58);
  S.ch(hs, hhp, hbp, hg, S.out);
  nz(S, { t: t + 0.62, k: 'brown', ft: 'lowpass', f: 500, pk: 0.45, a: 0.002, d: 0.12 });
});

def('build_complete', { gain: 0.5, max: 2, minInt: 150, cat: 'ui', reverb: 0.18, pv: 0.0, dur: 1.1 }, (S, p) => {
  const t = S.t;
  nz(S, { ft: 'highpass', f: 2000, pk: 0.55, a: 0.0005, d: 0.015 });
  tone(S, { f: 300, f1: 140, fs: 0.06, pk: 0.55, a: 0.001, d: 0.07 });
  nz(S, { t: t + 0.07, ft: 'highpass', f: 2600, pk: 0.4, a: 0.0005, d: 0.015 });
  tone(S, { t: t + 0.07, f: 260, f1: 120, fs: 0.05, pk: 0.4, a: 0.001, d: 0.06 });
  metal(S, { t: t + 0.07, f: 1200, ratios: [1, 1.5], pk: 0.12, d: 0.1 });
  chime(S, t + 0.16, 880, 0.35, 0.7);
  chime(S, t + 0.27, 1318.5, 0.32, 0.8);
});

def('sell', { gain: 0.5, max: 2, minInt: 120, cat: 'ui', reverb: 0.1, pv: 0.03, dur: 0.9 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const cs = S.noise('white', t, 0.16);
  const chp = S.f('highpass', 3000, 0.8);
  const cg = S.g(0);
  for (let i = 0; i < 4; i++) {
    const tt = t + i * 0.034;
    cg.gain.setValueAtTime(0, tt);
    cg.gain.linearRampToValueAtTime(0.6, tt + 0.0006);
    cg.gain.exponentialRampToValueAtTime(0.002, tt + 0.016);
  }
  S.ch(cs, chp, cg, S.out);
  const tk = S.osc('sine', 2400 * P, t, 0.16);
  const tg = S.g(0);
  for (let i = 0; i < 4; i++) {
    const tt = t + i * 0.034;
    tg.gain.setValueAtTime(0, tt);
    tg.gain.linearRampToValueAtTime(0.12, tt + 0.001);
    tg.gain.exponentialRampToValueAtTime(0.001, tt + 0.03);
  }
  S.ch(tk, tg, S.out);
  // drawer thunk
  nz(S, { t: t + 0.15, k: 'brown', ft: 'lowpass', f: 600, pk: 0.6, a: 0.002, d: 0.15 });
  tone(S, { t: t + 0.15, f: 140, f1: 70, fs: 0.1, pk: 0.4, a: 0.002, d: 0.1 });
  // "ching"
  metal(S, { t: t + 0.16, f: 2093 * P, ratios: [1, 1.5, 2.0, 2.76, 3.3], pk: 0.28, d: [0.6, 0.45, 0.35, 0.25, 0.2], tilt: 0.6 });
  metal(S, { t: t + 0.23, f: 2637 * P, ratios: [1, 1.5, 2.0, 2.76], pk: 0.2, d: [0.5, 0.35, 0.25, 0.2], tilt: 0.6 });
  nz(S, { t: t + 0.2, k: 'crackle', ft: 'highpass', f: 5000, pk: 0.3, a: 0.01, d: 0.25 });
});

def('upgrade', { gain: 0.5, max: 2, minInt: 150, cat: 'ui', reverb: 0.15, pv: 0.02, dur: 1.2 }, (S, p) => {
  const t = S.t, P = p.pitch, D = 0.45;
  const o = S.osc('sawtooth', 140 * P, t, D + 0.03);
  S.exp(o.frequency, t, 140 * P, t + D, 480 * P);
  const lp = S.f('lowpass', 1800, 4);
  const am = S.g(0.7);
  const lf = S.lfo('square', 35, 0.3, am.gain, t, D + 0.03);
  S.exp(lf.o.frequency, t, 35, t + D, 70);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5, t + 0.03);
  g.gain.setValueAtTime(0.5, t + D - 0.05);
  g.gain.linearRampToValueAtTime(0, t + D);
  S.ch(o, lp, am, g, S.out);
  tone(S, { type: 'square', f: 70 * P, f1: 240 * P, fs: D, pk: 0.18, a: 0.03, d: D, ft: 'lowpass', ff: 700 });
  tone(S, { t: t + D, f: 180, f1: 90, fs: 0.06, pk: 0.5, a: 0.001, d: 0.08 });
  nz(S, { t: t + D, ft: 'highpass', f: 2500, pk: 0.35, a: 0.0005, d: 0.015 });
  chime(S, t + D + 0.05, 1046.5, 0.3, 0.6);
  chime(S, t + D + 0.13, 1568, 0.28, 0.7);
});

def('repair', { gain: 0.57, max: 2, minInt: 200, cat: 'ui', pv: 0.05, dur: 0.5, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const N = 6, gap = 0.048;
  const len = N * gap + 0.05;
  const ns = S.noise('white', t, len);
  const hp = S.f('highpass', 3500, 0.8);
  const ng = S.g(0);
  S.ch(ns, hp, ng, S.out);
  const o = S.osc('sine', 3100 * P, t, len);
  const og = S.g(0);
  S.ch(o, og, S.out);
  for (let i = 0; i < N; i++) {
    const tt = t + i * gap + (i ? (r() - 0.5) * 0.006 : 0);
    ng.gain.setValueAtTime(0, tt);
    ng.gain.linearRampToValueAtTime(0.7, tt + 0.0005);
    ng.gain.exponentialRampToValueAtTime(0.002, tt + 0.014);
    o.frequency.setValueAtTime((i & 1 ? 2700 : 3100) * P, tt);
    og.gain.setValueAtTime(0, tt);
    og.gain.linearRampToValueAtTime(0.22, tt + 0.001);
    og.gain.exponentialRampToValueAtTime(0.001, tt + 0.035);
  }
  tone(S, { t: t + N * gap - 0.01, f: 620 * P, f1: 300, fs: 0.03, pk: 0.25, a: 0.001, d: 0.04 });
  metal(S, { t: t + N * gap, f: 800 * P, ratios: [1, 1.62, 2.4], pk: 0.18, d: 0.15 });
});

def('ui_click', { gain: 0.32, max: 3, minInt: 25, cat: 'ui', pv: 0.03, dur: 0.08, bake: 2 }, (S, p) => {
  const P = p.pitch;
  tone(S, { f: 2200 * P, f1: 1400 * P, fs: 0.03, pk: 0.5, a: 0.001, d: 0.04 });
  nz(S, { ft: 'highpass', f: 4000, pk: 0.4, a: 0.0004, d: 0.008 });
  tone(S, { type: 'triangle', f: 600 * P, pk: 0.25, a: 0.001, d: 0.03 });
});

def('ui_hover', { gain: 0.1, max: 2, minInt: 40, cat: 'ui', pv: 0.02, dur: 0.05, bake: 2 }, (S, p) => {
  tone(S, { f: 3200 * p.pitch, pk: 0.5, a: 0.002, d: 0.03 });
});

def('ui_error', { gain: 0.22, max: 1, minInt: 150, cat: 'ui', pv: 0.0, dur: 0.32 }, (S) => {
  const t = S.t;
  const lp = S.f('lowpass', 1400, 1);
  const g = S.g(0);
  pulses(g.gain, [[t, 0.11, 0.55], [t + 0.15, 0.13, 0.55]], 0.004, 0.015);
  for (const f of [150, 157.5]) {
    const o = S.osc('square', f, t, 0.3);
    o.connect(lp);
  }
  S.ch(lp, g, S.out);
});

def('ui_open', { gain: 0.4, max: 2, minInt: 60, cat: 'ui', pv: 0.03, dur: 0.22 }, (S, p) => {
  const t = S.t, P = p.pitch;
  tone(S, { f: 500 * P, f1: 1300 * P, fs: 0.1, pk: 0.4, a: 0.005, d: 0.15 });
  nz(S, { ft: 'bandpass', f: 1500, f1: 4000, fs: 0.12, q: 1.5, pk: 0.3, a: 0.03, d: 0.12 });
  nz(S, { t: t + 0.1, ft: 'highpass', f: 3500, pk: 0.25, a: 0.0005, d: 0.01 });
});

def('credits_tick', { gain: 0.14, max: 2, minInt: 40, cat: 'ui', pv: 0.02, dur: 0.03, bake: 2 }, (S, p) => {
  const t = S.t;
  const o = S.osc('sine', 2900 * p.pitch, t, 0.025);
  const g = S.g(0);
  S.perc(g.gain, t, 0.6, 0.0005, 0.018);
  S.ch(o, g, S.out);
});

def('wave_start', { gain: 0.42, max: 1, minInt: 800, pri: 3, reverb: 0.32, range: 99, pv: 0.0, dur: 1.55 }, (S) => {
  const t = S.t;
  const sh = S.ws(5);
  const bp = S.f('bandpass', 1100, 0.9);
  const hp = S.f('highpass', 300, 0.7);
  const g = S.g(0);
  const L = 0.62;
  const starts = [t, t + 0.78];
  pulses(g.gain, starts.map((s) => [s, L, 0.8]), 0.02, 0.09);
  const o1 = S.osc('sawtooth', 285, t, 1.45);
  const o2 = S.osc('square', 339, t, 1.45);
  for (const s of starts) {
    o1.frequency.setValueAtTime(250, s);
    o1.frequency.exponentialRampToValueAtTime(380, s + 0.07);
    o1.frequency.linearRampToValueAtTime(368, s + L);
    o2.frequency.setValueAtTime(298, s);
    o2.frequency.exponentialRampToValueAtTime(452, s + 0.07);
    o2.frequency.linearRampToValueAtTime(438, s + L);
  }
  const lf = S.lfo('sine', 7, 6, o1.frequency, t, 1.45);
  lf.g.connect(o2.frequency);
  const pre = S.g(0.9);
  o1.connect(pre); o2.connect(pre);
  S.ch(pre, sh, bp, hp, g, S.out);
});

def('alarm', { gain: 0.38, max: 1, minInt: 800, pri: 3, range: 99, pv: 0.0, dur: 0.8 }, (S) => {
  const t = S.t;
  const o = S.osc('square', 880, t, 0.72);
  const o2 = S.osc('triangle', 440, t, 0.72);
  const lp = S.f('lowpass', 3200, 0.8);
  const g = S.g(0);
  const items = [];
  for (let i = 0; i < 4; i++) {
    const tt = t + i * 0.17;
    const f = i & 1 ? 1175 : 880;
    o.frequency.setValueAtTime(f, tt);
    o2.frequency.setValueAtTime(f / 2, tt);
    items.push([tt, 0.11, 0.5]);
  }
  pulses(g.gain, items, 0.003, 0.01);
  o.connect(lp);
  S.ch(o2, S.g(0.6), lp);
  S.ch(lp, g, S.out);
});

def('power_down', { gain: 0.5, max: 1, minInt: 500, pri: 2, range: 99, pv: 0.0, dur: 1.9 }, (S) => {
  const t = S.t, D = 1.7;
  nz(S, { ft: 'highpass', f: 2200, pk: 0.5, a: 0.0005, d: 0.012 });
  tone(S, { f: 300, f1: 120, fs: 0.05, pk: 0.4, a: 0.001, d: 0.06 });
  const o = S.osc('sawtooth', 240, t, D + 0.05);
  S.exp(o.frequency, t, 240, t + D * 0.95, 26);
  const s = S.osc('sine', 120, t, D + 0.05);
  S.exp(s.frequency, t, 120, t + D * 0.95, 14);
  const lp = S.f('lowpass', 2400, 3);
  S.exp(lp.frequency, t, 2400, t + D, 150);
  const am = S.g(0.75);
  const lf = S.lfo('sine', 12, 0.25, am.gain, t, D + 0.05);
  S.exp(lf.o.frequency, t, 12, t + D, 2);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.7, t + 0.02);
  g.gain.setValueAtTime(0.7, t + 0.4);
  g.gain.exponentialRampToValueAtTime(0.001, t + D);
  o.connect(lp);
  S.ch(s, S.g(0.7), lp);
  S.ch(lp, am, g, S.out);
  nz(S, { k: 'pink', ft: 'bandpass', f: 1800, f1: 200, fs: 1.5, q: 2, pk: 0.3, a: 0.02, d: 1.5 });
});

def('power_up', { gain: 0.5, max: 1, minInt: 500, pri: 2, range: 99, pv: 0.0, dur: 1.7 }, (S) => {
  const t = S.t, D = 1.15;
  nz(S, { ft: 'highpass', f: 2200, pk: 0.45, a: 0.0005, d: 0.012 });
  const o = S.osc('sawtooth', 35, t, 1.65);
  S.exp(o.frequency, t, 35, t + D, 260);
  const s = S.osc('sine', 18, t, 1.65);
  S.exp(s.frequency, t, 18, t + D, 130);
  const lp = S.f('lowpass', 200, 3);
  S.exp(lp.frequency, t, 200, t + D, 3200);
  lp.frequency.exponentialRampToValueAtTime(900, t + 1.6);
  const g = S.g(0);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.6, t + D * 0.85);
  g.gain.setValueAtTime(0.6, t + D + 0.05);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.62);
  o.connect(lp);
  S.ch(s, S.g(0.7), lp);
  S.ch(lp, g, S.out);
  nz(S, { k: 'pink', ft: 'bandpass', f: 200, f1: 2000, fs: D, q: 2, pk: 0.25, a: D * 0.8, d: 0.3 });
  nz(S, { t: t + D, ft: 'highpass', f: 2500, pk: 0.4, a: 0.0005, d: 0.02 });
  tone(S, { t: t + D, f: 400, f1: 200, fs: 0.08, pk: 0.35, a: 0.001, d: 0.1 });
});

def('radar_online', { gain: 0.45, max: 1, minInt: 500, cat: 'ui', range: 99, pv: 0.0, dur: 1.2 }, (S) => {
  const t = S.t;
  const ns = S.noise('white', t, 0.36);
  const bp = S.f('bandpass', 2200, 0.6);
  const am = S.g(0.5);
  S.lfo('square', 45, 0.5, am.gain, t, 0.36);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.6, t + 0.01);
  g.gain.setValueAtTime(0.5, t + 0.28);
  g.gain.linearRampToValueAtTime(0, t + 0.34);
  S.ch(ns, bp, am, g, S.out);
  nz(S, { k: 'crackle', ft: 'highpass', f: 1500, pk: 0.5, a: 0.005, d: 0.33 });
  const tc = t + 0.4;
  const o = S.osc('square', 1200, tc, 0.32);
  const lp = S.f('lowpass', 3500, 1);
  const cg = S.g(0);
  const notes = [[0, 1200, 0.05], [0.07, 1600, 0.05], [0.14, 2400, 0.13]];
  for (const [dt, f] of notes) o.frequency.setValueAtTime(f, tc + dt);
  pulses(cg.gain, notes.map(([dt, , d]) => [tc + dt, d, 0.3]), 0.002, 0.01);
  S.ch(o, lp, cg, S.out);
  tone(S, { t: tc + 0.14, f: 2400, pk: 0.3, a: 0.002, d: 0.5 });
});

def('select', { gain: 0.3, max: 2, minInt: 60, cat: 'ui', pv: 0.03, dur: 0.14, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch;
  nz(S, { ft: 'bandpass', f: 2000, q: 1.2, pk: 0.35, a: 0.001, d: 0.03 });
  const o = S.osc('square', 1400 * P, t + 0.01, 0.09);
  o.frequency.setValueAtTime(1900 * P, t + 0.055);
  const bp = S.f('bandpass', 1800, 1.5);
  const g = S.g(0);
  pulses(g.gain, [[t + 0.01, 0.038, 0.6], [t + 0.055, 0.04, 0.6]], 0.002, 0.008);
  S.ch(o, bp, g, S.out);
});

// ===========================================================================
// SUPPORT POWERS / AMBIENT ONE-SHOTS
// ===========================================================================

def('jet_flyby', { gain: 0.85, max: 2, minInt: 300, pri: 2, reverb: 0.25, range: 3, pv: 0.05, dur: 3.3 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const dir = r() < 0.5 ? -1 : 1;
  const pk = t + 1.45;
  const env = S.g(0);
  env.gain.setValueAtTime(0.0005, t);
  env.gain.exponentialRampToValueAtTime(1.0, pk);
  env.gain.exponentialRampToValueAtTime(0.25, pk + 0.55);
  env.gain.exponentialRampToValueAtTime(0.0005, t + 3.2);
  const pn = S.pan(-0.9 * dir);
  if (pn.pan) {
    pn.pan.setValueAtTime(-0.9 * dir, t);
    pn.pan.linearRampToValueAtTime(-0.3 * dir, pk - 0.2);
    pn.pan.linearRampToValueAtTime(0.3 * dir, pk + 0.25);
    pn.pan.linearRampToValueAtTime(0.9 * dir, t + 3.2);
  }
  S.ch(env, pn, S.out);
  const roar = S.noise('pink', t, 3.25, P);
  const bp = S.f('bandpass', 1600 * P, 0.8);
  bp.frequency.setValueAtTime(1600 * P, t);
  bp.frequency.linearRampToValueAtTime(1350 * P, pk);
  bp.frequency.exponentialRampToValueAtTime(520 * P, pk + 0.6);
  bp.frequency.exponentialRampToValueAtTime(420 * P, t + 3.2);
  S.ch(roar, bp, S.g(1.3), env);
  const low = S.noise('brown', t, 3.25);
  S.ch(low, S.f('lowpass', 260), S.g(0.9), env);
  const wh = S.osc('sawtooth', 2250 * P, t, 3.25);
  wh.frequency.setValueAtTime(2250 * P, t);
  wh.frequency.linearRampToValueAtTime(2050 * P, pk - 0.1);
  wh.frequency.exponentialRampToValueAtTime(1150 * P, pk + 0.45);
  wh.frequency.linearRampToValueAtTime(1080 * P, t + 3.2);
  S.ch(wh, S.f('bandpass', 2000, 2), S.g(0.12), env);
  const sc = S.noise('white', t, 3.25);
  const scg = S.g(0);
  scg.gain.setValueAtTime(0, t);
  scg.gain.linearRampToValueAtTime(0.35, pk);
  scg.gain.linearRampToValueAtTime(0.02, pk + 0.6);
  S.ch(sc, S.f('highpass', 3000), scg, env);
});

def('bomb_whistle', { gain: 0.42, max: 3, minInt: 120, range: 2, pv: 0.06, dur: 1.6 }, (S, p) => {
  const t = S.t, P = p.pitch, D = 1.45;
  const o = S.osc('sine', 2000 * P, t, D + 0.05);
  S.exp(o.frequency, t, 2000 * P, t + D, 520 * P);
  S.lfo('sine', 6, 12, o.frequency, t, D + 0.05);
  const g = S.g(0);
  g.gain.setValueAtTime(0.02, t);
  g.gain.exponentialRampToValueAtTime(0.55, t + D - 0.1);
  g.gain.linearRampToValueAtTime(0, t + D);
  S.ch(o, g, S.out);
  const n = S.noise('pink', t, D + 0.05);
  const bp = S.f('bandpass', 2000 * P, 4);
  S.exp(bp.frequency, t, 2000 * P, t + D, 600 * P);
  S.ch(n, bp, S.g(0.35), g);
});

def('orbital_charge', { gain: 0.6, max: 1, minInt: 1000, pri: 3, range: 99, reverb: 0.2, pv: 0.0, dur: 3.1 }, (S) => {
  const t = S.t, D = 3.0;
  const master = S.g(0);
  master.gain.setValueAtTime(0, t);
  master.gain.linearRampToValueAtTime(1, t + D - 0.02);
  master.gain.linearRampToValueAtTime(0, t + D + 0.03);
  master.connect(S.out);
  const sh = S.ws(2);
  const lp = S.f('lowpass', 120, 5);
  S.exp(lp.frequency, t, 120, t + D, 1600);
  const am = S.g(0.6);
  const lf = S.lfo('sine', 2, 0.4, am.gain, t, D + 0.05);
  S.exp(lf.o.frequency, t, 2, t + D, 18);
  for (const f of [41, 41.6, 61.7]) {
    const o = S.osc('sawtooth', f, t, D + 0.05);
    o.connect(lp);
  }
  const dg = S.g(0);
  dg.gain.setValueAtTime(0.05, t);
  dg.gain.exponentialRampToValueAtTime(0.7, t + D);
  S.ch(lp, sh, am, dg, master);
  const w = S.osc('sine', 180, t, D + 0.05);
  S.exp(w.frequency, t, 180, t + D, 2600);
  const wg = S.g(0);
  wg.gain.setValueAtTime(0.01, t);
  wg.gain.exponentialRampToValueAtTime(0.25, t + D);
  S.ch(w, wg, master);
  fm(S, { fc: 600, fc1: 1400, fm: 900, fm1: 2100, idx: 50, idx1: 1500, fs: D, is: D, pk: 0.18, a: D * 0.9, d: 0.15, to: master });
  const n = S.noise('white', t, D + 0.05);
  const bp = S.f('bandpass', 300, 4);
  S.exp(bp.frequency, t, 300, t + D, 7000);
  const ng = S.g(0);
  ng.gain.setValueAtTime(0.01, t);
  ng.gain.exponentialRampToValueAtTime(0.6, t + D);
  S.ch(n, bp, ng, master);
});

def('orbital_fire', { gain: 0.57, max: 1, minInt: 1000, pri: 3, range: 99, reverb: 0.5, pv: 0.0, dur: 3.3 }, (S) => {
  const t = S.t;
  const sh = S.ws(3);
  sh.connect(S.out);
  nz(S, { ft: 'highpass', f: 400, pk: 1.1, a: 0.001, d: 0.22 });
  const lp = S.f('lowpass', 4000, 4);
  S.exp(lp.frequency, t, 4000, t + 2.6, 450);
  const am = S.g(0.75);
  S.lfo('sine', 13, 0.25, am.gain, t, 3.1);
  const bg = S.g(0);
  S.perc(bg.gain, t, 0.55, 0.01, 3.0);
  for (const f of [55, 55.4, 82.6, 110.3]) {
    const o = S.osc('sawtooth', f, t, 3.1);
    o.connect(lp);
  }
  S.ch(lp, am, bg, sh);
  tone(S, { f: 64, f1: 24, fs: 2.5, pk: 1.1, a: 0.01, d: 3.0, to: sh });
  tone(S, { f: 3500, f1: 300, fs: 2.5, pk: 0.22, a: 0.01, d: 2.5 });
  nz(S, { ft: 'highpass', f: 5500, pk: 0.45, a: 0.02, d: 2.8 });
  nz(S, { k: 'crackle', ft: 'highpass', f: 2500, pk: 0.65, a: 0.02, d: 2.6 });
});

def('thunder', { gain: 0.7, max: 2, minInt: 400, pri: 2, range: 99, reverb: 0.35, pv: 0.1, dur: 4.6 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const near = r() < 0.4;
  if (near) {
    nz(S, { ft: 'highpass', f: 1500, pk: 1.0, a: 0.001, d: 0.12 });
    nz(S, { k: 'crackle', ft: 'highpass', f: 2000, pk: 0.8, a: 0.003, d: 0.5 });
    tone(S, { f: 72 * P, f1: 30 * P, fs: 0.6, pk: 0.8, a: 0.004, d: 0.8 });
  }
  const src = S.noise('brown', t, 4.5, P);
  const lp = S.f('lowpass', near ? 700 : 350, 0.8);
  S.exp(lp.frequency, t, near ? 700 : 350, t + 4.2, 80);
  const g = S.g(0);
  const swells = 4 + Math.floor(r() * 3);
  let tt = t + (near ? 0.02 : 0.15 + r() * 0.3);
  g.gain.setValueAtTime(0, t);
  for (let i = 0; i < swells; i++) {
    const pkv = (i === 0 ? 1.4 : 0.6 + r() * 0.8) * (1 - i / (swells + 2));
    g.gain.setTargetAtTime(pkv, tt, 0.03 + r() * 0.05);
    const dd = 0.15 + r() * 0.35;
    g.gain.setTargetAtTime(pkv * 0.2, tt + dd, 0.25 + r() * 0.3);
    tt += dd + 0.15 + r() * 0.5;
    if (tt > t + 3.2) break;
  }
  g.gain.setTargetAtTime(0, Math.min(tt, t + 3.3), 0.35);
  S.ch(src, lp, g, S.out);
  nz(S, { k: 'pink', ft: 'lowpass', f: near ? 1500 : 600, f1: 150, fs: 3, pk: near ? 0.35 : 0.2, a: 0.05, d: 3.5 });
});

def('base_hit', { gain: 0.51, max: 3, minInt: 120, pri: 2, reverb: 0.25, range: 1.5, dur: 1.3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(2.5);
  sh.connect(S.out);
  tone(S, { f: 88 * P, f1: 34 * P, fs: 0.25, pk: 1.1, a: 0.002, d: 0.6, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 1000 * P, f1: 150, fs: 0.6, pk: 1.0, a: 0.002, d: 0.8 });
  nz(S, { ft: 'lowpass', f: 3500, f1: 400, fs: 0.2, pk: 0.7, a: 0.001, d: 0.2, to: sh });
  metal(S, { f: 165 * P, ratios: [1, 1.59, 2.14, 2.83, 3.6], pk: 0.35, d: [0.9, 0.7, 0.5, 0.4, 0.3], tilt: 0.3 });
  tone(S, { type: 'sawtooth', f: 62, f1: 44, fs: 0.5, pk: 0.15, a: 0.05, d: 0.5, ft: 'lowpass', ff: 300 });
  const o = S.osc('square', 920, t + 0.3, 0.3);
  const g = S.g(0);
  pulses(g.gain, [[t + 0.3, 0.08, 0.3], [t + 0.45, 0.08, 0.3]], 0.002, 0.01);
  S.ch(o, S.f('lowpass', 2500), g, S.out);
});

def('promote', { gain: 0.42, max: 2, minInt: 300, cat: 'ui', reverb: 0.2, pv: 0.0, dur: 1.0 }, (S) => {
  const t = S.t;
  const notes = [784, 1046.5, 1318.5, 1568];
  notes.forEach((f, i) => brass(S, t + i * 0.07, f, i === 3 ? 0.42 : 0.06, i === 3 ? 0.42 : 0.32));
  brass(S, t + 0.21, 784, 0.42, 0.2);
  chime(S, t + 0.21, 3136, 0.08, 0.5);
});

// Internal radio chirps used by the announcer (voice bus).
def('radio_in', { gain: 0.5, max: 1, minInt: 100, cat: 'ui', bus: 'voice', pv: 0.0, dur: 0.15 }, (S) => {
  const t = S.t;
  nz(S, { ft: 'bandpass', f: 1800, q: 1.5, pk: 0.4, a: 0.001, d: 0.06 });
  const o = S.osc('square', 1650, t + 0.02, 0.1);
  o.frequency.setValueAtTime(2200, t + 0.065);
  const g = S.g(0);
  pulses(g.gain, [[t + 0.02, 0.04, 0.22], [t + 0.065, 0.045, 0.22]], 0.002, 0.008);
  S.ch(o, S.f('bandpass', 1900, 1.2), g, S.out);
});

def('radio_out', { gain: 0.5, max: 1, minInt: 100, cat: 'ui', bus: 'voice', pv: 0.0, dur: 0.12 }, (S) => {
  nz(S, { ft: 'bandpass', f: 2100, q: 1.2, pk: 0.45, a: 0.002, d: 0.08 });
  nz(S, { ft: 'highpass', f: 4000, pk: 0.3, a: 0.0005, d: 0.01 });
});

export const SFX_NAMES = Object.keys(SFX).filter((n) => !n.startsWith('radio_'));

// ===========================================================================
// LOOPS – continuous sources (no stop time); released by the loop manager.
// fn(S, p) builds into S.out. `event` (optional) fires every eventEvery s.
// ===========================================================================
export const LOOPS = Object.create(null);

function ldef(name, cfg, fn) {
  LOOPS[name] = Object.assign({ name, gain: 0.5, maxAudible: 2, range: 1, fade: 0.6 }, cfg, { fn });
}

ldef('storm_wind', { gain: 0.18, maxAudible: 1, range: 99, fade: 1.5 }, (S) => {
  const t = S.t;
  const mk = (pan, f, q, rate, lr1, lr2, amp) => {
    const n = S.noise('pink', t);
    const bp = S.f('bandpass', f, q);
    S.lfo('sine', lr1, f * 0.5, bp.frequency, t);
    S.lfo('sine', lr1 * 2.7, f * 0.2, bp.frequency, t);
    const g = S.g(amp);
    S.lfo('sine', lr2, amp * 0.55, g.gain, t);
    S.ch(n, bp, g, S.pan(pan), S.out);
  };
  mk(-0.5, 520, 0.7, 1, 0.07, 0.11, 0.9);
  mk(0.5, 800, 0.9, 1, 0.09, 0.15, 0.6);
  const gust = S.noise('brown', t);
  const gg = S.g(0.6);
  S.lfo('sine', 0.05, 0.4, gg.gain, t);
  S.ch(gust, S.f('lowpass', 320), gg, S.out);
  const rain = S.noise('white', t);
  S.ch(rain, S.f('highpass', 1800), S.f('lowpass', 8000), S.g(0.35), S.out);
  const rain2 = S.noise('white', t, undefined, 0.97);
  S.ch(rain2, S.f('bandpass', 4500, 0.5), S.g(0.2), S.pan(0.3), S.out);
  const drops = S.noise('crackle', t, undefined, 1);
  S.ch(drops, S.f('highpass', 2500), S.g(0.35), S.pan(-0.2), S.out);
});

ldef('tesla_hum', { gain: 0.07, maxAudible: 3, range: 0.9, fade: 0.4 }, (S) => {
  const t = S.t;
  const am = S.g(0.85);
  S.lfo('sine', 0.7, 0.15, am.gain, t);
  am.connect(S.out);
  const o1 = S.osc('sawtooth', 60, t);
  S.ch(o1, S.f('lowpass', 350, 2), S.g(0.35), am);
  const o2 = S.osc('sine', 120, t);
  S.ch(o2, S.g(0.3), am);
  const o3 = S.osc('square', 180, t);
  S.ch(o3, S.f('lowpass', 600), S.g(0.06), am);
  const c = S.noise('crackle', t, undefined, 0.45);
  const cg = S.g(0.1);
  S.lfo('sine', 0.31, 0.09, cg.gain, t);
  S.ch(c, S.f('highpass', 3000), cg, S.out);
});

ldef('ambience', {
  gain: 0.1, maxAudible: 1, range: 99, fade: 2.0, eventEvery: [5, 12],
  event(S) {
    // Distant artillery thud far away.
    const t = S.t, r = Math.random;
    nz(S, { k: 'brown', ft: 'lowpass', f: 260, f1: 80, fs: 1.2, pk: 0.35 + r() * 0.3, a: 0.01, d: 1.6 });
    tone(S, { f: 52 + r() * 10, f1: 28, fs: 0.8, pk: 0.25, a: 0.01, d: 1.0 });
    if (r() < 0.4) nz(S, { t: t + 0.4 + r(), k: 'brown', ft: 'lowpass', f: 220, pk: 0.2, a: 0.02, d: 1.2 });
  },
}, (S) => {
  const t = S.t;
  const rum = S.noise('brown', t);
  const rg = S.g(0.5);
  S.lfo('sine', 0.03, 0.2, rg.gain, t);
  S.ch(rum, S.f('lowpass', 180), rg, S.out);
  const w = S.noise('pink', t);
  const bp = S.f('bandpass', 450, 0.5);
  S.lfo('sine', 0.05, 150, bp.frequency, t);
  const wg = S.g(0.25);
  S.lfo('sine', 0.08, 0.15, wg.gain, t);
  S.ch(w, bp, wg, S.out);
  const air = S.noise('pink', t, undefined, 0.98);
  S.ch(air, S.f('highpass', 3000), S.g(0.035), S.pan(0.4), S.out);
});

ldef('engine_heavy', { gain: 0.11, maxAudible: 3, range: 1, fade: 0.5 }, (S) => {
  const t = S.t;
  const lp = S.f('lowpass', 260, 3);
  const am = S.g(0.65);
  S.lfo('sine', 9, 0.35, am.gain, t);
  for (const [f, typ] of [[36, 'sawtooth'], [36.5, 'sawtooth'], [72, 'square']]) {
    const o = S.osc(typ, f, t);
    o.connect(lp);
  }
  S.ch(lp, am, S.g(0.5), S.out);
  const b = S.noise('brown', t);
  S.ch(b, S.f('lowpass', 200), S.g(0.35), S.out);
});

export const LOOP_NAMES = Object.keys(LOOPS);
