// Deterministic wave composition. Each wave = list of spawn groups.
import { RNG } from '../core/util.js';
import { ENEMIES, UNLOCK } from './defs.js';

const SPACING = {
  conscript: 0.55, rocketeer: 0.7, buggy: 0.9, apc: 1.6, skimmer: 1.1, tank: 1.8, phantom: 1.6, strider: 2.0, juggernaut: 3.2, hornet: 0.6, gunship: 1.6, mender: 2.4, aegis: 2.6, mortar: 2.6,
  sapper: 0.8, jammer: 2.8, burrower: 2.0, carrier: 3.2, brood: 1.0, broodling: 0.4,
  skiff: 0.9, gunboat: 1.9, hovercraft: 1.2, crab: 2.0, submarine: 2.4, barge: 2.6, frigate: 3.4,
  tidebreaker: 0, maelstrom: 0, leviathan: 0,
  behemoth: 0, colossus: 0, dreadnought: 0, matriarch: 0, herald: 0,
};

const spacingOf = (t) => ENEMIES[t].spacing ?? SPACING[t] ?? (ENEMIES[t].boss ? 0 : 1.5);

/** Boss for wave w: maps may schedule specific bosses; otherwise a Behemoth every 10th wave from 20 and on the final wave. */
function bossFor(def, w, total) {
  if (def.bosses) return def.bosses[w] || null;
  return (w % 10 === 0 && w >= 20) || (w === total && w >= 20) ? 'behemoth' : null;
}

export function waveBudget(w) {
  return 8 + 3.2 * w + 0.8 * Math.pow(w, 1.85);
}
export function hpScale(w) {
  return 1 + 0.032 * (w - 1) + 0.0011 * (w - 1) * (w - 1);
}

/** Route kinds a unit type can travel: ships need sea lanes, ground units roads, the rest either. */
export function routeOk(type, kind) {
  const d = ENEMIES[type];
  if (d.air || d.hover || d.wades) return true;
  return d.naval ? kind === 'sea' : kind !== 'sea';
}

export function generateWaves(def, kinds) {
  if (typeof kinds === 'number') kinds = new Array(kinds).fill('land');
  const nRoutes = kinds.length;
  // Landing craft (hovercraft, wading walkers) come ashore by road when the map has one; otherwise they keep to the lanes.
  const hasLand = kinds.some((k) => k !== 'sea');
  const routesFor = (t) => {
    const d = ENEMIES[t];
    const lander = (d.hover || d.wades) && !d.air && !d.boss && hasLand;
    return kinds.map((k, i) => (routeOk(t, k) && !(lander && k === 'sea') ? i : -1)).filter((i) => i >= 0);
  };
  const total = def.waves;
  const rng = new RNG(def.seed * 7 + 3);
  const waves = [];
  for (let w = 1; w <= total; w++) {
    const final = w === total;
    let budget = waveBudget(w) * (final ? 1.5 : 1) * (nRoutes >= 3 ? 0.78 : 1) * (def.budgetMul || 1);
    // per-map roster: Act II maps add new units, unlockMul brings everything in sooner
    const table = def.rosterOnly ? { ...def.roster } : { ...UNLOCK, ...(def.roster || {}) };
    for (const t of def.exclude || []) delete table[t];
    for (const t of Object.keys(table)) if (!routesFor(t).length) delete table[t]; // nowhere to travel on this map
    const at = (t) => Math.max(1, Math.round(table[t] * (def.unlockMul || 1)));
    const regular = Object.keys(table).filter((t) => !ENEMIES[t].boss);
    const unlocked = regular.filter((t) => at(t) <= w);
    const fresh = regular.filter((t) => at(t) === w);
    const groups = [];
    const tags = [];
    const add = (type, count, route, delay = 0) => {
      if (count <= 0) return;
      const ok = routesFor(type);
      groups.push({ type, count, route: ok[route % ok.length], delay, spacing: spacingOf(type) });
    };
    // Boss waves (a map may schedule several bosses together on different routes)
    const boss = bossFor(def, w, total);
    if (boss) {
      const list = Array.isArray(boss) ? boss : [boss];
      let r0 = rng.int(0, nRoutes - 1);
      list.forEach((b, k) => {
        add(b, 1, r0++, 6 + k * 9);
        budget -= ENEMIES[b].threat * 0.6;
      });
      tags.push('boss');
    }
    let theme = 'mixed';
    if (w > 3 && w % 5 === 0) theme = 'armor';
    else if (w >= 7 && w % 7 === 0) theme = 'air';
    else if (w >= 3 && w % 6 === 3) theme = 'rush';
    if (fresh.length) theme = 'fresh';
    let pool;
    if (theme === 'armor') pool = unlocked.filter((t) => ENEMIES[t].armor === 'heavy' || t === 'apc' || t === 'barge');
    else if (theme === 'air') pool = unlocked.filter((t) => ENEMIES[t].air || t === 'buggy' || t === 'conscript');
    else if (theme === 'rush') pool = unlocked.filter((t) => ENEMIES[t].rush || ['buggy', 'skimmer', 'hornet', 'conscript', 'sapper', 'brood', 'skiff', 'hovercraft'].includes(t));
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
      if (t === 'jammer') count = Math.min(count, 1 + Math.floor(w / 10));
      if (t === 'carrier') count = Math.min(count, 1 + Math.floor(w / 12));
      if (t === 'sapper') count = Math.min(count, 3 + Math.floor(w / 3));
      if (t === 'burrower') count = Math.min(count, 2 + Math.floor(w / 6));
      if (t === 'frigate') count = Math.min(count, 1 + Math.floor(w / 9));
      if (t === 'submarine') count = Math.min(count, 2 + Math.floor(w / 6));
      if (t === 'barge') count = Math.min(count, 2 + Math.floor(w / 7));
      if (ENEMIES[t].cap) count = Math.min(count, Math.floor(ENEMIES[t].cap[0] + w * ENEMIES[t].cap[1]));
      if (ENEMIES[t].infantry || t === 'mote') count = Math.min(count, 40);
      // split large groups across routes
      const splits = nRoutes > 1 && count >= 6 ? Math.min(nRoutes, rng.int(1, 2)) : 1;
      for (let s = 0; s < splits; s++) {
        const c = Math.round(count / splits);
        add(t, c, routeCursor++, delay + s * 0.5);
      }
      delay += Math.min(8, count * spacingOf(t) * 0.45) + rng.float(1, 3);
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
