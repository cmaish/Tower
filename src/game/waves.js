// Deterministic wave composition. Each wave = list of spawn groups.
import { RNG } from '../core/util.js';
import { ENEMIES, UNLOCK } from './defs.js';

const SPACING = { conscript: 0.55, rocketeer: 0.7, buggy: 0.9, apc: 1.6, skimmer: 1.1, tank: 1.8, phantom: 1.6, strider: 2.0, juggernaut: 3.2, hornet: 0.6, gunship: 1.6, mender: 2.4, aegis: 2.6, mortar: 2.6, behemoth: 0 };

export function waveBudget(w) {
  return 8 + 3.2 * w + 0.8 * Math.pow(w, 1.85);
}
export function hpScale(w) {
  return 1 + 0.032 * (w - 1) + 0.0011 * (w - 1) * (w - 1);
}

export function generateWaves(def, nRoutes) {
  const total = def.waves;
  const rng = new RNG(def.seed * 7 + 3);
  const waves = [];
  for (let w = 1; w <= total; w++) {
    const final = w === total;
    let budget = waveBudget(w) * (final ? 1.5 : 1) * (nRoutes >= 3 ? 0.78 : 1);
    const unlocked = Object.keys(UNLOCK).filter((t) => UNLOCK[t] <= w && t !== 'behemoth');
    const fresh = Object.keys(UNLOCK).filter((t) => UNLOCK[t] === w && t !== 'behemoth');
    const groups = [];
    const tags = [];
    const add = (type, count, route, delay = 0) => {
      if (count <= 0) return;
      groups.push({ type, count, route: route % nRoutes, delay, spacing: SPACING[type] });
    };
    // Boss waves
    const bossWave = (w % 10 === 0 && w >= 20) || (final && w >= 20);
    if (bossWave) {
      add('behemoth', 1, rng.int(0, nRoutes - 1), 6);
      budget -= ENEMIES.behemoth.threat * 0.6;
      tags.push('boss');
    }
    let theme = 'mixed';
    if (w > 3 && w % 5 === 0) theme = 'armor';
    else if (w >= 7 && w % 7 === 0) theme = 'air';
    else if (w >= 3 && w % 6 === 3) theme = 'rush';
    if (fresh.length) theme = 'fresh';
    let pool;
    if (theme === 'armor') pool = unlocked.filter((t) => ENEMIES[t].armor === 'heavy' || t === 'apc');
    else if (theme === 'air') pool = unlocked.filter((t) => ENEMIES[t].air || t === 'buggy' || t === 'conscript');
    else if (theme === 'rush') pool = unlocked.filter((t) => ['buggy', 'skimmer', 'hornet', 'conscript'].includes(t));
    else pool = unlocked.slice();
    if (!pool.length) pool = unlocked.slice();
    if (theme === 'air') tags.push('air');
    // choose 1–4 types for this wave
    const nTypes = Math.min(pool.length, w < 3 ? 1 : rng.int(2, Math.min(4, 2 + Math.floor(w / 8))));
    const chosen = new Set(fresh.filter((t) => pool.includes(t)));
    let guard = 0;
    while (chosen.size < nTypes && guard++ < 40) {
      // weight newer unlocks a bit higher
      const t = pool[Math.floor(Math.pow(rng.next(), 0.7) * pool.length)];
      chosen.add(t);
    }
    // non-air waves: keep at most ~35% budget in air
    const list = [...chosen];
    const weights = list.map((t) => (fresh.includes(t) ? 1.4 : 1) * (ENEMIES[t].air && theme !== 'air' ? 0.5 : 1));
    const wsum = weights.reduce((a, b) => a + b, 0);
    let routeCursor = rng.int(0, nRoutes - 1);
    let delay = 0;
    list.forEach((t, k) => {
      const share = (budget * weights[k]) / wsum;
      let count = Math.max(1, Math.round(share / ENEMIES[t].threat));
      if (t === 'juggernaut') count = Math.min(count, 2 + Math.floor(w / 8));
      if (t === 'hornet') count = Math.min(count, 4 + Math.floor(w / 2));
      if (t === 'mender' || t === 'aegis' || t === 'mortar') count = Math.min(count, 1 + Math.floor(w / 9));
      if (t === 'gunship') count = Math.min(count, 2 + Math.floor(w / 4));
      if (ENEMIES[t].infantry) count = Math.min(count, 40);
      // split large groups across routes
      const splits = nRoutes > 1 && count >= 6 ? Math.min(nRoutes, rng.int(1, 2)) : 1;
      for (let s = 0; s < splits; s++) {
        const c = Math.round(count / splits);
        add(t, c, routeCursor++, delay + s * 0.5);
      }
      delay += Math.min(8, count * SPACING[t] * 0.45) + rng.float(1, 3);
    });
    if (list.some((t) => ENEMIES[t].cloak)) tags.push('stealth');
    if (list.some((t) => ENEMIES[t].air)) tags.push('air');
    waves.push({ n: w, groups, tags: [...new Set(tags)], final, theme });
  }
  return waves;
}

/** Summarise a wave for UI preview. */
export function summarize(wave) {
  const m = new Map();
  for (const g of wave.groups) m.set(g.type, (m.get(g.type) || 0) + g.count);
  return [...m.entries()].map(([type, count]) => ({ type, count }));
}
