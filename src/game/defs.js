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
  torpedo: { inf: 0, light: 1.15, heavy: 1.35, air: 0 },
  flechette: { inf: 1.0, light: 1.0, heavy: 0.4, air: 0.9 }, // tungsten darts: punch through light hulls
  resonance: { inf: 0.8, light: 1.0, heavy: 1.15, air: 1.0 }, // counter-resonance: unmakes big machines
  sonic: { inf: 1.0, light: 1.0, heavy: 1.0, air: 1.0 },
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
    role: 'power',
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
    role: 'income',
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
    role: 'uplink',
    desc: 'Links to the orbital strike platform. Unlocks the Orbital Strike support power.',
    tiers: [
      { cost: 2500, charge: 150 },
      { cost: 1500, charge: 110, label: 'Priority channel' },
    ],
  },
  // ---------------------------------------------------------------- Tidebreak arsenal (twenty years on)
  // Each tier names the weapon behaviour (`mode`) it uses, so the new hardware shares proven fire control.
  coil: {
    name: 'Coilgun Turret',
    short: 'COILGUN',
    cat: 'defense',
    hotkey: '1',
    size: 1,
    power: 6,
    hp: 460,
    warhead: 'flechette',
    air: true,
    ground: true,
    turn: 7.5,
    desc: 'Magnetic accelerator firing tungsten flechettes at a furious rate. Engages boats, troops and aircraft.',
    strong: 'Light craft, aircraft',
    weak: 'Heavy hulls',
    tiers: [
      { cost: 320, dmg: 8, rof: 10, range: 8.5, mode: 'vulcan' },
      { cost: 340, dmg: 11, rof: 12, range: 9, mode: 'vulcan', label: 'Capacitor banks' },
    ],
  },
  torpedo: {
    name: 'Torpedo Battery',
    short: 'TORPEDO',
    cat: 'defense',
    hotkey: '2',
    size: 1,
    power: 12,
    hp: 650,
    warhead: 'torpedo',
    air: false,
    ground: true,
    navalOnly: true,
    antiSub: true,
    turn: 3,
    desc: 'Launches homing torpedoes at ships on or under the water, including submerged submarines. Build it on the shoreline.',
    strong: 'Ships, submarines',
    weak: 'Cannot hit hovercraft, land units or aircraft',
    tiers: [
      { cost: 550, dmg: 95, rof: 0.6, range: 12, mode: 'torpedo' },
      { cost: 450, dmg: 130, rof: 0.7, range: 13, mode: 'torpedo', label: 'Wake-homing seekers' },
    ],
  },
  harpoon: {
    name: 'Harpoon Launcher',
    short: 'HARPOON',
    cat: 'defense',
    hotkey: '3',
    size: 1,
    power: 15,
    hp: 480,
    warhead: 'missile',
    air: true,
    ground: true,
    groundMul: 0.7,
    turn: 4.5,
    salvo: 2,
    desc: 'Sea-skimming missile cells. Lethal against aircraft and hard against ships.',
    strong: 'Aircraft, heavy hulls',
    weak: 'Swarms of light craft',
    tiers: [
      { cost: 650, dmg: 44, rof: 0.75, range: 14, salvo: 2, mode: 'sam' },
      { cost: 500, dmg: 50, rof: 0.85, range: 15, salvo: 3, mode: 'sam', label: 'Quad cells' },
    ],
  },
  plasma: {
    name: 'Plasma Mortar',
    short: 'PLASMA',
    cat: 'defense',
    hotkey: '4',
    size: 1,
    power: 20,
    hp: 560,
    warhead: 'he',
    air: false,
    ground: true,
    turn: 1.8,
    splash: 2.6,
    minRange: 5,
    desc: 'Lobs magnetically contained plasma over long range. Devastating against packed formations.',
    strong: 'Groups, everything at long range',
    weak: 'Close range, cannot hit aircraft',
    tiers: [
      { cost: 950, dmg: 115, rof: 0.35, range: 20, mode: 'howitzer' },
      { cost: 700, dmg: 155, rof: 0.42, range: 22, mode: 'howitzer', label: 'Magnetic bottle' },
    ],
  },
  tesla: {
    name: 'Storm Pylon',
    short: 'PYLON',
    cat: 'defense',
    hotkey: '5',
    size: 1,
    power: 40,
    hp: 520,
    warhead: 'electric',
    air: false,
    ground: true,
    needsPower: true,
    desc: 'Arcs lightning between targets. Seawater carries the discharge: chains reach further across water. Requires full power.',
    strong: 'Groups, boats in the water',
    weak: 'Aircraft, power hungry',
    tiers: [
      { cost: 1050, dmg: 120, rof: 0.7, range: 7.5, chain: 3, mode: 'arc' },
      { cost: 700, dmg: 160, rof: 0.75, range: 8, chain: 4, mode: 'arc', label: 'Seawater ground' },
    ],
  },
  pulse: {
    name: 'Pulse Laser',
    short: 'PULSE',
    cat: 'defense',
    hotkey: '6',
    size: 1,
    power: 55,
    hp: 760,
    warhead: 'laser',
    air: false,
    ground: true,
    needsPower: true,
    desc: 'Free-electron laser that burns through every hull in its path. Requires full power.',
    strong: 'Heavy hulls, lines of ships',
    weak: 'Slow charge, power hungry',
    tiers: [
      { cost: 1500, dmg: 340, rof: 0.35, range: 14, mode: 'lance' },
      { cost: 1050, dmg: 500, rof: 0.38, range: 15, mode: 'lance', label: 'Free-electron core' },
    ],
  },
  rail: {
    name: 'Rail Battery',
    short: 'RAIL',
    cat: 'defense',
    hotkey: '7',
    size: 1,
    power: 14,
    hp: 720,
    warhead: 'ap',
    air: false,
    ground: true,
    turn: 2.8,
    splash: 0.8,
    desc: 'Twin electromagnetic rails firing armour-piercing slugs. The backbone of the coastal line.',
    strong: 'Gunboats, walkers, hovercraft',
    weak: 'Small swarms, cannot hit aircraft',
    tiers: [
      { cost: 600, dmg: 75, rof: 0.8, range: 10.5, mode: 'cannon' },
      { cost: 480, dmg: 80, rof: 1.2, range: 11, mode: 'cannon', label: 'Twin rails' },
    ],
  },
  reactor: {
    name: 'Fusion Reactor',
    short: 'REACTOR',
    cat: 'support',
    hotkey: '8',
    size: 2,
    power: -120,
    hp: 950,
    role: 'power',
    desc: 'Compact fusion plant powering your defences. Storm Pylons and Pulse Lasers shut down without it.',
    tiers: [
      { cost: 450, output: 120 },
      { cost: 400, output: 200, label: 'Tokamak ring' },
      { cost: 650, output: 300, label: 'Zero-point core' },
    ],
  },
  tidal: {
    name: 'Tidal Generator',
    short: 'TIDAL',
    cat: 'support',
    hotkey: '9',
    size: 1,
    power: 10,
    hp: 480,
    nearWater: true,
    role: 'income',
    desc: 'Underwater turbines that sell power to the grid. Must be built on the shoreline, next to water.',
    tiers: [
      { cost: 700, income: 26, interval: 5 },
      { cost: 550, income: 44, interval: 5, label: 'Twin rotors' },
      { cost: 850, income: 66, interval: 5, label: 'Deep-current array' },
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
  coil: [
    { key: 'a', label: 'Gatling Coil', mode: 'vulcan', cost: 680, dmg: 13, rof: 17, range: 9.5, blurb: 'Four rotating rails. Overwhelming fire against everything.' },
    { key: 'b', label: 'Airburst Coil', mode: 'flak', cost: 720, dmg: 36, rof: 3.2, range: 13, splash: 2.4, preferAir: true, warhead: 'flak', blurb: 'Proximity-fused shells that shred drone swarms; weak against ships.' },
  ],
  torpedo: [
    { key: 'a', label: 'Twin Tubes', mode: 'torpedo', cost: 900, dmg: 150, rof: 1.0, range: 14, salvo: 2, blurb: 'Two torpedoes per launch, each seeking its own target.' },
    { key: 'b', label: 'Supercavitator', mode: 'torpedo', cost: 1100, dmg: 330, rof: 0.4, range: 17, fast: true, blurb: 'Rocket torpedo in a gas bubble: enormous damage at long range.' },
  ],
  harpoon: [
    { key: 'a', label: 'Sea Skimmer', mode: 'sam', cost: 950, dmg: 62, rof: 0.9, range: 16, salvo: 4, blurb: 'Heavy four-missile salvos at wave-top height.' },
    { key: 'b', label: 'Swarm Cells', mode: 'swarm', cost: 1050, dmg: 25, rof: 0.75, range: 15, salvo: 8, blurb: 'Eight micro-missiles per salvo, each hunting a different target.' },
  ],
  plasma: [
    { key: 'a', label: 'Twin Plasma', mode: 'howitzer', cost: 1300, dmg: 175, rof: 0.6, range: 24, blurb: 'Two containment barrels, double the bombardment.' },
    { key: 'b', label: 'Scatter Plasma', mode: 'cluster', cost: 1250, dmg: 75, rof: 0.45, range: 23, bomblets: 7, spread: 3.4, blurb: 'Shells burst overhead into a rain of plasma droplets.' },
  ],
  tesla: [
    { key: 'a', label: 'Tempest Pylon', mode: 'arc', cost: 1300, dmg: 230, rof: 0.85, range: 9, chain: 6, blurb: 'Chains through six targets.' },
    { key: 'b', label: 'Pulse Pylon', mode: 'emp', cost: 1200, dmg: 95, rof: 0.5, range: 8.5, stun: 1.8, warhead: 'emp', blurb: 'Electromagnetic pulse that stalls every engine in range.' },
  ],
  pulse: [
    { key: 'a', label: 'Twin Emitters', mode: 'lance', cost: 1900, dmg: 780, rof: 0.4, range: 16.5, blurb: 'Overcharged beam. Pierces entire convoys.' },
    { key: 'b', label: 'Refractor', mode: 'prism', cost: 1700, dmg: 540, rof: 0.42, range: 15.5, split: 3, splitMul: 0.65, blurb: 'The beam splits through its target into three more.' },
  ],
  rail: [
    { key: 'a', label: 'Heavy Rails', mode: 'cannon', cost: 900, dmg: 140, rof: 1.3, range: 12, blurb: 'Heavier slugs, faster cycling. Reliable hull breaker.' },
    { key: 'b', label: 'Spinal Railgun', mode: 'rail', cost: 1250, dmg: 230, rof: 0.38, range: 15, warhead: 'rail', blurb: 'A hypersonic slug that punches through every hull in a line.' },
  ],
};
for (const t of DEFENSES) {
  BUILDINGS[t].specs = SPECS[t];
  BUILDINGS[t].tiers = BUILDINGS[t].tiers.slice(0, 2);
}
export const SUPPORT = ['power', 'extractor', 'uplink'];

/** Tidebreak campaign arsenal (Perimeter Maritime Command). */
export const TIDE_DEFENSES = ['coil', 'torpedo', 'harpoon', 'plasma', 'tesla', 'pulse', 'rail'];
export const TIDE_SUPPORT = ['reactor', 'tidal', 'uplink'];
for (const t of TIDE_DEFENSES) BUILDINGS[t].specs = SPECS[t];
export const ARSENALS = {
  perimeter: { defense: DEFENSES, support: SUPPORT },
  maritime: { defense: TIDE_DEFENSES, support: TIDE_SUPPORT },
  // Acts IV and V: the modern towers, with whichever power and income buildings the ground allows
  vanguard: { defense: TIDE_DEFENSES, support: ['reactor', 'extractor', 'tidal', 'uplink'] },
};

// ---------------------------------------------------------------- counter-resonance hardware (Acts IV and V)
// Built from what Sato learned recording the Choir; a map adds them to its arsenal with `addDefense`.
Object.assign(BUILDINGS, {
  silencer: {
    name: 'Silencer',
    short: 'SILENCER',
    cat: 'defense',
    hotkey: 'z',
    size: 1,
    power: 30,
    hp: 600,
    warhead: 'sonic',
    air: true,
    ground: true,
    needsPower: true,
    desc: 'Counter-resonance emitter. Choir machines inside its field slow down, take more damage, and lose their tricks: shields stop protecting and recharging, repairs and jamming stop, cloaks fail. Requires full power.',
    strong: 'Shields, healers, jammers, bosses',
    weak: 'Deals no damage of its own',
    tiers: [
      { cost: 900, range: 6.5, slow: 0.7, vuln: 1.15, mode: 'aura' },
      { cost: 650, range: 7.5, slow: 0.62, vuln: 1.2, mode: 'aura', label: 'Tuned emitters' },
    ],
  },
  requiem: {
    name: 'Requiem Cannon',
    short: 'REQUIEM',
    cat: 'defense',
    hotkey: 'c',
    size: 1,
    power: 70,
    hp: 900,
    warhead: 'resonance',
    air: true,
    ground: true,
    needsPower: true,
    targetMode: 'strong',
    turn: 1.6,
    desc: 'Built around a salvaged Herald core. Charges a beam that strips part of its target\'s maximum armour as well as dealing heavy damage. Hunts the strongest target in range. Requires full power.',
    strong: 'Bosses and heavy machines',
    weak: 'Slow to charge, very power hungry',
    tiers: [
      { cost: 2200, dmg: 600, pct: 0.03, rof: 0.2, range: 15, mode: 'requiem' },
      { cost: 1400, dmg: 900, pct: 0.04, rof: 0.22, range: 16, mode: 'requiem', label: 'Herald-core lens' },
    ],
  },
});
BUILDINGS.silencer.specs = [
  { key: 'a', label: 'Dirge Field', mode: 'aura', cost: 1100, range: 9, slow: 0.55, vuln: 1.3, blurb: 'A wider, deeper field: everything inside crawls and breaks easier.' },
  { key: 'b', label: 'Shatter Pulse', mode: 'aura', cost: 1200, range: 7.5, slow: 0.62, vuln: 1.2, pulse: { every: 2.5, dmg: 60, pct: 0.03 }, blurb: 'Every few seconds the field rings and tears a share of every machine\'s armour.' },
];
BUILDINGS.requiem.specs = [
  { key: 'a', label: 'Overture', mode: 'requiem', cost: 1800, dmg: 1000, pct: 0.045, rof: 0.33, range: 16, blurb: 'Twin lenses: fires half again as often.' },
  { key: 'b', label: 'Crescendo', mode: 'requiem', cost: 1900, dmg: 1100, pct: 0.05, rof: 0.22, range: 17, crescendo: 0.4, blurb: 'Each hit on the same target is 40% stronger than the last, up to three times.' },
];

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
  // --- Tidebreak: the Black Tide navy (only on maps that list them in `roster`)
  skiff: { name: 'Razor Skiff', armor: 'light', hp: 190, speed: 4.6, bounty: 35, leak: 1, naval: true, weapon: { kind: 'mg', range: 5.5, dmg: 1.6, rof: 3 }, threat: 2.3 },
  gunboat: { name: 'Gunboat', armor: 'heavy', hp: 680, speed: 2.4, bounty: 80, leak: 3, naval: true, weapon: { kind: 'cannon', range: 7, dmg: 22, rof: 0.5 }, threat: 7 },
  hovercraft: { name: 'Surge Hovercraft', armor: 'light', hp: 260, speed: 3.6, bounty: 45, leak: 1, hover: true, weapon: { kind: 'rocket', range: 6, dmg: 10, rof: 0.6 }, threat: 4 },
  crab: { name: 'Mudcrab Walker', armor: 'heavy', hp: 850, speed: 1.75, bounty: 105, leak: 2, wades: true, weapon: { kind: 'cannon', range: 6.5, dmg: 24, rof: 0.45 }, threat: 9 },
  submarine: { name: 'Riptide Submarine', armor: 'heavy', hp: 820, speed: 2.2, bounty: 110, leak: 3, naval: true, sub: { up: 4, down: 6, speedMul: 1.2 }, weapon: { kind: 'rocket', range: 8, dmg: 20, rof: 0.5 }, threat: 9 },
  barge: { name: 'Assault Barge', armor: 'light', hp: 540, speed: 2.5, bounty: 60, leak: 3, naval: true, cargo: { type: 'hovercraft', n: 2 }, weapon: { kind: 'mg', range: 5, dmg: 1.5, rof: 2.5 }, threat: 9.5 },
  frigate: { name: 'Corsair Frigate', armor: 'heavy', hp: 1500, speed: 1.6, bounty: 160, leak: 5, naval: true, siege: true, weapon: { kind: 'mortar', range: 13, dmg: 36, rof: 0.33 }, threat: 15 },
  // --- Tidebreak bosses
  tidebreaker: { name: 'Tidebreaker Battleship', armor: 'heavy', hp: 20000, speed: 0.75, bounty: 2000, leak: 15, boss: true, naval: true, weapon: { kind: 'cannon', range: 10, dmg: 70, rof: 0.6 }, threat: 140 },
  maelstrom: { name: 'Maelstrom Hover Fortress', armor: 'heavy', hp: 13000, speed: 0.85, bounty: 2000, leak: 15, boss: true, hover: true, shield: { radius: 4.6, hp: 0.25, regen: 8 }, weapon: { kind: 'rocket', range: 8, dmg: 30, rof: 1.2 }, threat: 140 },
  leviathan: { name: 'The Leviathan', armor: 'heavy', hp: 30000, speed: 0.6, bounty: 4000, leak: 40, boss: true, naval: true, sub: { up: 9, down: 5, speedMul: 1 }, weapon: { kind: 'mortar', range: 13, dmg: 60, rof: 0.5 }, threat: 220 },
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

// ==================================================================================== AFTERLIGHT
// The Lantern Corps forty years on. Every tower runs on proven fire control (`mode`) under new
// hardware; Mk I and Mk II are the tiers, Mk III is a choice between two masteries (`specs`).
// Towers need the power grid: a Lumen Reactor's field, or a Relay chained to one (see grid.js).
Object.assign(ARMOR_LABEL, { inf: 'Swarm', light: 'Light', heavy: 'Armoured', air: 'Flying' });

Object.assign(BUILDINGS, {
  spark: {
    name: 'Spark Repeater',
    short: 'SPARK',
    cat: 'defense',
    hotkey: '1',
    size: 1,
    hp: 420,
    warhead: 'bullet',
    air: true,
    ground: true,
    turn: 7,
    desc: 'Rapid bolts of hard light. Shreds mote swarms and gliders, and fires on flying shards.',
    strong: 'Swarms, light shards, flyers',
    weak: 'Armoured shards',
    tiers: [
      { cost: 300, dmg: 7, rof: 10, range: 8, mode: 'vulcan' },
      { cost: 325, dmg: 10, rof: 11, range: 8.5, mode: 'vulcan', label: 'Twin coils' },
    ],
    specs: [
      { key: 'a', label: 'Storm Repeater', mode: 'vulcan', cost: 650, dmg: 12, rof: 16, range: 9, blurb: 'Four coils firing in turn: the highest rate of fire in the Corps.' },
      { key: 'b', label: 'Starburst', mode: 'flak', cost: 700, dmg: 34, rof: 3.2, range: 12.5, splash: 2.4, preferAir: true, warhead: 'flak', blurb: 'Bolts that burst into light among flying shards. Weak against the ground.' },
    ],
  },
  lancer: {
    name: 'Lancer',
    short: 'LANCER',
    cat: 'defense',
    hotkey: '2',
    size: 1,
    hp: 650,
    warhead: 'ap',
    air: false,
    ground: true,
    turn: 3.2,
    desc: 'Fires a slug of hardened Lumen that cracks armoured crystal.',
    strong: 'Prism walkers, armoured shards',
    weak: 'Swarms, cannot hit flyers',
    tiers: [
      { cost: 550, dmg: 70, rof: 0.8, range: 10, mode: 'cannon' },
      { cost: 450, dmg: 70, rof: 1.25, range: 10.5, mode: 'cannon', label: 'Twin breech' },
    ],
    specs: [
      { key: 'a', label: 'Heavy Lancer', mode: 'cannon', cost: 900, dmg: 130, rof: 1.3, range: 11.5, blurb: 'Heavier slugs, faster breech. The armour killer.' },
      { key: 'b', label: 'Rail Lancer', mode: 'rail', cost: 1250, dmg: 215, rof: 0.38, range: 14, warhead: 'rail', blurb: 'A hypervelocity slug that punches through every shard in a line.' },
    ],
  },
  halo: {
    name: 'Halo Battery',
    short: 'HALO',
    cat: 'defense',
    hotkey: '3',
    size: 1,
    hp: 480,
    warhead: 'missile',
    air: true,
    ground: true,
    groundMul: 0.55,
    turn: 4,
    desc: 'A ring of homing light-darts. Deadly against flying shards, useful against the ground.',
    strong: 'Wisps, flying bosses',
    weak: 'Swarms',
    tiers: [
      { cost: 650, dmg: 42, rof: 0.75, range: 13, salvo: 2, mode: 'sam' },
      { cost: 500, dmg: 46, rof: 0.85, range: 14, salvo: 3, mode: 'sam', label: 'Wider ring' },
    ],
    specs: [
      { key: 'a', label: 'Crown Battery', mode: 'sam', cost: 950, dmg: 58, rof: 0.9, range: 15, salvo: 4, blurb: 'Four heavy darts per volley.' },
      { key: 'b', label: 'Seraph Swarm', mode: 'swarm', cost: 1050, dmg: 24, rof: 0.75, range: 15, salvo: 8, blurb: 'Eight small darts per volley, each hunting a different target.' },
    ],
  },
  sunmortar: {
    name: 'Sun Mortar',
    short: 'SUN MORTAR',
    cat: 'defense',
    hotkey: '4',
    size: 1,
    hp: 560,
    warhead: 'he',
    air: false,
    ground: true,
    minRange: 5,
    turn: 1.6,
    desc: 'Lobs a shell of captive sunlight a very long way. Bursts over whole groups.',
    strong: 'Groups, slow shards',
    weak: 'Close range, slow, cannot hit flyers',
    tiers: [
      { cost: 950, dmg: 110, rof: 0.33, range: 20, mode: 'howitzer' },
      { cost: 700, dmg: 150, rof: 0.4, range: 22, mode: 'howitzer', label: 'Autoloader' },
    ],
    specs: [
      { key: 'a', label: 'Twin Sun', mode: 'howitzer', cost: 1300, dmg: 170, rof: 0.6, range: 24, blurb: 'Two barrels: double the bombardment.' },
      { key: 'b', label: 'Sunburst', mode: 'cluster', cost: 1250, dmg: 75, rof: 0.45, range: 23, bomblets: 7, spread: 3.4, blurb: 'The shell bursts overhead into a rain of small suns.' },
    ],
  },
  prism: {
    name: 'Arc Prism',
    short: 'PRISM',
    cat: 'defense',
    hotkey: '5',
    size: 1,
    hp: 520,
    warhead: 'electric',
    air: false,
    ground: true,
    desc: 'Lightning that leaps from crystal to crystal. Shardborn conduct it beautifully.',
    strong: 'Packed groups, swarms',
    weak: 'Cannot hit flyers',
    tiers: [
      { cost: 1100, dmg: 120, rof: 0.7, range: 7.5, chain: 3, mode: 'arc' },
      { cost: 700, dmg: 160, rof: 0.75, range: 8, chain: 4, mode: 'arc', label: 'Capacitor ring' },
    ],
    specs: [
      { key: 'a', label: 'Storm Prism', mode: 'arc', cost: 1300, dmg: 230, rof: 0.85, range: 9, chain: 6, blurb: 'Each discharge chains through six shards.' },
      { key: 'b', label: 'Stasis Prism', mode: 'emp', cost: 1200, dmg: 95, rof: 0.5, range: 8.5, stun: 1.8, warhead: 'emp', blurb: 'A pulse that freezes every shard in range for a moment.' },
    ],
  },
  sunspear: {
    name: 'Sunspear',
    short: 'SUNSPEAR',
    cat: 'defense',
    hotkey: '6',
    size: 1,
    hp: 640,
    warhead: 'laser',
    air: false,
    ground: true,
    desc: 'Focuses sunlight stored in Lumen into a beam that pierces everything in its path.',
    strong: 'Armour, lines of shards',
    weak: 'Slow to charge',
    tiers: [
      { cost: 1600, dmg: 360, rof: 0.33, range: 14, mode: 'lance' },
      { cost: 1100, dmg: 520, rof: 0.36, range: 15, mode: 'lance', label: 'Focusing lens' },
    ],
    specs: [
      { key: 'a', label: 'Twin Spear', mode: 'lance', cost: 1900, dmg: 800, rof: 0.4, range: 16.5, blurb: 'Two lenses, one beam. Pierces whole columns.' },
      { key: 'b', label: 'Refractor Spear', mode: 'prism', cost: 1700, dmg: 560, rof: 0.42, range: 15.5, split: 3, splitMul: 0.65, blurb: 'The beam splits through its target into three more.' },
    ],
  },
  beacon: {
    name: 'Beacon',
    short: 'BEACON',
    cat: 'defense',
    hotkey: '7',
    size: 1,
    hp: 520,
    warhead: 'sonic',
    air: true,
    ground: true,
    light: 11,
    desc: 'A tower of steady Lantern light. Shards inside it slow down, take more damage and lose their tricks: shields fail, menders stop, dimmers go quiet. Lights the dark.',
    strong: 'Shields, menders, dimmers, the dark',
    weak: 'Deals no damage of its own',
    tiers: [
      { cost: 450, range: 6.5, slow: 0.75, vuln: 1.1, mode: 'aura' },
      { cost: 400, range: 7.5, slow: 0.68, vuln: 1.15, mode: 'aura', label: 'Brighter lamp' },
    ],
    specs: [
      { key: 'a', label: 'Lighthouse', mode: 'aura', cost: 800, range: 9.5, slow: 0.6, vuln: 1.25, blurb: 'A wide, deep field: everything inside crawls and breaks easier.' },
      { key: 'b', label: 'Flashpoint', mode: 'aura', cost: 900, range: 7.5, slow: 0.65, vuln: 1.18, pulse: { every: 2.5, dmg: 60, pct: 0.02 }, blurb: 'Every few seconds the lamp flares and tears at every shard inside.' },
    ],
  },
  lumenreactor: {
    name: 'Lumen Reactor',
    short: 'REACTOR',
    cat: 'support',
    hotkey: '8',
    size: 2,
    hp: 950,
    role: 'grid',
    grid: { source: true, radius: [8, 9.5, 11] },
    desc: 'Burns Lumen to power the grid. Every defence inside its field is online. Can be built anywhere.',
    tiers: [
      { cost: 400 },
      { cost: 350, label: 'Wider field' },
      { cost: 500, label: 'Sun core' },
    ],
  },
  relay: {
    name: 'Relay Pylon',
    short: 'RELAY',
    cat: 'support',
    hotkey: '9',
    size: 1,
    hp: 320,
    role: 'grid',
    grid: { relay: true, radius: [6, 7.5] },
    desc: 'Carries power onward. Must be built inside a powered field, and adds a field of its own. Lose it and everything it feeds goes dark.',
    tiers: [
      { cost: 100 },
      { cost: 150, label: 'Long span' },
    ],
  },
  lumenwell: {
    name: 'Lumen Well',
    short: 'WELL',
    cat: 'support',
    hotkey: '0',
    size: 1,
    hp: 450,
    nearCrystal: true,
    role: 'income',
    desc: 'Taps a Lumen deposit for a steady income. Build it beside a field of gold crystal.',
    tiers: [
      { cost: 700, income: 26, interval: 5 },
      { cost: 550, income: 44, interval: 5, label: 'Deep tap' },
      { cost: 850, income: 66, interval: 5, label: 'Sun press' },
    ],
  },
});
for (const t of ['spark', 'lancer', 'halo', 'sunmortar', 'prism', 'sunspear', 'beacon']) BUILDINGS[t].power = 0;
// fire-control fields the shared weapon code reads from the tower definition
Object.assign(BUILDINGS.lancer, { splash: 0.9 });
Object.assign(BUILDINGS.sunmortar, { splash: 2.6 });
Object.assign(BUILDINGS.halo, { salvo: 2 });
for (const t of ['lumenreactor', 'relay', 'lumenwell']) BUILDINGS[t].power = 0;
export const LANTERN_DEFENSES = ['spark', 'lancer', 'halo', 'sunmortar', 'prism', 'sunspear', 'beacon'];
export const LANTERN_SUPPORT = ['lumenreactor', 'relay', 'lumenwell'];
ARSENALS.lantern = { defense: LANTERN_DEFENSES, support: LANTERN_SUPPORT };

// The Shardborn: the Afterlight, fallen and crystallised. `cap` = [base, per wave] limits how many of
// a type one wave may bring; `rush` puts a type in fast waves; `spacing` is seconds between spawns.
Object.assign(ENEMIES, {
  mote: { name: 'Mote', armor: 'inf', hp: 52, speed: 1.9, bounty: 9, leak: 1, threat: 1.0, rush: true, spacing: 0.5 },
  glider: { name: 'Glider', armor: 'light', hp: 180, speed: 4.4, bounty: 28, leak: 2, hover: true, rush: true, spacing: 0.9, weapon: { kind: 'shard', range: 5, dmg: 1.6, rof: 3 }, threat: 2.2 },
  walker: { name: 'Prism Walker', armor: 'heavy', hp: 760, speed: 2.0, bounty: 78, leak: 3, spacing: 1.9, weapon: { kind: 'shardcannon', range: 6.5, dmg: 24, rof: 0.45 }, threat: 7 },
  refractor: { name: 'Refractor', armor: 'heavy', hp: 640, speed: 2.0, bounty: 95, leak: 3, spacing: 2.6, cap: [1, 1 / 9], shield: { radius: 3.4, hp: 1.6, regen: 7 }, threat: 9 },
  splinter: { name: 'Splinter', armor: 'light', hp: 380, speed: 2.5, bounty: 30, leak: 2, rush: true, spacing: 1.0, splits: { type: 'mote', n: 3 }, threat: 4 },
  wisp: { name: 'Wisp', armor: 'air', hp: 135, speed: 4.4, bounty: 40, leak: 1, air: true, altitude: 5.4, spacing: 0.6, cap: [3, 1 / 3], threat: 3.6 },
  dimmer: { name: 'Dimmer', armor: 'heavy', hp: 640, speed: 2.0, bounty: 90, leak: 2, spacing: 2.8, cap: [1, 1 / 10], jam: { radius: 6.5 }, threat: 8 },
  phaser: { name: 'Phaser', armor: 'heavy', hp: 780, speed: 1.9, bounty: 85, leak: 2, spacing: 2.0, cap: [1, 1 / 6], burrow: { up: 4.5, down: 3.5, speedMul: 1.5 }, threat: 9 },
  choirmender: { name: 'Choir Mender', armor: 'light', hp: 420, speed: 2.2, bounty: 70, leak: 2, spacing: 2.4, cap: [1, 1 / 9], heal: { radius: 3.8, rate: 0.045 }, threat: 6 },
  obelisk: { name: 'Siege Obelisk', armor: 'heavy', hp: 920, speed: 1.7, bounty: 95, leak: 3, spacing: 2.6, cap: [1, 1 / 9], siege: true, weapon: { kind: 'shardmortar', range: 12.5, dmg: 34, rof: 0.32 }, threat: 9 },
  // the Cantor Synod's machines: bone, rust and brass, lit magenta
  hymnal: { name: 'Hymnal Carrier', armor: 'light', hp: 460, speed: 2.4, bounty: 48, leak: 2, spacing: 1.6, carries: { type: 'mote', n: 5 }, weapon: { kind: 'mg', range: 5, dmg: 1.5, rof: 2.5 }, threat: 4.8 },
  zealot: { name: 'Zealot Walker', armor: 'heavy', hp: 1080, speed: 1.9, bounty: 110, leak: 4, spacing: 2.0, weapon: { kind: 'shardcannon', range: 6.5, dmg: 30, rof: 0.5 }, threat: 10.5 },
  // bosses
  choirmother: { name: 'The Choirmother', armor: 'heavy', hp: 14000, speed: 0.85, bounty: 1600, leak: 15, boss: true, spawns: { type: 'mote', every: 5, n: 4 }, regen: 0.002, threat: 130 },
  glassleviathan: { name: 'The Glass Leviathan', armor: 'heavy', hp: 20000, speed: 0.8, bounty: 2000, leak: 15, boss: true, weapon: { kind: 'shardmortar', range: 13, dmg: 55, rof: 0.45 }, threat: 140 },
  swarmqueen: { name: 'The Swarm-Queen', armor: 'heavy', hp: 16000, speed: 0.85, bounty: 2000, leak: 15, boss: true, spawns: { type: 'mote', every: 4, n: 3 }, splits: { type: 'splinter', n: 6 }, threat: 150 },
  umbra: { name: 'The Umbra', armor: 'air', hp: 15000, speed: 0.8, bounty: 2200, leak: 15, boss: true, air: true, altitude: 8.4, eclipse: { radius: 9 }, weapon: { kind: 'shard', range: 7, dmg: 40, rof: 0.8 }, threat: 160 },
});

for (const t of ['mote', 'glider', 'walker', 'refractor', 'splinter', 'wisp', 'dimmer', 'phaser', 'choirmender', 'obelisk', 'hymnal', 'zealot', 'choirmother', 'glassleviathan', 'swarmqueen', 'umbra']) ENEMIES[t].shard = true;

/** The Shardborn's arrival order through a campaign: wave of first appearance (maps scale it with unlockMul). */
export const SHARD_UNLOCK = { mote: 1, glider: 3, splinter: 4, walker: 5, wisp: 7, choirmender: 8, hymnal: 9, refractor: 11, zealot: 12, dimmer: 13, phaser: 14, obelisk: 15 };
