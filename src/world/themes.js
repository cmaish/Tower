// AFTERLIGHT looks. Every world is lit by things that matter: the low sun or the dark, the
// Afterlight aurora overhead and on the ground, Lumen gold, Lantern cyan, Shard magenta.
// Fields beyond the original game's: `wet` (0..1 puddles), `aurora` {a, b, sky, ground},
// `lens` {streak, dirt, tint, threshold}, `starfall` (falling-light rate).

const base = {
  roughness: 0.9,
  frozen: false,
  snow: 0,
  storms: false,
  tree: 'broadleaf',
  envIntensity: 1.0,
  exposure: 1.0,
  waterRough: 0.12,
  waterBump: 0.08,
};

export const AFTERLIGHT_THEMES = {
  // Act I: Halcyon's outskirts at dusk after rain; the Afterlight already up
  lamplands: {
    ...base,
    name: 'Lamplands Dusk',
    baseA: 0x34503a,
    baseB: 0x5e6a46,
    dirt: 0x54463a,
    rock: 0x66606c,
    road: 0x3c3a42,
    sand: 0x8a7e6c,
    blight: 0x2a2236,
    vein: 0xd85cff,
    sunColor: 0xffb27a,
    sunIntensity: 2.3,
    sunElev: 15,
    sunAzim: 250,
    hemiSky: 0x5c6cae,
    hemiGround: 0x2a2430,
    hemiIntensity: 0.6,
    skyTop: 0x0c1330,
    skyHorizon: 0xd98a5c,
    skyGround: 0x19151f,
    fog: 0x4c4864,
    fogDensity: 0.0052,
    water: 0x244b5c,
    waterDeep: 0x081a24,
    treeColor: 0x2e4a30,
    treeColor2: 0x485a2c,
    envIntensity: 1.15,
    exposure: 1.05,
    grade: { uSat: 1.2, uContrast: 1.16, uLift: [0.015, 0.0, 0.05], uGain: [1.06, 1.0, 0.97] },
    bloom: { strength: 0.62, radius: 0.55, threshold: 0.85 },
    lens: { streak: 0.42, dirt: 0.5, tint: [0.8, 0.92, 1.15], threshold: 1.5 },
    wet: 0.6,
    aurora: { a: 0x9a5cff, b: 0x40f0d0, sky: 1.0, ground: 0.55 },
    lamps: true,
    weather: 'motes',
    starfall: 0.6,
    audio: 'temperate',
  },
};
