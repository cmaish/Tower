// Announcer for Iron Perimeter: original lines spoken with the browser's
// speech synthesizer, framed by synthesized radio chirps on the voice bus.

const LINES = {
  welcome: 'Perimeter Command online. Welcome back, Commander.',
  welcome_commodore: 'Perimeter Command online. Welcome back, Commodore.',
  wave_incoming: 'Hostile forces approaching.',
  deploying: 'Deploying structure.',
  complete: 'Structure online.',
  insufficient: 'Insufficient credits.',
  low_power: 'Warning. Power levels critical.',
  power_restored: 'Power grid stable.',
  cant_build: 'Cannot deploy at that location.',
  upgrade: 'Upgrade installed.',
  sold: 'Structure decommissioned.',
  lost: 'We have lost a structure.',
  under_attack: 'Alert. The perimeter has been breached.',
  air_incoming: 'Enemy aircraft inbound.',
  stealth: 'Cloaked signatures detected.',
  boss: 'Warning. Heavy assault unit approaching.',
  orbital_ready: 'Orbital strike standing by.',
  airstrike_ready: 'Air support available.',
  select_target: 'Select target.',
  storm: 'Warning. Electrical storm approaching.',
  storm_over: 'Storm front has passed.',
  victory: 'Sector secured. Well done, Commander.',
  victory_commodore: 'Sector secured. Well done, Commodore.',
  defeat: 'The perimeter has fallen.',
  promoted: 'Defense promoted.',
  repairing: 'Repairs under way.',
  wave_cleared: 'Wave neutralized.',
  final_wave: 'Final assault wave detected.',
  extractor: 'Extractor online. Viridium flowing.',
  tidal: 'Tidal generator online.',
  reinforcements: 'Armoured support deploying.',
  reinforce_ready: 'Reinforcements standing by.',
  shields: 'Enemy shield projectors detected.',
  artillery: 'Warning. Enemy artillery in range.',
  menders: 'Enemy repair units detected.',
  specialized: 'Specialisation complete.',
  boss_down: 'Heavy assault unit destroyed.',
};

const COOLDOWN = { insufficient: 2.5, cant_build: 2.5 };
const DEFAULT_COOLDOWN = 4;
// 3 = interrupts anything; 2 = important; 1 = routine.
const PRIORITY = {
  victory: 3, victory_commodore: 3, defeat: 3,
  under_attack: 2, boss: 2, final_wave: 2, lost: 2, low_power: 2,
  wave_incoming: 2, air_incoming: 2, stealth: 2, storm: 2, orbital_ready: 1.5, airstrike_ready: 1.5,
  artillery: 2, shields: 2, menders: 2, boss_down: 2,
  reinforcements: 1.5, reinforce_ready: 1.5,
};
const MAX_PENDING = 2;
const STALE_MS = 6000; // routine lines that waited this long are dropped

// Clear, neutral female English voices first (a crisp military-console AI);
// neural/"natural" voices where the platform has them, British before others.
const VOICE_PREFS = [
  'Microsoft Libby Online',
  'Microsoft Sonia Online',
  'Microsoft Maisie Online',
  'Microsoft Aria Online',
  'Microsoft Jenny Online',
  'Google UK English Female',
  'Microsoft Libby',
  'Microsoft Sonia',
  'Microsoft Hazel',
  'Microsoft Susan',
  'Serena',
  'Kate',
  'Stephanie',
  'Martha',
  'Samantha',
  'Microsoft Zira',
  'Karen',
  'Moira',
  'Tessa',
  'Fiona',
  'Victoria',
];
// Novelty / character voices that would break the console-AI feel.
const VOICE_AVOID = /whisper|bad news|good news|bells|bubbles|cellos|jester|organ|superstar|trinoids|zarvox|albert|bahh|boing|wobble|hysterical|grandma|grandpa|junior|ralph|fred|eddy|reed|rocko|sandy|shelley|flo\b/i;

const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

export const VOICE_KEYS = Object.keys(LINES);

export class Announcer {
  constructor(audioSystem = null) {
    this._audio = audioSystem;
    this._enabled = true;
    this._queue = [];
    this._current = null;
    this._last = new Map();
    this._voice = null;
    this._timers = new Set();
    this._primed = false;
    this.rate = 1.0;
    this.pitch = 0.9;
    let synth = null;
    try {
      synth = typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function'
        ? window.speechSynthesis
        : null;
    } catch (e) {
      synth = null;
    }
    this._synth = synth;
    if (synth) {
      try {
        this._pickVoice();
        if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', () => this._pickVoice());
        else synth.onvoiceschanged = () => this._pickVoice();
      } catch (e) {
        /* ignore */
      }
    }
  }

  /** Text for a key ('' if unknown). */
  text(key) {
    return LINES[key] || '';
  }

  /** All keys/lines (handy for subtitles/localization). */
  static get LINES() {
    return { ...LINES };
  }

  setEnabled(on) {
    this._enabled = !!on;
    if (!this._enabled) {
      this._queue.length = 0;
      this._cancelCurrent();
    }
  }

  get enabled() {
    return this._enabled;
  }

  get speaking() {
    return !!this._current;
  }

  /** Speak a line by key. Always returns its text (even if speech is off/unavailable). */
  say(key) {
    const text = this.text(key);
    try {
      if (!text) return text;
      if (!this._enabled || !this._synth) return text;
      if (this._audio && !this._audio.ready) return text;
      const now = nowMs();
      const cd = (COOLDOWN[key] ?? DEFAULT_COOLDOWN) * 1000;
      const last = this._last.get(key);
      if (last != null && now - last < cd) return text;
      if ((this._current && this._current.key === key) || this._queue.some((q) => q.key === key)) return text;
      this._last.set(key, now);
      const item = { key, text, pri: PRIORITY[key] || 1, time: now };

      if (item.pri >= 3) {
        // Victory/defeat: cut everything and speak now.
        this._queue.length = 0;
        this._cancelCurrent();
        this._queue.push(item);
        this._later(() => this._next(), 60);
        return text;
      }
      this._queue.push(item);
      while (this._queue.length > MAX_PENDING) {
        // Drop the lowest-priority (oldest first) pending line.
        let worst = 0;
        for (let i = 1; i < this._queue.length; i++) {
          if (this._queue[i].pri < this._queue[worst].pri) worst = i;
        }
        this._queue.splice(worst, 1);
      }
      if (!this._current) this._next();
    } catch (e) {
      try {
        console.warn('[voice] say failed', e);
      } catch (e2) {
        /* ignore */
      }
    }
    return text;
  }

  // ------------------------------------------------------------- internals

  /** Called from AudioSystem.unlock() inside a user gesture. */
  _prime() {
    if (this._primed || !this._synth) return;
    this._primed = true;
    try {
      this._pickVoice();
      // A silent utterance inside the gesture unlocks speech on strict browsers.
      const u = new window.SpeechSynthesisUtterance(' ');
      u.volume = 0;
      this._synth.speak(u);
    } catch (e) {
      /* ignore */
    }
  }

  _pickVoice() {
    const synth = this._synth;
    if (!synth) return;
    let voices = [];
    try {
      voices = synth.getVoices() || [];
    } catch (e) {
      voices = [];
    }
    if (!voices.length) return;
    const ok = voices.filter((x) => x && x.name && !VOICE_AVOID.test(x.name));
    const pool = ok.length ? ok : voices;
    let v = null;
    for (const name of VOICE_PREFS) {
      v = pool.find((x) => x.name.indexOf(name) >= 0 && /^en/i.test(x.lang || 'en'));
      if (v) break;
    }
    if (!v) v = pool.find((x) => /^en[-_]GB/i.test(x.lang) && /female|woman/i.test(x.name));
    if (!v) v = pool.find((x) => /^en/i.test(x.lang) && /female|woman|zira|aria|jenny|libby|sonia|hazel|susan/i.test(x.name));
    if (!v) v = pool.find((x) => /^en[-_]GB/i.test(x.lang));
    if (!v) v = pool.find((x) => /^en/i.test(x.lang));
    this._voice = v || pool[0] || null;
    // Neural voices sound natural at their default pitch; classic engines get
    // a slightly brisk, lowered delivery for the console-AI character.
    const neural = !!(v && /online|natural|neural/i.test(v.name));
    this.pitch = neural ? 0.95 : 0.9;
    this.rate = neural ? 1.04 : 1.02;
  }

  _later(fn, ms) {
    const id = setTimeout(() => {
      this._timers.delete(id);
      fn();
    }, ms);
    this._timers.add(id);
    return id;
  }

  _cancelCurrent() {
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();
    const cur = this._current;
    this._current = null;
    if (cur) cur.cancelled = true;
    try {
      if (this._synth && (this._synth.speaking || this._synth.pending)) this._synth.cancel();
    } catch (e) {
      /* ignore */
    }
  }

  _next() {
    if (this._current || !this._enabled) return;
    const now = nowMs();
    // Discard stale routine lines.
    this._queue = this._queue.filter((q) => q.pri >= 2 || now - q.time < STALE_MS);
    if (!this._queue.length) return;
    // Highest priority first, FIFO within a priority.
    let bi = 0;
    for (let i = 1; i < this._queue.length; i++) if (this._queue[i].pri > this._queue[bi].pri) bi = i;
    const item = this._queue.splice(bi, 1)[0];
    this._current = item;
    try {
      if (this._audio) this._audio.play('radio_in');
    } catch (e) {
      /* ignore */
    }
    this._later(() => this._speak(item), 120);
  }

  _speak(item) {
    if (this._current !== item || item.cancelled) return;
    const synth = this._synth;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (this._current !== item) return;
      this._current = null;
      try {
        if (this._audio && this._enabled) this._audio.play('radio_out');
      } catch (e) {
        /* ignore */
      }
      this._later(() => this._next(), 200);
    };
    try {
      if (!this._voice) this._pickVoice();
      const u = new window.SpeechSynthesisUtterance(item.text);
      u.lang = (this._voice && this._voice.lang) || 'en-GB';
      if (this._voice) {
        try {
          u.voice = this._voice;
        } catch (e) {
          /* keep default voice */
        }
      }
      u.rate = this.rate;
      u.pitch = this.pitch;
      u.volume = this._audio && this._audio._speechVolume ? this._audio._speechVolume() : 1;
      u.onend = finish;
      u.onerror = finish;
      synth.speak(u);
    } catch (e) {
      finish();
      return;
    }
    // Watchdog: some engines never fire onend (or have no voices at all).
    this._later(finish, 1800 + item.text.length * 90);
  }
}

export default Announcer;
