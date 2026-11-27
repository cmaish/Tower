// Iron Perimeter audio engine: mixer, voice-limited procedural SFX, spatial
// panning/attenuation, continuous loops, plus music + announcer subsystems.
// Everything is synthesized at runtime with the Web Audio API.

import { SFX, LOOPS, GROUP_LIMITS, SFX_NAMES, LOOP_NAMES } from './sfx.js';
import { Synth, getCache, clamp } from './dsp.js';
import { MusicSystem } from './music.js';
import { Announcer } from './voice.js';

const MAX_VOICES = 48; // global cap on concurrent one-shot voices
const MAX_LOOPS_LIVE = 12; // global cap on realized loops
const LATENCY = 0.008; // scheduling offset for one-shots (s)
const MASTER_TRIM = 0.9;
const MASK_AT = 32; // when this many voices are active, very quiet new sounds are skipped (masked anyway)

const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
/** Perceptual volume curve for 0..1 slider values. */
const vcurve = (v) => {
  const x = clamp(Number(v) || 0, 0, 1);
  return x * x;
};

let warned = new Set();
function warnOnce(key, ...args) {
  if (warned.has(key)) return;
  warned.add(key);
  if (warned.size > 200) warned = new Set();
  try {
    console.warn('[audio]', ...args);
  } catch (e) {
    /* ignore */
  }
}

/** Copies a rendered buffer without its trailing silence; null if it holds NaNs/silence. */
function trimBuffer(ctx, buf) {
  const d = buf.getChannelData(0);
  let end = d.length - 1;
  while (end > 0 && !(Math.abs(d[end]) > 2e-4)) end--;
  if (end <= 0) return null;
  for (let i = 0; i <= end; i += 64) if (!Number.isFinite(d[i])) return null;
  const len = Math.min(d.length, end + Math.ceil(buf.sampleRate * 0.005));
  const out = ctx.createBuffer(1, len, buf.sampleRate);
  out.getChannelData(0).set(d.subarray(0, len));
  // Tiny fade-out to avoid a click at the cut.
  const od = out.getChannelData(0);
  const f = Math.min(len, 64);
  for (let i = 0; i < f; i++) od[len - 1 - i] *= i / f;
  return out;
}

/** Handle for a continuous sound. Always safe to call, even if audio is unavailable. */
class LoopHandle {
  constructor(sys, name, opts) {
    this._sys = sys;
    this.name = name;
    this._def = LOOPS[name] || null;
    this._x = opts.x;
    this._z = opts.z;
    this._vol = Number.isFinite(opts.volume) ? Math.max(0, opts.volume) : 1;
    this._live = null; // realized node graph, or null when virtual
    this._tg = null;
    this._applied = null;
    this._stopped = !this._def;
  }

  setPosition(x, z) {
    try {
      this._x = x;
      this._z = z;
      if (!this._stopped) this._sys._loopChanged(this);
    } catch (e) {
      warnOnce('loop-pos', e);
    }
  }

  setVolume(v) {
    try {
      this._vol = clamp(Number(v) || 0, 0, 4);
      if (!this._stopped) this._sys._loopChanged(this);
    } catch (e) {
      warnOnce('loop-vol', e);
    }
  }

  stop(fadeSec = 0.2) {
    try {
      if (this._stopped) return;
      this._stopped = true;
      this._sys._loops.delete(this);
      this._sys._loopRelease(this, Number.isFinite(fadeSec) ? fadeSec : 0.2);
    } catch (e) {
      warnOnce('loop-stop', e);
    }
  }

  get playing() {
    return !this._stopped;
  }
}

export class AudioSystem {
  constructor() {
    this._ctx = null;
    this._failed = false;
    this._resuming = false;
    this._vol = { master: 1, sfx: 1, music: 1, voice: 1 };
    this._lx = 0;
    this._lz = 0;
    this._vr = 30;
    this._paused = false;
    this._voices = [];
    this._last = new Map(); // name -> rate-limit window { ms, n, level }
    this._loops = new Set();
    this._evalTimer = null;
    this._sweeper = null;
    this._peakVoices = 0;
    this._dropped = 0;
    this._baked = new Map(); // name -> AudioBuffer[] (pre-rendered variants)
    this._bakePromise = null;
    this.music = new MusicSystem(null, null);
    this.voice = new Announcer(this);
  }

  static get SFX_NAMES() {
    return SFX_NAMES.slice();
  }

  static get LOOP_NAMES() {
    return LOOP_NAMES.slice();
  }

  get ready() {
    const c = this._ctx;
    return !!c && c.state === 'running';
  }

  /** Underlying AudioContext (null before unlock). */
  get context() {
    return this._ctx;
  }

  unlock() {
    try {
      if (this._failed) return;
      if (!this._ctx) {
        const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) {
          this._failed = true;
          warnOnce('unsupported', 'Web Audio not supported; audio disabled.');
          return;
        }
        let ctx;
        try {
          ctx = new AC({ latencyHint: 'interactive' });
        } catch (e) {
          ctx = new AC();
        }
        this._ctx = ctx;
        this._build();
        ctx.onstatechange = () => {
          if (ctx.state === 'running') this._queueLoopEval(10);
        };
        this.music._attach(ctx, this._musicBus, { reverbIn: this._musicRev });
        this._sweeper = setInterval(() => this._sweep(), 1000);
        this._bakePromise = this._bake();
      }
      const ctx = this._ctx;
      if (ctx.state !== 'running' && ctx.state !== 'closed') {
        this._resuming = true;
        const pr = ctx.resume();
        const done = () => {
          this._resuming = false;
          this._queueLoopEval(10);
        };
        if (pr && pr.then) pr.then(done, done);
        else done();
      } else {
        this._queueLoopEval(10);
      }
      this.voice._prime();
    } catch (e) {
      warnOnce('unlock', 'unlock failed', e);
    }
  }

  _build() {
    const ctx = this._ctx;
    this._cache = getCache(ctx);
    const G = (v = 1) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    this._master = G(vcurve(this._vol.master) * MASTER_TRIM);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.005;
    comp.release.value = 0.22;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2.5;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.08;
    this._master.connect(comp);
    comp.connect(lim);
    lim.connect(ctx.destination);
    this._comp = comp;
    this._output = lim; // tap point for analysers

    this._sfxBus = G(vcurve(this._vol.sfx));
    this._musicBus = G(vcurve(this._vol.music));
    this._voiceBus = G(vcurve(this._vol.voice));
    this._sfxBus.connect(this._master);
    this._musicBus.connect(this._master);
    this._voiceBus.connect(this._master);
    this._gameBus = G(this._paused ? 0 : 1); // ducked while paused (game SFX + loops)
    this._uiBus = G(1);
    this._gameBus.connect(this._sfxBus);
    this._uiBus.connect(this._sfxBus);

    // Shared reverb (SFX + music). Per-bus send gains track the bus volumes.
    this._revIn = G(1);
    this._sfxRev = G(vcurve(this._vol.sfx));
    this._musicRev = G(vcurve(this._vol.music));
    this._sfxRev.connect(this._revIn);
    this._musicRev.connect(this._revIn);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 140;
    const pre = ctx.createDelay(0.1);
    pre.delayTime.value = 0.022;
    const conv = ctx.createConvolver();
    conv.buffer = this._cache.ir(ctx, 2.6, 0.8, 0.1, false);
    const ret = G(0.85);
    this._revIn.connect(hp);
    hp.connect(pre);
    pre.connect(conv);
    conv.connect(ret);
    ret.connect(this._master);
  }

  /**
   * Pre-render frequently spammed sounds into cached mono buffers (several
   * randomized variants each) on background OfflineAudioContexts. Playback of a
   * baked sound is one buffer source instead of a 10–30 node graph.
   */
  async _bake() {
    const OAC = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
    if (!OAC || !this._ctx) return;
    const sr = this._ctx.sampleRate;
    const names = Object.keys(SFX).filter((n) => SFX[n].bake > 0);
    for (const name of names) {
      const def = SFX[name];
      const arr = [];
      try {
        for (let i = 0; i < def.bake; i++) {
          if (!this._ctx || this._ctx.state === 'closed') return;
          const len = Math.ceil((def.dur + 0.15) * sr);
          const oc = new OAC(1, len, sr);
          const S = new Synth(oc, oc.destination, 0, getCache(oc));
          const spread = def.bake > 1 ? (i / (def.bake - 1)) * 2 - 1 : 0;
          def.fn(S, { pitch: 1 + spread * def.pv * 0.6, r: Math.random });
          const buf = await new Promise((res, rej) => {
            oc.oncomplete = (e) => res(e.renderedBuffer);
            const pr = oc.startRendering();
            if (pr && pr.then) pr.then(res, rej);
          });
          const tb = trimBuffer(this._ctx, buf);
          if (tb) arr.push(tb);
        }
        if (arr.length) this._baked.set(name, arr);
      } catch (e) {
        warnOnce('bake:' + name, `bake "${name}" failed; using live synthesis`, e);
      }
    }
  }

  _canPlay() {
    const c = this._ctx;
    if (!c) return false;
    return c.state === 'running' || ((this._resuming || this._forceReady) && c.state !== 'closed');
  }

  /**
   * Test/benchmark hook: drive the engine with an externally created context
   * (e.g. an OfflineAudioContext rendered with suspend()/resume()).
   */
  _attachContext(ctx) {
    if (this._ctx) return;
    this._ctx = ctx;
    this._forceReady = true;
    this._build();
    this.music._attach(ctx, this._musicBus, { reverbIn: this._musicRev });
    this._bakePromise = this._bake();
    return this._bakePromise;
  }

  setVolumes(v = {}) {
    try {
      if (!v || typeof v !== 'object') return;
      for (const k of ['master', 'sfx', 'music', 'voice']) {
        if (v[k] != null && Number.isFinite(Number(v[k]))) this._vol[k] = clamp(Number(v[k]), 0, 1);
      }
      if (!this._ctx) return;
      const t = this._ctx.currentTime;
      this._master.gain.setTargetAtTime(vcurve(this._vol.master) * MASTER_TRIM, t, 0.03);
      this._sfxBus.gain.setTargetAtTime(vcurve(this._vol.sfx), t, 0.03);
      this._musicBus.gain.setTargetAtTime(vcurve(this._vol.music), t, 0.03);
      this._voiceBus.gain.setTargetAtTime(vcurve(this._vol.voice), t, 0.03);
      this._sfxRev.gain.setTargetAtTime(vcurve(this._vol.sfx), t, 0.03);
      this._musicRev.gain.setTargetAtTime(vcurve(this._vol.music), t, 0.03);
    } catch (e) {
      warnOnce('vol', e);
    }
  }

  /** Effective linear voice volume (used by the speech synthesizer). */
  _speechVolume() {
    return clamp(vcurve(this._vol.voice) * vcurve(this._vol.master) * 1.0, 0, 1);
  }

  setListener(x, z, viewRadius) {
    try {
      if (Number.isFinite(x)) this._lx = x;
      if (Number.isFinite(z)) this._lz = z;
      if (Number.isFinite(viewRadius) && viewRadius > 0) this._vr = clamp(viewRadius, 4, 1000);
      if (this._loops.size && this._ctx) {
        for (const h of this._loops) if (h._live) this._loopApply(h, this._loopTarget(h));
        this._queueLoopEval();
      }
    } catch (e) {
      warnOnce('listener', e);
    }
  }

  _zoomGain() {
    return clamp(Math.pow(35 / this._vr, 0.25), 0.8, 1.12);
  }

  /** Returns null when culled, else { g, pan, far }. */
  _spatial(x, z, range = 1) {
    const vr = this._vr;
    const dx = x - this._lx;
    const dz = z - this._lz;
    const d = Math.sqrt(dx * dx + dz * dz);
    const cull = 1.6 * vr * range;
    if (d >= cull) return null;
    const near = vr * 0.55 * Math.min(range, 1.5);
    let g = 1;
    if (d > near) {
      const u = (d - near) / (cull - near);
      g = (1 - u) * (1 - u);
    }
    const pan = clamp(dx / vr, -1, 1) * 0.8;
    const farStart = vr * 0.6;
    const far = clamp((d - farStart) / (Math.min(cull, 3.2 * vr) - farStart), 0, 1);
    return { g: g * this._zoomGain(), pan, far };
  }

  _score(v, now) {
    const span = Math.max(0.05, v.end - v.start);
    const rem = clamp((v.end - now) / span, 0, 1);
    return v.level * (0.5 + 0.5 * v.pri) * (0.2 + 0.8 * rem);
  }

  play(name, opts = {}) {
    try {
      if (!this._canPlay()) return false;
      const def = SFX[name];
      if (!def) {
        warnOnce('nosfx:' + name, `unknown sound "${name}"`);
        return false;
      }
      opts = opts || {};
      const ui = def.cat === 'ui' || opts.ui === true;
      if (this._paused && !ui && def.bus !== 'voice') return false;

      let g = (Number.isFinite(opts.volume) ? Math.max(0, opts.volume) : 1) * def.gain;
      let sp = null;
      if (Number.isFinite(opts.x) && Number.isFinite(opts.z)) {
        sp = this._spatial(opts.x, opts.z, def.range);
        if (!sp) return false; // culled: no nodes created
        g *= sp.g;
      }
      if (!(g > 0.004)) return false;

      // Rate limit: at most `burst` starts per `minInt` window (a much louder hit may bypass).
      const ctx = this._ctx;
      const now = ctx.currentTime;
      const ms = this._clockMs();
      let rl = this._last.get(name);
      if (!rl) this._last.set(name, (rl = { ms: -1e9, n: 0, level: 0 }));
      if (ms - rl.ms >= def.minInt) {
        rl.ms = ms;
        rl.n = 0;
        rl.level = 0;
      } else if (rl.n >= def.burst && g < rl.level * 2) {
        return this._drop();
      }

      // Concurrency limits: per name, per group, global.
      const newScore = g * (0.5 + 0.5 * def.pri);
      let same = 0, grp = 0, live = 0;
      let wSame = null, wSameS = Infinity, wGrp = null, wGrpS = Infinity, wAll = null, wAllS = Infinity;
      for (const v of this._voices) {
        if (v.dying) continue;
        live++;
        const s = this._score(v, now);
        if (v.name === name) {
          same++;
          if (s < wSameS) { wSameS = s; wSame = v; }
        }
        if (def.group && v.group === def.group) {
          grp++;
          if (s < wGrpS) { wGrpS = s; wGrp = v; }
        }
        if (s < wAllS) { wAllS = s; wAll = v; }
      }
      if (live >= MASK_AT && def.pri < 3 && g < 0.06 * (live / MAX_VOICES)) return this._drop();
      const victims = [];
      if (same >= def.max) {
        if (wSame && wSameS < newScore) victims.push(wSame);
        else return this._drop();
      }
      if (def.group && grp - victims.filter((v) => v.group === def.group).length >= (GROUP_LIMITS[def.group] || 99)) {
        if (wGrp && !victims.includes(wGrp) && wGrpS < newScore) victims.push(wGrp);
        else if (!victims.includes(wGrp)) return this._drop();
      }
      if (live - victims.length >= MAX_VOICES) {
        if (wAll && !victims.includes(wAll) && wAllS < newScore) victims.push(wAll);
        else return this._drop();
      }
      for (const v of victims) this._kill(v);

      rl.n++;
      if (g > rl.level) rl.level = g;
      const pitch = Number.isFinite(opts.pitch) && opts.pitch > 0 ? opts.pitch : 1;
      this._start(def, g, sp, pitch, ui);
      return true;
    } catch (e) {
      warnOnce('play:' + name, `play("${name}") failed`, e);
      return false;
    }
  }

  /** Rate-limit clock: audio time (stalls while the context is suspended). */
  _clockMs() {
    const c = this._ctx;
    return c ? c.currentTime * 1000 : nowMs();
  }

  _drop() {
    this._dropped++;
    return false;
  }

  _start(def, g, sp, pitch, ui) {
    const ctx = this._ctx;
    const t = ctx.currentTime + LATENCY;
    const out = ctx.createGain();
    out.gain.value = g;
    const extra = [out];
    let node = out;
    if (sp && sp.far > 0.15) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 16000 * Math.pow(0.15, sp.far);
      node.connect(lp);
      node = lp;
      extra.push(lp);
    }
    if (sp && Math.abs(sp.pan) > 0.02 && ctx.createStereoPanner) {
      const pn = ctx.createStereoPanner();
      pn.pan.value = sp.pan;
      node.connect(pn);
      node = pn;
      extra.push(pn);
    }
    const bus = def.bus === 'voice' ? this._voiceBus : ui ? this._uiBus : this._gameBus;
    node.connect(bus);
    if (def.reverb > 0) {
      const s = ctx.createGain();
      s.gain.value = def.reverb * (sp ? 0.75 + 0.9 * sp.far : 1);
      out.connect(s);
      s.connect(this._sfxRev);
      extra.push(s);
    }
    const S = new Synth(ctx, out, t, this._cache);
    const rate = pitch * (1 + (Math.random() * 2 - 1) * def.pv);
    const baked = this._baked.get(def.name);
    try {
      if (baked) S.buf(baked[(Math.random() * baked.length) | 0], t, rate);
      else def.fn(S, { pitch: rate, r: Math.random });
    } catch (e) {
      S.stopAll(t);
      S.dispose();
      for (const n of extra) n.disconnect();
      throw e;
    }
    const v = {
      name: def.name, group: def.group, pri: def.pri, level: g,
      start: t, end: S.end, S, out, extra, dying: false, done: false,
    };
    S.onEnd(() => this._finish(v));
    this._voices.push(v);
    let live = 0;
    for (const x of this._voices) if (!x.dying) live++;
    if (live > this._peakVoices) this._peakVoices = live;
  }

  _kill(v, fade = 0.025) {
    if (v.dying || v.done) return;
    v.dying = true;
    const now = this._ctx.currentTime;
    const gp = v.out.gain;
    try {
      gp.cancelScheduledValues(now);
      gp.setValueAtTime(v.level, now);
      gp.linearRampToValueAtTime(0, now + fade);
    } catch (e) {
      /* ignore */
    }
    v.S.stopAll(now + fade + 0.01);
    v.end = now + fade + 0.01;
  }

  _finish(v) {
    if (v.done) return;
    v.done = true;
    v.S._done = true;
    v.S.dispose();
    for (const n of v.extra) {
      try {
        n.disconnect();
      } catch (e) {
        /* ignore */
      }
    }
    const i = this._voices.indexOf(v);
    if (i >= 0) {
      this._voices[i] = this._voices[this._voices.length - 1];
      this._voices.pop();
    }
  }

  _sweep() {
    try {
      const ctx = this._ctx;
      if (!ctx) return;
      const now = ctx.currentTime;
      for (const v of this._voices.slice()) if (now > v.end + 0.75) this._finish(v);
    } catch (e) {
      warnOnce('sweep', e);
    }
  }

  // ------------------------------------------------------------------ loops

  loop(name, opts = {}) {
    opts = opts || {};
    const h = new LoopHandle(this, name, opts);
    try {
      if (!h._def) {
        warnOnce('noloop:' + name, `unknown loop "${name}"`);
        return h;
      }
      this._loops.add(h);
      this._queueLoopEval(0);
    } catch (e) {
      warnOnce('loop:' + name, e);
    }
    return h;
  }

  _loopTarget(h) {
    const def = h._def;
    let g = h._vol * def.gain;
    let pan = 0;
    if (Number.isFinite(h._x) && Number.isFinite(h._z)) {
      const s = this._spatial(h._x, h._z, def.range);
      if (!s) return { g: 0, pan: 0 };
      g *= s.g;
      pan = s.pan;
    }
    return { g, pan };
  }

  _loopChanged(h) {
    if (h._live && this._ctx) this._loopApply(h, this._loopTarget(h));
    this._queueLoopEval();
  }

  _queueLoopEval(delay = 120) {
    if (this._evalTimer || !this._ctx) return;
    this._evalTimer = setTimeout(() => {
      this._evalTimer = null;
      try {
        this._evalLoops();
      } catch (e) {
        warnOnce('evalLoops', e);
      }
    }, delay);
  }

  _evalLoops() {
    if (!this._canPlay()) return;
    const groups = new Map();
    for (const h of this._loops) {
      h._tg = this._loopTarget(h);
      let a = groups.get(h.name);
      if (!a) groups.set(h.name, (a = []));
      a.push(h);
    }
    const want = [];
    for (const [name, arr] of groups) {
      arr.sort((a, b) => b._tg.g - a._tg.g);
      const max = LOOPS[name].maxAudible;
      arr.forEach((h, i) => {
        const on = i < max && h._tg.g > (h._live ? 0.002 : 0.004);
        if (on) want.push(h);
        else if (h._live) this._loopRelease(h, 0.4);
      });
    }
    want.sort((a, b) => b._tg.g - a._tg.g);
    want.forEach((h, i) => {
      if (i >= MAX_LOOPS_LIVE) {
        if (h._live) this._loopRelease(h, 0.4);
      } else if (!h._live) this._loopRealize(h);
      else this._loopApply(h, h._tg);
    });
  }

  _loopRealize(h) {
    const ctx = this._ctx;
    const def = h._def;
    const t = ctx.currentTime + LATENCY;
    const out = ctx.createGain();
    out.gain.value = 0;
    const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pn) {
      out.connect(pn);
      pn.connect(this._gameBus);
    } else out.connect(this._gameBus);
    const S = new Synth(ctx, out, t, this._cache);
    def.fn(S, { pitch: 1, r: Math.random });
    const L = { out, pn, S, timer: null };
    h._live = L;
    const tg = h._tg || this._loopTarget(h);
    out.gain.setValueAtTime(0, t);
    out.gain.setTargetAtTime(tg.g, t, def.fade / 3);
    if (pn) pn.pan.value = tg.pan;
    h._applied = { g: tg.g, pan: tg.pan };
    if (def.event) this._loopScheduleEvent(h, L);
  }

  _loopApply(h, tg) {
    const L = h._live;
    if (!L) return;
    const a = h._applied;
    if (a && Math.abs(a.g - tg.g) < 0.01 * Math.max(a.g, 0.05) && Math.abs(a.pan - tg.pan) < 0.02) return;
    const now = this._ctx.currentTime;
    L.out.gain.setTargetAtTime(tg.g, now, 0.08);
    if (L.pn) L.pn.pan.setTargetAtTime(tg.pan, now, 0.08);
    h._applied = { g: tg.g, pan: tg.pan };
  }

  _loopRelease(h, fade) {
    const L = h._live;
    if (!L) return;
    h._live = null;
    h._applied = null;
    clearTimeout(L.timer);
    const ctx = this._ctx;
    const now = ctx.currentTime;
    const f = Math.max(0.01, fade);
    try {
      L.out.gain.cancelScheduledValues(now);
      L.out.gain.setValueAtTime(L.out.gain.value, now);
      L.out.gain.linearRampToValueAtTime(0, now + f);
    } catch (e) {
      /* ignore */
    }
    L.S.stopAll(now + f + 0.02);
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      L.S._done = true;
      L.S.dispose();
      try {
        L.out.disconnect();
        if (L.pn) L.pn.disconnect();
      } catch (e) {
        /* ignore */
      }
    };
    L.S.onEnd(cleanup);
    setTimeout(cleanup, (f + 0.6) * 1000);
  }

  _loopScheduleEvent(h, L) {
    const def = h._def;
    const [a, b] = def.eventEvery;
    L.timer = setTimeout(() => {
      if (h._live !== L) return;
      try {
        if (this._ctx.state === 'running' && !this._paused) {
          const S = new Synth(this._ctx, L.out, this._ctx.currentTime + 0.02, this._cache);
          def.event(S);
          S.onEnd();
        }
      } catch (e) {
        warnOnce('loopEvent', e);
      }
      this._loopScheduleEvent(h, L);
    }, (a + Math.random() * (b - a)) * 1000);
  }

  // ------------------------------------------------------------------ pause

  setPaused(paused) {
    try {
      this._paused = !!paused;
      if (!this._ctx) return;
      const t = this._ctx.currentTime;
      this._gameBus.gain.cancelScheduledValues(t);
      this._gameBus.gain.setTargetAtTime(this._paused ? 0 : 1, t, this._paused ? 0.06 : 0.12);
    } catch (e) {
      warnOnce('pause', e);
    }
  }

  /** Debug/telemetry snapshot. */
  get stats() {
    let live = 0;
    const byName = {};
    for (const v of this._voices) {
      if (v.dying) continue;
      live++;
      byName[v.name] = (byName[v.name] || 0) + 1;
    }
    let loopsLive = 0;
    for (const h of this._loops) if (h._live) loopsLive++;
    return {
      ready: this.ready,
      baked: this._baked.size,
      voices: live,
      voicesTotal: this._voices.length,
      peakVoices: this._peakVoices,
      dropped: this._dropped,
      byName,
      loops: this._loops.size,
      loopsLive,
      musicNotes: this.music && this.music._activeNotes ? this.music._activeNotes : 0,
    };
  }
}

export { MusicSystem, Announcer, SFX_NAMES, LOOP_NAMES };
export default AudioSystem;
