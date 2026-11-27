// Procedural sound-effect library for Iron Perimeter.
// Every entry is a context-agnostic synth function `fn(S, p)` that builds a
// node graph with a Synth builder `S` (see dsp.js) into `S.out`, starting at
// `S.t`. `p.pitch` is the (randomized) pitch multiplier, `p.r()` a random fn.
//
// Heavy sounds are layered as transient (crack) + body (blast/punch) + tail
// (rumble, debris crackle), with a sub-bass thump for big guns/explosions.
// Slapback and valley echoes are shared engine buses (see audio.js), fed by
// the `echo` / `valley` send amounts below, so they cost nothing per voice.
//
// Per-sound config fields:
//   gain   – output level            max    – max concurrent instances
//   minInt – min ms between starts   pri    – priority 0..3 (stealing)
//   reverb – send to shared reverb   range  – distance-cull multiplier
//   echo   – send to slapback bus    valley – send to long valley-echo bus
//   duck   – music/ambience duck depth at full level (0..1)
//   cat    – 'game' | 'ui' (ui is unaffected by pause)
//   pv     – random pitch variance   gv     – random gain variance (dB)
//   group  – shared limit group      bus    – 'sfx' | 'voice'
//   dur    – nominal length (s)      burst  – starts allowed per minInt window
//   bake   – N: pre-render N variants to cached buffers at unlock (cheap playback for
//            frequently spammed sounds; live synthesis is used until baking finishes)

import { nz, tone, metal, fm, scatter } from './dsp.js';

const BASE = {
  gain: 0.7, max: 4, minInt: 30, pri: 1, reverb: 0, echo: 0, valley: 0, duck: 0, range: 1, cat: 'game',
  pv: 0.06, gv: 1, group: null, bus: 'sfx', dur: 1, burst: 1, bake: 0,
};

export const SFX = Object.create(null);
export const GROUP_LIMITS = { expl: 8, impact: 7, weapon_small: 9, weapon_mid: 8, flak: 6 };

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

/** Sharp broadband transient: the "crack" of a muzzle blast or shock front. */
function crack(S, t, pk, f = 1800, d = 0.014, to) {
  nz(S, { t, ft: 'highpass', f, pk, a: 0.0004, d, to });
}

/** Mechanical switch contact: a tiny bandpassed tick plus a damped body resonance. */
function tick(S, t, f, pk, body = 0, to) {
  nz(S, { t, ft: 'bandpass', f, q: 1.4, pk, a: 0.0003, d: 0.006, to });
  if (body) tone(S, { t, f: body, f1: body * 0.5, fs: 0.02, pk: pk * 0.45, a: 0.0008, d: 0.024, to });
}

// ===========================================================================
// TOWER WEAPONS
// ===========================================================================

def('mg', { gain: 0.42, max: 6, minInt: 35, pri: 0, reverb: 0.05, echo: 0.1, pv: 0.07, gv: 1.6, dur: 0.24, group: 'weapon_small', bake: 8 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const n = 3 + Math.floor(r() * 2.4); // 3..5 rounds per burst
  const gap = (0.019 + r() * 0.006) / Math.sqrt(P);
  const len = n * gap + 0.06;
  const sh = S.ws(3);
  sh.connect(S.out);
  const src = S.noise('white', t, len);
  const bp = S.f('bandpass', 1900 * P, 0.8);
  const hp = S.f('highpass', 5200, 0.7);
  const ng = S.g(0);
  const hg = S.g(0);
  src.connect(bp); src.connect(hp); bp.connect(ng); hp.connect(hg); ng.connect(sh); hg.connect(S.out);
  const o = S.osc('triangle', 170 * P, t, len);
  const og = S.g(0);
  o.connect(og); og.connect(sh);
  for (let i = 0; i < n; i++) {
    const tt = t + i * gap + (i ? (r() - 0.5) * 0.003 : 0);
    const amp = i === 0 ? 1 : 0.62 + 0.33 * r();
    bp.frequency.setValueAtTime((1450 + r() * 950) * P, tt);
    ng.gain.setValueAtTime(0.0001, tt);
    ng.gain.linearRampToValueAtTime(amp * 1.25, tt + 0.0012);
    ng.gain.exponentialRampToValueAtTime(0.01, tt + gap * 0.82);
    hg.gain.setValueAtTime(0.0001, tt);
    hg.gain.linearRampToValueAtTime(amp * 0.5, tt + 0.0005);
    hg.gain.exponentialRampToValueAtTime(0.002, tt + 0.006);
    og.gain.setValueAtTime(0.0001, tt);
    og.gain.linearRampToValueAtTime(amp * 1.0, tt + 0.0015);
    og.gain.exponentialRampToValueAtTime(0.004, tt + gap * 0.8);
    o.frequency.setValueAtTime((185 + r() * 40) * P, tt);
    o.frequency.exponentialRampToValueAtTime(60 * P, tt + gap * 0.75);
  }
  nz(S, { t, k: 'brown', ft: 'lowpass', f: 420, pk: 0.4, a: 0.002, d: n * gap + 0.05 });
  nz(S, { t: t + (n - 1) * gap, k: 'pink', ft: 'bandpass', f: 850 + r() * 450, q: 0.6, pk: 0.2, a: 0.003, d: 0.1 });
  if (r() < 0.45) metal(S, { t: t + len + r() * 0.04, f: 4300 + r() * 1600, ratios: [1, 1.37, 2.08], pk: 0.035, d: 0.05 });
});

def('cannon', { gain: 0.53, max: 5, minInt: 50, pri: 2, reverb: 0.2, echo: 0.32, range: 1.3, dur: 1.8, bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(2.5);
  sh.connect(S.out);
  crack(S, t, 1.0, 1600 * P, 0.03);
  nz(S, { ft: 'bandpass', f: (2100 + r() * 600) * P, q: 0.9, pk: 0.6, a: 0.0006, d: 0.035, to: sh });
  nz(S, { ft: 'lowpass', f: 4800 * P, f1: 260, fs: 0.32, pk: 1.05, a: 0.0015, d: 0.4, to: sh });
  tone(S, { f: 132 * P, f1: 42 * P, fs: 0.22, pk: 1.0, a: 0.002, d: 0.7, to: sh });
  tone(S, { f: 62 * P, f1: 30, fs: 0.5, pk: 0.7, a: 0.006, d: 1.1 });
  nz(S, { k: 'brown', ft: 'lowpass', f: 1200 * P, f1: 120, fs: 0.8, pk: 0.95, a: 0.004, d: 1.3 });
  nz(S, { t: t + 0.05, k: 'crackle', ft: 'bandpass', f: 1800, q: 0.6, pk: 0.22, a: 0.03, d: 0.7, rate: 0.8 });
  metal(S, { f: 210 * P, ratios: [1, 1.61, 2.37], pk: 0.06, d: [0.35, 0.25, 0.18] });
  // Breech / recoil clank.
  const tc = t + 0.24 + r() * 0.06;
  nz(S, { t: tc, ft: 'bandpass', f: 1300, q: 2, pk: 0.16, a: 0.0006, d: 0.03 });
  metal(S, { t: tc, f: 520 * P * (0.9 + 0.2 * r()), ratios: [1, 1.49, 2.31], pk: 0.045, d: [0.12, 0.08, 0.06] });
});

def('missile_launch', { gain: 0.77, max: 4, minInt: 60, reverb: 0.15, echo: 0.15, range: 1.2, dur: 1.25, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  crack(S, t, 0.55, 1500, 0.02);
  nz(S, { ft: 'bandpass', f: 1300 * P, q: 1.0, pk: 0.8, a: 0.001, d: 0.06 });
  tone(S, { f: 240 * P, f1: 70 * P, fs: 0.09, pk: 0.6, a: 0.002, d: 0.14 });
  tone(S, { f: 70 * P, f1: 38, fs: 0.2, pk: 0.35, a: 0.004, d: 0.35 });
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

def('tesla_zap', { gain: 0.55, max: 4, minInt: 50, reverb: 0.12, echo: 0.08, range: 1.2, dur: 0.5, bake: 4 }, (S, p) => {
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

def('laser_fire', { gain: 0.53, max: 4, minInt: 60, pri: 2, reverb: 0.25, echo: 0.14, range: 1.3, dur: 1.3, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(3);
  sh.connect(S.out);
  crack(S, t, 0.45, 3000, 0.01);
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

def('artillery_fire', { gain: 0.52, max: 4, minInt: 80, pri: 2, reverb: 0.35, echo: 0.12, valley: 0.42, duck: 0.12, range: 1.7, dur: 3.0, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(2);
  sh.connect(S.out);
  crack(S, t, 1.05, 1200, 0.045);
  nz(S, { ft: 'lowpass', f: 3000 * P, f1: 420, fs: 0.16, pk: 1.15, a: 0.001, d: 0.2, to: sh });
  tone(S, { f: 92 * P, f1: 26 * P, fs: 0.5, pk: 1.2, a: 0.005, d: 1.7, to: sh });
  tone(S, { type: 'triangle', f: 180 * P, f1: 52 * P, fs: 0.25, pk: 0.4, a: 0.003, d: 0.5, to: sh });
  tone(S, { f: 46 * P, f1: 22, fs: 1.0, pk: 0.65, a: 0.01, d: 1.8 });
  nz(S, { k: 'brown', ft: 'lowpass', f: 560 * P, f1: 80, fs: 2.0, pk: 1.1, a: 0.008, d: 2.6 });
  nz(S, { t: t + 0.05, k: 'pink', ft: 'lowpass', f: 1300, f1: 280, fs: 2, pk: 0.18, a: 0.05, d: 2.2 });
  nz(S, { t: t + 0.08, k: 'crackle', ft: 'bandpass', f: 1500, q: 0.6, pk: 0.2, a: 0.05, d: 1.2, rate: 0.7 });
  // Rolling report off distant terrain (the valley bus adds the long repeats).
  nz(S, { t: t + 0.42 + r() * 0.1, k: 'brown', ft: 'lowpass', f: 650, f1: 150, fs: 1, pk: 0.35, a: 0.03, d: 1.4 });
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

/** Seconds from railgun start to its crack (sync muzzle flash / impact with this). */
export const RAIL_CHARGE = 0.36;

def('railgun', { gain: 0.5, max: 3, minInt: 120, pri: 2, reverb: 0.25, echo: 0.3, valley: 0.12, range: 1.5, pv: 0.03, dur: 1.75, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const C = RAIL_CHARGE; // the crack lands at t + C
  // Charge: rising capacitor whine with accelerating flutter.
  const cg = S.g(0);
  cg.connect(S.out);
  cg.gain.setValueAtTime(0.001, t);
  cg.gain.exponentialRampToValueAtTime(0.5, t + C - 0.01);
  cg.gain.linearRampToValueAtTime(0, t + C + 0.01);
  const w1 = S.osc('sine', 520 * P, t, C + 0.03);
  const w2 = S.osc('sawtooth', 261 * P, t, C + 0.03);
  S.exp(w1.frequency, t, 520 * P, t + C, 4200 * P);
  S.exp(w2.frequency, t, 261 * P, t + C, 2100 * P);
  const am = S.g(0.6);
  const lf = S.lfo('square', 30, 0.4, am.gain, t, C + 0.03);
  S.exp(lf.o.frequency, t, 30, t + C, 160);
  const wbp = S.f('bandpass', 1200 * P, 1.2);
  S.exp(wbp.frequency, t, 1200 * P, t + C, 6000 * P);
  w2.connect(wbp);
  S.ch(w1, S.g(0.5), am);
  S.ch(wbp, S.g(0.5), am);
  am.connect(cg);
  tone(S, { type: 'sawtooth', f: 55 * P, f1: 110 * P, fs: C, pk: 0.2, a: C * 0.8, d: 0.03, ft: 'lowpass', ff: 400 });
  // Supersonic crack + rail ring.
  const tc = t + C;
  const sh = S.ws(3);
  sh.connect(S.out);
  crack(S, tc, 1.2, 2500, 0.012);
  nz(S, { t: tc, ft: 'highpass', f: 6000, pk: 0.6, a: 0.0002, d: 0.05 });
  nz(S, { t: tc, ft: 'bandpass', f: 3200, q: 0.8, pk: 0.9, a: 0.0004, d: 0.06, to: sh });
  tone(S, { t: tc, f: 150 * P, f1: 40 * P, fs: 0.15, pk: 1.0, a: 0.001, d: 0.4, to: sh });
  tone(S, { t: tc, f: 70 * P, f1: 32, fs: 0.4, pk: 0.55, a: 0.004, d: 0.8 });
  metal(S, { t: tc, f: 1180 * P, ratios: [1, 1.53, 2.47, 3.71, 5.02], pk: 0.18, d: [0.9, 0.7, 0.5, 0.35, 0.25], tilt: 0.5 });
  fm(S, { t: tc, fc: 5200 * P, fc1: 900 * P, fm: 1700 * P, fm1: 300 * P, idx: 1800, idx1: 30, fs: 0.22, is: 0.25, pk: 0.14, a: 0.001, d: 0.3 });
  nz(S, { t: tc + 0.01, k: 'crackle', ft: 'highpass', f: 3000, pk: 0.4, a: 0.01, d: 0.6, rate: 1.4 });
  nz(S, { t: tc, k: 'brown', ft: 'lowpass', f: 900, f1: 120, fs: 0.8, pk: 0.6, a: 0.003, d: 1.1 });
});

def('flak', { gain: 0.5, max: 6, minInt: 45, pri: 1, reverb: 0.1, echo: 0.18, range: 1.3, pv: 0.06, gv: 1.4, dur: 0.45, group: 'weapon_mid', burst: 2, bake: 6 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(3);
  sh.connect(S.out);
  crack(S, t, 0.9, 1800 * P, 0.02);
  nz(S, { ft: 'bandpass', f: (1250 + r() * 550) * P, q: 0.9, pk: 0.7, a: 0.0005, d: 0.05, to: sh });
  tone(S, { f: 175 * P, f1: 58 * P, fs: 0.09, pk: 1.0, a: 0.0015, d: 0.2, to: sh });
  tone(S, { f: 72 * P, f1: 38, fs: 0.15, pk: 0.45, a: 0.003, d: 0.28 });
  nz(S, { ft: 'lowpass', f: 3200 * P, f1: 380, fs: 0.15, pk: 0.75, a: 0.001, d: 0.2, to: sh });
  nz(S, { t: t + 0.01, k: 'brown', ft: 'lowpass', f: 700, f1: 150, fs: 0.3, pk: 0.55, a: 0.003, d: 0.35 });
  if (r() < 0.7) nz(S, { t: t + 0.12 + r() * 0.05, ft: 'bandpass', f: 2200, q: 2, pk: 0.12, a: 0.0005, d: 0.02 });
});

def('swarm_launch', { gain: 0.85, max: 3, minInt: 200, pri: 1, reverb: 0.15, echo: 0.15, range: 1.3, pv: 0.04, dur: 1.15, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const n = 6 + Math.floor(r() * 3); // 6..8 rockets
  for (let i = 0; i < n; i++) {
    const tt = t + (i / (n - 1)) * 0.46 + (i ? (r() - 0.5) * 0.03 : 0);
    const pp = P * (0.88 + r() * 0.24);
    const a = 0.7 + r() * 0.3;
    nz(S, { t: tt, ft: 'highpass', f: 2000, pk: 0.45 * a, a: 0.0004, d: 0.012 });
    tone(S, { t: tt, f: 230 * pp, f1: 90 * pp, fs: 0.05, pk: 0.4 * a, a: 0.001, d: 0.07 });
    nz(S, { t: tt, k: 'pink', ft: 'bandpass', f: 900 * pp, f1: 4200 * pp, fs: 0.2, q: 1.6, pk: 0.55 * a, a: 0.01, d: 0.26 });
  }
  nz(S, { t, k: 'brown', ft: 'lowpass', f: 800, f1: 200, fs: 0.8, pk: 0.4, a: 0.03, d: 0.95 });
  nz(S, { t: t + 0.05, ft: 'highpass', f: 5000, pk: 0.12, a: 0.05, d: 0.7 });
});

def('mortar_fire', { gain: 0.55, max: 4, minInt: 80, pri: 2, reverb: 0.22, echo: 0.3, valley: 0.15, range: 1.5, pv: 0.05, dur: 1.2, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  // Hollow tube body: resonant sine with a quick pitch drop (the "thoomp").
  const o = S.osc('sine', 250 * P, t, 0.42);
  o.frequency.setValueAtTime(250 * P, t);
  o.frequency.exponentialRampToValueAtTime(118 * P, t + 0.11);
  o.frequency.exponentialRampToValueAtTime(96 * P, t + 0.4);
  const og = S.g(0);
  S.perc(og.gain, t, 0.9, 0.006, 0.32);
  const sh = S.ws(1.5);
  S.ch(o, og, sh, S.out);
  // Tube resonance: noise through two narrow bandpasses.
  const n = S.noise('pink', t, 0.36);
  const b1 = S.f('bandpass', 310 * P, 9);
  const b2 = S.f('bandpass', 640 * P, 7);
  const ng = S.g(0);
  S.perc(ng.gain, t, 1.6, 0.004, 0.25);
  n.connect(b1); n.connect(b2);
  b1.connect(ng);
  S.ch(b2, S.g(0.5), ng);
  ng.connect(S.out);
  crack(S, t, 0.45, 1200, 0.012);
  tone(S, { f: 70 * P, f1: 34, fs: 0.3, pk: 0.65, a: 0.006, d: 0.55 });
  nz(S, { t: t + 0.01, ft: 'lowpass', f: 1400, f1: 250, fs: 0.3, pk: 0.4, a: 0.005, d: 0.35 });
  nz(S, { t: t + 0.03, k: 'brown', ft: 'lowpass', f: 500, f1: 120, fs: 0.6, pk: 0.4, a: 0.01, d: 0.8 });
  nz(S, { t: t + 0.05, ft: 'bandpass', f: 1800, f1: 3500, fs: 0.4, q: 2, pk: 0.1, a: 0.1, d: 0.35 });
});

def('emp_pulse', { gain: 0.5, max: 2, minInt: 250, pri: 2, reverb: 0.3, echo: 0.2, valley: 0.15, duck: 0.2, range: 1.8, pv: 0.04, dur: 1.7, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(4);
  sh.connect(S.out);
  tone(S, { f: 95 * P, f1: 30 * P, fs: 0.35, pk: 1.1, a: 0.003, d: 0.9, to: sh });
  tone(S, { f: 48 * P, f1: 24, fs: 0.6, pk: 0.6, a: 0.008, d: 1.1 });
  crack(S, t, 0.8, 2000, 0.02);
  // Buzzing electric body with fast flutter.
  const o = S.osc('square', 62 * P, t, 0.7);
  const o2 = S.osc('sawtooth', 93 * P, t, 0.7);
  const bp = S.f('bandpass', 900, 0.8);
  const am = S.g(0.5);
  S.lfo('square', 23, 0.5, am.gain, t, 0.7);
  const g = S.g(0);
  S.perc(g.gain, t, 0.5, 0.004, 0.6);
  o.connect(bp); o2.connect(bp);
  S.ch(bp, am, g, sh);
  // Descending sweep.
  fm(S, { fc: 2600 * P, fc1: 70 * P, fm: 830 * P, fm1: 31 * P, idx: 1600, idx1: 20, fs: 1.0, is: 1.0, pk: 0.3, a: 0.004, d: 1.1 });
  const sw = S.osc('sawtooth', 1800 * P, t, 1.1);
  S.exp(sw.frequency, t, 1800 * P, t + 1.0, 60 * P);
  const swl = S.f('lowpass', 4000, 3);
  S.exp(swl.frequency, t, 4000, t + 1.0, 300);
  const swg = S.g(0);
  S.perc(swg.gain, t, 0.15, 0.01, 1.0);
  S.ch(sw, swl, swg, S.out);
  nz(S, { k: 'crackle', ft: 'highpass', f: 1800, pk: 0.75, a: 0.005, d: 1.2, rate: 1.5 });
  nz(S, { t: t + 0.1, k: 'crackle', ft: 'bandpass', f: 4000, q: 1, pk: 0.35, a: 0.05, d: 1.0, rate: 0.9 });
});

def('prism_split', { gain: 0.7, max: 3, minInt: 90, pri: 1, reverb: 0.3, echo: 0.1, range: 1.3, pv: 0.04, dur: 0.95, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  // Crystalline shimmer: high inharmonic partials with a fast tremolo.
  const sg = S.g(0);
  sg.gain.setValueAtTime(0, t);
  sg.gain.linearRampToValueAtTime(0.5, t + 0.02);
  sg.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
  const am = S.g(0.6);
  S.lfo('sine', 31, 0.4, am.gain, t, 0.9);
  S.ch(am, sg, S.out);
  for (const [f, a] of [[2637, 0.3], [3322, 0.15], [3951, 0.22], [5274, 0.16], [7040, 0.1]]) {
    const o = S.osc('sine', f * P * (0.995 + r() * 0.01), t, 0.9);
    S.ch(o, S.g(a), am);
  }
  nz(S, { ft: 'highpass', f: 7000, pk: 0.3, a: 0.002, d: 0.5 });
  // Three-way zap as the beam splits.
  for (let i = 0; i < 3; i++) {
    const tt = t + 0.025 + i * 0.045 + r() * 0.01;
    const f0 = (3600 + i * 700) * P;
    fm(S, { t: tt, fc: f0, fc1: f0 * 0.16, fm: f0 * 0.37, fm1: f0 * 0.05, idx: f0 * 0.5, idx1: 10, fs: 0.13, is: 0.14, pk: 0.28, a: 0.001, d: 0.16 });
    nz(S, { t: tt, ft: 'bandpass', f: 5000, q: 1, pk: 0.25, a: 0.0005, d: 0.02 });
  }
  tone(S, { f: 300 * P, f1: 120 * P, fs: 0.1, pk: 0.3, a: 0.002, d: 0.12 });
});

def('napalm', { gain: 0.55, max: 3, minInt: 150, pri: 2, reverb: 0.25, echo: 0.15, range: 1.4, pv: 0.05, dur: 2.3, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch;
  // Whoosh in.
  const w = S.noise('pink', t, 0.45);
  const wbp = S.f('bandpass', 350 * P, 1.2);
  S.exp(wbp.frequency, t, 350 * P, t + 0.3, 2200 * P);
  const wg = S.g(0);
  wg.gain.setValueAtTime(0.001, t);
  wg.gain.exponentialRampToValueAtTime(0.9, t + 0.26);
  wg.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
  S.ch(w, wbp, wg, S.out);
  // Ignition: low fwoomp + flickering roar.
  const ti = t + 0.24;
  const sh = S.ws(2);
  sh.connect(S.out);
  tone(S, { t: ti, f: 110 * P, f1: 38 * P, fs: 0.3, pk: 0.9, a: 0.01, d: 0.7, to: sh });
  const roar = S.noise('pink', ti, 1.9);
  const rlp = S.f('lowpass', 2400 * P, 0.8);
  S.exp(rlp.frequency, ti, 2400 * P, ti + 1.8, 500);
  const fl = S.g(0.7);
  const m = S.noise('brown', ti, 1.9, 4);
  S.ch(m, S.g(1.0), fl.gain);
  const rg = S.g(0);
  rg.gain.setValueAtTime(0, ti);
  rg.gain.linearRampToValueAtTime(1.1, ti + 0.06);
  rg.gain.exponentialRampToValueAtTime(0.4, ti + 0.6);
  rg.gain.exponentialRampToValueAtTime(0.001, ti + 1.85);
  S.ch(roar, rlp, fl, rg, S.out);
  nz(S, { t: ti, k: 'brown', ft: 'lowpass', f: 400, f1: 90, fs: 1.5, pk: 0.9, a: 0.02, d: 1.7 });
  nz(S, { t: ti + 0.05, k: 'crackle', ft: 'highpass', f: 1500, pk: 0.55, a: 0.05, d: 1.8, rate: 1.3 });
  nz(S, { t: ti + 0.3, k: 'crackle', ft: 'bandpass', f: 900, q: 0.7, pk: 0.35, a: 0.1, d: 1.5, rate: 0.7 });
});

// ===========================================================================
// ENEMY WEAPONS
// ===========================================================================

def('rifle', { gain: 0.38, max: 6, minInt: 40, pri: 0, reverb: 0.08, echo: 0.08, pv: 0.08, gv: 1.6, dur: 0.3, group: 'weapon_small', bake: 6 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  crack(S, t, 0.5, 4500, 0.025);
  nz(S, { ft: 'bandpass', f: (1500 + r() * 700) * P, q: 0.9, pk: 1.1, a: 0.0008, d: 0.065 + r() * 0.02 });
  tone(S, { type: 'triangle', f: (300 + r() * 60) * P, f1: 90 * P, fs: 0.03, pk: 0.7, a: 0.001, d: 0.06 });
  nz(S, { t: t + 0.02, k: 'pink', ft: 'lowpass', f: 1300 + r() * 500, pk: 0.15, a: 0.01, d: 0.25 });
});

def('enemy_cannon', { gain: 0.59, max: 4, minInt: 60, pri: 1, reverb: 0.2, echo: 0.28, range: 1.3, dur: 1.3, bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(4);
  sh.connect(S.out);
  crack(S, t, 0.8, 2200, 0.02);
  nz(S, { ft: 'bandpass', f: 2600 * P, q: 0.8, pk: 1.0, a: 0.0006, d: 0.08 });
  tone(S, { type: 'square', f: 170 * P, f1: 55 * P, fs: 0.15, pk: 0.4, a: 0.002, d: 0.35, ft: 'lowpass', ff: 1400, to: sh });
  tone(S, { f: 115 * P, f1: 44 * P, fs: 0.2, pk: 0.9, a: 0.002, d: 0.5, to: sh });
  tone(S, { f: 60 * P, f1: 32, fs: 0.35, pk: 0.5, a: 0.005, d: 0.8 });
  nz(S, { k: 'brown', ft: 'lowpass', f: 1700 * P, f1: 260, fs: 0.5, pk: 0.8, a: 0.003, d: 0.8 });
  nz(S, { t: t + 0.04, k: 'crackle', ft: 'bandpass', f: 2200, q: 0.6, pk: 0.18, a: 0.02, d: 0.5 });
  metal(S, { f: 380 * P, ratios: [1, 1.42, 2.13], pk: 0.07, d: [0.2, 0.15, 0.1] });
});

def('enemy_rocket', { gain: 0.76, max: 4, minInt: 70, reverb: 0.1, echo: 0.1, range: 1.2, dur: 0.75, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  crack(S, t, 0.35, 2500, 0.012);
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

def('shell_incoming', { gain: 0.42, max: 3, minInt: 150, pri: 1, range: 2, pv: 0.06, dur: 1.25, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch, D = 1.2;
  const curve = (param, k) => {
    param.setValueAtTime(2600 * P * k, t);
    param.exponentialRampToValueAtTime(1500 * P * k, t + D * 0.55);
    param.exponentialRampToValueAtTime(650 * P * k, t + D);
  };
  const o = S.osc('sine', 2600 * P, t, D + 0.02);
  curve(o.frequency, 1);
  S.lfo('sine', 7, 10, o.frequency, t, D + 0.02);
  const o2 = S.osc('sine', 5200 * P, t, D + 0.02);
  curve(o2.frequency, 2);
  const g = S.g(0);
  g.gain.setValueAtTime(0.01, t);
  g.gain.exponentialRampToValueAtTime(0.5, t + D - 0.08);
  g.gain.linearRampToValueAtTime(0, t + D);
  S.ch(o, g, S.out);
  S.ch(o2, S.g(0.06), g);
  const n = S.noise('pink', t, D + 0.02);
  const bp = S.f('bandpass', 2600 * P, 3);
  curve(bp.frequency, 1);
  S.ch(n, bp, S.g(0.6), g);
  // Air rush building as it closes in.
  const lr = S.noise('brown', t + D * 0.45, D * 0.55 + 0.02);
  const lg = S.g(0);
  lg.gain.setValueAtTime(0.001, t + D * 0.45);
  lg.gain.exponentialRampToValueAtTime(0.45, t + D - 0.03);
  lg.gain.linearRampToValueAtTime(0, t + D);
  S.ch(lr, S.f('lowpass', 700), lg, S.out);
});

// ===========================================================================
// IMPACTS / EXPLOSIONS
// ===========================================================================

def('hit_metal', { gain: 0.4, max: 5, minInt: 25, pri: 0, pv: 0.1, gv: 1.5, dur: 0.35, group: 'impact', burst: 2, bake: 6 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const base = 1900 * P * (0.85 + 0.3 * r());
  metal(S, { f: base, ratios: [1, 1.38, 2.11, 2.69, 3.4], pk: 0.4, d: [0.16, 0.12, 0.09, 0.07, 0.05] });
  nz(S, { ft: 'highpass', f: 3000, pk: 0.8, a: 0.0005, d: 0.02 });
  nz(S, { ft: 'bandpass', f: 700 * P, q: 3, pk: 0.45, a: 0.001, d: 0.06 });
  if (r() < 0.3) tone(S, { t: t + 0.01, f: 3300 * P, f1: 1700 * P, fs: 0.25, pk: 0.1, a: 0.01, d: 0.24 });
});

def('impact_small', { gain: 0.5, max: 5, minInt: 30, pri: 0, gv: 1.5, dur: 0.4, group: 'impact', burst: 2, bake: 5 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  crack(S, t, 0.45, 1800, 0.012);
  nz(S, { k: 'brown', ft: 'lowpass', f: 1500 * P, f1: 400, fs: 0.15, pk: 1.0, a: 0.001, d: 0.18 });
  tone(S, { f: 150 * P, f1: 55 * P, fs: 0.08, pk: 0.8, a: 0.001, d: 0.12 });
  nz(S, { ft: 'bandpass', f: 2500 * P, q: 0.7, pk: 0.35, a: 0.0005, d: 0.04 });
  scatter(S, { t: t + 0.02, span: 0.25, n: 3, pk: 0.2, f: 3000, d: 0.012, r });
});

def('explosion_small', { gain: 0.47, max: 6, minInt: 30, pri: 1, reverb: 0.22, echo: 0.1, range: 1.25, dur: 1.0, group: 'expl', burst: 3, bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(3);
  sh.connect(S.out);
  crack(S, t, 0.85, 1100 * P, 0.05);
  tone(S, { f: 118 * P, f1: 40 * P, fs: 0.18, pk: 1.0, a: 0.002, d: 0.5, to: sh });
  nz(S, { ft: 'lowpass', f: 3800 * P, f1: 280, fs: 0.3, pk: 0.95, a: 0.0015, d: 0.45, to: sh });
  tone(S, { f: 58 * P, f1: 30, fs: 0.3, pk: 0.45, a: 0.004, d: 0.6 });
  nz(S, { k: 'brown', ft: 'lowpass', f: 780 * P, f1: 140, fs: 0.7, pk: 0.85, a: 0.004, d: 0.85 });
  nz(S, { t: t + 0.03, k: 'crackle', ft: 'highpass', f: 1500, pk: 0.4, a: 0.02, d: 0.55 });
  scatter(S, { t: t + 0.04, span: 0.55, n: 5, pk: 0.2, f: 2800, d: 0.018, r });
});

def('explosion_medium', { gain: 0.49, max: 6, minInt: 45, pri: 2, reverb: 0.3, echo: 0.15, valley: 0.1, range: 1.4, dur: 1.9, group: 'expl', burst: 3, bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(2.5);
  sh.connect(S.out);
  crack(S, t, 0.95, 900 * P, 0.07);
  tone(S, { f: 92 * P, f1: 30 * P, fs: 0.35, pk: 1.2, a: 0.003, d: 0.9, to: sh });
  nz(S, { ft: 'lowpass', f: 4200 * P, f1: 240, fs: 0.6, pk: 1.0, a: 0.002, d: 0.8, to: sh });
  tone(S, { f: 52 * P, f1: 26, fs: 0.5, pk: 0.55, a: 0.006, d: 1.0 });
  nz(S, { k: 'brown', ft: 'lowpass', f: 620 * P, f1: 100, fs: 1.2, pk: 1.1, a: 0.006, d: 1.5 });
  nz(S, { t: t + 0.05, k: 'crackle', ft: 'bandpass', f: 2500, q: 0.6, pk: 0.55, a: 0.03, d: 1.0, rate: 0.9 });
  nz(S, { t: t + 0.08, k: 'pink', ft: 'lowpass', f: 1200, f1: 300, fs: 0.8, pk: 0.35, a: 0.03, d: 0.9 });
  scatter(S, { t: t + 0.05, span: 0.9, n: 7, pk: 0.22, f: 2600, d: 0.02, r });
});

def('explosion_large', { gain: 0.49, max: 4, minInt: 80, pri: 2, reverb: 0.4, echo: 0.15, valley: 0.3, duck: 0.25, range: 1.7, dur: 2.9, group: 'expl', burst: 2, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(2);
  sh.connect(S.out);
  crack(S, t, 1.0, 700 * P, 0.09);
  tone(S, { f: 62 * P, f1: 20 * P, fs: 1.0, pk: 1.3, a: 0.008, d: 1.8, to: sh });
  tone(S, { type: 'triangle', f: 124 * P, f1: 40 * P, fs: 0.5, pk: 0.5, a: 0.004, d: 0.8, to: sh });
  tone(S, { f: 44 * P, f1: 22, fs: 0.8, pk: 0.55, a: 0.01, d: 1.6 });
  nz(S, { ft: 'lowpass', f: 5000 * P, f1: 200, fs: 1.0, pk: 1.1, a: 0.002, d: 1.3, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 460 * P, f1: 70, fs: 2.2, pk: 1.3, a: 0.01, d: 2.6 });
  nz(S, { t: t + 0.02, k: 'pink', ft: 'bandpass', f: 420, q: 0.5, pk: 0.45, a: 0.05, d: 1.6 });
  nz(S, { t: t + 0.1, k: 'crackle', ft: 'bandpass', f: 3000, q: 0.5, pk: 0.7, a: 0.05, d: 2.0 });
  nz(S, { t: t + 0.3, k: 'crackle', ft: 'lowpass', f: 1300, pk: 0.5, a: 0.1, d: 1.8, rate: 0.6 });
  scatter(S, { t: t + 0.06, span: 1.4, n: 9, pk: 0.24, f: 2200, d: 0.025, r });
  scatter(S, { t: t + 0.2, span: 1.6, n: 6, pk: 0.12, f: 4500, q: 3, d: 0.04, r });
});

def('explosion_huge', { gain: 0.53, max: 2, minInt: 250, pri: 3, reverb: 0.5, echo: 0.1, valley: 0.45, duck: 0.55, range: 3, dur: 4.2, pv: 0.04, group: 'expl' }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(2);
  sh.connect(S.out);
  crack(S, t, 1.1, 500, 0.16);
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
  scatter(S, { t: t + 0.15, span: 2.6, n: 14, pk: 0.22, f: 2400, d: 0.03, skew: 1.4, r });
});

def('flak_burst', { gain: 0.48, max: 6, minInt: 35, pri: 1, reverb: 0.2, echo: 0.2, range: 1.5, pv: 0.07, gv: 1.5, dur: 0.95, group: 'flak', burst: 3, bake: 5 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(2.5);
  sh.connect(S.out);
  crack(S, t, 1.0, 1400 * P, 0.025);
  nz(S, { ft: 'bandpass', f: 1500 * P, q: 0.8, pk: 0.7, a: 0.0004, d: 0.04, to: sh });
  nz(S, { ft: 'lowpass', f: 2600 * P, f1: 300, fs: 0.15, pk: 0.75, a: 0.001, d: 0.2, to: sh });
  tone(S, { f: 130 * P, f1: 60 * P, fs: 0.1, pk: 0.6, a: 0.002, d: 0.22, to: sh });
  nz(S, { t: t + 0.015, k: 'crackle', ft: 'highpass', f: 2200, pk: 0.55, a: 0.008, d: 0.55, rate: 1.2 + r() * 0.4 });
  scatter(S, { t: t + 0.03, span: 0.6, n: 7, pk: 0.25, f: 4200, fr: 0.8, q: 2.5, d: 0.012, r });
  nz(S, { t: t + 0.02, k: 'pink', ft: 'lowpass', f: 900, f1: 250, fs: 0.6, pk: 0.2, a: 0.02, d: 0.7 });
});

def('cluster_pop', { gain: 0.5, max: 4, minInt: 80, pri: 1, reverb: 0.18, echo: 0.15, range: 1.4, pv: 0.06, dur: 1.0, group: 'expl', burst: 2, bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const n = 5 + Math.floor(r() * 4); // 5..8 bomblets
  const sh = S.ws(2.5);
  sh.connect(S.out);
  let tt = t;
  for (let i = 0; i < n; i++) {
    const pp = P * (0.85 + r() * 0.35);
    const a = 0.55 + r() * 0.45;
    nz(S, { t: tt, ft: 'highpass', f: 1300 * pp, pk: 0.6 * a, a: 0.0004, d: 0.018 });
    tone(S, { t: tt, f: 150 * pp, f1: 55 * pp, fs: 0.06, pk: 0.75 * a, a: 0.001, d: 0.12, to: sh });
    nz(S, { t: tt, ft: 'lowpass', f: 2600 * pp, f1: 400, fs: 0.08, pk: 0.5 * a, a: 0.001, d: 0.1, to: sh });
    tt += 0.035 + r() * 0.055;
  }
  nz(S, { t: t + 0.02, k: 'crackle', ft: 'bandpass', f: 2600, q: 0.7, pk: 0.35, a: 0.02, d: 0.7 });
  nz(S, { t, k: 'brown', ft: 'lowpass', f: 600, f1: 120, fs: 0.8, pk: 0.6, a: 0.005, d: 0.9 });
});

def('infantry_die', { gain: 0.4, max: 4, minInt: 60, pv: 0.12, dur: 0.5, burst: 2, bake: 6 }, (S, p) => {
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

def('shield_up', { gain: 0.55, max: 2, minInt: 200, pri: 1, reverb: 0.3, range: 1.3, pv: 0.03, dur: 1.45, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch, D = 0.85;
  // Rising charge hum: detuned saws through a resonant lowpass sweeping up.
  const lp = S.f('lowpass', 300, 6);
  S.exp(lp.frequency, t, 300, t + D, 3200);
  const g = S.g(0);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.45, t + D);
  g.gain.linearRampToValueAtTime(0.2, t + D + 0.08);
  g.gain.exponentialRampToValueAtTime(0.001, t + D + 0.5);
  for (const dt of [-12, 12]) {
    const o = S.osc('sawtooth', 70 * P, t, D + 0.55);
    S.exp(o.frequency, t, 70 * P, t + D, 220 * P);
    o.detune.value = dt;
    o.connect(lp);
  }
  const am = S.g(0.65);
  const lf = S.lfo('sine', 6, 0.35, am.gain, t, D + 0.55);
  S.exp(lf.o.frequency, t, 6, t + D, 28);
  S.ch(lp, am, g, S.out);
  for (const [m, a] of [[4, 0.12], [6, 0.08], [9.03, 0.05]]) tone(S, { f: 70 * P * m, f1: 220 * P * m, fs: D, pk: a, a: D * 0.9, d: 0.4 });
  nz(S, { ft: 'bandpass', f: 600, f1: 7000, fs: D, q: 2, pk: 0.25, a: D * 0.9, d: 0.25 });
  // Lock-in: bright open chord.
  const tl = t + D;
  for (const [f, a] of [[440, 0.25], [660, 0.18], [880, 0.12], [1320, 0.07]]) tone(S, { t: tl, f: f * P, pk: a, a: 0.004, d: 0.55 });
  nz(S, { t: tl, ft: 'highpass', f: 4000, pk: 0.3, a: 0.001, d: 0.08 });
});

def('shield_break', { gain: 0.5, max: 3, minInt: 150, pri: 2, reverb: 0.3, echo: 0.12, range: 1.4, pv: 0.05, dur: 1.2, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  crack(S, t, 1.0, 3000, 0.02);
  // Glass shards: short, high, inharmonic partials at scattered times.
  const gg = S.g(1);
  gg.connect(S.out);
  for (let i = 0; i < 9; i++) {
    const tt = t + Math.pow(r(), 2) * 0.35;
    tone(S, { t: tt, f: (2200 + r() * 6500) * P, pk: 0.06 + r() * 0.08, a: 0.0005, d: 0.08 + r() * 0.35, to: gg });
  }
  scatter(S, { t: t + 0.01, span: 0.5, n: 10, pk: 0.35, f: 6000, fr: 0.7, q: 3, d: 0.015, r });
  // Energy collapse: descending FM whoosh.
  fm(S, { fc: 1400 * P, fc1: 90 * P, fm: 440 * P, fm1: 30 * P, idx: 900, idx1: 10, fs: 0.6, is: 0.6, pk: 0.3, a: 0.003, d: 0.7 });
  tone(S, { f: 200 * P, f1: 60 * P, fs: 0.2, pk: 0.55, a: 0.002, d: 0.35 });
  nz(S, { k: 'crackle', ft: 'highpass', f: 2500, pk: 0.45, a: 0.005, d: 0.8, rate: 1.4 });
  nz(S, { ft: 'highpass', f: 5000, pk: 0.3, a: 0.001, d: 0.6 });
});

def('heal', { gain: 0.3, max: 3, minInt: 120, pri: 0, reverb: 0.25, range: 1.1, pv: 0.05, dur: 0.7, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch, D = 0.6;
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5, t + 0.08);
  g.gain.setValueAtTime(0.45, t + D - 0.25);
  g.gain.exponentialRampToValueAtTime(0.001, t + D);
  g.connect(S.out);
  const o1 = S.osc('sine', 640 * P, t, D + 0.02);
  const o2 = S.osc('triangle', 960 * P, t, D + 0.02);
  S.exp(o1.frequency, t, 620 * P, t + D, 720 * P);
  S.exp(o2.frequency, t, 930 * P, t + D, 1080 * P);
  const v = S.lfo('sine', 9, 22 * P, o1.frequency, t, D + 0.02);
  v.g.connect(o2.frequency);
  S.ch(o1, S.g(0.5), g);
  S.ch(o2, S.g(0.2), g);
  nz(S, { ft: 'bandpass', f: 6000, q: 2, pk: 0.12, a: 0.1, d: 0.45, to: g });
});

def('mech_step', { gain: 0.45, max: 4, minInt: 90, pri: 1, reverb: 0.1, echo: 0.15, range: 1.3, pv: 0.07, gv: 1.5, dur: 0.95, bake: 4 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  // Servo whine as the leg swings down.
  const s = S.osc('sawtooth', 180 * P, t, 0.14);
  S.exp(s.frequency, t, 180 * P, t + 0.12, 320 * P);
  const sbp = S.f('bandpass', 900 * P, 2);
  const sg = S.g(0);
  sg.gain.setValueAtTime(0, t);
  sg.gain.linearRampToValueAtTime(0.12, t + 0.03);
  sg.gain.linearRampToValueAtTime(0, t + 0.13);
  S.ch(s, sbp, sg, S.out);
  // Footfall: heavy thud + metal frame.
  const ti = t + 0.11;
  const sh = S.ws(2.5);
  sh.connect(S.out);
  tone(S, { t: ti, f: 95 * P, f1: 34 * P, fs: 0.15, pk: 1.1, a: 0.003, d: 0.45, to: sh });
  tone(S, { t: ti, f: 48 * P, f1: 28, fs: 0.3, pk: 0.6, a: 0.006, d: 0.6 });
  nz(S, { t: ti, ft: 'lowpass', f: 1600 * P, f1: 200, fs: 0.15, pk: 0.9, a: 0.001, d: 0.2, to: sh });
  metal(S, { t: ti, f: 175 * P * (0.9 + 0.2 * r()), ratios: [1, 1.47, 2.09, 2.76], pk: 0.1, d: [0.3, 0.22, 0.15, 0.1] });
  nz(S, { t: ti, ft: 'bandpass', f: 1500, q: 1.5, pk: 0.3, a: 0.0005, d: 0.02 });
  scatter(S, { t: ti + 0.01, span: 0.25, n: 5, pk: 0.15, f: 2400, d: 0.015, r });
  // Hydraulic hiss and groan as the joint settles.
  const th = ti + 0.08;
  nz(S, { t: th, ft: 'highpass', f: 3000, pk: 0.2, a: 0.03, d: 0.35 });
  tone(S, { t: th + 0.05, type: 'sawtooth', f: 260 * P, f1: 150 * P, fs: 0.15, pk: 0.05, a: 0.01, d: 0.18, ft: 'lowpass', ff: 900 });
});

def('kill_confirm', { gain: 0.2, max: 2, minInt: 70, pri: 0, pv: 0.05, gv: 1, dur: 0.1, bake: 3 }, (S, p) => {
  const P = p.pitch;
  tone(S, { f: 240 * P, f1: 120 * P, fs: 0.03, pk: 0.6, a: 0.001, d: 0.06 });
  nz(S, { ft: 'bandpass', f: 2600 * P, q: 1.5, pk: 0.3, a: 0.0003, d: 0.006 });
  tone(S, { f: 1450 * P, pk: 0.06, a: 0.0005, d: 0.02 });
});

// ===========================================================================
// BUILDING / UI  (clean mechanical clicks, relays and servos)
// ===========================================================================

def('build_place', { gain: 0.47, max: 3, minInt: 80, cat: 'ui', reverb: 0.12, echo: 0.1, dur: 0.9, pv: 0.04, bake: 2 }, (S, p) => {
  const t = S.t, P = p.pitch;
  const sh = S.ws(2);
  sh.connect(S.out);
  tone(S, { f: 125 * P, f1: 50 * P, fs: 0.12, pk: 1.0, a: 0.002, d: 0.25, to: sh });
  tone(S, { f: 60 * P, f1: 34, fs: 0.2, pk: 0.4, a: 0.004, d: 0.3 });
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

def('build_complete', { gain: 0.5, max: 2, minInt: 150, cat: 'ui', reverb: 0.18, pv: 0.0, dur: 1.1 }, (S) => {
  const t = S.t;
  // Relay pair closing.
  tick(S, t, 3600, 0.6, 320);
  tick(S, t + 0.012, 2600, 0.3, 240);
  tick(S, t + 0.07, 3200, 0.5, 280);
  // Short servo whir.
  const o = S.osc('sawtooth', 210, t + 0.08, 0.14);
  S.exp(o.frequency, t + 0.08, 210, t + 0.2, 420);
  const am = S.g(0.6);
  S.lfo('square', 95, 0.4, am.gain, t + 0.08, 0.14);
  const og = S.g(0);
  og.gain.setValueAtTime(0, t + 0.08);
  og.gain.linearRampToValueAtTime(0.16, t + 0.1);
  og.gain.linearRampToValueAtTime(0, t + 0.21);
  S.ch(o, S.f('bandpass', 1200, 1.4), am, og, S.out);
  tick(S, t + 0.21, 3800, 0.5, 300);
  // "Online": soft warm dyad, no beep.
  chime(S, t + 0.22, 880, 0.2, 0.7);
  chime(S, t + 0.3, 1318.5, 0.18, 0.8);
  tone(S, { t: t + 0.22, type: 'triangle', f: 220, pk: 0.12, a: 0.03, d: 0.5 });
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
  nz(S, { t: t + 0.15, k: 'brown', ft: 'lowpass', f: 600, pk: 0.6, a: 0.002, d: 0.15 });
  tone(S, { t: t + 0.15, f: 140, f1: 70, fs: 0.1, pk: 0.4, a: 0.002, d: 0.1 });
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
  // Clamp locks.
  tone(S, { t: t + D, f: 180, f1: 90, fs: 0.06, pk: 0.5, a: 0.001, d: 0.08 });
  nz(S, { t: t + D, ft: 'highpass', f: 2500, pk: 0.35, a: 0.0005, d: 0.015 });
  metal(S, { t: t + D, f: 640, ratios: [1, 1.52, 2.3], pk: 0.08, d: 0.12 });
  chime(S, t + D + 0.05, 1046.5, 0.26, 0.6);
  chime(S, t + D + 0.13, 1568, 0.24, 0.7);
});

def('ui_upgrade_choice', { gain: 0.55, max: 2, minInt: 120, cat: 'ui', reverb: 0.12, pv: 0.0, dur: 0.6 }, (S) => {
  const t = S.t;
  const relay = (tt, f, pk) => {
    tick(S, tt, 3800, 0.55, 420);
    tick(S, tt + 0.009, 2600, 0.28, 0);
    // Warm console tone: triangle + soft octave + faint 3rd partial.
    tone(S, { t: tt + 0.004, type: 'triangle', f, pk, a: 0.004, d: 0.32 });
    tone(S, { t: tt + 0.004, f: f * 2, pk: pk * 0.25, a: 0.003, d: 0.18 });
    tone(S, { t: tt + 0.004, f: f * 3.01, pk: pk * 0.08, a: 0.002, d: 0.08 });
  };
  relay(t, 659.3, 0.34);
  relay(t + 0.085, 987.8, 0.3);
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

def('ui_click', { gain: 0.34, max: 3, minInt: 25, cat: 'ui', pv: 0.04, gv: 0.8, dur: 0.07, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  // Press: sharp contact + tiny spring resonance + body "thock"; then the softer seat.
  tick(S, t, 4200 * P, 0.75, 520 * P);
  tone(S, { f: 1750 * P, pk: 0.12, a: 0.0005, d: 0.018 });
  tick(S, t + 0.012 + r() * 0.004, 3000 * P, 0.35, 380 * P);
});

def('ui_hover', { gain: 0.16, max: 2, minInt: 40, cat: 'ui', pv: 0.03, dur: 0.04, bake: 2 }, (S, p) => {
  const P = p.pitch;
  nz(S, { ft: 'bandpass', f: 5200 * P, q: 2, pk: 0.6, a: 0.0003, d: 0.005 });
  tone(S, { f: 2400 * P, pk: 0.22, a: 0.0005, d: 0.014 });
});

def('ui_error', { gain: 0.24, max: 1, minInt: 150, cat: 'ui', pv: 0.0, dur: 0.32 }, (S) => {
  const t = S.t;
  // Two dull relay clunks with a low "denied" buzz between them.
  for (const [dt, k] of [[0, 1], [0.14, 0.85]]) {
    nz(S, { t: t + dt, ft: 'bandpass', f: 2200 * k, q: 1.2, pk: 0.5, a: 0.0004, d: 0.01 });
    tone(S, { t: t + dt, f: 240 * k, f1: 120 * k, fs: 0.03, pk: 0.45, a: 0.001, d: 0.05 });
  }
  const lp = S.f('lowpass', 1100, 1);
  const g = S.g(0);
  pulses(g.gain, [[t + 0.01, 0.1, 0.4], [t + 0.15, 0.12, 0.4]], 0.004, 0.02);
  for (const f of [98, 103.5]) {
    const o = S.osc('square', f, t, 0.3);
    o.connect(lp);
  }
  S.ch(lp, g, S.out);
});

def('ui_open', { gain: 0.4, max: 2, minInt: 60, cat: 'ui', pv: 0.03, dur: 0.24 }, (S, p) => {
  const t = S.t, P = p.pitch;
  // Panel servo slide + latch.
  const o = S.osc('sawtooth', 180 * P, t, 0.18);
  S.exp(o.frequency, t, 180 * P, t + 0.16, 310 * P);
  const am = S.g(0.6);
  S.lfo('square', 90, 0.4, am.gain, t, 0.18);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.3, t + 0.02);
  g.gain.setValueAtTime(0.3, t + 0.13);
  g.gain.linearRampToValueAtTime(0, t + 0.17);
  S.ch(o, S.f('bandpass', 1100, 1.3), am, g, S.out);
  nz(S, { ft: 'highpass', f: 4000, pk: 0.08, a: 0.04, d: 0.12 });
  tick(S, t + 0.17, 3500 * P, 0.5, 260 * P);
});

def('credits_tick', { gain: 0.14, max: 2, minInt: 40, cat: 'ui', pv: 0.03, dur: 0.03, bake: 2 }, (S, p) => {
  const P = p.pitch;
  nz(S, { ft: 'bandpass', f: 3600 * P, q: 2, pk: 0.7, a: 0.0003, d: 0.005 });
  tone(S, { f: 2100 * P, pk: 0.32, a: 0.0004, d: 0.014 });
});

def('wave_start', { gain: 0.42, max: 1, minInt: 800, pri: 3, reverb: 0.32, echo: 0.15, range: 99, pv: 0.0, dur: 1.55 }, (S) => {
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
  tick(S, tc - 0.02, 3400, 0.4, 300);
  const o = S.osc('triangle', 1200, tc, 0.32);
  const lp = S.f('lowpass', 3000, 1);
  const cg = S.g(0);
  const notes = [[0, 1200, 0.05], [0.07, 1600, 0.05], [0.14, 2400, 0.13]];
  for (const [dt, f] of notes) o.frequency.setValueAtTime(f, tc + dt);
  pulses(cg.gain, notes.map(([dt, , d]) => [tc + dt, d, 0.35]), 0.002, 0.01);
  S.ch(o, lp, cg, S.out);
  tone(S, { t: tc + 0.14, f: 2400, pk: 0.25, a: 0.002, d: 0.5 });
});

def('select', { gain: 0.3, max: 2, minInt: 60, cat: 'ui', pv: 0.04, dur: 0.12, bake: 3 }, (S, p) => {
  const t = S.t, P = p.pitch;
  // Servo chirp + latch click.
  const o = S.osc('sawtooth', 260 * P, t, 0.085);
  S.exp(o.frequency, t, 260 * P, t + 0.07, 520 * P);
  const am = S.g(0.6);
  S.lfo('square', 110, 0.4, am.gain, t, 0.085);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.4, t + 0.008);
  g.gain.setValueAtTime(0.4, t + 0.06);
  g.gain.linearRampToValueAtTime(0, t + 0.08);
  S.ch(o, S.f('bandpass', 1400, 1.4), am, g, S.out);
  tick(S, t, 4000 * P, 0.35, 0);
  tick(S, t + 0.075, 3800 * P, 0.6, 900 * P);
});

// ===========================================================================
// SUPPORT POWERS / AMBIENT ONE-SHOTS
// ===========================================================================

def('jet_flyby', { gain: 0.85, max: 2, minInt: 300, pri: 2, reverb: 0.25, valley: 0.12, duck: 0.12, range: 3, pv: 0.05, dur: 3.3 }, (S, p) => {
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

def('dropship', { gain: 0.75, max: 1, minInt: 1500, pri: 2, reverb: 0.3, valley: 0.15, duck: 0.15, range: 3, pv: 0.03, dur: 3.3 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const dir = r() < 0.5 ? -1 : 1;
  const tA = t + 2.0; // arrival: flare and hover braking
  const env = S.g(0);
  env.gain.setValueAtTime(0.001, t);
  env.gain.exponentialRampToValueAtTime(0.7, t + 1.6);
  env.gain.linearRampToValueAtTime(1.0, tA);
  env.gain.setValueAtTime(1.0, tA + 0.5);
  env.gain.exponentialRampToValueAtTime(0.001, t + 3.2);
  const pn = S.pan(-0.7 * dir);
  if (pn.pan) {
    pn.pan.setValueAtTime(-0.7 * dir, t);
    pn.pan.linearRampToValueAtTime(0, tA);
    pn.pan.linearRampToValueAtTime(0.15 * dir, t + 3.2);
  }
  S.ch(env, pn, S.out);
  // Jet thrust roar.
  const roar = S.noise('pink', t, 3.25);
  const bp = S.f('bandpass', 700 * P, 0.7);
  bp.frequency.setValueAtTime(700 * P, t);
  bp.frequency.linearRampToValueAtTime(1200 * P, tA);
  bp.frequency.exponentialRampToValueAtTime(500 * P, t + 3.2);
  S.ch(roar, bp, S.g(1.1), env);
  // Heavy low rumble of a big airframe.
  const low = S.noise('brown', t, 3.25);
  S.ch(low, S.f('lowpass', 180), S.g(1.2), env);
  // Turbines with a gentle falling doppler.
  for (const [f, a] of [[1450, 0.07], [2190, 0.04]]) {
    const o = S.osc('sawtooth', f * P, t, 3.25);
    o.frequency.setValueAtTime(f * P * 1.04, t);
    o.frequency.linearRampToValueAtTime(f * P, tA - 0.2);
    o.frequency.exponentialRampToValueAtTime(f * P * 0.82, t + 3.2);
    S.ch(o, S.f('bandpass', f * P, 3), S.g(a), env);
  }
  // Hover thrusters pulsing as it brakes.
  const th = S.noise('white', t + 1.4, 1.85);
  const tam = S.g(0.6);
  const lf = S.lfo('sine', 3, 0.4, tam.gain, t + 1.4, 1.85);
  S.exp(lf.o.frequency, t + 1.4, 3, t + 3.2, 7);
  const tg = S.g(0);
  tg.gain.setValueAtTime(0, t + 1.4);
  tg.gain.linearRampToValueAtTime(0.5, tA);
  tg.gain.exponentialRampToValueAtTime(0.01, t + 3.2);
  S.ch(th, S.f('bandpass', 2200, 0.8), tam, tg, env);
  // Retro-burn blast as it flares.
  nz(S, { t: tA - 0.1, k: 'pink', ft: 'lowpass', f: 1800, f1: 400, fs: 0.8, pk: 0.9, a: 0.08, d: 0.9, to: env });
  tone(S, { t: tA - 0.1, f: 70, f1: 40, fs: 0.6, pk: 0.5, a: 0.1, d: 0.9, to: env });
});

def('reinforce_land', { gain: 0.6, max: 2, minInt: 800, pri: 2, reverb: 0.2, echo: 0.2, range: 2, pv: 0.03, dur: 2.9 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(2);
  sh.connect(S.out);
  // Landing-thruster blast.
  nz(S, { k: 'pink', ft: 'lowpass', f: 2600, f1: 500, fs: 0.6, pk: 1.0, a: 0.03, d: 0.65, to: sh });
  nz(S, { k: 'brown', ft: 'lowpass', f: 400, f1: 100, fs: 0.8, pk: 1.0, a: 0.02, d: 0.85 });
  tone(S, { f: 80, f1: 35, fs: 0.4, pk: 0.8, a: 0.02, d: 0.6, to: sh });
  nz(S, { ft: 'highpass', f: 4000, pk: 0.25, a: 0.03, d: 0.5 });
  // Touchdown.
  tone(S, { t: t + 0.55, f: 110, f1: 40, fs: 0.15, pk: 0.8, a: 0.002, d: 0.3, to: sh });
  // Clamps releasing: two metallic clunks + pneumatic hiss.
  for (const [dt, k] of [[0.85, 1], [1.0, 1.12]]) {
    const tt = t + dt + r() * 0.03;
    nz(S, { t: tt, ft: 'bandpass', f: 1800 * k, q: 1.5, pk: 0.55, a: 0.0005, d: 0.025 });
    metal(S, { t: tt, f: 330 * k * P, ratios: [1, 1.52, 2.27, 3.1], pk: 0.16, d: [0.4, 0.3, 0.2, 0.12] });
    tone(S, { t: tt, f: 160 * k, f1: 80, fs: 0.06, pk: 0.45, a: 0.001, d: 0.1 });
  }
  nz(S, { t: t + 1.05, ft: 'highpass', f: 2500, pk: 0.4, a: 0.01, d: 0.45 });
  // Vehicle engine start: starter whirr, catch, rev, settle.
  const ts = t + 1.45;
  const st = S.osc('sawtooth', 42, ts, 0.36);
  const sam = S.g(0.5);
  S.lfo('square', 14, 0.5, sam.gain, ts, 0.36);
  const stg = S.g(0);
  stg.gain.setValueAtTime(0, ts);
  stg.gain.linearRampToValueAtTime(0.3, ts + 0.03);
  stg.gain.linearRampToValueAtTime(0, ts + 0.34);
  S.ch(st, S.f('bandpass', 600, 1.5), sam, stg, S.out);
  const te = ts + 0.32;
  const lp = S.f('lowpass', 300, 2.5);
  S.exp(lp.frequency, te, 300, te + 0.35, 1100);
  lp.frequency.exponentialRampToValueAtTime(420, te + 1.0);
  const eg = S.g(0);
  eg.gain.setValueAtTime(0, te);
  eg.gain.linearRampToValueAtTime(0.6, te + 0.05);
  eg.gain.setValueAtTime(0.55, te + 0.6);
  eg.gain.exponentialRampToValueAtTime(0.001, te + 1.1);
  const am = S.g(0.6);
  const lf = S.lfo('square', 12, 0.4, am.gain, te, 1.15);
  S.exp(lf.o.frequency, te, 12, te + 0.35, 26);
  lf.o.frequency.exponentialRampToValueAtTime(15, te + 1.0);
  for (const [f, typ] of [[36, 'sawtooth'], [36.6, 'sawtooth'], [72, 'square']]) {
    const o = S.osc(typ, f, te, 1.15);
    S.exp(o.frequency, te, f, te + 0.35, f * 1.9);
    o.frequency.exponentialRampToValueAtTime(f * 1.2, te + 1.0);
    o.connect(lp);
  }
  S.ch(lp, am, eg, sh);
  nz(S, { t: te, k: 'brown', ft: 'lowpass', f: 300, pk: 0.4, a: 0.02, d: 1.0 });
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

def('orbital_fire', { gain: 0.57, max: 1, minInt: 1000, pri: 3, range: 99, reverb: 0.5, valley: 0.4, duck: 0.8, dur: 3.3, pv: 0.0 }, (S) => {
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
  tone(S, { f: 40, f1: 20, fs: 2.0, pk: 0.6, a: 0.02, d: 2.6 });
  tone(S, { f: 3500, f1: 300, fs: 2.5, pk: 0.22, a: 0.01, d: 2.5 });
  nz(S, { ft: 'highpass', f: 5500, pk: 0.45, a: 0.02, d: 2.8 });
  nz(S, { k: 'crackle', ft: 'highpass', f: 2500, pk: 0.65, a: 0.02, d: 2.6 });
});

def('thunder', { gain: 0.7, max: 2, minInt: 400, pri: 2, range: 99, reverb: 0.35, valley: 0.2, duck: 0.15, pv: 0.1, dur: 4.6 }, (S, p) => {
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

def('base_hit', { gain: 0.51, max: 3, minInt: 120, pri: 2, reverb: 0.25, echo: 0.15, valley: 0.2, duck: 0.2, range: 1.5, dur: 1.4 }, (S, p) => {
  const t = S.t, P = p.pitch, r = p.r;
  const sh = S.ws(2.5);
  sh.connect(S.out);
  crack(S, t, 0.9, 1400, 0.04);
  tone(S, { f: 88 * P, f1: 34 * P, fs: 0.25, pk: 1.1, a: 0.002, d: 0.6, to: sh });
  tone(S, { f: 50 * P, f1: 26, fs: 0.4, pk: 0.55, a: 0.006, d: 0.9 });
  nz(S, { k: 'brown', ft: 'lowpass', f: 1000 * P, f1: 150, fs: 0.6, pk: 1.0, a: 0.002, d: 0.8 });
  nz(S, { ft: 'lowpass', f: 3500, f1: 400, fs: 0.2, pk: 0.7, a: 0.001, d: 0.2, to: sh });
  metal(S, { f: 165 * P, ratios: [1, 1.59, 2.14, 2.83, 3.6], pk: 0.35, d: [0.9, 0.7, 0.5, 0.4, 0.3], tilt: 0.3 });
  tone(S, { type: 'sawtooth', f: 62, f1: 44, fs: 0.5, pk: 0.15, a: 0.05, d: 0.5, ft: 'lowpass', ff: 300 });
  scatter(S, { t: t + 0.05, span: 0.8, n: 8, pk: 0.2, f: 2600, d: 0.02, r });
  const o = S.osc('square', 920, t + 0.3, 0.3);
  const g = S.g(0);
  pulses(g.gain, [[t + 0.3, 0.08, 0.3], [t + 0.45, 0.08, 0.3]], 0.002, 0.01);
  S.ch(o, S.f('lowpass', 2500), g, S.out);
});

def('boss_horn', { gain: 0.6, max: 1, minInt: 2000, pri: 3, reverb: 0.5, valley: 0.4, duck: 0.45, range: 99, pv: 0, dur: 3.6 }, (S) => {
  const t = S.t, L = 2.6;
  const sh = S.ws(3);
  const lp = S.f('lowpass', 250, 2.5);
  lp.frequency.setValueAtTime(220, t);
  lp.frequency.linearRampToValueAtTime(1500, t + 0.35);
  lp.frequency.linearRampToValueAtTime(1100, t + L * 0.6);
  lp.frequency.linearRampToValueAtTime(1700, t + L - 0.3);
  lp.frequency.exponentialRampToValueAtTime(200, t + L + 0.6);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5, t + 0.25);
  g.gain.linearRampToValueAtTime(0.42, t + L * 0.6);
  g.gain.linearRampToValueAtTime(0.55, t + L - 0.2);
  g.gain.exponentialRampToValueAtTime(0.001, t + L + 0.7);
  // Root, fifth, octave and a grinding minor second on top.
  for (const [f, a] of [[55, 1], [82.4, 0.55], [110, 0.6], [116.5, 0.25]]) {
    for (const dt of [-10, 10]) {
      const o = S.osc('sawtooth', f, t, L + 0.75);
      o.detune.value = dt;
      o.frequency.setValueAtTime(f * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.18);
      o.frequency.setValueAtTime(f, t + L - 0.1);
      o.frequency.exponentialRampToValueAtTime(f * 0.97, t + L + 0.6);
      S.ch(o, S.g(a * 0.35), lp);
    }
  }
  S.ch(lp, sh, g, S.out);
  tone(S, { f: 41.2, f1: 38, fs: L, pk: 0.5, a: 0.3, d: L + 0.3 });
  nz(S, { k: 'brown', ft: 'lowpass', f: 200, pk: 0.4, a: 0.3, d: L + 0.5 });
  metal(S, { f: 98, ratios: [1, 1.48, 2.13, 2.9, 3.7], pk: 0.18, d: [2.5, 1.8, 1.2, 0.8, 0.5], tilt: 0.4 });
  nz(S, { ft: 'highpass', f: 1500, pk: 0.35, a: 0.002, d: 0.05 });
});

def('promote', { gain: 0.42, max: 2, minInt: 300, cat: 'ui', reverb: 0.2, pv: 0.0, dur: 1.0 }, (S) => {
  const t = S.t;
  const notes = [784, 1046.5, 1318.5, 1568];
  notes.forEach((f, i) => brass(S, t + i * 0.07, f, i === 3 ? 0.42 : 0.06, i === 3 ? 0.42 : 0.32));
  brass(S, t + 0.21, 784, 0.42, 0.2);
  chime(S, t + 0.21, 3136, 0.08, 0.5);
});

// Internal radio chirps used by the announcer (voice bus).
def('radio_in', { gain: 0.5, max: 1, minInt: 100, cat: 'ui', bus: 'voice', pv: 0.0, dur: 0.16 }, (S) => {
  const t = S.t;
  nz(S, { ft: 'bandpass', f: 1800, q: 1.5, pk: 0.4, a: 0.001, d: 0.06 });
  const o = S.osc('square', 1650, t + 0.02, 0.1);
  o.frequency.setValueAtTime(2200, t + 0.065);
  const g = S.g(0);
  pulses(g.gain, [[t + 0.02, 0.04, 0.22], [t + 0.065, 0.045, 0.22]], 0.002, 0.008);
  S.ch(o, S.f('bandpass', 1900, 1.2), g, S.out);
  nz(S, { t: t + 0.11, ft: 'bandpass', f: 3200, q: 0.8, pk: 0.06, a: 0.005, d: 0.04 });
});

def('radio_out', { gain: 0.5, max: 1, minInt: 100, cat: 'ui', bus: 'voice', pv: 0.0, dur: 0.14 }, (S) => {
  const t = S.t;
  nz(S, { ft: 'bandpass', f: 2100, q: 1.2, pk: 0.45, a: 0.002, d: 0.08 });
  nz(S, { ft: 'highpass', f: 4000, pk: 0.3, a: 0.0005, d: 0.01 });
  const o = S.osc('square', 1400, t + 0.01, 0.04);
  const g = S.g(0);
  pulses(g.gain, [[t + 0.01, 0.03, 0.12]], 0.002, 0.008);
  S.ch(o, S.f('bandpass', 1500, 1.2), g, S.out);
});

export const SFX_NAMES = Object.keys(SFX).filter((n) => !n.startsWith('radio_'));

// ===========================================================================
// LOOPS – continuous sources (no stop time); released by the loop manager.
//
// fn(S, p, B) builds into S.out and may return a `ref` object (handles to
// params used by its events). `layers` are pre-rendered once at unlock into
// seamless looping buffers (B[i]); the live graph is then just a few looping
// buffer sources plus LFO modulation, so a loop costs a handful of nodes.
// Layer lengths are chosen co-prime-ish so the combined texture repeats
// rarely, and every instance starts at a random offset.
//   layers: [{ len, mode: 'xf' | 'lin' | 'wrap', fn(S, q) }]  (q = { r, len })
//   event(S, ref) fires every eventEvery = [min, max] seconds while audible.
//   amb  – non-spatial ambience bed (ducked lightly by big explosions)
//   pri  – global-cap priority (higher survives first)
// ===========================================================================
export const LOOPS = Object.create(null);

function ldef(name, cfg, fn) {
  LOOPS[name] = Object.assign({ name, gain: 0.5, maxAudible: 2, range: 1, fade: 0.6, pri: 1, amb: false, reverb: 0, layers: null }, cfg, { fn });
}

/** Snap a frequency to the loop's harmonic grid so periodic layers wrap with no phase jump. */
const grid = (f, len) => Math.max(1, Math.round(f * len)) / len;
const rnd = (r, a, b) => a + (b - a) * r();

/** Connect a slow random modulator (brown noise played very slowly) to a param. */
function wander(S, param, depth, rate) {
  const n = S.noise('brown', S.t, undefined, rate);
  const g = S.g(depth);
  n.connect(g);
  g.connect(param);
  return g;
}

ldef('storm_wind', { gain: 0.18, maxAudible: 1, range: 99, fade: 1.5, amb: true, pri: 2 }, (S) => {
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
  gain: 0.1, maxAudible: 1, range: 99, fade: 2.0, amb: true, pri: 2, eventEvery: [5, 12],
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

// --------------------------------------------------------------- vehicles

ldef('engine_light', {
  gain: 0.25, maxAudible: 3, range: 1, fade: 0.4, eventEvery: [2.5, 6.5],
  layers: [
    {
      len: 1.6, mode: 'lin', fn(S, q) {
        const L = q.len, D = L + 0.3;
        const bp = S.f('bandpass', 1100, 0.9);
        const am = S.g(0.55);
        S.lfo('square', grid(48, L), 0.4, am.gain, 0, D);
        for (const [f, typ, a] of [[96, 'sawtooth', 1], [144, 'square', 0.45], [192, 'sawtooth', 0.3]]) {
          const o = S.osc(typ, grid(f, L), 0, D);
          S.ch(o, S.g(a), bp);
        }
        S.ch(bp, am, S.f('lowpass', 3200, 0.7), S.g(0.7), S.out);
        const n = S.noise('pink', 0, D);
        S.ch(n, S.f('bandpass', 700, 1.2), S.g(0.35), am);
      },
    },
    {
      len: 2.2, mode: 'xf', fn(S, q) {
        const L = q.len, D = L + 0.3;
        const w = S.osc('sine', grid(1850, L), 0, D);
        S.ch(w, S.g(0.12), S.out);
        const w2 = S.osc('sine', grid(2775, L), 0, D);
        S.ch(w2, S.g(0.04), S.out);
        const n = S.noise('white', 0, D);
        S.ch(n, S.f('bandpass', 3200, 1.1), S.g(0.25), S.out);
      },
    },
  ],
  event(S, ref) {
    // Throttle blip: rev up, then settle back.
    const t = S.t, k = 1.18 + Math.random() * 0.15;
    for (const p of ref.rates) {
      p.setTargetAtTime(ref.base * k, t, 0.1);
      p.setTargetAtTime(ref.base, t + 0.35 + Math.random() * 0.4, 0.3);
    }
  },
}, (S, p, B) => {
  const t = S.t, r = Math.random;
  const base = rnd(r, 0.9, 1.12);
  const mg = S.g(0.9);
  const wg = S.g(0.4);
  mg.connect(S.out);
  wg.connect(S.out);
  const m = S.loopBuf(B[0], base, mg);
  const w = S.loopBuf(B[1], base, wg);
  const l1 = S.osc('sine', rnd(r, 0.15, 0.25), t);
  const l2 = S.osc('sine', rnd(r, 0.5, 0.75), t);
  const d1 = S.g(0.06 * base);
  const d2 = S.g(0.03 * base);
  l1.connect(d1); l2.connect(d2);
  for (const s of [m, w]) {
    d1.connect(s.playbackRate);
    d2.connect(s.playbackRate);
  }
  return { rates: [m.playbackRate, w.playbackRate], base };
});

ldef('tracks', {
  gain: 0.12, maxAudible: 3, range: 1, fade: 0.5, eventEvery: [1.5, 5],
  layers: [
    {
      len: 2.4, mode: 'lin', fn(S, q) {
        const L = q.len, D = L + 0.3;
        const lp = S.f('lowpass', 240, 2);
        const am = S.g(0.7);
        S.lfo('square', grid(7.5, L), 0.3, am.gain, 0, D);
        for (const [f, typ, a] of [[30.8, 'sawtooth', 1], [31.3, 'sawtooth', 1], [62, 'square', 0.5]]) {
          const o = S.osc(typ, grid(f, L), 0, D);
          S.ch(o, S.g(a * 0.5), lp);
        }
        S.ch(lp, am, S.out);
        const b = S.noise('brown', 0, D);
        S.ch(b, S.f('lowpass', 160), S.g(0.55), S.out);
      },
    },
    {
      len: 2.0, mode: 'wrap', fn(S, q) {
        // Track links hitting the sprockets: 18 per loop, plus 4 heavier clunks.
        const r = q.r, L = q.len, N = 18;
        for (let i = 0; i < N; i++) {
          const tt = (i / N) * L + (r() - 0.5) * 0.008;
          const a = 0.3 + r() * 0.4;
          nz(S, { t: Math.max(0, tt), ft: 'bandpass', f: 1500 + r() * 1700, q: 2 + r() * 2, pk: a, a: 0.0006, d: 0.015 + r() * 0.02 });
          if (r() < 0.6) tone(S, { t: Math.max(0, tt), f: 700 + r() * 450, pk: a * 0.12, a: 0.0006, d: 0.04 });
        }
        for (let i = 0; i < 4; i++) {
          const tt = (i / 4) * L + 0.05;
          nz(S, { t: tt, k: 'pink', ft: 'lowpass', f: 600, pk: 0.5, a: 0.002, d: 0.06 });
          metal(S, { t: tt, f: 300 + r() * 80, ratios: [1, 1.5, 2.3], pk: 0.06, d: 0.08 });
        }
      },
    },
    {
      len: 3.1, mode: 'xf', fn(S, q) {
        const D = q.len + 0.3;
        const n = S.noise('white', 0, D);
        S.ch(n, S.f('bandpass', 2350, 14), S.g(1.6), S.out);
        const o = S.osc('sine', 2300, 0, D);
        S.lfo('sine', 3.3, 60, o.frequency, 0, D);
        S.lfo('sine', 0.7, 120, o.frequency, 0, D);
        S.ch(o, S.g(0.12), S.out);
        const o2 = S.osc('sine', 3420, 0, D);
        S.lfo('sine', 2.1, 80, o2.frequency, 0, D);
        S.ch(o2, S.g(0.05), S.out);
      },
    },
  ],
  event(S, ref) {
    // A tread squeal comes and goes.
    const t = S.t, r = Math.random;
    if (r() < 0.35) return;
    ref.sq.setTargetAtTime(0.35 * (0.4 + r() * 0.6), t, 0.12);
    ref.sq.setTargetAtTime(0, t + 0.25 + r() * 0.8, 0.22);
  },
}, (S, p, B) => {
  const t = S.t, r = Math.random;
  const base = rnd(r, 0.94, 1.06);
  const dg = S.g(1.0), cg = S.g(0.75), sg = S.g(0);
  dg.connect(S.out); cg.connect(S.out); sg.connect(S.out);
  S.loopBuf(B[0], base, dg);
  const c = S.loopBuf(B[1], base, cg);
  S.loopBuf(B[2], rnd(r, 0.96, 1.04), sg);
  S.lfo('sine', rnd(r, 0.09, 0.14), 0.025 * base, c.playbackRate, t);
  return { sq: sg.gain };
});

ldef('rotor', {
  gain: 0.25, maxAudible: 2, range: 1.4, fade: 0.6,
  layers: [
    {
      len: 2.28, mode: 'wrap', fn(S, q) {
        // 12 blade passes (~5.3 Hz); alternate blades slap harder.
        const r = q.r, L = q.len, N = 12;
        for (let i = 0; i < N; i++) {
          const tt = (i / N) * L;
          const a = 0.75 + r() * 0.25;
          nz(S, { t: tt, k: 'pink', ft: 'lowpass', f: 520 + r() * 120, pk: 0.9 * a, a: 0.008, d: 0.09 });
          tone(S, { t: tt, f: 82, f1: 54, fs: 0.06, pk: 0.45 * a, a: 0.004, d: 0.08 });
          if (i % 2 === 0) nz(S, { t: tt + 0.004, ft: 'bandpass', f: 1800, q: 0.9, pk: 0.16 * a, a: 0.002, d: 0.03 });
        }
      },
    },
    {
      len: 2.5, mode: 'xf', fn(S, q) {
        const L = q.len, D = L + 0.3;
        const o = S.osc('sine', grid(1630, L), 0, D);
        S.ch(o, S.g(0.08), S.out);
        const o2 = S.osc('sine', grid(3260, L), 0, D);
        S.ch(o2, S.g(0.03), S.out);
        const n = S.noise('white', 0, D);
        S.ch(n, S.f('bandpass', 4000, 0.9), S.g(0.18), S.out);
        const b = S.noise('brown', 0, D);
        S.ch(b, S.f('lowpass', 130), S.g(0.6), S.out);
      },
    },
  ],
}, (S, p, B) => {
  const t = S.t, r = Math.random;
  const base = rnd(r, 0.95, 1.05);
  const cg = S.g(1.0), tg = S.g(0.45);
  cg.connect(S.out); tg.connect(S.out);
  const c = S.loopBuf(B[0], base, cg);
  const tb = S.loopBuf(B[1], 1, tg);
  const l = S.osc('sine', rnd(r, 0.1, 0.16), t);
  const d = S.g(0.02 * base);
  l.connect(d); d.connect(c.playbackRate); d.connect(tb.playbackRate);
  S.lfo('sine', rnd(r, 0.05, 0.09), 0.15, cg.gain, t);
  return {};
});

ldef('drone', {
  gain: 0.18, maxAudible: 2, range: 1, fade: 0.4, eventEvery: [3, 7],
  layers: [
    {
      len: 1.4, mode: 'lin', fn(S, q) {
        const L = q.len, D = L + 0.3;
        const bp = S.f('bandpass', 1400, 1.5);
        const am = S.g(0.75);
        S.lfo('sine', grid(33, L), 0.25, am.gain, 0, D);
        const o = S.osc('sawtooth', grid(196, L), 0, D);
        o.connect(bp);
        const o2 = S.osc('square', grid(294, L), 0, D);
        S.ch(o2, S.g(0.4), bp);
        S.ch(bp, am, S.g(0.6), S.out);
        const w = S.osc('sine', grid(2950, L), 0, D);
        S.ch(w, S.g(0.06), S.out);
        const n = S.noise('white', 0, D);
        S.ch(n, S.f('highpass', 5000), S.g(0.12), S.out);
      },
    },
  ],
  event(S, ref) {
    // Manoeuvre: brief climb or dive in engine note.
    const t = S.t, k = Math.random() < 0.5 ? 0.88 : 1.14;
    ref.rate.setTargetAtTime(ref.base * k, t, 0.25);
    ref.rate.setTargetAtTime(ref.base, t + 0.6 + Math.random() * 0.8, 0.4);
  },
}, (S, p, B) => {
  const t = S.t, r = Math.random;
  const base = rnd(r, 0.9, 1.15);
  const g = S.g(1);
  g.connect(S.out);
  const s = S.loopBuf(B[0], base, g);
  S.lfo('sine', rnd(r, 0.3, 0.45), 0.03 * base, s.playbackRate, t);
  S.lfo('sine', rnd(r, 0.9, 1.3), 0.012 * base, s.playbackRate, t);
  return { rate: s.playbackRate, base };
});

ldef('march', {
  gain: 0.45, maxAudible: 2, range: 1, fade: 0.6,
  layers: [
    { len: 4.0, mode: 'wrap', fn: (S, q) => squad(S, q, [7, 7, 8]) },
    { len: 4.6, mode: 'wrap', fn: (S, q) => squad(S, q, [8, 8, 9]) },
  ],
}, (S, p, B) => {
  const t = S.t, r = Math.random;
  const base = rnd(r, 0.94, 1.06);
  const g = S.g(0.8);
  g.connect(S.out);
  S.loopBuf(B[0], base, g);
  S.loopBuf(B[1], base, g);
  S.lfo('sine', rnd(r, 0.06, 0.1), 0.12, g.gain, t);
  return {};
});

/** Boot steps + gear jingle for a few soldiers; k[i] steps per loop keeps every walker seamless. */
function squad(S, q, steps) {
  const r = q.r, L = q.len;
  for (const k of steps) {
    const ph = r() * (L / k);
    const amp = 0.5 + r() * 0.5;
    for (let i = 0; i < k; i++) {
      const tt = ph + (i * L) / k + (r() - 0.5) * 0.02;
      const a = amp * (0.75 + r() * 0.3) * (i % 2 ? 0.85 : 1);
      nz(S, { t: tt, k: 'pink', ft: 'lowpass', f: 330 + r() * 120, pk: 0.65 * a, a: 0.002, d: 0.06 });
      tone(S, { t: tt, f: 95 + r() * 20, f1: 60, fs: 0.04, pk: 0.25 * a, a: 0.002, d: 0.05 });
      nz(S, { t: tt + 0.01, ft: 'bandpass', f: 1300 + r() * 1300, q: 1.2, pk: 0.22 * a, a: 0.004, d: 0.04 + r() * 0.03 });
      if (r() < 0.45) scatter(S, { t: tt + 0.02, span: 0.08, n: 2, pk: 0.06 * a, f: 4200, fr: 0.5, q: 5, d: 0.03, r });
    }
  }
}

// --------------------------------------------------------------- energy / fire

ldef('shield_hum', {
  gain: 0.065, maxAudible: 2, range: 0.9, fade: 0.5, eventEvery: [3, 8],
  layers: [
    {
      len: 3.2, mode: 'lin', fn(S, q) {
        const L = q.len, D = L + 0.3;
        const am = S.g(0.85);
        S.lfo('sine', grid(0.625, L), 0.15, am.gain, 0, D);
        am.connect(S.out);
        for (const [f, a] of [[55, 0.45], [110.3, 0.3], [165.6, 0.12], [221.2, 0.08]]) {
          const o = S.osc('sine', grid(f, L), 0, D);
          S.ch(o, S.g(a), am);
        }
        const s = S.osc('sawtooth', grid(55, L), 0, D);
        S.ch(s, S.f('lowpass', 300), S.g(0.1), am);
        const n = S.noise('white', 0, D);
        S.ch(n, S.f('bandpass', 4200, 3), S.g(0.06), S.out);
      },
    },
  ],
  event(S, ref) {
    // Field flicker: a quick dip with a small crackle.
    const t = S.t;
    ref.g.setTargetAtTime(0.45, t, 0.02);
    ref.g.setTargetAtTime(1, t + 0.08, 0.06);
    nz(S, { t, k: 'crackle', ft: 'highpass', f: 3000, pk: 0.25, a: 0.005, d: 0.18 });
  },
}, (S, p, B) => {
  const t = S.t, r = Math.random;
  const g = S.g(1);
  g.connect(S.out);
  const hg = S.g(1);
  hg.connect(g);
  S.loopBuf(B[0], rnd(r, 0.97, 1.03), hg);
  S.lfo('sine', rnd(r, 0.18, 0.28), 0.1, hg.gain, t);
  return { g: g.gain };
});

ldef('fire_crackle', {
  gain: 0.14, maxAudible: 3, range: 1, fade: 0.6, eventEvery: [1.2, 3.5],
  layers: [
    {
      len: 2.7, mode: 'xf', fn(S, q) {
        const D = q.len + 0.3;
        const n = S.noise('pink', 0, D);
        const am = S.g(0.6);
        const m = S.noise('brown', 0, D, 3);
        S.ch(m, S.g(1.0), am.gain);
        S.ch(n, S.f('lowpass', 800), am, S.g(0.7), S.out);
        const b = S.noise('brown', 0, D);
        S.ch(b, S.f('lowpass', 300), S.g(0.6), S.out);
      },
    },
    {
      len: 3.3, mode: 'wrap', fn(S, q) {
        const r = q.r, L = q.len;
        scatter(S, { t: 0, span: L - 0.05, n: 26, pk: 0.5, f: 3000, fr: 1.2, q: 1.5, d: 0.012, skew: 1, fade: 0, r });
        scatter(S, { t: 0, span: L - 0.05, n: 20, pk: 0.35, f: 1500, fr: 0.8, q: 2, d: 0.02, skew: 1, fade: 0, r });
        for (let i = 0; i < 3; i++) nz(S, { t: r() * (L - 0.2), k: 'pink', ft: 'lowpass', f: 900, pk: 0.35, a: 0.002, d: 0.05 });
      },
    },
  ],
  event(S) {
    // A sap pop or ember snap.
    const t = S.t, r = Math.random;
    nz(S, { t, ft: 'bandpass', f: 1500 + r() * 2500, q: 1.2, pk: 0.4 + r() * 0.4, a: 0.0005, d: 0.02 });
    if (r() < 0.5) nz(S, { t, k: 'crackle', ft: 'highpass', f: 1800, pk: 0.4, a: 0.01, d: 0.3 + r() * 0.3 });
  },
}, (S, p, B) => {
  const t = S.t, r = Math.random;
  const rg = S.g(0.9), pg = S.g(0.9);
  rg.connect(S.out); pg.connect(S.out);
  S.loopBuf(B[0], rnd(r, 0.9, 1.1), rg);
  S.loopBuf(B[1], rnd(r, 0.9, 1.1), pg);
  S.lfo('sine', rnd(r, 0.11, 0.2), 0.2, rg.gain, t);
  return {};
});

// --------------------------------------------------------------- theme ambience beds

function birdCall(S) {
  const r = Math.random, t = S.t;
  const lp = S.f('lowpass', 5000 + r() * 3000);
  S.ch(lp, S.pan((r() * 2 - 1) * 0.8), S.out);
  const kind = r();
  if (kind < 0.5) {
    const n = 2 + Math.floor(r() * 4), f0 = 2600 + r() * 1600;
    for (let i = 0; i < n; i++) {
      tone(S, { t: t + i * (0.09 + r() * 0.05), f: f0 * (0.9 + r() * 0.15), f1: f0 * (1.25 + r() * 0.3), fs: 0.05, pk: 0.05 + r() * 0.04, a: 0.006, d: 0.06, to: lp });
    }
  } else if (kind < 0.82) {
    let f = 1800 + r() * 1200, tt = t;
    const n = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const f1 = f * (0.8 + r() * 0.45);
      tone(S, { t: tt, f, f1, fs: 0.18, pk: 0.045, a: 0.03, d: 0.22, to: lp });
      tt += 0.25 + r() * 0.1;
      f = f1;
    }
  } else {
    fm(S, { t, fc: 3200 + r() * 800, fm: 28 + r() * 14, idx: 400, idx1: 300, pk: 0.035, a: 0.03, d: 0.45, to: lp });
  }
}

ldef('ambience_temperate', {
  gain: 0.16, maxAudible: 1, range: 99, fade: 2.5, amb: true, pri: 3, reverb: 0.25, eventEvery: [1.8, 5.5],
  event: (S) => birdCall(S),
}, (S) => {
  const t = S.t, r = Math.random;
  const wind = (pan, f, q, amp) => {
    const n = S.noise('pink', t);
    const bp = S.f('bandpass', f, q);
    wander(S, bp.frequency, f * 0.9, rnd(r, 0.012, 0.018));
    const g = S.g(amp);
    wander(S, g.gain, amp * 1.4, rnd(r, 0.018, 0.03));
    S.ch(n, bp, g, S.pan(pan), S.out);
  };
  wind(-0.5, 420, 0.7, 0.5);
  wind(0.45, 650, 0.9, 0.35);
  const lo = S.noise('brown', t);
  S.ch(lo, S.f('lowpass', 220), S.g(0.3), S.out);
  // Rustling grass: bright noise gated by faster random gusts.
  const gr = S.noise('white', t, undefined, 0.97);
  const gg = S.g(0.05);
  wander(S, gg.gain, 0.17, 0.09);
  S.ch(gr, S.f('highpass', 2800, 0.7), S.f('bandpass', 5200, 0.6), gg, S.pan(0.2), S.out);
  return {};
});

ldef('ambience_arctic', {
  gain: 0.17, maxAudible: 1, range: 99, fade: 2.5, amb: true, pri: 3, reverb: 0.35, eventEvery: [4, 11],
  event(S) {
    const r = Math.random, t = S.t;
    const pan = S.pan((r() * 2 - 1) * 0.7);
    pan.connect(S.out);
    const u = r();
    if (u < 0.6) {
      // Ice creak: stick-slip pulse train through hollow resonances.
      const dur = 0.4 + r() * 0.9;
      const o = S.osc('sawtooth', 40 + r() * 50, t, dur + 0.02);
      for (let x = t; x < t + dur; x += 0.03 + r() * 0.09) o.frequency.setValueAtTime(30 + r() * 90, x);
      const b1 = S.f('bandpass', 700 + r() * 500, 6);
      const b2 = S.f('bandpass', 1800 + r() * 900, 8);
      const g = S.g(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.1, t + 0.05);
      g.gain.setValueAtTime(0.09, t + dur - 0.1);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(b1); o.connect(b2); b1.connect(g); b2.connect(g);
      S.ch(g, S.f('lowpass', 3000), pan);
    } else if (u < 0.85) {
      // Distant ice-sheet "zing" and low boom.
      tone(S, { f: 1800 + r() * 900, f1: 260, fs: 0.6, pk: 0.05, a: 0.002, d: 0.8, to: pan });
      tone(S, { f: 70, f1: 40, fs: 0.5, pk: 0.12, a: 0.01, d: 0.9, to: pan });
    } else {
      nz(S, { k: 'pink', ft: 'bandpass', f: 900 + r() * 600, q: 0.8, pk: 0.25, a: 0.4, d: 1.2, to: pan });
    }
  },
}, (S) => {
  const t = S.t, r = Math.random;
  // Gusting wind: two bands whose level and centre wander independently.
  const w1 = S.noise('pink', t);
  const b1 = S.f('bandpass', 500, 1.0);
  wander(S, b1.frequency, 420, 0.02);
  const g1 = S.g(0.5);
  wander(S, g1.gain, 0.8, rnd(r, 0.03, 0.045));
  S.ch(w1, b1, g1, S.pan(-0.4), S.out);
  const w2 = S.noise('pink', t, undefined, 0.98);
  const b2 = S.f('bandpass', 1150, 1.6);
  wander(S, b2.frequency, 900, 0.025);
  const g2 = S.g(0.3);
  wander(S, g2.gain, 0.6, rnd(r, 0.035, 0.05));
  S.ch(w2, b2, g2, S.pan(0.45), S.out);
  // Eerie whistle through a narrow band.
  const wh = S.noise('white', t);
  const bw = S.f('bandpass', 1500, 22);
  wander(S, bw.frequency, 1100, 0.03);
  const gw = S.g(0.12);
  wander(S, gw.gain, 0.3, 0.04);
  S.ch(wh, bw, gw, S.out);
  // Snow hiss.
  const sn = S.noise('white', t, undefined, 0.96);
  const gs = S.g(0.035);
  wander(S, gs.gain, 0.09, 0.05);
  S.ch(sn, S.f('highpass', 5500), gs, S.pan(0.15), S.out);
  const lo = S.noise('brown', t);
  S.ch(lo, S.f('lowpass', 150), S.g(0.3), S.out);
  return {};
});

ldef('ambience_night', {
  gain: 0.24, maxAudible: 1, range: 99, fade: 2.5, amb: true, pri: 3, reverb: 0.3, eventEvery: [9, 24],
  layers: [
    {
      len: 3.0, mode: 'wrap', fn(S, q) {
        // Crickets: each chirps k times per loop, 3-4 pulses per chirp.
        const r = q.r, L = q.len;
        for (const [f, k, a] of [[4300, 5, 0.5], [4650, 6, 0.35], [5100, 4, 0.25], [3900, 7, 0.2]]) {
          const o = S.osc('sine', f * (0.98 + r() * 0.04), 0, L + 0.3);
          const g = S.g(0);
          S.ch(o, g, S.out);
          const ph = r() * (L / k);
          for (let i = 0; i < k; i++) {
            const t0 = ph + (i * L) / k;
            const np = 3 + (r() < 0.5 ? 1 : 0);
            const aa = a * (0.7 + r() * 0.3);
            for (let j = 0; j < np; j++) {
              const tt = t0 + j * 0.028;
              g.gain.setValueAtTime(0, tt);
              g.gain.linearRampToValueAtTime(aa, tt + 0.004);
              g.gain.linearRampToValueAtTime(aa * 0.6, tt + 0.012);
              g.gain.linearRampToValueAtTime(0, tt + 0.02);
            }
          }
        }
      },
    },
    {
      len: 5.3, mode: 'wrap', fn(S, q) {
        // Frogs: pulse-train croaks through a formant.
        const r = q.r, L = q.len;
        for (const [f, k, a] of [[310, 3, 0.5], [420, 2, 0.35], [255, 4, 0.3]]) {
          const o = S.osc('sawtooth', f, 0, L + 0.4);
          const bp = S.f('bandpass', f * 2.2, 4);
          const g = S.g(0);
          S.ch(o, bp, g, S.out);
          const ph = r() * (L / k);
          for (let i = 0; i < k; i++) {
            const t0 = ph + (i * L) / k;
            const np = 4 + Math.floor(r() * 5);
            const rate = 0.022 + r() * 0.008;
            for (let j = 0; j < np; j++) {
              const tt = t0 + j * rate;
              g.gain.setValueAtTime(0, tt);
              g.gain.linearRampToValueAtTime(a, tt + 0.004);
              g.gain.linearRampToValueAtTime(0, tt + rate * 0.85);
            }
          }
        }
      },
    },
  ],
  event(S) {
    const r = Math.random, t = S.t;
    const lp = S.f('lowpass', 1300);
    S.ch(lp, S.pan((r() * 2 - 1) * 0.8), S.out);
    const u = r();
    if (u < 0.55) {
      // Distant dog barks.
      const n = 2 + Math.floor(r() * 3);
      const f0 = 420 + r() * 160;
      let tt = t;
      for (let i = 0; i < n; i++) {
        const o = S.osc('sawtooth', f0, tt, 0.16);
        S.exp(o.frequency, tt, f0 * 1.15, tt + 0.12, f0 * 0.8);
        const g = S.g(0);
        S.perc(g.gain, tt, 0.06, 0.01, 0.13);
        S.ch(o, S.f('bandpass', 900, 3), g, lp);
        nz(S, { t: tt, ft: 'bandpass', f: 1200, q: 1, pk: 0.03, a: 0.005, d: 0.08, to: lp });
        tt += 0.22 + r() * 0.25;
      }
    } else if (u < 0.8) {
      // Far-off siren wail.
      const dur = 6 + r() * 2;
      const o = S.osc('triangle', 650, t, dur + 0.05);
      o.frequency.setValueAtTime(650, t);
      for (let x = t, up = true; x < t + dur; x += 1.1, up = !up) o.frequency.linearRampToValueAtTime(up ? 940 : 650, x + 1.1);
      const g = S.g(0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.025, t + 1.5);
      g.gain.setValueAtTime(0.025, t + dur - 1.5);
      g.gain.linearRampToValueAtTime(0, t + dur);
      S.ch(o, g, lp);
    } else {
      // Owl.
      for (const [dt, f] of [[0, 390], [0.45, 360]]) tone(S, { t: t + dt, f, f1: f * 0.92, fs: 0.3, pk: 0.05, a: 0.06, d: 0.32, to: lp });
    }
  },
}, (S, p, B) => {
  const t = S.t, r = Math.random;
  const cg = S.g(0.45);
  wander(S, cg.gain, 0.25, 0.03);
  S.loopBuf(B[0], 1, cg);
  S.ch(cg, S.pan(0.1), S.out);
  const fg = S.g(0.4);
  S.loopBuf(B[1], rnd(r, 0.97, 1.03), fg);
  S.ch(fg, S.f('lowpass', 2500), S.pan(-0.35), S.out);
  // Generator hum off to one side.
  const hg = S.g(1);
  S.lfo('sine', 0.3, 0.15, hg.gain, t);
  const h1 = S.osc('sawtooth', 50, t);
  S.ch(h1, S.f('lowpass', 260), S.g(0.06), hg);
  const h2 = S.osc('sine', 100, t);
  S.ch(h2, S.g(0.04), hg);
  const h3 = S.osc('sine', 150, t);
  S.ch(h3, S.g(0.015), hg);
  S.ch(hg, S.pan(0.5), S.out);
  const air = S.noise('pink', t);
  S.ch(air, S.f('lowpass', 600), S.g(0.12), S.out);
  return {};
});

ldef('ambience_wasteland', {
  gain: 0.16, maxAudible: 1, range: 99, fade: 2.5, amb: true, pri: 3, reverb: 0.3, eventEvery: [3.5, 10],
  event(S) {
    const r = Math.random, t = S.t;
    const lp = S.f('lowpass', 3500);
    S.ch(lp, S.pan((r() * 2 - 1) * 0.8), S.out);
    if (r() < 0.7) {
      // Distant electrical crackle with a buzzing arc.
      const d = 0.1 + r() * 0.5;
      nz(S, { t, k: 'crackle', ft: 'highpass', f: 2000, pk: 0.35, a: 0.005, d, rate: 1.2 + r() * 0.5, to: lp });
      const o = S.osc('sawtooth', 110 + r() * 40, t, d);
      const am = S.g(0.5);
      S.lfo('square', 25 + r() * 20, 0.5, am.gain, t, d);
      const g = S.g(0);
      S.perc(g.gain, t, 0.04, 0.005, d);
      S.ch(o, S.f('bandpass', 1800, 1), am, g, lp);
    } else {
      // Crystal ping.
      metal(S, { t, f: 1300 + r() * 900, ratios: [1, 1.41, 2.23, 3.1], pk: 0.04, d: [2, 1.4, 0.9, 0.5], tilt: 0.6, to: lp });
    }
  },
}, (S) => {
  const t = S.t, r = Math.random;
  // Hot dry wind and sand hiss.
  const w = S.noise('pink', t);
  const bp = S.f('bandpass', 900, 0.8);
  wander(S, bp.frequency, 750, 0.02);
  const wg = S.g(0.45);
  wander(S, wg.gain, 0.7, rnd(r, 0.025, 0.04));
  S.ch(w, bp, wg, S.pan(-0.3), S.out);
  const sand = S.noise('white', t, undefined, 0.98);
  const sg = S.g(0.06);
  wander(S, sg.gain, 0.15, 0.06);
  S.ch(sand, S.f('highpass', 3500), sg, S.pan(0.35), S.out);
  // Eerie crystal resonance drones: slowly breathing, gently beating cluster.
  const cbp = S.f('bandpass', 1100, 0.5);
  const cg = S.g(0.5);
  S.ch(cbp, cg, S.out);
  for (const [f, a, pn] of [[392, 0.05, -0.5], [415.3, 0.03, 0.4], [587.3, 0.04, 0.1], [880.6, 0.025, -0.2], [1244.5, 0.015, 0.6]]) {
    const o = S.osc(f > 800 ? 'sine' : 'triangle', f, t);
    S.lfo('sine', rnd(r, 0.05, 0.12), f * 0.002, o.frequency, t);
    const g = S.g(a);
    S.lfo('sine', rnd(r, 0.015, 0.045), a, g.gain, t);
    S.ch(o, g, S.pan(pn), cbp);
  }
  const lo = S.noise('brown', t);
  S.ch(lo, S.f('lowpass', 90), S.g(0.4), S.out);
  return {};
});

export const LOOP_NAMES = Object.keys(LOOPS);
