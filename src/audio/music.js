// Generative music for Iron Perimeter: an original driving industrial battle
// track, an ominous atmospheric menu track, and short stingers. Everything is
// scheduled with a lookahead scheduler against ctx.currentTime.

import { getCache, Synth, mulberry32, clamp, smoothstep, mtof, nz, tone, metal, fm, krate } from './dsp.js';

const MUSIC_LEVEL = 0.25; // music sits well under SFX by default

// ===========================================================================
// Instruments – each schedules one note into a track layer and self-cleans.
// ===========================================================================

function begin(tr, layer, t) {
  const L = tr.L[layer] || tr.L.fx;
  tr.ms._activeNotes++;
  return new Synth(tr.ctx, L.in, t, tr.ms._cache);
}

function end(tr, S) {
  S.onEnd(() => {
    tr.ms._activeNotes--;
  });
}

function kick(tr, t, vel = 1) {
  const S = begin(tr, 'kick', t);
  const o = S.osc('sine', 165, t, 0.42);
  krate(o.frequency);
  o.frequency.setValueAtTime(170, t);
  o.frequency.exponentialRampToValueAtTime(54, t + 0.065);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.35);
  const g = S.g(0);
  S.perc(g.gain, t, 1.0 * vel, 0.002, 0.38);
  S.ch(o, g, S.out);
  nz(S, { t, ft: 'highpass', f: 2500, pk: 0.3 * vel, a: 0.0005, d: 0.012 });
  end(tr, S);
}

function snare(tr, t, vel = 1, tight = false) {
  const S = begin(tr, 'snare', t);
  nz(S, { t, ft: 'highpass', f: 1300, pk: 0.7 * vel, a: 0.001, d: tight ? 0.09 : 0.19 });
  nz(S, { t, k: 'pink', ft: 'bandpass', f: 3800, q: 1, pk: 0.35 * vel, a: 0.001, d: 0.07 });
  tone(S, { t, type: 'triangle', f: 215, f1: 168, fs: 0.08, pk: 0.55 * vel, a: 0.001, d: 0.09 });
  end(tr, S);
}

function hat(tr, t, vel, open) {
  const S = begin(tr, 'hats', t);
  nz(S, { t, pk: vel * 0.55, a: 0.0008, d: open ? 0.24 : 0.035 });
  end(tr, S);
}

function bass(tr, t, midi, len, vel, cutoff) {
  const S = begin(tr, 'bass', t);
  const f = mtof(midi);
  const dur = len + 0.07;
  const o1 = S.osc('sawtooth', f, t, dur);
  const o2 = S.osc('square', f, t, dur);
  o2.detune.value = 9;
  const sub = S.osc('sine', f, t, dur);
  const lp = S.f('lowpass', cutoff, 7);
  lp.frequency.setValueAtTime(cutoff * (1.8 + 2.4 * vel), t);
  lp.frequency.exponentialRampToValueAtTime(cutoff, t + 0.11);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.42 * vel, t + 0.004);
  g.gain.setValueAtTime(0.36 * vel, t + len);
  g.gain.linearRampToValueAtTime(0, t + len + 0.05);
  o1.connect(lp);
  S.ch(o2, S.g(0.5), lp);
  S.ch(lp, g, S.out);
  S.ch(sub, S.g(0.55), g);
  end(tr, S);
}

function pad(tr, t, notes, len, cutoff, vel = 1) {
  const S = begin(tr, 'pad', t);
  const lp = S.f('lowpass', cutoff, 1.2);
  lp.frequency.setValueAtTime(cutoff * 0.5, t);
  lp.frequency.linearRampToValueAtTime(cutoff, t + len * 0.5);
  lp.frequency.linearRampToValueAtTime(cutoff * 0.7, t + len);
  const g = S.g(0);
  const atk = Math.min(0.8, len * 0.3);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.13 * vel, t + atk);
  g.gain.setValueAtTime(0.115 * vel, t + len);
  g.gain.linearRampToValueAtTime(0, t + len + 1.2);
  for (const m of notes) {
    for (const dt of [-9, 9]) {
      const o = S.osc('sawtooth', mtof(m), t, len + 1.25);
      o.detune.value = dt + (tr.rng() - 0.5) * 4;
      o.connect(lp);
    }
  }
  S.ch(lp, g, S.out);
  end(tr, S);
}

function drone(tr, t, midi, len) {
  const S = begin(tr, 'drone', t);
  const lp = S.f('lowpass', 200, 2);
  S.lfo('sine', 0.11, 70, lp.frequency, t, len + 1.6);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.3, t + 1.2);
  g.gain.setValueAtTime(0.3, t + len);
  g.gain.linearRampToValueAtTime(0, t + len + 1.5);
  for (const [m, dt] of [[midi, -6], [midi, 6], [midi + 12, 0]]) {
    const o = S.osc('sawtooth', mtof(m), t, len + 1.6);
    o.detune.value = dt;
    o.connect(lp);
  }
  S.ch(lp, g, S.out);
  end(tr, S);
}

function anvil(tr, t, f, vel, decay = 0.4, layer = 'metal') {
  const S = begin(tr, layer, t);
  fm(S, { t, fc: f, fm: f * 1.414, idx: f * 3, idx1: f * 0.1, is: decay * 0.6, pk: 0.3 * vel, a: 0.001, d: decay });
  const a = S.osc('sine', f * 2.76, t, decay + 0.05);
  const b = S.osc('sine', f * 0.53, t, decay + 0.05);
  const rm = S.g(0);
  b.connect(rm.gain);
  a.connect(rm);
  const g = S.g(0);
  S.perc(g.gain, t, 0.25 * vel, 0.001, decay * 0.7);
  S.ch(rm, g, S.out);
  nz(S, { t, ft: 'bandpass', f: Math.min(f * 4, 12000), q: 2, pk: 0.25 * vel, a: 0.0005, d: 0.03 });
  end(tr, S);
}

function lead(tr, t, midi, len, vel) {
  const S = begin(tr, 'lead', t);
  const f = mtof(midi);
  const dur = len + 0.15;
  const o1 = S.osc('square', f, t, dur);
  const o2 = S.osc('sawtooth', f, t, dur);
  o2.detune.value = 12;
  for (const o of [o1, o2]) {
    o.frequency.setValueAtTime(f * 0.97, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
  }
  const vg = S.g(0);
  vg.gain.setValueAtTime(0, t);
  vg.gain.linearRampToValueAtTime(0, t + 0.12);
  vg.gain.linearRampToValueAtTime(f * 0.012, t + 0.35);
  const v = S.osc('sine', 5.5, t, dur);
  v.connect(vg);
  vg.connect(o1.frequency);
  vg.connect(o2.frequency);
  const lp = S.f('lowpass', 4000, 3);
  lp.frequency.setValueAtTime(4200, t);
  lp.frequency.exponentialRampToValueAtTime(1800, t + Math.max(0.1, len));
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.22 * vel, t + 0.01);
  g.gain.setValueAtTime(0.18 * vel, t + len);
  g.gain.linearRampToValueAtTime(0, t + len + 0.1);
  o1.connect(lp);
  S.ch(o2, S.g(0.6), lp);
  S.ch(lp, g, S.out);
  end(tr, S);
}

function arp(tr, t, midi, vel, cutoff) {
  const S = begin(tr, 'arp', t);
  const o = S.osc('square', mtof(midi), t, 0.13);
  const lp = S.f('lowpass', cutoff, 4);
  const g = S.g(0);
  S.perc(g.gain, t, 0.16 * vel, 0.002, 0.1);
  S.ch(o, lp, g, S.out);
  end(tr, S);
}

function tom(tr, t, f, vel, layer = 'perc') {
  const S = begin(tr, layer, t);
  tone(S, { t, f: f * 1.7, f1: f, fs: 0.05, pk: 0.75 * vel, a: 0.001, d: 0.28 });
  nz(S, { t, ft: 'bandpass', f: f * 3, q: 1.2, pk: 0.25 * vel, a: 0.0008, d: 0.05 });
  end(tr, S);
}

function clank(tr, t, vel) {
  const S = begin(tr, 'perc', t);
  metal(S, { t, f: 420 + tr.rng() * 60, ratios: [1, 1.83, 2.61, 3.9], pk: 0.22 * vel, d: [0.18, 0.12, 0.09, 0.06] });
  nz(S, { t, ft: 'bandpass', f: 1800, q: 6, pk: 0.6 * vel, a: 0.0005, d: 0.05 });
  end(tr, S);
}

function crash(tr, t, vel = 1, layer = 'fx') {
  const S = begin(tr, layer, t);
  nz(S, { t, ft: 'highpass', f: 4500, pk: 0.4 * vel, a: 0.002, d: 1.8 });
  nz(S, { t, ft: 'bandpass', f: 7000, q: 0.8, pk: 0.2 * vel, a: 0.001, d: 0.6 });
  end(tr, S);
}

function riser(tr, t, len, vel = 1, layer = 'fx') {
  const S = begin(tr, layer, t);
  const n = S.noise('white', t, len + 0.05);
  const bp = S.f('bandpass', 300, 3);
  S.exp(bp.frequency, t, 300, t + len, 6500);
  const g = S.g(0);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.4 * vel, t + len);
  g.gain.linearRampToValueAtTime(0, t + len + 0.03);
  S.ch(n, bp, g, S.out);
  const o = S.osc('sawtooth', mtof(50), t, len + 0.05);
  S.exp(o.frequency, t, mtof(50), t + len, mtof(74));
  const lp = S.f('lowpass', 600, 2);
  S.exp(lp.frequency, t, 600, t + len, 3000);
  const og = S.g(0);
  og.gain.setValueAtTime(0.001, t);
  og.gain.exponentialRampToValueAtTime(0.08 * vel, t + len);
  og.gain.linearRampToValueAtTime(0, t + len + 0.03);
  S.ch(o, lp, og, S.out);
  end(tr, S);
}

function impact(tr, t, vel = 1, layer = 'fx') {
  const S = begin(tr, layer, t);
  tone(S, { t, f: 72, f1: 30, fs: 0.6, pk: 0.9 * vel, a: 0.003, d: 1.2 });
  nz(S, { t, k: 'brown', ft: 'lowpass', f: 400, f1: 80, fs: 1, pk: 0.6 * vel, a: 0.004, d: 1.0 });
  nz(S, { t, ft: 'lowpass', f: 3000, f1: 200, fs: 0.5, pk: 0.35 * vel, a: 0.002, d: 0.6 });
  end(tr, S);
}

function stab(tr, t, root, vel = 1, layer = 'fx', len = 0.45) {
  const S = begin(tr, layer, t);
  const sh = S.ws(4);
  const lp = S.f('lowpass', 4000, 2);
  S.exp(lp.frequency, t, 4000, t + len * 0.7, 700);
  const g = S.g(0);
  S.perc(g.gain, t, 0.3 * vel, 0.003, len);
  for (const m of [root, root + 7, root + 12]) {
    for (const dt of [-8, 8]) {
      const o = S.osc('sawtooth', mtof(m), t, len + 0.05);
      o.detune.value = dt;
      o.connect(sh);
    }
  }
  S.ch(sh, S.g(0.5), lp, g, S.out);
  end(tr, S);
}

function subPulse(tr, t, midi, vel) {
  const S = begin(tr, 'sub', t);
  const f = mtof(midi);
  tone(S, { t, f: f * 1.5, f1: f, fs: 0.04, pk: 0.8 * vel, a: 0.006, d: 0.55 });
  tone(S, { t, f: f * 2, pk: 0.22 * vel, a: 0.006, d: 0.3 }); // octave so small speakers hear it
  end(tr, S);
}

function boom(tr, t, vel = 1) {
  const S = begin(tr, 'boom', t);
  tone(S, { t, f: 58, f1: 27, fs: 1.0, pk: 0.7 * vel, a: 0.01, d: 2.2 });
  nz(S, { t, k: 'brown', ft: 'lowpass', f: 300, f1: 60, fs: 2, pk: 0.55 * vel, a: 0.02, d: 2.5 });
  end(tr, S);
}

function ping(tr, t, f) {
  const S = begin(tr, 'ping', t);
  tone(S, { t, f, pk: 0.17, a: 0.002, d: 1.1 });
  tone(S, { t, f: f * 2.01, pk: 0.04, a: 0.002, d: 0.5 });
  end(tr, S);
}

function bell(tr, t, midi, vel) {
  const S = begin(tr, 'bell', t);
  metal(S, { t, f: mtof(midi), ratios: [1, 2.0, 2.76, 4.07, 5.4], pk: 0.16 * vel, d: [2.2, 1.4, 1.0, 0.6, 0.4], tilt: 0.8 });
  end(tr, S);
}

function eerie(tr, t, len) {
  const S = begin(tr, 'eerie', t);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.05, t + len * 0.4);
  g.gain.linearRampToValueAtTime(0, t + len);
  const am = S.g(0.7);
  S.lfo('sine', 3.3, 0.3, am.gain, t, len + 0.05);
  for (const f of [1318.5, 1396.9]) {
    const o = S.osc('sine', f, t, len + 0.05);
    S.lfo('sine', 0.2 + tr.rng() * 0.2, 4, o.frequency, t, len + 0.05);
    o.connect(am);
  }
  S.ch(am, g, S.out);
  end(tr, S);
}

// ===========================================================================
// Battle track definition (D minor, 126 BPM)
// ===========================================================================

const BCH = {
  Dm: { r: 38, pad: [62, 65, 69], arp: [74, 77, 81, 86] },
  Bb: { r: 34, pad: [62, 65, 70], arp: [70, 74, 77, 82] },
  C: { r: 36, pad: [64, 67, 72], arp: [72, 76, 79, 84] },
  A: { r: 33, pad: [61, 64, 69], arp: [69, 73, 76, 81] },
  Gm: { r: 43, pad: [62, 67, 70], arp: [67, 70, 74, 79] },
  F: { r: 41, pad: [60, 65, 69], arp: [65, 69, 72, 77] },
};
const P1 = ['Dm', 'Dm', 'Bb', 'Bb', 'C', 'C', 'A', 'A'];
const P2 = ['Dm', 'Bb', 'Gm', 'A', 'Dm', 'Bb', 'C', 'A'];
const P3 = ['Bb', 'Bb', 'C', 'C', 'Dm', 'Dm', 'A', 'A'];
const P4 = ['Dm', 'F', 'C', 'Gm', 'Dm', 'F', 'C', 'A'];

const IV = { 0: 0, o: 12, 5: 7, 7: 10, 3: 3 };
function parsePat(p) {
  const ev = new Array(16).fill(null);
  for (let i = 0; i < 16; i++) {
    const c = p[i];
    if (c in IV) {
      let len = 1;
      while (i + len < 16 && p[i + len] === '-') len++;
      ev[i] = { iv: IV[c], len };
    }
  }
  return ev;
}
const BASS = {
  sparse: parsePat('0---....0---..5.'),
  long: parsePat('0---------------'),
  pulse8: parsePat('0.0.0.0.0.0.0.o.'),
  drive: parsePat('0.00o.000.00o.05'),
  gallop: parsePat('0.000.000.000.o5'),
  synco: parsePat('0..0..0.o..0..5.'),
};

function motif(list) {
  const by = Array.from({ length: 32 }, () => []);
  for (const [s, m, len] of list) by[s].push({ m, len });
  return by;
}
const MOTIFS = [
  motif([[0, 74, 3], [3, 72, 1], [4, 74, 2], [6, 77, 2], [8, 76, 4], [12, 72, 2], [14, 69, 2], [16, 70, 6], [22, 69, 2], [24, 67, 4], [28, 69, 4]]),
  motif([[0, 81, 2], [2, 81, 1], [3, 79, 1], [4, 77, 2], [6, 76, 2], [8, 74, 6], [14, 73, 2], [16, 74, 2], [18, 77, 2], [20, 76, 4], [24, 72, 4], [28, 73, 4]]),
  motif([[0, 69, 6], [6, 72, 2], [8, 74, 8], [16, 77, 3], [19, 76, 3], [22, 74, 2], [24, 72, 6], [30, 69, 2]]),
];
const ARP_PATS = [
  [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3],
  [0, 2, 1, 3, 0, 2, 1, 3, 1, 3, 2, 0, 1, 3, 2, 3],
  [3, 2, 1, 0, 3, 2, 1, 0, 2, 1, 0, 1, 2, 3, 2, 1],
];
const HAT_ACC = [0.95, 0.38, 0.68, 0.4];
const METAL_F = [523, 698, 587, 784];

const BATTLE = {
  bpm: 126,
  swing: 0.09,
  fadeIn: 1.2,
  gain: 1,
  layers: {
    kick: { pre: ['ws', 1.3] },
    snare: { gate: 0.55, rev: 0.06, trim: 2.8 },
    hats: { pre: ['hp', 7000], rev: 0.04, trim: 3.0 },
    bass: { pre: ['ws', 3], post: ['lp', 3600], trim: 0.25 },
    pad: { rev: 0.55, trim: 0.75 },
    metal: { rev: 0.4, dly: 0.12, trim: 1.8 },
    lead: { dly: 0.32, rev: 0.22, trim: 0.85 },
    arp: { pre: ['hp', 250], dly: 0.28, rev: 0.12, trim: 2.6 },
    perc: { rev: 0.22, trim: 1.3 },
    fx: { rev: 0.4, trim: 1.2 },
  },
  sections: [
    { id: 'intro', bars: 8, prog: P1, bass: 'sparse', drums: 'intro', e: -0.2 },
    { id: 'A', bars: 16, prog: P1, bass: 'drive', drums: 'four', e: 0 },
    { id: 'B', bars: 16, prog: P2, bass: 'synco', drums: 'break', lead: true, motif: 0, arp: true, e: 0.05 },
    { id: 'brk', bars: 8, prog: P3, bass: 'long', drums: 'none', arp: true, e: -0.15, riser: true, maxE: 0.92 },
    { id: 'drop', bars: 16, prog: P4, bass: 'gallop', drums: 'four', lead: true, motif: 1, arp: true, stabs: true, e: 0.15, minE: 0.3 },
    { id: 'A2', bars: 16, prog: P1, bass: 'drive', drums: 'break', lead: true, motif: 2, e: 0 },
    { id: 'half', bars: 8, prog: P2, bass: 'synco', drums: 'half', arp: true, e: -0.05, riser: true },
  ],
  loopFrom: 1,
  levels(e) {
    return {
      kick: smoothstep(0.22, 0.4, e),
      snare: smoothstep(0.34, 0.52, e),
      hats: 0.5 + 0.5 * smoothstep(0.15, 0.6, e),
      bass: 0.75 + 0.25 * e,
      pad: 1 - 0.4 * e,
      metal: smoothstep(0.45, 0.62, e),
      lead: smoothstep(0.55, 0.72, e),
      arp: smoothstep(0.66, 0.82, e),
      perc: smoothstep(0.78, 0.92, e),
      fx: 1,
    };
  },
  step: battleStep,
};

function battleStep(tr, s, t, c) {
  const { sec, secBar, e, ch, on } = c;
  const T = tr.s16;
  const R = tr.rng;
  const ts = t + (s & 1 ? tr.def.swing * T : 0);
  const dr = sec.drums;
  const last = secBar === sec.bars - 1;
  const fillZone = last && dr !== 'none' && dr !== 'intro' && s >= 8;

  if (s === 0 && secBar === 0) {
    if (dr !== 'none' && dr !== 'intro' && e > 0.25) crash(tr, t, 0.85);
    if (sec.id === 'drop' || (sec.id === 'A' && tr.loops > 0)) impact(tr, t, sec.id === 'drop' ? 1 : 0.6);
  }
  if (s === 0 && on.pad) pad(tr, t, ch.pad, tr.barDur, 500 + 2300 * e, 1);
  if (sec.stabs && s === 0 && secBar % 4 === 0 && e > 0.4) stab(tr, t, ch.r + 12, 0.9);
  if (sec.riser && secBar === sec.bars - 2 && s === 0) riser(tr, t, tr.barDur * 2, 0.8);

  // Bass (pattern density follows energy).
  if (on.bass) {
    let bp = sec.bass;
    if (e < 0.28) bp = bp === 'long' ? 'long' : 'sparse';
    else if (e < 0.5 && (bp === 'drive' || bp === 'gallop')) bp = 'pulse8';
    if (fillZone && s >= 12 && bp !== 'long') bp = 'pulse8';
    const ev = BASS[bp][s];
    if (ev) {
      const cutoff = (220 + 2300 * Math.pow(e, 1.3)) * (dr === 'none' ? 0.55 : 1);
      const len = ev.len * T * (ev.len === 1 ? 0.75 : 0.95);
      bass(tr, ts, ch.r + ev.iv, len, s % 4 === 0 ? 1 : 0.72, cutoff);
    }
  }

  // Kick.
  if (on.kick && dr !== 'none') {
    let k = false;
    if (dr === 'four') k = s % 4 === 0 || (s === 14 && secBar % 2 === 1 && e > 0.5) || (s === 10 && R() < 0.12 * e);
    else if (dr === 'break') k = s === 0 || s === 7 || s === 10 || (s === 14 && secBar % 2 === 1);
    else if (dr === 'half') k = s === 0 || s === 11 || (s === 3 && secBar % 2 === 1);
    else if (dr === 'intro') k = secBar >= 4 && (s === 0 || s === 8);
    if (fillZone && s > 8) k = false;
    if (k) kick(tr, t, s === 0 ? 1 : 0.9);
  }

  // Snare + fills.
  if (on.snare) {
    if (fillZone) {
      if (s === 8 || s >= 10) snare(tr, ts, 0.35 + (0.65 * (s - 8)) / 7, true);
    } else if (dr === 'four' || dr === 'break') {
      if (s === 4 || s === 12) snare(tr, ts, 1);
      else if ((s === 7 || s === 15) && e > 0.6 && R() < 0.5) snare(tr, ts, 0.2, true);
      else if (secBar % 4 === 3 && s >= 14 && e > 0.4) snare(tr, ts, 0.5 + (s - 14) * 0.2, true);
    } else if (dr === 'half') {
      if (s === 8) snare(tr, ts, 1);
      else if (s === 15 && secBar % 2 === 1) snare(tr, ts, 0.4, true);
    } else if (dr === 'none' && last) {
      const nx = tr.peekNext();
      if (nx && nx.drums !== 'none' && (s % 2 === 0 || s >= 8)) snare(tr, ts, 0.2 + (0.7 * s) / 15, true);
    }
  }
  if (fillZone && (s === 12 || s === 14)) tom(tr, ts, s === 12 ? 140 : 98, 0.8, 'fx');

  // Hats.
  if (on.hats) {
    let hv = 0;
    const dense = e > 0.35 && dr !== 'intro' && dr !== 'none';
    if (dr === 'none') {
      if (e > 0.4 && s % 4 === 2) hv = 0.3;
    } else if (dense) hv = HAT_ACC[s % 4];
    else if (s % 2 === 0) hv = s % 4 === 2 ? 0.7 : 0.42;
    const open = dr !== 'none' && ((s === 14 && secBar % 2 === 1) || (sec.id === 'drop' && e > 0.7 && s % 4 === 2));
    if (hv > 0 || open) hat(tr, ts + (R() - 0.5) * 0.003, (open ? 0.75 : hv) * (0.85 + 0.15 * R()), open);
  }

  // Metallic percussion.
  if (on.metal) {
    const mf = METAL_F[(secBar + (s > 8 ? 1 : 0)) % METAL_F.length];
    if (dr === 'none') {
      if (s === 0 || (s === 8 && R() < 0.5)) anvil(tr, t, mf * 0.5, 0.7, 1.4);
    } else if (s === 3 || s === 11 || (s === 6 && secBar % 2 === 1)) anvil(tr, ts, mf, s === 3 ? 0.9 : 0.7, 0.35);
  }

  // Extra industrial percussion at high intensity.
  if (on.perc && dr !== 'none' && dr !== 'intro' && !fillZone) {
    if (s === 2 || s === 13) clank(tr, ts, 0.7);
    if (s === 7 || (s === 10 && secBar % 2 === 0)) tom(tr, ts, s === 7 ? 120 : 90, 0.55);
  }

  // Lead motif.
  if (on.lead && sec.lead) {
    const M = MOTIFS[sec.motif || 0];
    const idx = (secBar % 2) * 16 + s;
    const play = Math.floor(secBar / 2) % 2 === 0 || e > 0.8;
    if (play) {
      const up = e > 0.9 && secBar >= 8 ? 12 : 0;
      for (const n of M[idx]) lead(tr, ts, n.m + up, n.len * T * 0.92, 0.9);
    }
  }

  // Arpeggio.
  if (on.arp && sec.arp) {
    const pat = ARP_PATS[tr.arpPat];
    arp(tr, ts, ch.arp[pat[s]], s % 4 === 0 ? 1 : 0.7, 900 + 3200 * e);
  }
}

// ===========================================================================
// Menu track definition (A minor, 78 BPM, ominous)
// ===========================================================================

const MCH = {
  Am: { r: 33, pad: [57, 60, 64] },
  F: { r: 41, pad: [57, 60, 65] },
  Dm: { r: 38, pad: [57, 62, 65] },
  E: { r: 40, pad: [56, 59, 64] },
  C: { r: 36, pad: [55, 60, 64] },
  Esus: { r: 40, pad: [57, 59, 64] },
};
const MP1 = ['Am', 'Am', 'F', 'F', 'Dm', 'Dm', 'E', 'E'];
const MP2 = ['Am', 'Am', 'C', 'C', 'Dm', 'Dm', 'Esus', 'E'];
const MENU_METAL = [440, 523, 659, 622, 392];
const BELL_NOTES = [69, 72, 74, 76, 79, 81];

const MENU = {
  bpm: 78,
  swing: 0,
  fadeIn: 2.5,
  gain: 0.5,
  layers: {
    pad: { rev: 0.6 },
    drone: {},
    sub: {},
    metal: { rev: 0.75, dly: 0.2 },
    boom: { rev: 0.8 },
    ping: { dly: 0.5, rev: 0.5 },
    bell: { dly: 0.35, rev: 0.6 },
    hats: { pre: ['hp', 6000], rev: 0.2 },
    eerie: { rev: 0.5 },
    fx: { rev: 0.5 },
  },
  sections: [
    { id: 'calm', bars: 8, prog: MP1, ping: true },
    { id: 'pulse', bars: 8, prog: MP2, sub: true, metal: 0.06, ping: true, boom: 8 },
    { id: 'tension', bars: 8, prog: MP1, sub: true, metal: 0.12, boom: 4, bell: true, tick: true, eerie: true, swell: true },
    { id: 'pulse2', bars: 8, prog: MP2, sub: true, metal: 0.08, bell: true, ping: true },
    { id: 'release', bars: 8, prog: MP1, bell: true, metal: 0.04, swell: true },
  ],
  loopFrom: 1,
  levels() {
    return { pad: 1, drone: 1, sub: 1, metal: 1, boom: 1, ping: 1, bell: 1, hats: 1, eerie: 1, fx: 1 };
  },
  step: menuStep,
};

function menuStep(tr, s, t, c) {
  const { sec, secBar, ch } = c;
  const R = tr.rng;
  if (s === 0 && secBar % 2 === 0) {
    pad(tr, t, ch.pad, tr.barDur * 2, sec.id === 'tension' ? 1500 : 950, 1.1);
    drone(tr, t, ch.r, tr.barDur * 2);
  }
  if (sec.sub) {
    if (s === 0) subPulse(tr, t, ch.r, 1);
    else if (s === 3) subPulse(tr, t, ch.r, 0.6);
    else if (sec.id === 'tension' && (s === 8 || s === 11)) subPulse(tr, t, ch.r, s === 8 ? 0.8 : 0.5);
  }
  if (sec.metal && s % 2 === 0 && R() < sec.metal) {
    anvil(tr, t, MENU_METAL[Math.floor(R() * MENU_METAL.length)], 0.5, 1.6 + R(), 'metal');
  }
  if (sec.boom && s === 0 && secBar % sec.boom === 0) boom(tr, t, 0.9);
  if (sec.ping && s === 8 && secBar % 2 === 1) ping(tr, t, R() < 0.5 ? 1318.5 : 1760);
  if (sec.bell) {
    if ((s === 0 && R() < 0.5) || (s === 6 && R() < 0.3) || (s === 10 && R() < 0.35)) {
      tr.bellIdx = clamp(tr.bellIdx + Math.floor(R() * 5) - 2, 0, BELL_NOTES.length - 1);
      bell(tr, t, BELL_NOTES[tr.bellIdx], 0.8);
    }
  }
  if (sec.tick && s % 2 === 0) hat(tr, t, s % 4 === 0 ? 0.2 : 0.11, false);
  if (sec.eerie && secBar === 0 && s === 0) eerie(tr, t, tr.barDur * sec.bars);
  if (sec.swell && secBar === sec.bars - 1 && s === 8) riser(tr, t, tr.barDur / 2, 0.35);
}

const TRACKS = { battle: BATTLE, menu: MENU };

// ===========================================================================
// Track: lookahead scheduler + layer mixer for one piece of music.
// ===========================================================================

class Track {
  constructor(ms, kind, fadeIn) {
    const ctx = ms._ctx;
    this.ms = ms;
    this.ctx = ctx;
    this.kind = kind;
    this.def = TRACKS[kind];
    this.rng = mulberry32((Math.random() * 4294967296) >>> 0);
    this.s16 = 60 / this.def.bpm / 4;
    this.barDur = this.s16 * 16;
    this.step = 0;
    this.next = ctx.currentTime + 0.1;
    this.energy = ms._target;
    this.sec = null;
    this.secIdx = -1;
    this.secBar = 0;
    this.loops = 0;
    this.arpPat = 0;
    this.bellIdx = 2;
    this.stopping = false;
    this.on = {};
    this.prevOn = {};

    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(ms._duck);
    this.out.gain.setTargetAtTime(this.def.gain ?? 1, ctx.currentTime, (fadeIn || this.def.fadeIn) / 3);
    this._nodes = [this.out];
    this.L = {};
    for (const [name, cfg] of Object.entries(this.def.layers)) this.L[name] = this._makeLayer(cfg);
    ms._setDelay(this.s16 * 3);

    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  _makeLayer(cfg) {
    const ctx = this.ctx;
    const lvl = ctx.createGain();
    lvl.gain.value = 0;
    const mk = (spec) => {
      if (!spec) return null;
      const [type, v] = spec;
      if (type === 'ws') {
        const w = ctx.createWaveShaper();
        w.curve = this.ms._cache.curve(v);
        return w;
      }
      const f = ctx.createBiquadFilter();
      f.type = type === 'hp' ? 'highpass' : 'lowpass';
      f.frequency.value = v;
      return f;
    };
    const pre = mk(cfg.pre);
    const post = mk(cfg.post);
    let input = lvl;
    if (post) {
      post.connect(lvl);
      input = post;
      this._nodes.push(post);
    }
    if (pre) {
      pre.connect(input);
      input = pre;
      this._nodes.push(pre);
    }
    lvl.connect(this.out);
    this._nodes.push(lvl);
    const send = (amt, dest) => {
      if (!amt) return;
      const g = ctx.createGain();
      g.gain.value = amt;
      lvl.connect(g);
      g.connect(dest);
      this._nodes.push(g);
    };
    send(cfg.rev, this.ms._revIn);
    send(cfg.gate, this.ms._gateIn);
    send(cfg.dly, this.ms._dlyIn);
    return { in: input, lvl, trim: cfg.trim ?? 1 };
  }

  peekNext() {
    const secs = this.def.sections;
    let i = this.secIdx + 1;
    if (i >= secs.length) i = this.def.loopFrom;
    return secs[i];
  }

  _advance() {
    const secs = this.def.sections;
    for (let k = 0; k < secs.length; k++) {
      this.secIdx++;
      if (this.secIdx >= secs.length) {
        this.secIdx = this.def.loopFrom;
        this.loops++;
      }
      const s = secs[this.secIdx];
      const e = this.energy;
      if ((s.minE == null || e >= s.minE) && (s.maxE == null || e <= s.maxE)) break;
    }
    this.sec = secs[this.secIdx];
    this.secBar = 0;
    this.arpPat = Math.floor(this.rng() * ARP_PATS.length);
  }

  _onBar(t) {
    if (!this.sec) this._advance();
    else if (++this.secBar >= this.sec.bars) this._advance();
    this.energy += (this.ms._target - this.energy) * 0.45;
    const e = clamp(this.energy + (this.sec.e || 0), 0, 1);
    this.e = e;
    const lv = this.def.levels(e, this.sec);
    this.prevOn = this.on;
    this.on = {};
    for (const [name, L] of Object.entries(this.L)) {
      const v = lv[name] ?? 1;
      L.lvl.gain.setTargetAtTime(v * L.trim, t, 0.6);
      this.on[name] = v > 0.02 || (this.prevOn[name] && L.lvl.gain.value > 0.02 * L.trim);
    }
  }

  scheduleStep(t) {
    const s = this.step % 16;
    if (s === 0) this._onBar(t);
    const sec = this.sec;
    const ch = (this.kind === 'battle' ? BCH : MCH)[sec.prog[this.secBar % sec.prog.length]];
    this.def.step(this, s, t, { sec, secBar: this.secBar, e: this.e, ch, on: this.on });
  }

  scheduleUntil(until) {
    while (this.next < until) {
      this.scheduleStep(this.next);
      this.next += this.s16;
      this.step++;
    }
  }

  tick() {
    try {
      const now = this.ctx.currentTime;
      if (this.next < now - 0.05) {
        // Fell behind (tab throttled / context suspended): skip ahead in whole steps.
        const skip = Math.ceil((now - this.next) / this.s16);
        for (let i = 0; i < skip; i++) {
          if (this.step % 16 === 0) this._onBar(this.next);
          this.step++;
          this.next += this.s16;
        }
      }
      const hidden = typeof document !== 'undefined' && document.hidden;
      this.scheduleUntil(now + (hidden ? 1.5 : 0.2));
    } catch (e) {
      console.warn('[music] scheduler error', e);
      clearInterval(this.timer);
    }
  }

  stop(fade = 1.5) {
    if (this.stopping) return;
    this.stopping = true;
    const now = this.ctx.currentTime;
    const f = Math.max(0.02, fade);
    try {
      this.out.gain.cancelScheduledValues(now);
      this.out.gain.setValueAtTime(this.out.gain.value, now);
      this.out.gain.linearRampToValueAtTime(0, now + f);
    } catch (e) {
      /* ignore */
    }
    setTimeout(() => {
      clearInterval(this.timer);
      for (const n of this._nodes) {
        try {
          n.disconnect();
        } catch (e) {
          /* ignore */
        }
      }
    }, (f + 0.4) * 1000);
  }
}

// ===========================================================================
// MusicSystem (public)
// ===========================================================================

export class MusicSystem {
  constructor(ctx = null, destinationNode = null) {
    this._ctx = null;
    this._want = null;
    this._target = 0.3;
    this._track = null;
    this._activeNotes = 0;
    if (ctx && destinationNode) this._attach(ctx, destinationNode);
  }

  /** Bind to an AudioContext (called by AudioSystem on unlock). */
  _attach(ctx, dest, opts = {}) {
    if (this._ctx || !ctx || !dest) return;
    try {
      this._ctx = ctx;
      this._cache = getCache(ctx);
      const G = (v) => {
        const g = ctx.createGain();
        g.gain.value = v;
        return g;
      };
      this._out = G(MUSIC_LEVEL);
      this._out.connect(dest);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 2.5;
      comp.attack.value = 0.01;
      comp.release.value = 0.25;
      comp.connect(this._out);
      this._bus = G(1);
      this._bus.connect(comp);
      this._duck = G(1);
      this._duck.connect(this._bus);
      this._stingIn = G(1);
      this._stingIn.connect(this._bus);

      this._revIn = G(1);
      if (opts.reverbIn) {
        // Share the engine's convolver; scale the send to match this bus's level.
        const rs = G(MUSIC_LEVEL * 0.65);
        this._revIn.connect(rs);
        rs.connect(opts.reverbIn);
      } else {
        const rhp = ctx.createBiquadFilter();
        rhp.type = 'highpass';
        rhp.frequency.value = 180;
        const conv = ctx.createConvolver();
        conv.buffer = this._cache.ir(ctx, 2.6, 0.8, 0.1, false);
        const rret = G(0.55);
        this._revIn.connect(rhp);
        rhp.connect(conv);
        conv.connect(rret);
        rret.connect(this._bus);
      }
      const ssend = G(0.35);
      this._stingIn.connect(ssend);
      ssend.connect(this._revIn);

      this._gateIn = G(1);
      const gconv = ctx.createConvolver();
      gconv.buffer = this._cache.ir(ctx, 0.24, 0.9, 0.5, true);
      const gret = G(0.45);
      this._gateIn.connect(gconv);
      gconv.connect(gret);
      gret.connect(this._duck);

      this._dlyIn = G(1);
      const dly = ctx.createDelay(2);
      dly.delayTime.value = 0.357;
      const dlp = ctx.createBiquadFilter();
      dlp.type = 'lowpass';
      dlp.frequency.value = 2600;
      const fb = G(0.38);
      const dret = G(0.55);
      this._dlyIn.connect(dly);
      dly.connect(dlp);
      dlp.connect(fb);
      fb.connect(dly);
      dlp.connect(dret);
      dret.connect(this._duck);
      const dr = G(0.15);
      dret.connect(dr);
      dr.connect(this._revIn);
      this._dly = dly;
    } catch (e) {
      console.warn('[music] init failed', e);
      this._ctx = null;
      return;
    }
    if (this._want) this._startTrack(this._want);
  }

  _setDelay(sec) {
    try {
      this._dly.delayTime.setTargetAtTime(clamp(sec, 0.05, 1.9), this._ctx.currentTime, 0.05);
    } catch (e) {
      /* ignore */
    }
  }

  get track() {
    return this._want;
  }

  play(track) {
    try {
      if (!TRACKS[track]) return;
      if (this._want === track && (this._track || !this._ctx)) return;
      this._want = track;
      if (!this._ctx) return;
      this._startTrack(track);
    } catch (e) {
      console.warn('[music] play failed', e);
    }
  }

  _startTrack(kind) {
    if (this._track && this._track.kind === kind && !this._track.stopping) return;
    const crossfade = !!this._track;
    if (this._track) this._track.stop(2.0);
    this._track = new Track(this, kind, crossfade ? 2.0 : TRACKS[kind].fadeIn);
  }

  stop(fade = 1.5) {
    try {
      this._want = null;
      if (this._track) {
        this._track.stop(Number.isFinite(fade) ? fade : 1.5);
        this._track = null;
      }
    } catch (e) {
      console.warn('[music] stop failed', e);
    }
  }

  setIntensity(v) {
    const x = Number(v);
    if (Number.isFinite(x)) this._target = clamp(x, 0, 1);
  }

  get intensity() {
    return this._target;
  }

  sting(name) {
    try {
      const ctx = this._ctx;
      if (!ctx || ctx.state === 'closed') return;
      const fn = STINGS[name];
      if (!fn) return;
      const t = ctx.currentTime + 0.03;
      const S = new Synth(ctx, this._stingIn, t, this._cache);
      this._activeNotes++;
      const dur = fn(S);
      S.onEnd(() => {
        this._activeNotes--;
      });
      // Duck the running track under the stinger.
      const dg = this._duck.gain;
      dg.cancelScheduledValues(t);
      dg.setTargetAtTime(name === 'wave' ? 0.5 : 0.3, t, 0.08);
      dg.setTargetAtTime(1, t + Math.max(0.5, dur - 0.8), 0.6);
    } catch (e) {
      console.warn('[music] sting failed', e);
    }
  }

  /** Test hook: synchronously schedule the current track up to time t (offline rendering). */
  _scheduleUntil(t) {
    if (!this._track) return;
    clearInterval(this._track.timer);
    this._track.scheduleUntil(t);
  }
}

// ===========================================================================
// Stingers – return their nominal duration (s).
// ===========================================================================

function brassNote(S, t, midi, len, pk, swell = false, bright = 1) {
  const f = mtof(midi);
  const lp = S.f('lowpass', 400, 1.8);
  const g = S.g(0);
  if (swell) {
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(3600 * bright, t + 0.12);
    lp.frequency.exponentialRampToValueAtTime(1400 * bright, t + 0.6);
    lp.frequency.exponentialRampToValueAtTime(3000 * bright, t + len * 0.7);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(pk, t + 0.05);
    g.gain.linearRampToValueAtTime(pk * 0.7, t + 0.5);
    g.gain.linearRampToValueAtTime(pk * 1.1, t + len * 0.75);
    g.gain.linearRampToValueAtTime(0, t + len);
  } else {
    lp.frequency.setValueAtTime(400, t);
    lp.frequency.linearRampToValueAtTime(3600 * bright, t + 0.04);
    lp.frequency.exponentialRampToValueAtTime(1300 * bright, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(pk, t + 0.025);
    g.gain.setValueAtTime(pk * 0.75, t + len);
    g.gain.linearRampToValueAtTime(0, t + len + 0.15);
  }
  for (const dt of [-8, 0, 8]) {
    const o = S.osc('sawtooth', f, t, len + 0.2);
    o.detune.value = dt;
    o.connect(lp);
  }
  S.ch(lp, g, S.out);
}

function timpani(S, t, midi, vel) {
  const f = mtof(midi);
  tone(S, { t, f: f * 1.25, f1: f, fs: 0.05, pk: 0.8 * vel, a: 0.002, d: 0.9 });
  nz(S, { t, k: 'brown', ft: 'lowpass', f: 600, pk: 0.4 * vel, a: 0.002, d: 0.25 });
}

const STINGS = {
  victory(S) {
    const t = S.t;
    const seq = [
      [0, [58, 62, 65, 70], 34],
      [0.42, [60, 64, 67, 72], 36],
    ];
    for (const [dt, notes, r] of seq) {
      for (const m of notes) brassNote(S, t + dt, m, 0.34, 0.06);
      brassNote(S, t + dt, r + 12, 0.34, 0.09);
      timpani(S, t + dt, r + 12, 0.9);
    }
    const tf = t + 0.84;
    for (const m of [62, 66, 69, 74]) brassNote(S, tf, m, 3.4, 0.06, true);
    brassNote(S, tf, 38, 3.4, 0.1, true, 0.7);
    // Fanfare line on top.
    [[0, 74, 0.24], [0.26, 78, 0.24], [0.52, 81, 0.5], [1.05, 86, 2.2]].forEach(([dt, m, len]) =>
      brassNote(S, tf + dt, m, len, 0.07, dt > 1, 1.1),
    );
    timpani(S, tf, 50, 1.1);
    for (let i = 0; i < 8; i++) timpani(S, tf + 1.6 + i * 0.07, 50, 0.25 + i * 0.06);
    timpani(S, tf + 2.25, 38, 1.0);
    nz(S, { t: tf, ft: 'highpass', f: 5500, pk: 0.25, a: 0.02, d: 3.0 });
    nz(S, { t: tf + 2.25, ft: 'highpass', f: 4500, pk: 0.35, a: 0.002, d: 2.0 });
    return 4.6;
  },
  defeat(S) {
    const t = S.t;
    const seq = [
      [0, [50, 53, 57], 38],
      [0.95, [48, 53, 57], 36],
      [1.9, [46, 50, 55], 34],
      [2.85, [45, 49, 52], 33],
    ];
    for (const [dt, notes, r] of seq) {
      for (const m of notes) brassNote(S, t + dt, m, 1.0, 0.055, false, 0.45);
      brassNote(S, t + dt, r, 1.0, 0.1, false, 0.4);
    }
    const tl = t + 3.8;
    for (const m of [38, 50, 51, 53, 57]) brassNote(S, tl, m, 2.6, m === 51 ? 0.035 : 0.06, true, 0.35);
    metal(S, { t, f: 110, ratios: [1, 2.0, 2.76, 4.07], pk: 0.25, d: [3, 2, 1.4, 0.8], tilt: 0.7 });
    metal(S, { t: tl, f: 98, ratios: [1, 2.0, 2.76, 4.07], pk: 0.3, d: [3.5, 2.4, 1.6, 0.9], tilt: 0.7 });
    tone(S, { t: tl, f: 55, f1: 26, fs: 1.2, pk: 0.8, a: 0.01, d: 2.4 });
    nz(S, { t: tl, k: 'brown', ft: 'lowpass', f: 300, f1: 60, fs: 2, pk: 0.5, a: 0.02, d: 2.4 });
    tone(S, { t: t + 0.2, f: 620, f1: 110, fs: 3.6, pk: 0.04, a: 0.6, d: 3.2 });
    return 6.4;
  },
  wave(S) {
    const t = S.t;
    tone(S, { t, f: 62, f1: 28, fs: 1.2, pk: 1.0, a: 0.003, d: 1.6 });
    nz(S, { t, k: 'brown', ft: 'lowpass', f: 500, f1: 80, fs: 1.2, pk: 0.7, a: 0.004, d: 1.5 });
    nz(S, { t, ft: 'highpass', f: 4000, pk: 0.3, a: 0.002, d: 1.6 });
    metal(S, { t, f: 220, ratios: [1, 1.414, 2.76, 3.9], pk: 0.18, d: [1.5, 1.0, 0.7, 0.4], tilt: 0.5 });
    const sh = S.ws(4);
    const lp = S.f('lowpass', 3200, 2);
    S.exp(lp.frequency, t, 3200, t + 1.0, 400);
    const g = S.g(0);
    S.perc(g.gain, t, 0.35, 0.003, 1.1);
    for (const m of [38, 45, 50]) {
      for (const dt of [-9, 9]) {
        const o = S.osc('sawtooth', mtof(m), t, 1.2);
        o.detune.value = dt;
        o.connect(sh);
      }
    }
    S.ch(sh, S.g(0.5), lp, g, S.out);
    // Riser tail.
    const tr = t + 0.35, L = 2.3;
    const n = S.noise('white', tr, L + 0.05);
    const bp = S.f('bandpass', 300, 3);
    S.exp(bp.frequency, tr, 300, tr + L, 6000);
    const ng = S.g(0);
    ng.gain.setValueAtTime(0.001, tr);
    ng.gain.exponentialRampToValueAtTime(0.35, tr + L);
    ng.gain.linearRampToValueAtTime(0, tr + L + 0.04);
    S.ch(n, bp, ng, S.out);
    const o = S.osc('sawtooth', 55, tr, L + 0.05);
    S.exp(o.frequency, tr, 55, tr + L, 220);
    const olp = S.f('lowpass', 300, 4);
    S.exp(olp.frequency, tr, 300, tr + L, 2500);
    const am = S.g(0.6);
    const lf = S.lfo('sine', 3, 0.4, am.gain, tr, L + 0.05);
    S.exp(lf.o.frequency, tr, 3, tr + L, 16);
    const og = S.g(0);
    og.gain.setValueAtTime(0.001, tr);
    og.gain.exponentialRampToValueAtTime(0.2, tr + L);
    og.gain.linearRampToValueAtTime(0, tr + L + 0.04);
    S.ch(o, olp, am, og, S.out);
    return 2.8;
  },
};

export const MUSIC_TRACKS = Object.keys(TRACKS);
export const STING_NAMES = Object.keys(STINGS);

/** Internal: track definitions (exposed for tests/tuning). */
export const _TRACKS = TRACKS;
