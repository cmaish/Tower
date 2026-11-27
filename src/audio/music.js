// Generative music for Iron Perimeter: an original driving industrial battle
// track (with per-theatre themes and a boss layer), an ominous atmospheric
// menu track, and short stingers. Everything is scheduled with a lookahead
// scheduler against ctx.currentTime.
//
// Battle-track long-form design (so 20+ minute sessions stay fresh):
// - Sections form a graph (intro, A, B, C, breakdown, build, drop, key-lift
//   drop, half-time, bridge) walked by a weighted random choice that follows
//   the game's intensity and avoids recent sections.
// - Every time a section starts it re-rolls its variation: a newly generated
//   lead motif + answer phrase (chord-relative, so it always fits), riff,
//   arpeggio pattern, bass pattern, kick/hat variants and the end-of-section
//   fill (roll / toms / stop-time / stutter).
// - Themes change key, scale, progressions, tempo, instrument characters and
//   FX sends; setBoss() adds taiko/industrial hits and a low brass ostinato.

import { getCache, Synth, mulberry32, clamp, smoothstep, mtof, nz, tone, metal, fm, krate } from './dsp.js';

const MUSIC_LEVEL = 0.25; // music sits well under SFX by default
const mod12 = (a) => ((a % 12) + 12) % 12;
const pick = (R, arr) => arr[Math.floor(R() * arr.length)];

// ===========================================================================
// Instruments – each schedules one note into a track layer and self-cleans.
// Battle instruments read the theme from `tr.th` (null for the menu track).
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
  const type = tr.th ? tr.th.kick : 'punch';
  const deep = type === 'deep', hard = type === 'hard';
  const D = deep ? 0.6 : 0.42;
  const S = begin(tr, 'kick', t);
  const o = S.osc('sine', 165, t, D);
  krate(o.frequency);
  o.frequency.setValueAtTime(deep ? 150 : hard ? 190 : 170, t);
  o.frequency.exponentialRampToValueAtTime(deep ? 47 : 54, t + (deep ? 0.08 : 0.065));
  o.frequency.exponentialRampToValueAtTime(deep ? 38 : 42, t + D - 0.07);
  const g = S.g(0);
  S.perc(g.gain, t, 1.0 * vel, 0.002, D - 0.04);
  S.ch(o, g, S.out);
  nz(S, { t, ft: 'highpass', f: hard ? 1700 : 2500, pk: (hard ? 0.5 : deep ? 0.16 : 0.3) * vel, a: 0.0005, d: hard ? 0.02 : 0.012 });
  end(tr, S);
}

function snare(tr, t, vel = 1, tight = false) {
  const type = tr.th ? tr.th.snare : 'std';
  const S = begin(tr, 'snare', t);
  nz(S, { t, ft: 'highpass', f: 1300, pk: 0.7 * vel, a: 0.001, d: tight ? 0.09 : 0.19 });
  nz(S, { t, k: 'pink', ft: 'bandpass', f: 3800, q: 1, pk: 0.35 * vel, a: 0.001, d: 0.07 });
  tone(S, { t, type: 'triangle', f: 215, f1: 168, fs: 0.08, pk: 0.55 * vel, a: 0.001, d: 0.09 });
  if (type === 'metal') {
    metal(S, { t, f: 560, ratios: [1, 1.71, 2.53], pk: 0.1 * vel, d: [0.16, 0.1, 0.07] });
  } else if (type === 'gated' && !tight) {
    // Hand-clap layer: three quick smeared bursts.
    for (const dt of [0, 0.011, 0.021]) nz(S, { t: t + dt, k: 'pink', ft: 'bandpass', f: 1300, q: 0.9, pk: 0.28 * vel, a: 0.001, d: 0.05 });
  }
  end(tr, S);
}

function hat(tr, t, vel, open) {
  const soft = tr.th && tr.th.hats === 'soft';
  const S = begin(tr, 'hats', t);
  if (soft) nz(S, { t, ft: 'bandpass', f: 8500, q: 1.2, pk: vel * 0.6, a: 0.003, d: open ? 0.18 : 0.03 });
  else nz(S, { t, pk: vel * 0.55, a: 0.0008, d: open ? 0.24 : 0.035 });
  end(tr, S);
}

function bass(tr, t, midi, len, vel, cutoff) {
  const type = tr.th ? tr.th.bass : 'acid';
  const S = begin(tr, 'bass', t);
  const f = mtof(midi);
  const dur = len + 0.07;
  const g = S.g(0);
  let lp;
  if (type === 'round') {
    const o1 = S.osc('triangle', f, t, dur);
    const o2 = S.osc('sawtooth', f, t, dur);
    o2.detune.value = 6;
    lp = S.f('lowpass', cutoff, 2);
    lp.frequency.setValueAtTime(cutoff * (1.4 + vel), t);
    lp.frequency.exponentialRampToValueAtTime(cutoff * 0.8, t + 0.15);
    o1.connect(lp);
    S.ch(o2, S.g(0.35), lp);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.55 * vel, t + 0.01);
    g.gain.setValueAtTime(0.46 * vel, t + len);
    g.gain.linearRampToValueAtTime(0, t + len + 0.06);
  } else if (type === 'synthwave') {
    const o1 = S.osc('sawtooth', f, t, dur);
    const o2 = S.osc('sawtooth', f, t, dur);
    o1.detune.value = -7;
    o2.detune.value = 7;
    lp = S.f('lowpass', cutoff, 4);
    lp.frequency.setValueAtTime(cutoff * (2 + 2 * vel), t);
    lp.frequency.exponentialRampToValueAtTime(cutoff, t + 0.09);
    o1.connect(lp);
    o2.connect(lp);
    // Pumping swell into each note, as if side-chained to the kick.
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16 * vel, t + 0.006);
    g.gain.linearRampToValueAtTime(0.4 * vel, t + Math.min(len, 0.09));
    g.gain.setValueAtTime(0.38 * vel, t + len);
    g.gain.linearRampToValueAtTime(0, t + len + 0.05);
  } else {
    const grit = type === 'grit';
    const o1 = S.osc('sawtooth', f, t, dur);
    const o2 = S.osc('square', f, t, dur);
    o2.detune.value = grit ? 16 : 9;
    lp = S.f('lowpass', cutoff, grit ? 5 : 7);
    lp.frequency.setValueAtTime(cutoff * (1.8 + 2.4 * vel), t);
    lp.frequency.exponentialRampToValueAtTime(cutoff, t + 0.11);
    o1.connect(lp);
    S.ch(o2, S.g(grit ? 0.7 : 0.5), lp);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.42 * vel, t + 0.004);
    g.gain.setValueAtTime(0.36 * vel, t + len);
    g.gain.linearRampToValueAtTime(0, t + len + 0.05);
  }
  S.ch(lp, g, S.out);
  const sub = S.osc('sine', f, t, dur);
  S.ch(sub, S.g(0.55), g);
  end(tr, S);
}

function pad(tr, t, notes, len, cutoff, vel = 1) {
  const type = tr.th ? tr.th.pad : 'saw';
  const S = begin(tr, 'pad', t);
  const lp = S.f('lowpass', cutoff, 1.2);
  lp.frequency.setValueAtTime(cutoff * 0.5, t);
  lp.frequency.linearRampToValueAtTime(cutoff, t + len * 0.5);
  lp.frequency.linearRampToValueAtTime(cutoff * 0.7, t + len);
  const g = S.g(0);
  const glass = type === 'glass';
  const atk = Math.min(glass ? 1.2 : 0.8, len * (glass ? 0.45 : 0.3));
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.13 * vel, t + atk);
  g.gain.setValueAtTime(0.115 * vel, t + len);
  g.gain.linearRampToValueAtTime(0, t + len + 1.2);
  const D = len + 1.25;
  if (glass) {
    // Cold glassy pad: detuned triangles + a shimmering sine an octave up.
    for (const m of notes) {
      for (const dt of [-6, 6]) {
        const o = S.osc('triangle', mtof(m), t, D);
        o.detune.value = dt + (tr.rng() - 0.5) * 4;
        S.ch(o, S.g(1.5), lp);
      }
    }
    const top = S.osc('sine', mtof(notes[notes.length - 1] + 12), t, D);
    S.lfo('sine', 4.5, 3, top.frequency, t, D);
    S.ch(top, S.g(0.35), g);
  } else if (type === 'warm') {
    for (const m of notes) {
      for (const [typ, dt, a] of [['sawtooth', -8, 1], ['square', 8, 0.5]]) {
        const o = S.osc(typ, mtof(m), t, D);
        o.detune.value = dt;
        S.ch(o, S.g(a), lp);
      }
    }
    S.lfo('sine', 0.25, cutoff * 0.25, lp.frequency, t, D);
  } else if (type === 'grit') {
    // Distorted pad, sometimes with a grinding minor second.
    const sh = S.ws(3);
    S.ch(sh, S.g(1.6), lp);
    for (const m of notes) {
      for (const dt of [-11, 11]) {
        const o = S.osc('sawtooth', mtof(m), t, D);
        o.detune.value = dt;
        o.connect(sh);
      }
    }
    if (tr.rng() < 0.45) S.ch(S.osc('sawtooth', mtof(notes[0] + 1), t, D), S.g(0.3), sh);
  } else {
    for (const m of notes) {
      for (const dt of [-9, 9]) {
        const o = S.osc('sawtooth', mtof(m), t, D);
        o.detune.value = dt + (tr.rng() - 0.5) * 4;
        o.connect(lp);
      }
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

function glassTink(tr, t, f, vel, decay = 0.5) {
  const S = begin(tr, 'metal', t);
  metal(S, { t, f: f * 2, ratios: [1, 2.32, 4.25, 6.63], pk: 0.12 * vel, d: [decay, decay * 0.6, decay * 0.3, decay * 0.16], tilt: 0.7 });
  end(tr, S);
}

function lead(tr, t, midi, len, vel) {
  const type = tr.th ? tr.th.lead : 'square';
  const S = begin(tr, 'lead', t);
  const f = mtof(midi);
  const soft = type === 'soft', saw = type === 'saw';
  const dur = len + (soft ? 0.3 : 0.15);
  let o1, o2;
  if (soft) {
    o1 = S.osc('triangle', f, t, dur);
    o2 = S.osc('sine', f * 2, t, dur);
  } else if (saw) {
    o1 = S.osc('sawtooth', f, t, dur);
    o2 = S.osc('sawtooth', f, t, dur);
    o1.detune.value = -9;
    o2.detune.value = 9;
  } else {
    o1 = S.osc('square', f, t, dur);
    o2 = S.osc('sawtooth', f, t, dur);
    o2.detune.value = 12;
  }
  // Synthwave lead glides from the previous note; the others scoop slightly.
  const prev = tr.lastLead;
  const from = saw && prev && Math.abs(prev - midi) <= 7 ? mtof(prev) : f * 0.97;
  tr.lastLead = midi;
  for (const [o, k] of [[o1, 1], [o2, soft ? 2 : 1]]) {
    o.frequency.setValueAtTime(from * k, t);
    o.frequency.exponentialRampToValueAtTime(f * k, t + (saw ? 0.055 : 0.03));
  }
  const vg = S.g(0);
  vg.gain.setValueAtTime(0, t);
  vg.gain.linearRampToValueAtTime(0, t + 0.12);
  vg.gain.linearRampToValueAtTime(f * (soft ? 0.016 : 0.012), t + 0.35);
  const v = S.osc('sine', soft ? 5 : 5.5, t, dur);
  v.connect(vg);
  vg.connect(o1.frequency);
  vg.connect(o2.frequency);
  const lp = S.f('lowpass', 4000, soft ? 1 : 3);
  const [c0, c1] = soft ? [2600, 1500] : saw ? [5200, 2000] : [4200, 1800];
  lp.frequency.setValueAtTime(c0, t);
  lp.frequency.exponentialRampToValueAtTime(c1, t + Math.max(0.1, len));
  const g = S.g(0);
  const pk = (soft ? 0.32 : 0.22) * vel;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pk, t + (soft ? 0.05 : 0.01));
  g.gain.setValueAtTime(pk * 0.82, t + len);
  g.gain.linearRampToValueAtTime(0, t + len + (soft ? 0.25 : 0.1));
  o1.connect(lp);
  S.ch(o2, S.g(soft ? 0.25 : 0.6), lp);
  S.ch(lp, g, S.out);
  end(tr, S);
}

function arp(tr, t, midi, vel, cutoff) {
  const type = tr.th ? tr.th.arp : 'square';
  const S = begin(tr, 'arp', t);
  const f = mtof(midi);
  if (type === 'bell') {
    fm(S, { t, fc: f, fm: f * 3.5, idx: f * 1.6, idx1: f * 0.05, is: 0.25, pk: 0.13 * vel, a: 0.002, d: 0.45 });
  } else if (type === 'pluck') {
    const o = S.osc('sawtooth', f, t, 0.3);
    const lp = S.f('lowpass', cutoff, 3);
    S.exp(lp.frequency, t, cutoff * 1.6, t + 0.15, 300);
    const g = S.g(0);
    S.perc(g.gain, t, 0.15 * vel, 0.002, 0.26);
    S.ch(o, lp, g, S.out);
  } else if (type === 'metal') {
    metal(S, { t, f, ratios: [1, 2.76, 5.4], pk: 0.1 * vel, d: [0.22, 0.12, 0.07], tilt: 0.8 });
    const o = S.osc('square', f, t, 0.12);
    const g = S.g(0);
    S.perc(g.gain, t, 0.07 * vel, 0.002, 0.09);
    S.ch(o, S.f('lowpass', cutoff, 4), g, S.out);
  } else {
    const o = S.osc('square', f, t, 0.13);
    const lp = S.f('lowpass', cutoff, 4);
    const g = S.g(0);
    S.perc(g.gain, t, 0.16 * vel, 0.002, 0.1);
    S.ch(o, lp, g, S.out);
  }
  end(tr, S);
}

/** Distorted power-chord chug (the riff layer adds heavy drive on top). */
function riffNote(tr, t, midi, len, vel, open) {
  const S = begin(tr, 'riff', t);
  const f = mtof(midi);
  const lp = S.f('lowpass', open ? 2600 : 1400, 1.4);
  if (!open) S.exp(lp.frequency, t, 1800, t + len, 450); // palm mute darkens quickly
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.3 * vel, t + 0.004);
  g.gain.setValueAtTime(0.25 * vel, t + len * 0.6);
  g.gain.linearRampToValueAtTime(0, t + len + 0.04);
  for (const iv of open ? [0, 7, 12] : [0, 7]) {
    for (const dt of [-6, 6]) {
      const o = S.osc('sawtooth', f * Math.pow(2, iv / 12), t, len + 0.06);
      o.detune.value = dt;
      o.connect(lp);
    }
  }
  S.ch(lp, g, S.out);
  end(tr, S);
}

function bellPluck(tr, t, midi, vel) {
  const S = begin(tr, 'bell', t);
  const f = mtof(midi);
  fm(S, { t, fc: f, fm: f * 2.0, idx: f * 1.2, idx1: f * 0.02, is: 0.6, pk: 0.12 * vel, a: 0.002, d: 1.2 });
  tone(S, { t, f: f * 3.01, pk: 0.03 * vel, a: 0.002, d: 0.4 });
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

// --- boss layer instruments --------------------------------------------------

function taiko(tr, t, vel, big) {
  const S = begin(tr, 'boss', t);
  const f = big ? 62 : 80;
  tone(S, { t, f: f * 1.9, f1: f, fs: 0.06, pk: 0.95 * vel, a: 0.002, d: big ? 0.9 : 0.55 });
  nz(S, { t, k: 'pink', ft: 'lowpass', f: 1400, pk: 0.45 * vel, a: 0.001, d: 0.07 });
  nz(S, { t, k: 'brown', ft: 'lowpass', f: 260, pk: 0.5 * vel, a: 0.003, d: big ? 0.5 : 0.3 });
  end(tr, S);
}

function bossBrass(tr, t, midi, len, vel) {
  const S = begin(tr, 'boss', t);
  const f = mtof(midi);
  const lp = S.f('lowpass', 300, 2);
  lp.frequency.setValueAtTime(260, t);
  lp.frequency.linearRampToValueAtTime(1300 * (0.7 + 0.3 * vel), t + 0.05);
  lp.frequency.exponentialRampToValueAtTime(600, t + len);
  const g = S.g(0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.2 * vel, t + 0.018);
  g.gain.setValueAtTime(0.16 * vel, t + len);
  g.gain.linearRampToValueAtTime(0, t + len + 0.08);
  for (const dt of [-9, 0, 9]) {
    const o = S.osc('sawtooth', f, t, len + 0.1);
    o.detune.value = dt;
    o.connect(lp);
  }
  S.ch(lp, g, S.out);
  S.ch(S.osc('sine', f / 2, t, len + 0.1), S.g(0.6), g);
  end(tr, S);
}

// ===========================================================================
// Harmony: chords are roman numerals relative to the theme's key, built into
// the same register layout the original D-minor tables used.
// ===========================================================================

const RN = {
  i: [0, 'm'], i2: [0, 'sus2'], i5: [0, '5'], I: [0, 'M'],
  bII: [1, 'M'], bII5: [1, '5'], bIII: [3, 'M'], iv: [5, 'm'], IV: [5, 'M'],
  tt: [6, '5'], v: [7, 'm'], V: [7, 'M'], vsus: [7, 'sus4'],
  bVI: [8, 'M'], bVII: [10, 'M'],
};
const QUAL = { m: [0, 3, 7], M: [0, 4, 7], sus2: [0, 2, 7], sus4: [0, 5, 7], 5: [0, 7, 12] };
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];

function buildChord(keyPc, rn, scale) {
  const [off, q] = RN[rn] || RN.i;
  const pc = mod12(keyPc + off);
  const ivs = QUAL[q] || QUAL.m;
  let r = 24 + pc;
  while (r < 33) r += 12;
  const pad = ivs.map((iv) => {
    let m = 48 + pc + iv;
    while (m < 61) m += 12;
    while (m >= 73) m -= 12;
    return m;
  }).sort((a, b) => a - b);
  let base = 60 + pc;
  while (base < 65) base += 12;
  const arpIv = q === '5' ? [0, 7, 12, 19] : [ivs[0], ivs[1], ivs[2], 12];
  const arpN = arpIv.map((iv) => base + iv);
  // Melodic scale for passing tones: the key's scale with this chord's tones enforced.
  const sc = scale.map((s) => mod12(keyPc + s));
  for (const iv of ivs) {
    const ct = mod12(pc + iv);
    if (sc.includes(ct)) continue;
    let best = 0, bd = 99;
    sc.forEach((x, i) => {
      const d = Math.min(mod12(x - ct), mod12(ct - x));
      if (d < bd) { bd = d; best = i; }
    });
    sc[best] = ct;
  }
  sc.sort((a, b) => a - b);
  return { r, pad, arp: arpN, pc, q, sc: [...new Set(sc)] };
}

/** Moves `m` by `steps` degrees of the (sorted pitch-class) scale `sc`. */
function scaleStep(sc, m, steps) {
  const pc = mod12(m);
  const oct = Math.floor(m / 12);
  let i = sc.indexOf(pc);
  if (i < 0) {
    i = 0;
    while (i < sc.length - 1 && sc[i + 1] <= pc) i++;
  }
  const n = sc.length;
  const idx = i + steps;
  return (oct + Math.floor(idx / n)) * 12 + sc[((idx % n) + n) % n];
}

// ===========================================================================
// Themes
// ===========================================================================

const THEMES = {
  temperate: {
    key: 2, bpm: 126, swing: 0.09, scale: AEOLIAN, legacy: true,
    pad: 'saw', arp: 'square', bass: 'acid', lead: 'square', hats: 'sixteenth', kick: 'punch', snare: 'std', metal: 'anvil', padCut: 1,
    ost: [0, 0, 12, 0, 7, 0, 1, 0],
    progs: {
      A: ['i', 'i', 'bVI', 'bVI', 'bVII', 'bVII', 'V', 'V'],
      B: ['i', 'bVI', 'iv', 'V', 'i', 'bVI', 'bVII', 'V'],
      brk: ['bVI', 'bVI', 'bVII', 'bVII', 'i', 'i', 'V', 'V'],
      drop: ['i', 'bIII', 'bVII', 'iv', 'i', 'bIII', 'bVII', 'V'],
      C: ['i', 'bVII', 'bVI', 'bVII', 'i', 'bVII', 'bVI', 'V'],
      bridge: ['iv', 'iv', 'i', 'i', 'bVI', 'bVI', 'V', 'V'],
      build: ['bVI', 'bVI', 'bVII', 'V'],
      drop2: ['i', 'bVI', 'bIII', 'bVII', 'i', 'bVI', 'iv', 'V'],
    },
    layers: {},
  },
  arctic: {
    key: 4, bpm: 118, swing: 0.05, scale: AEOLIAN,
    pad: 'glass', arp: 'bell', bass: 'round', lead: 'soft', hats: 'soft', kick: 'punch', snare: 'std', metal: 'glass', padCut: 0.8,
    ost: [0, 0, 12, 0, 7, 0, 3, 0],
    progs: {
      A: ['i2', 'i2', 'bVI', 'bVI', 'bIII', 'bIII', 'bVII', 'bVII'],
      B: ['iv', 'iv', 'bVI', 'bVI', 'i2', 'i2', 'bVII', 'bVII'],
      brk: ['bVI', 'bVI', 'bIII', 'bIII', 'i2', 'i2', 'vsus', 'v'],
      drop: ['i', 'bVI', 'bIII', 'bVII', 'i', 'bVI', 'iv', 'V'],
      C: ['bVI', 'bVII', 'i', 'i', 'bVI', 'bVII', 'bIII', 'bIII'],
      bridge: ['bIII', 'bIII', 'bVII', 'bVII', 'iv', 'iv', 'i2', 'i2'],
      build: ['bVI', 'bVI', 'bVII', 'bVII'],
      drop2: ['i2', 'bVII', 'bVI', 'bVII', 'i2', 'bVII', 'bVI', 'V'],
    },
    layers: {
      pad: { rev: 0.95, trim: 0.85 },
      arp: { pre: ['hp', 400], dly: 0.42, rev: 0.4, trim: 2.4 },
      lead: { dly: 0.45, rev: 0.5, trim: 1.0 },
      metal: { rev: 0.75, dly: 0.25, trim: 1.6 },
      bell: { rev: 0.95 },
      snare: { gate: 0.4, rev: 0.16, trim: 2.6 },
      bass: { pre: ['ws', 1.6], post: ['lp', 2600], trim: 0.3 },
      hats: { pre: ['hp', 6500], rev: 0.12, trim: 2.6 },
      fx: { rev: 0.6, trim: 1.2 },
    },
  },
  night: {
    key: 0, bpm: 108, swing: 0, scale: AEOLIAN,
    pad: 'warm', arp: 'pluck', bass: 'synthwave', lead: 'saw', hats: 'eighth', kick: 'deep', snare: 'gated', metal: 'anvil', padCut: 0.75,
    ost: [0, 0, 12, 0, 7, 0, 8, 7],
    progs: {
      A: ['i', 'i', 'bVI', 'bVI', 'bIII', 'bIII', 'bVII', 'bVII'],
      B: ['bVI', 'bVII', 'i', 'i', 'bVI', 'bVII', 'iv', 'iv'],
      brk: ['iv', 'iv', 'bVI', 'bVI', 'i', 'i', 'bVII', 'bVII'],
      drop: ['i', 'bVII', 'bVI', 'bVII', 'i', 'bVII', 'bVI', 'V'],
      C: ['bVI', 'bIII', 'bVII', 'iv', 'bVI', 'bIII', 'bVII', 'bVII'],
      bridge: ['bVI', 'bVI', 'iv', 'iv', 'i', 'i', 'V', 'V'],
      build: ['bVI', 'bVI', 'bVII', 'bVII'],
      drop2: ['i', 'bVI', 'bIII', 'bVII', 'i', 'bVI', 'bIII', 'V'],
    },
    layers: {
      snare: { gate: 1.0, rev: 0.12, trim: 2.6 },
      pad: { rev: 0.65, trim: 0.8 },
      arp: { pre: ['hp', 300], dly: 0.45, rev: 0.2, trim: 2.2 },
      lead: { dly: 0.4, rev: 0.3, trim: 0.75 },
      bass: { pre: ['ws', 2], post: ['lp', 2400], trim: 0.27 },
      hats: { pre: ['hp', 6000], rev: 0.08, trim: 2.6 },
      metal: { rev: 0.4, dly: 0.12, trim: 1.2 },
    },
  },
  wasteland: {
    key: 1, bpm: 134, swing: 0.06, scale: PHRYGIAN,
    pad: 'grit', arp: 'metal', bass: 'grit', lead: 'square', hats: 'sixteenth', kick: 'hard', snare: 'metal', metal: 'heavy', padCut: 0.9,
    ost: [0, 0, 1, 0, 6, 0, 1, 0],
    progs: {
      A: ['i', 'i', 'bII', 'bII', 'i', 'i', 'bVII', 'bII'],
      B: ['i', 'bII', 'bVII', 'i', 'iv', 'bII', 'bVII', 'V'],
      brk: ['i5', 'i5', 'bII5', 'bII5', 'tt', 'tt', 'i5', 'bII5'],
      drop: ['i', 'bII', 'bVI', 'bVII', 'i', 'bII', 'iv', 'V'],
      C: ['i', 'bVII', 'bVI', 'bII', 'i', 'bVII', 'bVI', 'bII'],
      bridge: ['bVI', 'bVI', 'bII', 'bII', 'i', 'i', 'tt', 'tt'],
      build: ['bII', 'bII', 'tt', 'V'],
      drop2: ['i', 'bII', 'iv', 'bII', 'i', 'bII', 'bVII', 'V'],
    },
    layers: {
      kick: { pre: ['ws', 2.2] },
      bass: { pre: ['ws', 6], post: ['lp', 3200], trim: 0.22 },
      pad: { rev: 0.45, trim: 0.6 },
      metal: { rev: 0.5, dly: 0.18, trim: 2.2 },
      perc: { rev: 0.3, trim: 1.6 },
      lead: { pre: ['ws', 2.5], dly: 0.28, rev: 0.2, trim: 0.7 },
      riff: { pre: ['ws', 14], post: ['lp', 2800], rev: 0.08, dly: 0.04, trim: 0.42 },
    },
  },
};
export const THEME_NAMES = Object.keys(THEMES);

// ===========================================================================
// Battle track definition
// ===========================================================================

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
  octave: parsePat('0.o.0.o.0.o.0.o5'),
};

// Hand-written phrases of the original temperate track (absolute MIDI, D minor),
// used on the first pass through B / drop / A2.
function motif(list) {
  const by = Array.from({ length: 32 }, () => []);
  for (const [s, m, len] of list) by[s].push({ m, len });
  return { by };
}
const LEGACY = [
  motif([[0, 74, 3], [3, 72, 1], [4, 74, 2], [6, 77, 2], [8, 76, 4], [12, 72, 2], [14, 69, 2], [16, 70, 6], [22, 69, 2], [24, 67, 4], [28, 69, 4]]),
  motif([[0, 81, 2], [2, 81, 1], [3, 79, 1], [4, 77, 2], [6, 76, 2], [8, 74, 6], [14, 73, 2], [16, 74, 2], [18, 77, 2], [20, 76, 4], [24, 72, 4], [28, 73, 4]]),
  motif([[0, 69, 6], [6, 72, 2], [8, 74, 8], [16, 77, 3], [19, 76, 3], [22, 74, 2], [24, 72, 6], [30, 69, 2]]),
];

// Two-bar rhythm cells ([step, length] over 32 sixteenths) for generated phrases.
const RHY = {
  lyric: [
    [[0, 3], [3, 1], [4, 2], [6, 2], [8, 4], [12, 2], [14, 2], [16, 6], [22, 2], [24, 4], [28, 4]],
    [[0, 6], [6, 2], [8, 8], [16, 3], [19, 3], [22, 2], [24, 6], [30, 2]],
    [[0, 4], [4, 2], [6, 2], [8, 6], [14, 2], [16, 4], [20, 4], [24, 8]],
    [[0, 2], [2, 2], [4, 4], [8, 8], [16, 2], [18, 2], [20, 4], [24, 8]],
    [[0, 2], [2, 1], [3, 1], [4, 2], [6, 2], [8, 6], [14, 2], [16, 2], [18, 2], [20, 4], [24, 4], [28, 4]],
  ],
  riff: [
    [[0, 1], [1, 1], [2, 2], [4, 1], [5, 1], [6, 2], [8, 4], [12, 4], [16, 1], [17, 1], [18, 2], [20, 1], [21, 1], [22, 2], [24, 8]],
    [[0, 2], [3, 1], [4, 2], [6, 1], [7, 1], [8, 2], [10, 2], [12, 4], [16, 2], [19, 1], [20, 2], [22, 2], [24, 2], [26, 2], [28, 4]],
    [[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2], [16, 3], [19, 3], [22, 2], [24, 8]],
  ],
  call: [
    [[0, 4], [4, 4], [8, 8], [24, 2], [26, 2], [28, 4]],
    [[0, 2], [2, 2], [4, 2], [6, 10], [24, 1], [25, 1], [26, 2], [28, 4]],
    [[0, 3], [3, 3], [6, 6], [16, 3], [19, 3], [22, 6]],
  ],
};

/**
 * Generates a two-bar phrase as chord-relative notes: each note names a chord
 * tone (ct: index into the chord's arpeggio tones) plus an optional scale-step
 * offset (so) for passing/neighbour tones. Strong beats land on chord tones;
 * the phrase ends on the root or fifth.
 */
function genMotif(R, style) {
  const rh = pick(R, RHY[style] || RHY.lyric);
  let prev = R() < 0.6 ? 0 : 2;
  const notes = rh.map(([s, len], i) => {
    const strong = s % 8 === 0 || len >= 4;
    let ct = prev;
    if (i > 0) ct = clamp(prev + pick(R, [-1, 0, 1, 1, -1, 2, -2]), 0, 3);
    let so = 0;
    if (!strong && R() < 0.45) so = R() < 0.5 ? 1 : -1;
    prev = ct;
    return { s, len, ct, so };
  });
  const last = notes[notes.length - 1];
  last.ct = R() < 0.6 ? 0 : 2;
  last.so = 0;
  return indexMotif(notes);
}

function indexMotif(notes) {
  const by = Array.from({ length: 32 }, () => []);
  for (const n of notes) by[n.s].push(n);
  return { by, notes };
}

/** An "answer" to a phrase: same opening, re-written ending. */
function answerOf(M, R) {
  const notes = M.notes.map((n) => ({ ...n }));
  const k = Math.min(notes.length - 1, 2 + Math.floor(R() * 3));
  for (let i = notes.length - k; i < notes.length; i++) {
    notes[i].ct = clamp(notes[i - 1].ct + pick(R, [-1, 1, 2, -2, 0]), 0, 3);
    notes[i].so = R() < 0.3 ? pick(R, [-1, 1]) : 0;
  }
  const last = notes[notes.length - 1];
  last.ct = pick(R, [0, 1, 2]);
  last.so = 0;
  return indexMotif(notes);
}

function leadPitch(ch, n) {
  let m = ch.arp[n.ct % ch.arp.length];
  if (n.so) m = scaleStep(ch.sc, m, n.so);
  return m;
}

// Riffs: x = palm-muted chug, X = open power chord, . = rest.
const RIFF_PATS = ['x.xx.x.xx.x.x.xx', 'X..x.xx.X..x.x..', 'x.x.X.x.x.x.X.xx', 'X...x.x.X...x.xX', 'xxx.xxx.xx.xX...', 'X.x.x.X.x.x.X.x.'];
const ARP_PATS = [
  [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3],
  [0, 2, 1, 3, 0, 2, 1, 3, 1, 3, 2, 0, 1, 3, 2, 3],
  [3, 2, 1, 0, 3, 2, 1, 0, 2, 1, 0, 1, 2, 3, 2, 1],
  [0, 1, 2, 1, 3, 2, 1, 2, 0, 1, 2, 1, 3, 2, 3, 1],
  [0, 0, 2, 1, 0, 0, 3, 1, 0, 0, 2, 1, 3, 2, 1, 2],
];
const HAT_ACC = [0.95, 0.38, 0.68, 0.4];
const METAL_F = [523, 698, 587, 784];
const FILLS = ['roll', 'roll', 'toms', 'stop', 'stutter'];
const BOSS_TAIKO = [[0, 1, true], [3, 0.6, false], [6, 0.9, true], [8, 0.7, false], [10, 0.55, false], [11, 0.8, false], [14, 0.85, true]];

const SECTIONS = {
  intro: { bars: 8, prog: 'A', bass: 'sparse', drums: 'intro', e: -0.2 },
  A: { bars: 16, prog: 'A', bass: ['drive', 'drive', 'synco'], drums: 'four', e: 0, ctr: 0.45 },
  B: { bars: 16, prog: 'B', bass: ['synco', 'drive'], drums: 'break', lead: 'lyric', legacy: 0, arp: true, e: 0.05, ctr: 0.55 },
  brk: { bars: 8, prog: 'brk', bass: 'long', drums: 'none', arp: true, riser: 2, e: -0.15, maxE: 0.92, ctr: 0.3, calm: true },
  drop: { bars: 16, prog: 'drop', bass: ['gallop'], drums: 'four', lead: 'lyric', legacy: 1, arp: true, stabs: true, impact: 1, e: 0.15, minE: 0.3, ctr: 0.8 },
  A2: { bars: 16, prog: 'A', bass: ['drive', 'synco'], drums: 'break', lead: 'lyric', legacy: 2, e: 0, ctr: 0.5 },
  half: { bars: 8, prog: 'B', bass: 'synco', drums: 'half', arp: true, riser: 2, e: -0.05, ctr: 0.4 },
  C: { bars: 16, prog: 'C', bass: ['synco', 'drive'], drums: 'four', riff: true, lead: 'call', e: 0.08, ctr: 0.62 },
  bridge: { bars: 8, prog: 'bridge', bass: 'long', drums: 'sparse', bells: true, lead: 'low', e: -0.12, maxE: 0.85, ctr: 0.22, calm: true },
  build: { bars: 4, prog: 'build', bass: 'pulse8', drums: 'build', riser: 4, e: 0.06, ctr: 0.6 },
  drop2: { bars: 16, prog: 'drop2', bass: ['gallop', 'drive'], drums: 'four', riff: true, lead: 'riff', arp: true, stabs: true, impact: 1, shift: 2, e: 0.18, minE: 0.45, ctr: 0.85 },
};
for (const [id, s] of Object.entries(SECTIONS)) s.id = id;
const ORDER = ['intro', 'A', 'B', 'brk', 'drop', 'A2', 'half'];
const FLOW = {
  intro: ['A'],
  A: ['B', 'C', 'A2'],
  B: ['brk', 'C', 'half', 'build'],
  brk: ['drop', 'drop2'],
  drop: ['A2', 'C', 'half', 'bridge'],
  C: ['brk', 'bridge', 'A2', 'build'],
  A2: ['half', 'bridge', 'B', 'build'],
  half: ['A', 'C', 'build', 'B'],
  bridge: ['build', 'A', 'B'],
  build: ['drop2', 'drop'],
  drop2: ['A2', 'half', 'bridge', 'C'],
};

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
    riff: { pre: ['ws', 9], post: ['lp', 3000], rev: 0.08, dly: 0.04, trim: 0.45 },
    bell: { rev: 0.6, dly: 0.35, trim: 1.4 },
    boss: { rev: 0.32, dly: 0.05, trim: 1.25, manual: true },
  },
  sections: SECTIONS,
  flow: FLOW,
  order: ORDER,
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
      riff: smoothstep(0.4, 0.58, e),
      bell: 1,
    };
  },
  chord(tr, sec, bar) {
    const key = sec.shift || 0;
    const ck = sec.prog + '|' + key;
    let arr = tr._chords.get(ck);
    if (!arr) {
      const names = tr.th.progs[sec.prog] || tr.th.progs.A;
      arr = names.map((rn) => buildChord(tr.th.key + key, rn, tr.th.scale));
      tr._chords.set(ck, arr);
    }
    return arr[bar % arr.length];
  },
  vary(tr, sec, first) {
    const R = tr.rng;
    const V = {
      arpPat: Math.floor(R() * ARP_PATS.length),
      fill: pick(R, FILLS),
      riff: Math.floor(R() * RIFF_PATS.length),
      bass: Array.isArray(sec.bass) ? pick(R, sec.bass) : sec.bass,
      kickVar: Math.floor(R() * 3),
      hatVar: Math.floor(R() * 2),
      oct: sec.lead === 'low' ? -12 : 0,
      motif: null,
      answer: null,
      answer2: null,
    };
    if (sec.lead) {
      if (first && tr.th.legacy && sec.legacy != null && !sec.shift) {
        V.motif = LEGACY[sec.legacy];
      } else {
        V.motif = genMotif(R, sec.lead === 'low' ? 'lyric' : sec.lead);
        V.answer = answerOf(V.motif, R);
        V.answer2 = answerOf(V.motif, R);
      }
    }
    return V;
  },
  step: battleStep,
};

function bossStep(tr, s, t, ch, secBar) {
  for (const [st, v, big] of BOSS_TAIKO) if (st === s) taiko(tr, t, v, big);
  if (s === 15 && secBar % 2 === 1) taiko(tr, t, 0.5, false);
  if (s === 4 || s === 12) anvil(tr, t, 196 * tr.kmul, s === 4 ? 0.8 : 0.6, 0.9, 'boss');
  if (s % 2 === 0) {
    const iv = tr.th.ost[(s / 2) | 0];
    bossBrass(tr, t, ch.r + 12 + iv, tr.s16 * 1.6, s % 8 === 0 ? 1 : 0.75);
  }
}

function battleStep(tr, s, t, c) {
  const { sec, secBar, e, ch, on } = c;
  const th = tr.th;
  const V = tr.var;
  const T = tr.s16;
  const R = tr.rng;
  const ts = t + (s & 1 ? tr.swing * T : 0);
  const dr = sec.drums;
  const last = secBar === sec.bars - 1;
  const fillZone = last && dr !== 'none' && dr !== 'intro' && dr !== 'build' && s >= 8;
  const fill = fillZone ? V.fill : null;
  // Stop-time: the band drops out for the last beats before the next downbeat.
  const gap = (fill === 'stop' && s >= 10) || (dr === 'build' && last && s >= 12);

  // Section downbeats, pads, stabs, risers.
  if (s === 0 && secBar === 0) {
    if (dr !== 'none' && dr !== 'intro' && e > 0.25) crash(tr, t, 0.85);
    if (sec.impact) impact(tr, t, sec.impact);
    else if (sec.id === 'A' && tr.loops > 0) impact(tr, t, 0.6);
  }
  if (s === 0 && on.pad) pad(tr, t, ch.pad, tr.barDur, (500 + 2300 * e) * th.padCut, 1);
  if (sec.stabs && s === 0 && secBar % 4 === 0 && e > 0.4) stab(tr, t, ch.r + 12, 0.9);
  if (sec.riser && s === 0 && secBar === sec.bars - sec.riser) riser(tr, t, tr.barDur * sec.riser, 0.8);

  // Bass (pattern density follows energy).
  if (on.bass && !gap) {
    let bp = V.bass;
    if (e < 0.28) bp = bp === 'long' ? 'long' : 'sparse';
    else if (e < 0.5 && (bp === 'drive' || bp === 'gallop')) bp = 'pulse8';
    if (th.bass === 'synthwave' && (bp === 'drive' || bp === 'pulse8' || bp === 'gallop')) bp = 'octave';
    if (fillZone && s >= 12 && bp !== 'long') bp = 'pulse8';
    const ev = BASS[bp][s];
    if (ev) {
      let cutoff = (220 + 2300 * Math.pow(e, 1.3)) * (dr === 'none' ? 0.55 : 1);
      if (dr === 'build') cutoff *= 0.4 + 0.6 * ((secBar * 16 + s) / (sec.bars * 16)); // filter opens over the build
      const len = ev.len * T * (ev.len === 1 ? 0.75 : 0.95);
      bass(tr, ts, ch.r + ev.iv, len, s % 4 === 0 ? 1 : 0.72, cutoff);
    }
  }

  // Kick.
  if (on.kick && dr !== 'none' && !gap) {
    let k = false;
    if (dr === 'four') {
      k = s % 4 === 0 || (s === 14 && secBar % 2 === 1 && e > 0.5) || (V.kickVar === 1 && s === 10 && e > 0.45) ||
        (V.kickVar === 2 && s === 7 && secBar % 2 === 0) || (s === 10 && R() < 0.1 * e);
    } else if (dr === 'break') k = s === 0 || s === 7 || s === 10 || (s === 14 && secBar % 2 === 1) || (V.kickVar === 1 && s === 3);
    else if (dr === 'half') k = s === 0 || s === 11 || (s === 3 && secBar % 2 === 1);
    else if (dr === 'intro') k = secBar >= 4 && (s === 0 || s === 8);
    else if (dr === 'sparse') k = s === 0 || (s === 10 && secBar % 2 === 1);
    else if (dr === 'build') k = s % 4 === 0;
    if (fillZone && s > 8) k = fill === 'stutter' && s >= 12 && s % 2 === 0;
    if (k) kick(tr, t, s === 0 ? 1 : 0.9);
  }

  // Snare + fills.
  if (on.snare) {
    if (fillZone) {
      if (fill === 'roll') {
        if (s === 8 || s >= 10) snare(tr, ts, 0.35 + (0.65 * (s - 8)) / 7, true);
      } else if (fill === 'stop') {
        if (s === 8) snare(tr, ts, 1);
        else if (s === 15) snare(tr, ts, 0.7, true);
      } else if (fill === 'stutter') {
        if (s === 8) snare(tr, ts, 1);
        else if (s >= 12 && s % 2 === 1) snare(tr, ts, 0.6 + 0.1 * (s - 12), true);
      } else if (s === 8) snare(tr, ts, 0.8);
    } else if (dr === 'four' || dr === 'break') {
      if (s === 4 || s === 12) snare(tr, ts, 1);
      else if ((s === 7 || s === 15) && e > 0.6 && R() < 0.5) snare(tr, ts, 0.2, true);
      else if (secBar % 4 === 3 && s >= 14 && e > 0.4) snare(tr, ts, 0.5 + (s - 14) * 0.2, true);
    } else if (dr === 'half') {
      if (s === 8) snare(tr, ts, 1);
      else if (s === 15 && secBar % 2 === 1) snare(tr, ts, 0.4, true);
    } else if (dr === 'sparse') {
      if (s === 8 && secBar % 2 === 1) snare(tr, ts, 0.45, true);
    } else if (dr === 'build') {
      const div = secBar === 0 ? 4 : secBar === 1 ? 2 : 1; // quarters -> 8ths -> 16ths
      if (!gap && s % div === 0) snare(tr, ts, 0.25 + (0.75 * (secBar * 16 + s)) / (sec.bars * 16), true);
    } else if (dr === 'none' && last) {
      const nx = tr.peekNext();
      if (nx && nx.drums !== 'none' && (s % 2 === 0 || s >= 8)) snare(tr, ts, 0.2 + (0.7 * s) / 15, true);
    }
  }
  if (fill === 'toms' && s >= 10) tom(tr, ts, [170, 150, 130, 112, 96, 82][s - 10], 0.75, 'fx');
  else if (fill === 'roll' && (s === 12 || s === 14)) tom(tr, ts, s === 12 ? 140 : 98, 0.8, 'fx');

  // Hats.
  if (on.hats && !gap) {
    let hv = 0;
    const eighth = th.hats === 'eighth';
    const dense = e > 0.35 && dr !== 'intro' && dr !== 'none' && dr !== 'sparse';
    if (dr === 'none') {
      if (e > 0.4 && s % 4 === 2) hv = 0.3;
    } else if (dr === 'sparse') {
      if (s % 4 === 2) hv = 0.35;
    } else if (eighth) {
      if (s % 2 === 0) hv = s % 4 === 2 ? 0.75 : 0.4;
    } else if (dense) hv = HAT_ACC[(s + V.hatVar * 2) % 4];
    else if (s % 2 === 0) hv = s % 4 === 2 ? 0.7 : 0.42;
    let open = dr !== 'none' && dr !== 'sparse' && ((s === 14 && secBar % 2 === 1) || (sec.id.startsWith('drop') && e > 0.7 && s % 4 === 2));
    if (eighth && s % 4 === 2 && e > 0.45 && dr !== 'none' && dr !== 'sparse') open = true;
    if (hv > 0 || open) hat(tr, ts + (R() - 0.5) * 0.003, (open ? 0.75 : hv) * (0.85 + 0.15 * R()), open);
  }

  // Metallic percussion (anvils; glass tinks in the arctic theme).
  if (on.metal && !gap) {
    const mf = METAL_F[(secBar + (s > 8 ? 1 : 0)) % METAL_F.length] * tr.kmul;
    const heavy = th.metal === 'heavy';
    const hit = (tt, f, v, d) => (th.metal === 'glass' ? glassTink(tr, tt, f, v, d) : anvil(tr, tt, f, v, d));
    if (dr === 'none' || dr === 'sparse') {
      if (s === 0 || (s === 8 && R() < 0.5)) hit(t, mf * 0.5, 0.7, 1.4);
    } else if (s === 3 || s === 11 || (s === 6 && secBar % 2 === 1) || (heavy && (s === 9 || (s === 14 && secBar % 2 === 0)))) {
      hit(ts, mf, s === 3 ? 0.9 : 0.7, heavy ? 0.5 : 0.35);
    }
  }

  // Extra industrial percussion at high intensity.
  if (on.perc && dr !== 'none' && dr !== 'intro' && dr !== 'sparse' && !fillZone && !gap) {
    if (s === 2 || s === 13) clank(tr, ts, 0.7);
    if (s === 7 || (s === 10 && secBar % 2 === 0)) tom(tr, ts, s === 7 ? 120 : 90, 0.55);
    if (th.metal === 'heavy' && s === 5 && secBar % 2 === 1) clank(tr, ts, 0.5);
  }

  // Lead: phrase / answer structure over 8 bars, density follows energy.
  if (on.lead && sec.lead && V.motif && !gap) {
    const cyc = Math.floor(secBar / 2) % 4;
    let M = null;
    if (cyc === 0 || cyc === 2) M = V.motif;
    else if (!V.answer) M = e > 0.8 ? V.motif : null; // original arrangement behaviour
    else if (cyc === 1 && (e > 0.55 || sec.lead === 'riff')) M = V.answer;
    else if (cyc === 3 && e > 0.75) M = V.answer2;
    if (M) {
      const up = e > 0.9 && secBar >= 8 ? 12 : 0;
      for (const n of M.by[(secBar % 2) * 16 + s]) {
        let m = (n.m != null ? n.m : leadPitch(ch, n)) + V.oct + up;
        while (m > 93) m -= 12;
        lead(tr, ts, m, n.len * T * 0.92, 0.9);
      }
    }
  }

  // Riff (distorted power-chord chugs).
  if (on.riff && sec.riff && !gap && !(fillZone && s >= 12)) {
    const cc = RIFF_PATS[V.riff][s];
    if (cc !== '.') {
      const open = cc === 'X';
      riffNote(tr, ts, ch.r + 12, T * (open ? 2.6 : 0.75), open ? 1 : s % 4 === 0 ? 0.9 : 0.7, open);
    }
  }

  // Arpeggio (bell themes play 8ths).
  if (on.arp && sec.arp && !gap && (th.arp !== 'bell' || s % 2 === 0)) {
    arp(tr, ts, ch.arp[ARP_PATS[V.arpPat][s]], s % 4 === 0 ? 1 : 0.7, 900 + 3200 * e);
  }

  // Bridge bells.
  if (sec.bells && on.bell && (s === 0 || s === 6 || s === 10) && R() < 0.65) {
    bellPluck(tr, ts, ch.arp[Math.floor(R() * 4)] + (R() < 0.3 ? 12 : 0), 0.8);
  }

  // Boss layer.
  if (t < tr.bossUntil) bossStep(tr, s, ts, ch, secBar);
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
  chord(tr, sec, bar) {
    return MCH[sec.prog[bar % sec.prog.length]];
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
  constructor(ms, kind, fadeIn, opts = {}) {
    const ctx = ms._ctx;
    this.ms = ms;
    this.ctx = ctx;
    this.kind = kind;
    this.def = TRACKS[kind];
    this.th = kind === 'battle' ? THEMES[ms._theme] || THEMES.temperate : null;
    this.opts = opts;
    this.rng = mulberry32((Math.random() * 4294967296) >>> 0);
    const bpm = this.th ? this.th.bpm : this.def.bpm;
    this.swing = this.th ? this.th.swing : this.def.swing;
    this.s16 = 60 / bpm / 4;
    this.barDur = this.s16 * 16;
    this.kmul = this.th ? Math.pow(2, (this.th.key - 2) / 12) : 1;
    this.t0 = ctx.currentTime;
    this.step = 0;
    this.next = ctx.currentTime + 0.1;
    this.energy = ms._target;
    this.sec = null;
    this.secIdx = -1;
    this.secId = null;
    this.nextId = null;
    this.secBar = 0;
    this.loops = 0;
    this.history = [];
    this.seen = new Set();
    this.firstPass = true;
    this.var = {};
    this.bellIdx = 2;
    this.lastLead = 0;
    this.bossUntil = -1;
    this.stopping = false;
    this.on = {};
    this.prevOn = {};
    this._chords = new Map();

    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(ms._duck);
    this.out.gain.setTargetAtTime(this.def.gain ?? 1, ctx.currentTime, (fadeIn || this.def.fadeIn) / 3);
    this._nodes = [this.out];
    this.L = {};
    const layers = this.th ? mergeLayers(this.def.layers, this.th.layers) : this.def.layers;
    for (const [name, cfg] of Object.entries(layers)) this.L[name] = this._makeLayer(cfg);
    ms._setDelay(this.s16 * 3);
    if (this.th && ms._boss) this.setBoss(true, true);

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
    return { in: input, lvl, trim: cfg.trim ?? 1, manual: !!cfg.manual };
  }

  /** Fade the boss layer in/out; notes keep scheduling until it has faded. */
  setBoss(on, instant = false) {
    const L = this.L.boss;
    if (!L) return;
    const now = this.ctx.currentTime;
    const p = L.lvl.gain;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.setTargetAtTime(on ? L.trim : 0, now, on ? (instant ? 0.05 : 0.5) : 1.0);
    this.bossUntil = on ? Infinity : now + 4.5;
  }

  peekNext() {
    if (this.def.flow) return this.def.sections[this.nextId] || null;
    const secs = this.def.sections;
    let i = this.secIdx + 1;
    if (i >= secs.length) i = this.def.loopFrom;
    return secs[i];
  }

  _gateOk(s, e) {
    if (s.minE != null && e < s.minE) return false;
    if (s.maxE != null && e > s.maxE) return false;
    if (this.ms._boss && s.calm) return false;
    return true;
  }

  _energyTarget() {
    return this.ms._boss ? Math.max(this.ms._target, 0.78) : this.ms._target;
  }

  /** Weighted choice of the next section: fits the energy, avoids recent ones. */
  _pickNext(cur) {
    const d = this.def;
    const e = clamp(this.energy, 0, 1);
    if (this.firstPass) {
      const i = d.order.indexOf(cur);
      if (i >= 0 && i < d.order.length - 1) {
        const id = d.order[i + 1];
        if (this._gateOk(d.sections[id], this._energyTarget())) return id;
      }
      this.firstPass = false;
    }
    const cands = d.flow[cur] || ['A'];
    const w = cands.map((id) => {
      const s = d.sections[id];
      let x = Math.exp(-Math.pow((e - (s.ctr ?? 0.5)) / 0.32, 2)) + 0.05;
      if (!this._gateOk(s, this._energyTarget())) x *= 0.03;
      if (this.history.slice(-3).includes(id)) x *= 0.3;
      return x;
    });
    let u = this.rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < cands.length; i++) {
      u -= w[i];
      if (u <= 0) return cands[i];
    }
    return cands[cands.length - 1];
  }

  _advance() {
    const d = this.def;
    if (d.flow) {
      let id;
      if (!this.sec) id = this.opts.skipIntro ? 'A' : 'intro';
      else id = this.nextId || this._pickNext(this.secId);
      if (this.opts.skipIntro && !this.sec) this.firstPass = false;
      if (id === 'A' && this.history.includes('A')) this.loops++;
      this.secId = id;
      this.sec = d.sections[id];
      const first = !this.seen.has(id);
      this.seen.add(id);
      this.history.push(id);
      if (this.history.length > 8) this.history.shift();
      this.var = d.vary(this, this.sec, first);
      this.nextId = this._pickNext(id);
    } else {
      const secs = d.sections;
      for (let k = 0; k < secs.length; k++) {
        this.secIdx++;
        if (this.secIdx >= secs.length) {
          this.secIdx = d.loopFrom;
          this.loops++;
        }
        const s = secs[this.secIdx];
        const e = this.energy;
        if ((s.minE == null || e >= s.minE) && (s.maxE == null || e <= s.maxE)) break;
      }
      this.sec = secs[this.secIdx];
    }
    this.secBar = 0;
  }

  _onBar(t) {
    if (!this.sec) this._advance();
    else if (++this.secBar >= this.sec.bars) this._advance();
    this.energy += (this._energyTarget() - this.energy) * 0.45;
    const e = clamp(this.energy + (this.sec.e || 0), 0, 1);
    this.e = e;
    const lv = this.def.levels(e, this.sec);
    this.prevOn = this.on;
    this.on = {};
    for (const [name, L] of Object.entries(this.L)) {
      if (L.manual) continue;
      const v = lv[name] ?? 1;
      L.lvl.gain.setTargetAtTime(v * L.trim, t, 0.6);
      this.on[name] = v > 0.02 || (this.prevOn[name] && L.lvl.gain.value > 0.02 * L.trim);
    }
  }

  scheduleStep(t) {
    const s = this.step % 16;
    if (s === 0) this._onBar(t);
    const sec = this.sec;
    const ch = this.def.chord(this, sec, this.secBar);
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

function mergeLayers(base, over) {
  const out = {};
  for (const [k, v] of Object.entries(base)) out[k] = { ...v, ...(over && over[k]) };
  return out;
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
    this._theme = 'temperate';
    this._boss = false;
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
      if (track !== 'battle') this._boss = false; // a boss never outlives its battle
      if (this._want === track && (this._track || !this._ctx)) return;
      this._want = track;
      if (!this._ctx) return;
      this._startTrack(track);
    } catch (e) {
      console.warn('[music] play failed', e);
    }
  }

  _startTrack(kind, opts) {
    if (this._track && this._track.kind === kind && !this._track.stopping) return;
    const crossfade = !!this._track;
    if (this._track) this._track.stop(2.0);
    this._track = new Track(this, kind, crossfade ? 2.0 : TRACKS[kind].fadeIn, opts);
  }

  stop(fade = 1.5) {
    try {
      this._want = null;
      this._boss = false;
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

  /**
   * Battle-track theme: 'temperate' | 'arctic' | 'night' | 'wasteland'.
   * Safe before or after play(); a running battle track crossfades into the
   * new theme (instantly if it only just started).
   */
  setTheme(name) {
    try {
      if (!THEMES[name]) {
        console.warn('[music] unknown theme', name);
        return;
      }
      if (name === this._theme) return;
      this._theme = name;
      const tr = this._track;
      if (!tr || tr.kind !== 'battle' || tr.stopping || !this._ctx) return;
      const young = this._ctx.currentTime - tr.t0 < 1.5;
      tr.stop(young ? 0.12 : 2.5);
      this._track = new Track(this, 'battle', young ? TRACKS.battle.fadeIn : 2.5, { skipIntro: !young });
    } catch (e) {
      console.warn('[music] setTheme failed', e);
    }
  }

  get theme() {
    return this._theme;
  }

  /**
   * Boss layer (taiko/industrial hits + low brass ostinato) on top of the
   * battle track. Cleared automatically by stop() and by playing another track.
   */
  setBoss(on) {
    try {
      const b = !!on;
      if (b === this._boss) return;
      this._boss = b;
      const tr = this._track;
      if (tr && tr.kind === 'battle' && !tr.stopping) tr.setBoss(b);
    } catch (e) {
      console.warn('[music] setBoss failed', e);
    }
  }

  get boss() {
    return this._boss;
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
      const dur = fn(S, THEMES[this._theme] || THEMES.temperate);
      S.onEnd(() => {
        this._activeNotes--;
      });
      // Duck the running track under the stinger.
      const dg = this._duck.gain;
      dg.cancelScheduledValues(t);
      dg.setTargetAtTime(name === 'wave' ? 0.5 : name === 'boss' ? 0.25 : 0.3, t, 0.08);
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
  boss(S, th) {
    // Heavy-unit warning: impact, a dissonant low brass cluster swelling over
    // a metallic scrape, and accelerating drum hits into a final slam.
    const t = S.t;
    const k = (th ? th.key : 2) - 2;
    tone(S, { t, f: 58, f1: 24, fs: 1.2, pk: 1.0, a: 0.003, d: 2.0 });
    nz(S, { t, k: 'brown', ft: 'lowpass', f: 500, f1: 60, fs: 1.5, pk: 0.8, a: 0.004, d: 2.0 });
    nz(S, { t, ft: 'highpass', f: 3000, pk: 0.4, a: 0.002, d: 1.2 });
    metal(S, { t, f: mtof(50 + k), ratios: [1, 1.41, 2.3, 3.2], pk: 0.2, d: [2.4, 1.6, 1.0, 0.6], tilt: 0.5 });
    for (const m of [38, 45, 50, 51]) brassNote(S, t + 0.05, m + k, 2.8, m === 51 ? 0.04 : 0.07, true, 0.55);
    brassNote(S, t + 0.05, 26 + k, 2.8, 0.1, true, 0.4);
    const sc = S.noise('white', t + 0.3, 1.5);
    const sbp = S.f('bandpass', 6000, 6);
    S.exp(sbp.frequency, t + 0.3, 6000, t + 1.7, 700);
    const sg = S.g(0);
    sg.gain.setValueAtTime(0, t + 0.3);
    sg.gain.linearRampToValueAtTime(0.18, t + 0.9);
    sg.gain.linearRampToValueAtTime(0, t + 1.75);
    S.ch(sc, sbp, sg, S.out);
    for (const [dt, v] of [[1.6, 0.55], [2.1, 0.65], [2.45, 0.75], [2.7, 0.85], [2.88, 0.95]]) timpani(S, t + dt, 38 + k, v);
    const tf = t + 3.05;
    tone(S, { t: tf, f: 70, f1: 30, fs: 0.8, pk: 1.0, a: 0.003, d: 1.4 });
    nz(S, { t: tf, k: 'pink', ft: 'lowpass', f: 1500, pk: 0.5, a: 0.002, d: 0.12 });
    nz(S, { t: tf, ft: 'highpass', f: 4000, pk: 0.3, a: 0.002, d: 1.2 });
    brassNote(S, tf, 38 + k, 1.0, 0.09, false, 0.5);
    brassNote(S, tf, 44 + k, 1.0, 0.06, false, 0.5);
    return 4.4;
  },
};

export const MUSIC_TRACKS = Object.keys(TRACKS);
export const STING_NAMES = Object.keys(STINGS);

/** Internal: track definitions (exposed for tests/tuning). */
export const _TRACKS = TRACKS;
export const _THEMES = THEMES;
