// Game data: buildings, enemies, damage tables.

// Warhead effectiveness vs armour class
export const WARHEADS = {
  bullet: { inf: 1.0, light: 0.75, heavy: 0.28, air: 0.85 },
  ap: { inf: 0.35, light: 1.0, heavy: 1.25, air: 0 },
  missile: { inf: 0.45, light: 0.85, heavy: 1.0, air: 1.6 },
  electric: { inf: 1.3, light: 1.05, heavy: 0.85, air: 0 },
  laser: { inf: 1.0, light: 1.0, heavy: 1.2, air: 0.5 },
  he: { inf: 1.1, light: 0.85, heavy: 0.65, air: 0 },
  fire: { inf: 1.6, light: 0.75, heavy: 0.35, air: 0 },
  orbital: { inf: 1, light: 1, heavy: 1, air: 0.6 },
  bomb: { inf: 1.2, light: 1, heavy: 0.9, air: 0 },
  flak: { inf: 0.5, light: 0.45, heavy: 0.15, air: 1.5 },
  rail: { inf: 0.6, light: 1.1, heavy: 1.35, air: 0 },
  emp: { inf: 1.1, light: 1.0, heavy: 0.9, air: 0 },
};

export const ARMOR_LABEL = { inf: 'Infantry', light: 'Light vehicle', heavy: 'Heavy armour', air: 'Aircraft' };

// Rank thresholds (kills) and bonuses
export const RANKS = [
  { kills: 0, dmg: 1, rof: 1, heal: 0, name: 'Rookie' },
  { kills: 10, dmg: 1.15, rof: 1.1, heal: 0, name: 'Veteran' },
  { kills: 30, dmg: 1.3, rof: 1.2, heal: 0.012, name: 'Elite' },
];

/**
 * Buildings. `tiers` are cumulative upgrade levels (index 0 = base).
 * Weapon stats per tier: dmg, rof (shots/sec), range.
 */
export const BUILDINGS = {
  vulcan: {
    name: 'Vulcan Nest',
    short: 'VULCAN',
    cat: 'defense',
    hotkey: '1',
    size: 1,
    power: 5,
    hp: 420,
    warhead: 'bullet',
    air: true,
    ground: true,
    turn: 7,
    desc: 'Twin rotary cannons shred infantry and light vehicles. Can engage aircraft.',
    strong: 'Infantry, light vehicles, aircraft',
    weak: 'Heavy armour',
    tiers: [
      { cost: 300, dmg: 7, rof: 10, range: 8.0 },
      { cost: 325, dmg: 10, rof: 11, range: 8.5, label: 'Depleted rounds' },
      { cost: 650, dmg: 12, rof: 16, range: 9.0, label: 'Quad mount' },
    ],
  },
  cannon: {
    name: 'Bulwark Cannon',
    short: 'BULWARK',
    cat: 'defense',
    hotkey: '2',
    size: 1,
    power: 12,
    hp: 700,
    warhead: 'ap',
    air: false,
    ground: true,
    turn: 2.6,
    splash: 0.9,
    desc: 'Heavy armour-piercing turret. The backbone of any perimeter against tanks.',
    strong: 'Tanks, walkers, light vehicles',
    weak: 'Infantry, cannot hit aircraft',
    tiers: [
      { cost: 550, dmg: 70, rof: 0.8, range: 10 },
      { cost: 450, dmg: 70, rof: 1.25, range: 10.5, label: 'Twin barrels' },
      { cost: 900, dmg: 130, rof: 1.3, range: 11.5, label: 'Rail-assisted shells' },
    ],
  },
  sam: {
    name: 'Hydra SAM Site',
    short: 'HYDRA',
    cat: 'defense',
    hotkey: '3',
    size: 1,
    power: 15,
    hp: 480,
    warhead: 'missile',
    air: true,
    ground: true,
    groundMul: 0.55,
    turn: 4.5,
    salvo: 2,
    desc: 'Homing missile battery. Devastating against aircraft, adequate against ground armour.',
    strong: 'Aircraft, heavy armour',
    weak: 'Infantry swarms',
    tiers: [
      { cost: 650, dmg: 42, rof: 0.75, range: 13, salvo: 2 },
      { cost: 500, dmg: 46, rof: 0.85, range: 14, salvo: 3, label: 'Extended pod' },
      { cost: 950, dmg: 58, rof: 0.9, range: 15, salvo: 4, label: 'Twin pods' },
    ],
  },
  flame: {
    name: 'Inferno Projector',
    short: 'INFERNO',
    cat: 'defense',
    hotkey: '4',
    size: 1,
    power: 10,
    hp: 650,
    warhead: 'fire',
    air: false,
    ground: true,
    turn: 4,
    desc: 'Short-range napalm projector. Sweeps a cone of fire that burns everything it touches.',
    strong: 'Infantry, groups',
    weak: 'Short range, heavy armour',
    tiers: [
      { cost: 600, dmg: 40, rof: 1, range: 5.5, burn: 12 },
      { cost: 450, dmg: 60, rof: 1, range: 6.2, burn: 18, label: 'Pressurised tanks' },
      { cost: 850, dmg: 95, rof: 1, range: 7, burn: 28, label: 'Twin nozzles' },
    ],
  },
  howitzer: {
    name: 'Thumper Howitzer',
    short: 'THUMPER',
    cat: 'defense',
    hotkey: '5',
    size: 1,
    power: 20,
    hp: 550,
    warhead: 'he',
    air: false,
    ground: true,
    turn: 1.8,
    splash: 2.6,
    minRange: 5,
    desc: 'Long-range artillery. Lobbed high-explosive shells devastate clustered columns.',
    strong: 'Groups, infantry, everything at long range',
    weak: 'Close range, slow, cannot hit aircraft',
    tiers: [
      { cost: 950, dmg: 110, rof: 0.33, range: 20 },
      { cost: 700, dmg: 150, rof: 0.4, range: 22, label: 'Autoloader' },
      { cost: 1300, dmg: 170, rof: 0.6, range: 24, label: 'Twin battery' },
    ],
  },
  arc: {
    name: 'Arc Coil',
    short: 'ARC COIL',
    cat: 'defense',
    hotkey: '6',
    size: 1,
    power: 40,
    hp: 520,
    warhead: 'electric',
    air: false,
    ground: true,
    needsPower: true,
    desc: 'Discharges a lightning arc that chains between targets. Requires full power.',
    strong: 'Groups, infantry, vehicles',
    weak: 'Aircraft, power hungry',
    tiers: [
      { cost: 1100, dmg: 120, rof: 0.7, range: 7.5, chain: 3 },
      { cost: 700, dmg: 160, rof: 0.75, range: 8, chain: 4, label: 'Capacitor bank' },
      { cost: 1300, dmg: 230, rof: 0.85, range: 9, chain: 6, label: 'Storm emitter' },
    ],
  },
  lance: {
    name: 'Lance Spire',
    short: 'LANCE',
    cat: 'defense',
    hotkey: '7',
    size: 1,
    power: 60,
    hp: 800,
    warhead: 'laser',
    air: false,
    ground: true,
    needsPower: true,
    desc: 'Focuses a charged energy lance that pierces through every unit in its path. Requires full power.',
    strong: 'Heavy armour, lines of units',
    weak: 'Slow charge, power hungry',
    tiers: [
      { cost: 1600, dmg: 360, rof: 0.33, range: 14 },
      { cost: 1100, dmg: 520, rof: 0.36, range: 15, label: 'Focusing array' },
      { cost: 1900, dmg: 800, rof: 0.4, range: 16.5, label: 'Twin lens' },
    ],
  },
  power: {
    name: 'Power Plant',
    short: 'POWER',
    cat: 'support',
    hotkey: '8',
    size: 2,
    power: -100,
    hp: 900,
    desc: 'Generates power for your defences. Arc Coils and Lance Spires shut down without it.',
    tiers: [
      { cost: 400, output: 100 },
      { cost: 350, output: 170, label: 'Turbine hall' },
      { cost: 600, output: 260, label: 'Fusion core' },
    ],
  },
  extractor: {
    name: 'Viridium Extractor',
    short: 'EXTRACTOR',
    cat: 'support',
    hotkey: '9',
    size: 1,
    power: 15,
    hp: 450,
    nearCrystal: true,
    desc: 'Drills Viridium from an adjacent crystal field, generating a steady credit income.',
    tiers: [
      { cost: 750, income: 28, interval: 5 },
      { cost: 600, income: 46, interval: 5, label: 'Deep drill' },
      { cost: 900, income: 70, interval: 5, label: 'Refinery stack' },
    ],
  },
  uplink: {
    name: 'Orbital Uplink',
    short: 'UPLINK',
    cat: 'support',
    hotkey: '0',
    size: 2,
    power: 80,
    hp: 1200,
    unique: true,
    desc: 'Links to the orbital strike platform. Unlocks the Orbital Strike support power.',
    tiers: [
      { cost: 2500, charge: 150 },
      { cost: 1500, charge: 110, label: 'Priority channel' },
    ],
  },
};

export const DEFENSES = ['vulcan', 'cannon', 'sam', 'flame', 'howitzer', 'arc', 'lance'];

/**
 * Max-level specialisations. Branch A is the classic upgrade path, branch B
 * changes how the tower fights. `mode` selects a weapon behaviour.
 */
export const SPECS = {
  vulcan: [
    { key: 'a', label: 'Quad Mount', cost: 650, dmg: 12, rof: 16, range: 9.0, blurb: 'Four rotary cannons. Maximum fire rate against everything.' },
    { key: 'b', label: 'Flak Battery', mode: 'flak', cost: 700, dmg: 34, rof: 3.2, range: 12.5, splash: 2.4, preferAir: true, warhead: 'flak', blurb: 'Long-range airburst flak. Shreds aircraft formations; weak against ground.' },
  ],
  cannon: [
    { key: 'a', label: 'Twin Heavy', cost: 900, dmg: 130, rof: 1.3, range: 11.5, blurb: 'Heavier twin barrels. Reliable armour killer.' },
    { key: 'b', label: 'Railgun', mode: 'rail', cost: 1250, dmg: 215, rof: 0.38, range: 14, warhead: 'rail', blurb: 'Hypersonic slug pierces every ground unit in a line.' },
  ],
  sam: [
    { key: 'a', label: 'Twin Pods', cost: 950, dmg: 58, rof: 0.9, range: 15, salvo: 4, blurb: 'Heavy four-missile salvos.' },
    { key: 'b', label: 'Swarm Battery', mode: 'swarm', cost: 1050, dmg: 24, rof: 0.75, range: 15, salvo: 8, blurb: 'Eight micro-missiles per salvo, each hunting a different target.' },
  ],
  flame: [
    { key: 'a', label: 'Twin Nozzles', cost: 850, dmg: 95, rof: 1, range: 7, burn: 28, blurb: 'Two flame jets. Unmatched close-range damage.' },
    { key: 'b', label: 'Napalm Mortar', mode: 'napalm', cost: 900, dmg: 30, rof: 0.45, range: 10.5, minRange: 2, burn: 22, poolDps: 55, poolTime: 5, poolR: 2.2, blurb: 'Lobs napalm canisters that leave burning ground on the road.' },
  ],
  howitzer: [
    { key: 'a', label: 'Twin Battery', cost: 1300, dmg: 170, rof: 0.6, range: 24, blurb: 'Two barrels, double the bombardment.' },
    { key: 'b', label: 'Cluster Shells', mode: 'cluster', cost: 1250, dmg: 75, rof: 0.45, range: 23, bomblets: 7, spread: 3.4, blurb: 'Shells burst overhead and blanket a wide area with bomblets.' },
  ],
  arc: [
    { key: 'a', label: 'Storm Emitter', cost: 1300, dmg: 230, rof: 0.85, range: 9, chain: 6, blurb: 'Chains through six targets.' },
    { key: 'b', label: 'EMP Coil', mode: 'emp', cost: 1200, dmg: 95, rof: 0.5, range: 8.5, stun: 1.8, warhead: 'emp', blurb: 'Pulses an electromagnetic wave that stuns every vehicle in range.' },
  ],
  lance: [
    { key: 'a', label: 'Twin Lens', cost: 1900, dmg: 800, rof: 0.4, range: 16.5, blurb: 'Overcharged lance. Pierces entire columns.' },
    { key: 'b', label: 'Prism Splitter', mode: 'prism', cost: 1700, dmg: 560, rof: 0.42, range: 15.5, split: 3, splitMul: 0.65, blurb: 'Beam refracts through the target into three secondary beams.' },
  ],
};
for (const t of DEFENSES) {
  BUILDINGS[t].specs = SPECS[t];
  BUILDINGS[t].tiers = BUILDINGS[t].tiers.slice(0, 2);
}
export const SUPPORT = ['power', 'extractor', 'uplink'];

// Enemy roster. speed in world units/sec. weapon targets player structures.
export const ENEMIES = {
  conscript: { name: 'Legion Conscript', armor: 'inf', hp: 60, speed: 1.75, bounty: 14, leak: 1, infantry: true, weapon: { kind: 'rifle', range: 4.5, dmg: 1.5, rof: 0.8 }, threat: 1 },
  rocketeer: { name: 'Rocket Trooper', armor: 'inf', hp: 75, speed: 1.6, bounty: 22, leak: 1, infantry: true, weapon: { kind: 'rocket', range: 6, dmg: 12, rof: 0.3 }, threat: 1.6 },
  buggy: { name: 'Raider Buggy', armor: 'light', hp: 170, speed: 4.3, bounty: 30, leak: 2, weapon: { kind: 'mg', range: 5, dmg: 1.5, rof: 3 }, threat: 2.2 },
  apc: { name: 'Hauler APC', armor: 'light', hp: 420, speed: 2.7, bounty: 45, leak: 3, carries: 4, weapon: { kind: 'mg', range: 5, dmg: 1.5, rof: 2.5 }, threat: 4.5 },
  skimmer: { name: 'Skimmer Hovertank', armor: 'light', hp: 340, speed: 3.7, bounty: 50, leak: 2, hover: true, weapon: { kind: 'cannon', range: 5.5, dmg: 8, rof: 0.7 }, threat: 4 },
  tank: { name: 'Reaper Battle Tank', armor: 'heavy', hp: 700, speed: 2.1, bounty: 75, leak: 3, weapon: { kind: 'cannon', range: 6.5, dmg: 24, rof: 0.45 }, threat: 7 },
  phantom: { name: 'Phantom Stealth Tank', armor: 'heavy', hp: 500, speed: 2.7, bounty: 90, leak: 3, cloak: true, weapon: { kind: 'rocket', range: 6, dmg: 18, rof: 0.5 }, threat: 8 },
  strider: { name: 'Strider Assault Walker', armor: 'heavy', hp: 1000, speed: 1.9, bounty: 105, leak: 4, weapon: { kind: 'mg', range: 6, dmg: 5, rof: 2.5 }, threat: 10 },
  juggernaut: { name: 'Juggernaut Siege Tank', armor: 'heavy', hp: 2300, speed: 1.35, bounty: 190, leak: 6, weapon: { kind: 'cannon', range: 7.5, dmg: 45, rof: 0.4 }, threat: 22 },
  hornet: { name: 'Hornet Drone', armor: 'air', hp: 140, speed: 4.6, bounty: 40, leak: 1, air: true, threat: 3.6 },
  gunship: { name: 'Banshee Gunship', armor: 'air', hp: 480, speed: 2.9, bounty: 80, leak: 3, air: true, weapon: { kind: 'rocket', range: 6, dmg: 12, rof: 0.6 }, threat: 8 },
  mender: { name: 'Mender Repair Crawler', armor: 'light', hp: 420, speed: 2.2, bounty: 70, leak: 2, heal: { radius: 3.8, rate: 0.045 }, threat: 6 },
  aegis: { name: 'Aegis Shield Projector', armor: 'heavy', hp: 650, speed: 2.0, bounty: 95, leak: 3, shield: { radius: 3.4, hp: 1.6, regen: 7 }, threat: 9 },
  mortar: { name: 'Hammer Mortar Crawler', armor: 'heavy', hp: 900, speed: 1.7, bounty: 95, leak: 3, siege: true, weapon: { kind: 'mortar', range: 12.5, dmg: 34, rof: 0.32 }, threat: 9 },
  behemoth: { name: 'Behemoth Crawler', armor: 'heavy', hp: 16000, speed: 0.9, bounty: 1500, leak: 20, boss: true, weapon: { kind: 'cannon', range: 8.5, dmg: 70, rof: 0.5 }, threat: 120 },
  // --- Act II roster (only appears on maps that list it in `roster`)
  sapper: { name: 'Viper Sapper', armor: 'light', hp: 200, speed: 4.6, bounty: 35, leak: 2, sapper: { trigger: 2.5, radius: 2.8, dmg: 240 }, threat: 3.2 },
  jammer: { name: 'Choir Jammer', armor: 'heavy', hp: 620, speed: 2.0, bounty: 90, leak: 2, jam: { radius: 6.5, rof: 0.45 }, threat: 8 },
  burrower: { name: 'Mole Borer', armor: 'heavy', hp: 880, speed: 1.9, bounty: 85, leak: 3, burrow: { up: 4.5, down: 3.5, speedMul: 1.5 }, threat: 9 },
  carrier: { name: 'Locust Carrier', armor: 'air', hp: 1100, speed: 1.45, bounty: 160, leak: 4, air: true, altitude: 7.4, spawns: { type: 'hornet', every: 11, n: 2 }, threat: 16 },
  brood: { name: 'Brood Crawler', armor: 'light', hp: 360, speed: 2.5, bounty: 30, leak: 2, splits: { type: 'broodling', n: 3 }, threat: 3.8 },
  broodling: { name: 'Broodling', armor: 'light', hp: 85, speed: 3.6, bounty: 6, leak: 1, threat: 0.8 },
  // --- Act II bosses
  colossus: { name: 'Colossus Siege Walker', armor: 'heavy', hp: 18000, speed: 0.8, bounty: 1800, leak: 15, boss: true, weapon: { kind: 'mortar', range: 13, dmg: 55, rof: 0.45 }, threat: 140 },
  dreadnought: { name: 'Dreadnought Airship', armor: 'air', hp: 11000, speed: 0.85, bounty: 1800, leak: 15, boss: true, air: true, altitude: 8.6, weapon: { kind: 'bomb', range: 4.5, dmg: 80, rof: 0.5 }, threat: 140 },
  matriarch: { name: 'Brood Matriarch', armor: 'heavy', hp: 12000, speed: 0.85, bounty: 1800, leak: 15, boss: true, spawns: { type: 'broodling', every: 5, n: 3 }, regen: 0.003, threat: 140 },
  herald: { name: 'The Herald', armor: 'heavy', hp: 34000, speed: 0.62, bounty: 4000, leak: 40, boss: true, shield: { radius: 5.2, hp: 0.35, regen: 10 }, weapon: { kind: 'cannon', range: 9, dmg: 90, rof: 0.55 }, threat: 220 },
};

// Unlock wave for each enemy type (by default)
export const UNLOCK = {
  conscript: 1,
  buggy: 3,
  rocketeer: 4,
  apc: 5,
  tank: 6,
  hornet: 7,
  skimmer: 9,
  gunship: 11,
  strider: 12,
  phantom: 14,
  juggernaut: 10,
  mender: 8,
  aegis: 13,
  mortar: 15,
  behemoth: 20,
};

export const DIFFICULTY = {
  recruit: { label: 'Recruit', hp: 0.8, bounty: 1.15, integrity: 30, credits: 1.25, enemyDmg: 0.6 },
  veteran: { label: 'Veteran', hp: 1.0, bounty: 1.0, integrity: 20, credits: 1.0, enemyDmg: 1.0 },
  elite: { label: 'Elite', hp: 1.3, bounty: 0.9, integrity: 12, credits: 0.9, enemyDmg: 1.35 },
};

export const SELL_RATIO = 0.6;
export const REPAIR_COST = 0.3; // fraction of total cost to repair 0 -> full
export const REPAIR_RATE = 0.1; // fraction of max hp per second

export function towerCost(type, tier) {
  return BUILDINGS[type].tiers[tier].cost;
}
export function totalCost(type, tier) {
  let c = 0;
  for (let i = 0; i <= tier; i++) c += BUILDINGS[type].tiers[i].cost;
  return c;
}
