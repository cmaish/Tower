// TEMPORARY theme look-test maps (scaffolding for tuning src/world/themes.js; remove before shipping,
// together with the one import line at the end of maps.js).
//   th_<theme>  every AFTERLIGHT theme on the Ashfall layout (river, plateaus, Lumen fields)
//   tw_wick     Wick on the Drowned Delta layout (river channels and bridges)
//   tw_blackharbour  Black Harbour on Saltwater Gate (a real harbour) with the darkness on
//   tm_<theme>  Act III open-ground (maze) layout;  tc_<theme> Act II convoy;  to_<theme> Act V offense
const SHARDS = { roster: { mote: 1, glider: 1, walker: 1, splinter: 2, wisp: 2 }, rosterOnly: true };
const STRIP = { arsenal: undefined, bosses: undefined, rules: undefined, intel: undefined, newUnits: undefined, briefing: 'test', speaker: 'TEST' };
const ALL = ['lamplands', 'orchard', 'wick', 'halcyon', 'exodus', 'dimlands', 'ashruins', 'saltflats', 'meridian', 'observatory', 'eclipse', 'blackharbour', 'glasswall', 'crown'];
const DARK = new Set(['eclipse', 'blackharbour']);

export function addThemeTests(MAPS) {
  const by = (id) => MAPS.find((m) => m.id === id);
  const add = (m) => {
    MAPS.push(m);
    m.n = MAPS.length;
  };
  for (const t of ALL) add({ ...by('ashfall'), ...STRIP, ...SHARDS, id: `th_${t}`, theme: t, name: `Theme ${t}`, dark: DARK.has(t) ? {} : undefined });
  add({ ...by('delta'), ...STRIP, ...SHARDS, id: 'tw_wick', theme: 'wick', name: 'Theme wick (river)' });
  add({ ...by('saltgate'), ...STRIP, ...SHARDS, id: 'tw_blackharbour', theme: 'blackharbour', name: 'Theme harbour', dark: {} });
  for (const t of ['saltflats', 'meridian', 'observatory']) add({ ...by('mazetest'), ...SHARDS, id: `tm_${t}`, theme: t, name: `Theme ${t} (maze)` });
  for (const t of ['exodus', 'dimlands', 'ashruins']) add({ ...by('convoytest'), ...SHARDS, id: `tc_${t}`, theme: t, name: `Theme ${t} (convoy)` });
  for (const t of ['glasswall', 'crown']) add({ ...by('offtest'), id: `to_${t}`, theme: t, name: `Theme ${t} (offense)` });
}
