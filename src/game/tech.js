// Lantern Corps research: six one-off, per-operation purchases from the TECH tab.
// `minOp` is the first operation (1-based campaign index) where the project is on offer;
// from Operation 4 onward all six are available.

export const TECH = [
  { key: 'plating', name: 'Porcelain Glaze', cost: 800, minOp: 1, icon: 'shield', desc: 'A harder glaze on every Lantern hull: +30% armour for every structure, including ones already standing.' },
  { key: 'optics', name: 'Ground Lenses', cost: 1200, minOp: 1, icon: 'eye', desc: 'Finer-ground lenses: +10% range for every tower.' },
  { key: 'widefield', name: 'Wide Fields', cost: 900, minOp: 2, icon: 'bolt', desc: 'Every Reactor and Relay field reaches 15% further.' },
  { key: 'loaders', name: 'Fast Capacitors', cost: 1500, minOp: 2, icon: 'ammo', desc: 'Every tower fires 15% faster.' },
  { key: 'munitions', name: 'Hot Lumen', cost: 1400, minOp: 3, icon: 'burst', desc: 'Every tower deals 20% more damage.' },
  { key: 'engineers', name: 'Field Engineers', cost: 1200, minOp: 3, icon: 'wrench', desc: 'Selling refunds 85% instead of 60%, repairs cost 40% less, and damaged structures slowly repair themselves.' },
];

/** First operation where towers can take the Mk IV Overdrive upgrade after specialising. */
export const OVERDRIVE_OP = 5;
export const OVERDRIVE = { dmg: 1.3, rof: 1.15, range: 1.1, costMul: 0.7 };

export class TechState {
  constructor(game) {
    this.game = game;
    this.owned = new Set(game.def.rules?.startTech || []);
  }
  has(key) {
    return this.owned.has(key);
  }
  /** Research projects offered in this operation. */
  get available() {
    const n = this.game.def.n || 1;
    return TECH.filter((t) => t.minOp <= n);
  }
  buy(key) {
    const g = this.game, t = TECH.find((x) => x.key === key);
    if (!t || this.owned.has(key) || g.phase !== 'battle') return false;
    if (g.credits < t.cost) {
      g.say('insufficient');
      g.audio.play('ui_error');
      return false;
    }
    g.spend(t.cost);
    this.owned.add(key);
    if (key === 'plating') for (const b of g.buildings) b.refreshMaxHp();
    if (key === 'widefield' && g.grid) g.grid.dirty = true;
    g.audio.play('ui_upgrade_choice', { volume: 0.8 });
    g.say('upgrade');
    g.notify(`Research complete: ${t.name}.`, 'good');
    g.emit('tech', key);
    return true;
  }
}
