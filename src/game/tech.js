// Command research: six one-off, per-operation purchases from the TECH tab.
// `minOp` is the first operation (1-based campaign index) where the project is on offer;
// from Operation 4 onward all six are available.

export const TECH = [
  { key: 'plating', name: 'Armour Plating', cost: 800, minOp: 1, icon: 'shield', desc: 'Every structure gains +30% armour, including ones already deployed.' },
  { key: 'optics', name: 'Targeting Optics', cost: 1200, minOp: 1, icon: 'eye', desc: '+10% range for every tower.' },
  { key: 'loaders', name: 'Rapid Loaders', cost: 1500, minOp: 2, icon: 'ammo', desc: 'Every tower fires 15% faster.' },
  { key: 'munitions', name: 'Improved Munitions', cost: 1400, minOp: 3, icon: 'burst', desc: 'Every tower deals 20% more damage.' },
  { key: 'engineers', name: 'Field Engineers', cost: 1200, minOp: 3, icon: 'wrench', desc: 'Selling refunds 85% instead of 60%, repairs cost 40% less, and damaged structures slowly repair themselves.' },
  { key: 'crews', name: 'Veteran Crews', cost: 1400, minOp: 4, icon: 'chevron', desc: 'Towers deployed from now on start at Veteran rank.' },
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
    g.audio.play('ui_upgrade_choice', { volume: 0.8 });
    g.say('upgrade');
    g.notify(`Research complete: ${t.name}.`, 'good');
    g.emit('tech', key);
    return true;
  }
}
