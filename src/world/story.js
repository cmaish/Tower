// The words of IRON PERIMETER: AFTERLIGHT, by operation id: speaker, briefing, debrief and the
// rule notes shown on the briefing card. Forty years after the Silence Engine; sixty after Ashfall.
// Debriefs are read in the briefing speaker's voice (the results screen shows no second label).
const QUIST = 'MARSHAL INES QUIST · LANTERN CORPS';
const SATO = 'DR. REN SATO · LUMEN INSTITUTE';
const KESTREL = 'CPT. OTO KESTREL · ARK-CRAWLER LODESTAR';
const VANE = 'TAMSIN VANE · FIRST CANTOR';

export const STORY = {
  // ============================================================== ACT I · STARFALL
  lamplight: {
    speaker: QUIST,
    briefing:
      "Warden, the sky is falling. That is not a figure of speech.\n\nForty minutes ago pieces of the Afterlight, the aurora that has hung over us every night since the Silence, came down over the eastern Lamplands, and what landed got up and walked. The farmers are calling them shards. They are glass and light, they move like animals, and they are heading for the Lumen Wells outside Halcyon.\n\nYou have a Warden frame, the Lantern Spire, Spark Repeaters for the swarms and Lancers for anything heavier. Remember the rule: a tower only works inside a powered field. The Spire powers what is close; Relay Pylons carry the field further out, as long as each one stands in a field that is already lit.\n\nHold the road for 12 waves.",
    debrief:
      "The road held, and the wells are still burning.\n\nThe Institute has a man who wants to look at what you broke. Dr. Ren Sato is eighty-three years old and built the Silence Engine, and he has driven out to the orchards in the middle of the night. He says he has heard this before.",
    rules: { notes: [['info', 'The Warden: click to command · G Flare · B Bulwark'], ['info', 'Towers work only inside a powered field'], ['plus', 'Relay Pylons extend the field']] },
  },
  orchard: {
    speaker: SATO,
    briefing:
      "Warden. Sato. Forgive an old man for skipping the pleasantries.\n\nThe Glass Orchard is the oldest Lumen grove in the country. It grew out of the scar of a dead Viridium seam, the year the lights came back. Tonight the shards are coming for it down two roads, and some of them have learned to fly. Halo Batteries will find the flyers; Sun Mortars will reach the column on the far road.\n\nA Lumen Reactor powers a field wherever you build it, no relay needed, and a Lumen Well beside the gold crystal will pay for the next one. When a Splinter breaks, it breaks into three more shards. Kill them in the open, not at your gates.\n\nGive me 15 waves among the trees. I want to listen.",
    debrief:
      "You saved the orchard, and I recorded every second of it.\n\nWarden, the shards are singing. It is faint, a harmonic buried in the light, but I know that song. I spent twenty years learning how to silence it.\n\nI am going to Wick to check my old recordings against tonight's. Marshal Quist says the shards are already on the river road.",
    rules: { notes: [['info', 'New: Halo Battery and Sun Mortar'], ['plus', 'Lumen Wells on gold deposits pay income'], ['info', 'Support powers: Sunfall (Z) and Lantern Drop (V)']] },
  },
  wick: {
    speaker: QUIST,
    briefing:
      "Wick is a river town with two bridges and nowhere to fall back to, so we hold it here.\n\nWe are seeing new shards: Prism Walkers armoured in thick crystal, Refractors that throw a shield over everything near them, and menders that knit the others back together. Sato calls them Choir Menders and will not tell me why. Arc Prisms chain lightning through crystal, and the shards conduct it beautifully. Kill the menders first.\n\nOne reminder: a tower's second upgrade, to Mk III, is a choice between two masteries. Choose for the fight in front of you.\n\nThree roads, two bridges, 18 waves. Sato is in the town hall with his recordings. Keep him breathing.",
    debrief:
      "Wick stands. Sato has a theory, and he will not tell me what it is yet.\n\nWe also picked up a broadcast on the Synod band, looping all night: Tamsin Vane, First Cantor of the Cantor Synod, the people who pray to the Afterlight. She says the Silence Engine was a murder, that the shards are the murdered coming home, and that the Lamplands should put out their lights and kneel.\n\nThe last place she named was Halcyon.",
    rules: { notes: [['info', 'New: Arc Prism'], ['info', 'Mk III: choose one of two masteries'], ['minus', 'Refractors shield; Choir Menders heal'], ['info', 'TECH tab: research for this operation']] },
  },
  halcyon: {
    speaker: QUIST,
    briefing:
      "Halcyon is burning.\n\nThe Cantor Synod came in behind the Starfall: their Hymnal carriers dropping shards at our gates, Zealot walkers in bone and brass with crystal cannon. Vane used to be one of us. She was a Lantern engineer who spent twenty years on the Halcyon grid, and she knows where every relay is.\n\nUnder the Spire is the Lantern Core, the largest Lumen heart in the world. It lights every city in the Lamplands. Something enormous is coming for it. Our scouts call it the Choirmother, and it gives birth as it walks.\n\nYou have the Sunspear now. Hold the Core for 20 waves, Warden. There is nothing behind you.",
    debrief:
      "The Choirmother is dead and the Spire still stands, but we can't hold Halcyon. There is no part of it left to hold.\n\nWe are taking the Lantern Core with us. Captain Kestrel's Ark-Crawler can carry it, slowly, across the Dimlands to the coast at Saltreach, where the Institute can protect it. Every city it leaves behind will go dark.\n\nVane broadcast once more as the Choirmother fell. All she said was: \"You cannot carry a sun.\"",
    rules: { notes: [['info', 'New: Sunspear'], ['minus', 'The Cantor Synod joins the attack'], ['minus', 'Boss: the Choirmother']] },
  },

  // ============================================================ ACT II · THE LONG HAUL
  exodus: {
    speaker: KESTREL,
    briefing:
      "Warden! Oto Kestrel, master of the Ark-Crawler Lodestar, the ugliest and finest land-ship ever built. The Lantern Core's aboard, all of it, and it is heavy.\n\nHere's the deal. I park, you dig in. When the waves at a stop are beaten I drive on to the next, and the Core's field comes with me. Anything you sell while I'm rolling gets packed into the hold at full value, so don't you dare leave good towers behind for the shards.\n\nThe shards won't walk our road. They're coming straight across country at the Core, from both flanks. Build where they'll cross, not where the road is.\n\nFour stops, 12 waves. Hold on to something.",
    debrief:
      "Four stops, and the Core's singing in its cradle like nothing happened. My crew are calling you the Lamplighter.\n\nNext is the Dimlands, the dead country where the old Viridium front was. It died so hard that not even Lumen came back to most of it, and the scouts say the shards out there have learned to eat light.",
    rules: { notes: [['info', 'The base rides the Ark-Crawler'], ['plus', 'Sell while it moves: full refund'], ['minus', 'Shardborn cross open ground to hunt it'], ['plus', 'New: Mk IV Overdrive for mastered towers']] },
  },
  dimlands: {
    speaker: SATO,
    briefing:
      "When the Silence Engine fired, every Viridium seam in the world died at once. These were the richest seams of all, so they died hardest. Ten years of dark followed; we called it the Dimming. Everywhere else, the lights came back. Out here they never did.\n\nThe shards here have adapted. We are calling them Dimmers. They swallow light. A Dimmer near a tower jams it, and a Dimmer near a Relay or Reactor cuts the field, and everything that field was feeding goes dark. Keep your grid redundant: two paths to every tower.\n\nFive stops, 14 waves. I will be aboard the Lodestar, listening.",
    debrief:
      "We are through the Dimlands.\n\nSomething happened at the fourth stop that I need to tell you about. When the Dimmers died, the dead crystal around them lit up for a moment, a faint green, the colour of Viridium. Dead seams do not light up, Warden. In forty years I have never seen it happen.\n\nThe road ahead runs through Ashfall Valley. I have been there twice, and both times I was trying to make the crystal stop singing.",
    rules: { notes: [['minus', 'Dimmers jam towers and cut power fields'], ['info', 'Five stops']] },
  },
  oldashfall: {
    speaker: SATO,
    briefing:
      "This is Ashfall. Sixty years ago this valley was the front, and Major Varga's command post stood on that ridge. I was a lieutenant in Signals, and I first heard the Choir here, under the enemy's radio traffic. Twenty years later I came back and wired these refineries into the Silence Engine. It ran for eleven seconds the first time. I remember every one of them.\n\nThe Lodestar crosses the river at the old crossing, the only bridge, and every shard on this side of the valley will try to take it.\n\nNew shards are coming up out of the ground: Phasers, which dive under the earth and surface behind your line. Watch the long gaps between your towers.\n\nFour stops, 14 waves.",
    debrief:
      "We crossed. The old crossing held one more time.\n\nI went up to the ridge while the crew refuelled. The ground there is humming, in the same key as the shards. Lumen grows wherever Viridium died, and the shards fall wherever Lumen grows. I keep telling myself that is a coincidence.\n\nKestrel says the coast is two days away, and that we are being followed.",
    rules: { notes: [['info', 'Ashfall Valley, sixty years on'], ['minus', 'Phasers dive under the ground'], ['minus', 'One bridge over the river']] },
  },
  kestrel: {
    speaker: KESTREL,
    briefing:
      "Warden, it's following us, and it's the size of a town.\n\nThe scouts call it the Glass Leviathan, a land-ship of crystal with a mouth. It's paced us for two days and now it's closing. Ahead of it come Siege Obelisks, shards that root themselves out of reach and shell whatever they can see. Kill them before they root, or out-range them with Sun Mortars.\n\nThe coast is five stops off. Saltreach has the walls and the Institute has the guns. Get me there, get the Core there, and the drinks are on me until I'm dead or broke.\n\nFive stops, 16 waves. Run.",
    debrief:
      "We made Saltreach with a Leviathan's tooth stuck in the rear plating, which I'm keeping. Somebody tell Vane we carried it.\n\nThe Core is safe behind the sea walls. Sato didn't come to the celebration. He went straight to his observatory, out across the salt flats, and he took my best scanners.\n\nHe left a message for you. It just says: \"I think I know what they are. Come quickly, and bring the Core. It is the only ear big enough.\"",
    rules: { notes: [['minus', 'Siege Obelisks root and bombard'], ['minus', 'Boss: the Glass Leviathan']] },
  },

  // ============================================================ ACT III · OPEN GROUND
  saltflats: {
    speaker: QUIST,
    briefing:
      "Two hundred kilometres of salt between us and Sato's observatory, Warden, white and flat and empty. There are no roads out here and nothing to stop the shards walking straight at the Core.\n\nSo you build the road for them. Out here the shards take the shortest way to the Core, and every tower you build is a wall they must walk around. Make that walk long, and make it pass your guns. Just never close the last gap: shut them in and they stop walking and start smashing, so the engineers will not lay a single block that seals the way through.\n\nThe Institute has sent Beacons, refitted lamps from the old Lantern Line: towers of steady light that slow every shard inside them. A slow maze is a long maze.\n\nThe Lodestar is parked with the Core aboard. 15 waves.",
    debrief:
      "Neat work, Warden. From the air your maze looked like a circuit diagram, and the shards ran it exactly as you drew it.\n\nSato has sent a route to the observatory: across Hollowfield, then over the Meridian. He hasn't said what he found. He just keeps asking how far away we are.",
    rules: { notes: [['info', 'Open ground: no roads'], ['info', 'Your buildings shape their path'], ['minus', 'You cannot seal every way through'], ['plus', 'New: the Beacon slows shards']] },
  },
  hollowfield: {
    speaker: QUIST,
    briefing:
      "Hollowfield is a basin of craters, Silencer test ranges from the last war. Sato says the craters are dead ground, and the shards treat them like walls.\n\nWe are parked in the middle of the basin, and they are coming from all four sides at once. You will need four mazes, and they all end at the Core.\n\nThe Dimmers and Phasers are still with us. A Phaser underground cannot be hit and moves fast, so cover every stretch of every maze, right up to the Core.\n\nHold for 16 waves.",
    debrief:
      "Hollowfield is clear, and it is too quiet. The Synod have not broadcast a word since Halcyon. My intelligence people think Vane is moving. I think she is listening, the same way Sato is.",
    rules: { notes: [['minus', 'Attacks from four sides'], ['minus', 'Phasers are fast and untouchable underground']] },
  },
  meridian: {
    speaker: SATO,
    briefing:
      "This is where the Afterlight touches the ground. It always has, a few sparks a night; the Synod cut pilgrim roads out here to watch it. Since the Starfall it comes down like rain, and every piece that lands gets up.\n\nThey will come at us from five points: three straight across the western plain, where it never stops falling, and one each from north and south. Siege Obelisks will be among them, so give them nothing worth shelling.\n\nI need the Core here, on the Meridian, while I take one measurement. Twenty minutes. I am sorry I cannot tell you why yet. If I am wrong, I will tell you that too.\n\nHold for 18 waves.",
    debrief:
      "I am not wrong.\n\nWe found Synod pilgrims on the ridge afterwards, kneeling where they had come to watch the light fall, turned to glass. Vane will have heard by now.\n\nBring the Core to the observatory, Warden, and I will show you what I measured. Quist should hear it as well, and Kestrel, and anyone else who is going to fight for what comes next.",
    rules: { notes: [['minus', 'Five ways in, three from the west'], ['minus', 'Heavy Starfall']] },
  },
  observatory: {
    speaker: SATO,
    briefing:
      "Forty years ago, at 04:12, I fired a machine to kill a song, and I thought it worked.\n\nIt did not kill anything, Warden. The Silence Engine drove the Choir out of the crystal and up into the sky. The Afterlight is the Choir, in exile, and it has hung over us every night since. Lumen is the old seam growing back. The Choir is coming home, and it wants a body.\n\nVane has said for twenty years that the Silence was a murder. She is right, and I committed it.\n\nThe Choir knows we have heard it. It is sending everything, and its Swarm-Queen with it. I need 20 waves of recording at full resolution. After that, I will need to start writing.",
    debrief:
      "We have the whole song.\n\nI know what it wants now. It does not hate us. It is hungry, the way a child is hungry. It wants to be whole again, and Lumen is the only body it can grow.\n\nThen, an hour ago, the Afterlight went out. Every light in the sky, all at once. The Choir has pulled its light in.\n\nIt has stopped falling, Warden. It is closing over us.",
    rules: { notes: [['info', 'The truth about the Afterlight'], ['minus', 'Boss: the Swarm-Queen']] },
  },

  // ============================================================ ACT IV · THE LONG NIGHT
  eclipse: {
    speaker: QUIST,
    briefing:
      "It has been dark for three days, Warden, and the sun has not risen. The Choir has pulled the Afterlight in around the world like a coat, and the shards followed the Lodestar all the way home.\n\nIn the dark the shards are hard to see, and what you cannot see, you cannot hit. Our towers can only target a shard standing in light. The Spire, every tower's own lamp, your frame's lamp, the Lumen Wells: they all make light. Beacons make a great deal of it, and the shards in it slow down and lose their tricks.\n\nFlare lights up everything around you. So does Sunfall. Use them.\n\nThis is the landward road into Saltreach, and the Core is behind those walls again. Hold for 15 waves.",
    debrief:
      "Still dark. Still holding.\n\nSato has been writing all night, if you can call it night. Forty years ago he used the word counter-song for the Silence Engine: the Choir's own song played back inverted until it choked. This one is different. He calls it the Countersong: a pattern played through the Lantern Core, loud enough for the whole Choir to hear, that gives it something other than hunger.\n\nHe needs time, and we need Black Harbour, where the Institute ships are.",
    rules: { notes: [['info', 'Darkness: only what is lit can be targeted'], ['plus', 'Beacons and Lumen Wells light the dark'], ['info', 'Flare and Sunfall light up the dark']] },
  },
  blackharbour: {
    speaker: QUIST,
    briefing:
      "Black Harbour, Warden: the Institute's ships, Sato's printing presses, and forty thousand people who have not seen the sun in five days. My grandmother walked two hundred thousand people across the Delta causeway and burned it behind her. Forty thousand should be easier.\n\nThe harbour splits the town. The shards are coming along the north quay, up the east road, and over the one bridge across the water, and the water carries no light at all. Whatever crosses it in the dark arrives at your guns unseen. Light that bridge.\n\nSato is printing the Countersong into Lumen glass. Every page needs another hour.\n\nHold for 16 waves.",
    debrief:
      "The harbour is ours, and the first pages are printed.\n\nSato played the opening bars through the harbour lights. For about three seconds every shard in the bay stopped moving. Then they came on again, faster.\n\nIt is not enough to play the song, he says. The Choir has to hear it all at once, from somewhere it is listening.",
    rules: { notes: [['minus', 'Dark water: light the bridge'], ['minus', 'Three roads in']] },
  },
  lanternline: {
    speaker: SATO,
    briefing:
      "During the Dimming, the caravans crossed the dark between cities by following a chain of beacon towers. People called it the Lantern Line, and the Corps took its name.\n\nThe Line runs through these hills, and the Choir has been putting it out one tower at a time. A few of the old beacons are still burning, barely. Repair them, power them, and the Line will light the whole valley for you.\n\nWhile the Line holds, I can play the Countersong down its whole length, every beacon singing at once. If anything out there is listening, it will hear us. I need 18 waves.",
    debrief:
      "The Line is burning end to end for the first time in thirty years. You can see it from the coast.\n\nAnd something answered. Not the Choir: a voice on the Synod band, Warden. It was Vane.\n\nShe said: \"If you want it to listen, bring your song to my Vigil. I will show you where it is listening.\"",
    rules: { notes: [['plus', 'The old beacons still stand, damaged'], ['info', 'Repair and power them']] },
  },
  vigil: {
    speaker: VANE,
    briefing:
      "Warden. You know who I am, so I will not waste your night.\n\nI believed the Choir was coming home to forgive us. I built the Synod on that, and when the Starfall came I led it to your wells myself. Then the sky went out, and I heard what it was really singing. It is coming home, but it is starving, and what it is growing in the dark is not a homecoming. It is a mouth. We call it the Umbra.\n\nMy Vigil stands where the Choir listens closest. Hold it. The Choir will send one of its Leviathans first, and then the Umbra. Its shadow puts out every light beneath it, even your towers' lamps; only your frame's Flare or a Sunfall will show it to your guns. When it falls I will give your Doctor the one thing he does not have: where to sing.\n\nFour roads, 20 waves.",
    debrief:
      "The Umbra is broken, and there is a grey edge on the sky over my Vigil, the first in a week. Here is my half of the bargain.\n\nThe Choir is building itself a body in the Glass Wilds, a crown of crystal where the Afterlight has been drawn down to the ground. That is where it listens. That is where your Doctor has to sing.\n\nMy hardliners have dug in on every road to it. They stopped answering to me the night I answered you. Your Marshal says you are not defending any more. Good. Neither am I.",
    rules: { notes: [['minus', 'A Glass Leviathan comes first'], ['minus', 'Boss: the Umbra eclipses light'], ['info', 'Flare or Sunfall reveals the Umbra'], ['minus', 'Four roads, all at once']] },
  },

  // ============================================================== ACT V · COUNTERSONG
  firststrike: {
    speaker: QUIST,
    briefing:
      "Since the first Starfall we have stood and held. Now it is our turn to walk the roads.\n\nThe Synod have a stronghold on the first road to the Crown, with Thornspires, a Hymn Pylon, a Cantor Bunker, and the Synod Core at the far end. Break the Synod Core and the road is ours.\n\nRaise squads and put them on a lane inside your field; push Relays forward to put them closer to the fight. Bastions take the fire, Rangers kill swarms, Breakers out-range every Synod tower, and Mender Drones and Aegis Plates keep the column alive.\n\nThe shards still walk the other way, toward your Spire. Keep some towers at home.",
    debrief:
      "The Synod Core is down and the first road is open.\n\nSato rode in behind your column with the first pages of the Countersong in a crate, holding it on his knees the whole way like a baby. He says he has never felt safer. I think he was lying, but it was kind of him to say.",
    rules: { notes: [['info', 'Attack: break the Synod Core'], ['info', 'ASSAULT tab: pick a squad, click a lane'], ['info', 'Squads deploy inside your power field'], ['plus', 'Steady income from home']] },
  },
  glasswall: {
    speaker: QUIST,
    briefing:
      "The Glass Wall is a line of Synod fortifications grown straight out of shard crystal. Two lanes run through it, with defences in depth and the Synod Core behind them. Watch the Refractowers: each beam jumps on to two more squads standing close by.\n\nThe Wall heals itself. Any Synod tower you destroy grows back after a while, unless your squads are standing on the ground where it fell. Break the Wall and hold the breach, or you will be breaking it again.\n\nVane has sent us the Wall's schematics. There is one Hymn Pylon behind the first line, and inside its song your squads crawl and bleed. Break it early.",
    debrief:
      "The Wall is down, and it stayed down.\n\nVane came through the breach an hour later, on foot and alone, and asked for Sato by name. They have been in his workshop ever since, writing the Countersong together. I have put a guard on the door. I have not decided which of them he is guarding.",
    rules: { notes: [['minus', 'Synod towers regrow unless you hold the ground'], ['minus', 'Refractower beams jump between squads']] },
  },
  spireroad: {
    speaker: VANE,
    briefing:
      "This road leads to the Crown, Warden. I walked it as a pilgrim a hundred times, back when it led to nothing but a place where the light came down.\n\nThe Choir-sworn hold all of it: the hardliners of my Synod, who believe the Choir should have its body whatever the price. They have built more on this road than anywhere else, and they will regrow it as fast as you can break it.\n\nDr. Sato and I have finished the Countersong. Your Lantern Core can play it, but only the Crown can carry it to every shard at once, so the Core has to be inside the Crown when it sings. Captain Kestrel is bringing it up the road behind you, and the Choir-sworn stand in the way.\n\nThey were my people. Go through them anyway.",
    debrief:
      "The road is open, all the way to the Crown.\n\nYou can see it from here, Warden: a mountain of light, taller than Halcyon's spire, with the whole sky turning around it. I used to kneel on this ridge and call it beautiful. It still is.\n\nRen is checking the Countersong one last time. I have nothing left to add to it.",
    rules: { notes: [['minus', 'The road is fortified end to end'], ['minus', 'Fast regrowth']] },
  },
  crown: {
    speaker: SATO,
    briefing:
      "I have waited forty years to apologise to something, Warden. It is over that ridge.\n\nThe Crown is the Choir's new body, grown from every light that has fallen on the Wilds. It will defend itself with everything it has: towers on every approach, the Umbra and the Swarm-Queen made again, and every shard in the Wilds walking at the Lodestar. The Crown itself outreaches even a Breaker, so send Bastions and Aegis Plates in with them.\n\nWe have not come to kill it. Crack its shell, and Kestrel will drive the Lodestar in behind your squads with the Core aboard, and Vane and me with it. When the Core is inside, we sing.\n\nOpen the Crown, Warden. We will do the rest.",
    debrief:
      "We sang it at dawn.\n\nThe Core played it into the Crown's heart, and the Crown carried it out through every piece of the Afterlight at once. For a long time nothing happened. Then the shards stopped, all across the world, and knelt in the Lumen fields and went quiet.\n\nThe Afterlight is back in the sky tonight, gold now, not violet. It is listening, Warden. I can hear it humming the second line back to us. Vane has stayed up there with it. She says someone ought to learn the words.\n\nThe wells are still burning, Lamplighter. We did not silence it this time. We answered it.\n\nGo home, Warden. Thank you.",
    rules: { notes: [['info', 'Break the Crown open'], ['minus', 'The Crown outranges Breakers'], ['minus', 'The Umbra and the Swarm-Queen return']] },
  },
};
