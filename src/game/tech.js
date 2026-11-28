// Command research: one-off, per-operation purchases from the TECH tab.
// `minOp` is the first operation (1-based campaign index) where the project is on offer,
// so later operations bring more options.

export const TECH = [
  { key: 'plating', name: 'Composite Plating', cost: 800, minOp: 1, icon: 'shield', desc: 'Every structure gains +30% armour, including ones already deployed.' },
  { key: 'salvage', name: 'Salvage Crews', cost: 600, minOp: 1, icon: 'sell', desc: 'Selling refunds 85% instead of 60%, and repairs cost 40% less.' },
  { key: 'optics', name: 'Targeting Optics', cost: 1200, minOp: 2, icon: 'eye', desc: '+10% range for every tower.' },
  { key: 'refining', name: 'Viridium Refining', cost: 1000, minOp: 2, icon: 'crystal', needs: 'income', desc: 'Income buildings (Extractors, Tidal Generators) produce 40% more.' },
  { key: 'loaders', name: 'Rapid Loaders', cost: 1500, minOp: 3, icon: 'ammo', desc: 'Every tower fires 15% faster.' },
  { key: 'reactors', name: 'Fusion Reactors', cost: 700, minOp: 3, icon: 'bolt', needs: 'power', desc: 'Power buildings produce 35% more power.' },
  { key: 'crews', name: 'Veteran Crews', cost: 1400, minOp: 4, icon: 'chevron', desc: 'Towers deployed from now on start at Veteran rank.' },
  { key: 'penetrators', name: 'Tungsten Penetrators', cost: 1300, minOp: 5, icon: 'dart', desc: '+25% damage against heavy armour.' },
  { key: 'shielding', name: 'EMP Hardening', cost: 900, minOp: 5, icon: 'wave', desc: 'Jammers slow your towers half as much, and EMP shockwaves knock them out for half as long.' },
  { key: 'logistics', name: 'Logistics Network', cost: 1200, minOp: 5, icon: 'plane', desc: 'Support powers recharge 30% faster.' },
  { key: 'fuzes', name: 'Proximity Fuzes', cost: 1100, minOp: 6, icon: 'burst', desc: '+30% damage against aircraft.' },
  { key: 'nanites', name: 'Nanite Repair', cost: 1800, minOp: 7, icon: 'wrench', desc: 'Every structure repairs itself at 1% of its armour per second.' },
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
  /** Research projects offered in this operation (locked buildings remove the ones that need them). */
  get available() {
    const g = this.game, n = g.def.n || 1;
    return TECH.filter((t) => t.minOp <= n && !(t.needs && !g.hasRole(t.needs)));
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
