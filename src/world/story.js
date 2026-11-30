// The words of IRON PERIMETER: AFTERLIGHT, by operation id: speaker, briefing, debrief and the
// rule notes shown on the briefing card. Forty years after the Silence Engine.
const QUIST = 'MARSHAL INES QUIST · LANTERN CORPS';
const SATO = 'DR. REN SATO · LUMEN INSTITUTE';
const KESTREL = 'CPT. OTO KESTREL · ARK-CRAWLER LODESTAR';
const VANE = 'TAMSIN VANE · FIRST CANTOR · INTERCEPTED';
const VANE2 = 'TAMSIN VANE · FIRST CANTOR';

export const STORY = {
  // ============================================================== ACT I · STARFALL
  lamplight: {
    speaker: QUIST,
    briefing:
      "Warden, the sky is falling. That is not a figure of speech.\n\nForty minutes ago pieces of the Afterlight came down over the eastern Lamplands, and what landed got up and walked. The farmers are calling them shards. They are glass and light, they move like animals, and they are heading for the Lumen wells outside Halcyon.\n\nYou have a Warden frame, a Lantern spire and whatever we can bring forward. Remember the rule: a tower only works inside a powered field. The spire powers what is close; Relay Pylons carry the field further out, as long as each one stands inside a field that is already lit. Click your frame to command it, G for Flare, B for Bulwark.\n\nHold the road for 12 waves.",
    debrief:
      "The road held, and the wells are still burning.\n\nThe Institute has a man who wants to look at what you broke. Dr. Ren Sato is eighty-three years old and built the Silence Engine, and he has driven out to the orchards in the middle of the night. He says he has heard this before.",
    rules: { notes: [['info', 'The Warden: click to command · G Flare · B Bulwark'], ['info', 'Towers work only inside a powered field'], ['plus', 'Relay Pylons extend the field']] },
  },
  orchard: {
    speaker: SATO,
    briefing:
      "Warden. Sato. Forgive an old man for skipping the pleasantries.\n\nThe Glass Orchard is the oldest Lumen grove in the country. It grew out of the scar of a dead Viridium seam, the year the lights came back. Tonight the shards are coming for it from two directions, and some of them have learned to fly. Halo Batteries will find the flyers; Sun Mortars will reach the column on the far road.\n\nA Lumen Reactor powers a field wherever you build it, no relay needed. And when a Splinter breaks, it breaks into three more shards. Kill them in the open, not at your gates.\n\nGive me 15 waves among the trees. I want to listen.",
    debrief:
      "You saved the orchard, and I recorded every second of it.\n\nWarden, the shards are singing. It is very faint, a harmonic buried in the light, but I know that song. I spent the best years of my life trying to silence it.\n\nI am going to Wick to check my old recordings against tonight's. Marshal Quist says the shards are already on the river road.",
    rules: { notes: [['info', 'New: Halo Battery, Sun Mortar, Lumen Reactor'], ['info', 'Wisps fly; Splinters burst into motes']] },
  },
  wick: {
    speaker: QUIST,
    briefing:
      "Wick is a river town with two bridges and nowhere to fall back to, so we hold it here.\n\nWe are seeing new shards: Prism Walkers armoured in thick crystal, Refractors that throw a shield over everything near them, and Choir Menders that knit the others back together. Arc Prisms chain lightning through crystal, and the shards conduct it beautifully. Kill the Menders first.\n\nEvery tower can now take a Mk III mastery. At the third upgrade you choose between two forms, so choose for the fight in front of you.\n\nThree roads, two bridges, 18 waves. Sato is in the town hall with his recordings. Keep him breathing.",
    debrief:
      "Wick stands, and Sato has his answer, though he will not give it to me yet.\n\nSomething else has come up. We picked up a broadcast on the old Synod band, on a loop, all night. It is Tamsin Vane, the First Cantor, and she is telling the Lamplands to put out their lights and kneel.\n\nShe is calling the shards the homecoming, and the next thing she named was Halcyon.",
    rules: { notes: [['info', 'New: Arc Prism and Mk III masteries'], ['info', 'Refractors shield; Choir Menders heal']] },
  },
  halcyon: {
    speaker: QUIST,
    briefing:
      "Halcyon is burning.\n\nThe Cantor Synod came in behind the Starfall: their Hymnal carriers dropping shards at our gates, Zealot walkers in bone and brass with crystal cannon. Vane used to be one of us. She was a Lantern engineer who spent twenty years on the Halcyon grid, and she knows where every relay is.\n\nUnder the spire is the Lantern Core, the largest Lumen heart in the world. It lights every city in the Lamplands. Something enormous is coming for it. Our scouts call it the Choirmother, and it gives birth as it walks.\n\nYou have the Sunspear now. Hold the core for 20 waves, Warden. There is nothing behind you.",
    debrief:
      "The Choirmother is dead and the spire still stands, but we cannot hold Halcyon. There is no part of it left to hold.\n\nWe are taking the Lantern Core with us. Captain Kestrel's Ark-Crawler can carry it, slowly, across the Dimlands to the coast at Saltreach, where the Institute can protect it.\n\nVane broadcast once more as the Choirmother fell. All she said was: \"You cannot carry a sun.\"",
    rules: { notes: [['info', 'New: Sunspear'], ['minus', 'The Cantor Synod joins the attack'], ['minus', 'Boss: the Choirmother']] },
  },

  // ============================================================ ACT II · THE LONG HAUL
  exodus: {
    speaker: KESTREL,
    briefing:
      "Warden! Oto Kestrel, master of the Ark-Crawler Lodestar, the ugliest and finest land-ship ever built. The Lantern Core is aboard, all of it, and it is heavy.\n\nHere is how this works. I park and you dig in. When the waves at a stop are beaten, I drive on to the next one, and the Core's field comes with me. Anything you sell while I am rolling gets packed up and loaded, with a full refund, so do not leave good towers behind for the shards.\n\nThe shards are not walking our road. They are coming straight across country at the Core, from every side. Build where they will cross, not where the road is.\n\nFour stops, 12 waves. Let's go home.",
    debrief:
      "Four stops, no losses, and the Core is singing in its cradle like nothing happened. My crew are calling you the Lamplighter.\n\nBad news from the scouts. The only road to Saltreach crosses the Dimlands, the dead country where the old Viridium front was. Nothing grows there. And something new is waiting for us in the fog.",
    rules: { notes: [['info', 'The base rides the Ark-Crawler'], ['plus', 'Sell while it moves: full refund'], ['minus', 'Shardborn cross open ground to hunt it']] },
  },
  dimlands: {
    speaker: SATO,
    briefing:
      "The Dimlands, Warden. When the Silence Engine fired, every Viridium seam in the world died at once. This was the richest stretch of them, so it died hardest. Ten years of dark, the old people call it the Dimming. This is where it began.\n\nThe shards here have adapted. We are calling them Dimmers. They swallow light. A Dimmer near a tower jams it, and a Dimmer near a Relay or Reactor cuts the field, and everything that field was feeding goes dark. Keep your grid redundant: two paths to every tower.\n\nFive stops, 14 waves. I will be aboard the Lodestar, listening.",
    debrief:
      "We are through the Dimlands.\n\nSomething happened at the fourth stop that I need to tell you about. When the Dimmers died, the dead crystal around them lit up for a moment, a faint green, the colour of Viridium. Dead seams do not light up, Warden. In forty years I have never seen it happen.\n\nThe road ahead runs through Ashfall Valley. I fought there once, a very long time ago.",
    rules: { notes: [['minus', 'Dimmers jam towers and cut power fields'], ['info', 'Five stops']] },
  },
  oldashfall: {
    speaker: SATO,
    briefing:
      "This is Ashfall, Warden. Forty years ago this valley was the front. Major Varga's command post stood on that ridge. I was a lieutenant in Signals, and I heard the Choir for the first time in this valley, under the enemy's radio traffic, like voices singing just out of earshot.\n\nThe old towers are still here, rusted into the hills. The Lodestar will cross the river at the old crossing. That is the only bridge, and every shard on this side of the valley will try to take it.\n\nNew shards are coming up out of the ground: Phasers, which dive under the earth and surface behind your line. Watch the long gaps between your towers.\n\nFour stops, 14 waves.",
    debrief:
      "We crossed. The old crossing held one more time.\n\nI went up to the ridge while the crew refuelled. The ground there is humming, Warden, very faintly, in the same key as the shards. Lumen grows wherever Viridium died, and the shards fall wherever Lumen grows. I keep telling myself that is a coincidence.\n\nKestrel says the coast is two days away, and something is following us.",
    rules: { notes: [['info', 'The original game’s first battlefield'], ['minus', 'Phasers dive under the ground'], ['minus', 'One bridge over the river']] },
  },
  kestrel: {
    speaker: KESTREL,
    briefing:
      "Warden, it is following us, and it is the size of a town.\n\nThe scouts call it the Glass Leviathan, a land-ship of crystal with a mouth. It has been pacing us for two days, and now it is closing. Ahead of it the Synod are planting Siege Obelisks, which stop out of reach and shell whatever they can see. Kill them before they plant, or out-range them with Sun Mortars.\n\nThe coast is five stops away. Saltreach has the walls and the Institute has the guns. Get me there, and get the Core there, and I will never complain about the speed limit again.\n\nFive stops, 16 waves. Run.",
    debrief:
      "We made Saltreach with a Leviathan's tooth stuck in the rear plating, which I am keeping.\n\nThe Core is safe behind the sea walls. Sato did not come to the celebration. He went straight to his observatory, out across the salt flats, and he took my best scanners.\n\nHe left a message for you, Warden. It just says: \"I think I know what they are. Come quickly, and bring the Core.\"",
    rules: { notes: [['minus', 'Siege Obelisks stop and bombard'], ['minus', 'Boss: the Glass Leviathan']] },
  },

  // ============================================================ ACT III · OPEN GROUND
  saltflats: {
    speaker: QUIST,
    briefing:
      "The Salt Flats, Warden. Two hundred kilometres of nothing, white as bone and flat as a table, with Sato's observatory on the far side. There are no roads out here and nothing to stop the shards walking straight at you.\n\nSo you build the road for them. Out here the shards take the shortest way to the Core, and every tower you build is a wall they must walk around. Make that walk long, and make it pass your guns. But you cannot shut them out completely: if they are left no way through, they will break through anything, so the field will not let you seal it.\n\nThe Institute has sent Beacons: towers of steady Lantern light that slow every shard inside them. A slow maze is a long maze.\n\nKestrel's Lodestar is parked with the Core aboard. 15 waves.",
    debrief:
      "That was beautiful work, Warden. From the air your maze looked like a circuit diagram, and the shards ran it exactly as you drew it.\n\nSato has sent a route to the observatory: across Hollowfield, then over the Meridian. He has not said what he found. He just keeps asking how far away we are.",
    rules: { notes: [['info', 'Open ground: no roads'], ['info', 'Your buildings shape their path'], ['minus', 'You cannot seal every way through'], ['plus', 'New: the Beacon slows shards']] },
  },
  hollowfield: {
    speaker: QUIST,
    briefing:
      "Hollowfield is a basin of old craters. They were Silence Engine test sites, forty years ago. Sato says the craters are dead ground, and the shards treat them like walls.\n\nWe are parked in the middle of the basin, and they are coming from all four sides at once. You will need four mazes, and they all end at the Core.\n\nThe Dimmers and Phasers have followed us onto the salt. A Phaser underground does not care about your walls, so keep guns at the centre.\n\nHold for 16 waves.",
    debrief:
      "Hollowfield is clear.\n\nOne more thing, Warden. The Synod have stopped broadcasting. Vane has not said a word since Halcyon. My intelligence people think she is moving. I think she is listening, the same way Sato is.",
    rules: { notes: [['minus', 'Attacks from four sides'], ['minus', 'Dimmers and Phasers on the salt']] },
  },
  meridian: {
    speaker: SATO,
    briefing:
      "The Meridian, Warden. This is where the Afterlight touches the ground. On a clear night you can watch it fall here like rain, and every piece that lands gets up.\n\nThey will come from five directions, including straight across the plain from the west, where it never stops falling. The Synod's Obelisks are already planted on the ridges.\n\nI need the Core to be here, at the centre of the Meridian, while I take one measurement. Twenty minutes. I am sorry I cannot tell you why yet. If I am wrong, I will tell you that too.\n\nHold for 18 waves.",
    debrief:
      "I am not wrong.\n\nBring the Core to the observatory, Warden, and I will show you. Quist should hear it as well, and Kestrel, and anyone else who is going to fight for what comes next.",
    rules: { notes: [['minus', 'Five directions of attack'], ['minus', 'Heavy Starfall']] },
  },
  observatory: {
    speaker: SATO,
    briefing:
      "Forty years ago I built a machine to kill a song, and I thought it worked.\n\nIt did not kill anything, Warden. The Silence Engine drove the Choir out of the crystal and up into the sky. The Afterlight is the Choir, in exile, and it has been hanging over us every night since. Lumen is the old seam growing back. The Choir is coming home, and it wants a body.\n\nVane is right about one thing. The Silence was a murder, and I committed it.\n\nThe Choir knows we have heard it. It is sending everything, and its Swarm-Queen with it. I need 20 waves of recording at full resolution. After that, I will need to start writing.",
    debrief:
      "We have the whole song.\n\nI know what it wants now. It does not hate us. It is hungry, the way a child is hungry. It wants to be whole again, and Lumen is the only body it can grow.\n\nThen, an hour ago, the Afterlight went out. Every light in the sky, all at once. The Choir has pulled its light in.\n\nIt is not falling any more, Warden. It is coming down.",
    rules: { notes: [['info', 'The truth about the Afterlight'], ['minus', 'Boss: the Swarm-Queen']] },
  },

  // ============================================================ ACT IV · THE LONG NIGHT
  eclipse: {
    speaker: QUIST,
    briefing:
      "It has been dark for nine hours, Warden, and the sun has not risen. The Choir has pulled the Afterlight in around the world like a coat.\n\nIn the dark the shards are hard to see, and what you cannot see, you cannot hit. Our towers can only target a shard standing in light. The spire, every tower's own lamp, your frame's lamp, the Lumen wells: they all make light. Beacons make a great deal of it, and the shards in it slow down and lose their tricks.\n\nFlare lights up everything around you. Use it.\n\nThis is Saltreach's landward road. Hold for 15 waves.",
    debrief:
      "Still dark. Still holding.\n\nSato has been writing all night. He says the only thing that answers a song is another song. He calls it the Countersong: a pattern played through the Lantern Core, loud enough for the whole Choir to hear, that gives it something other than hunger.\n\nHe needs time, and we need Black Harbour, where the Institute ships are.",
    rules: { notes: [['info', 'Darkness: only what is lit can be targeted'], ['plus', 'Beacons and Lumen wells light the dark'], ['info', 'Flare lights up the dark']] },
  },
  blackharbour: {
    speaker: QUIST,
    briefing:
      "Black Harbour, Warden: the Institute's ships, Sato's printing presses, and forty thousand people who have not seen the sun in two days.\n\nThe harbour splits the town. The shards are coming down both quays and across the north bridge, and the water carries no light at all. Whatever crosses it in the dark arrives at your guns unseen. Light the bridges.\n\nSato is printing the first lines of the Countersong into Lumen glass. Every page needs another hour.\n\nHold for 16 waves.",
    debrief:
      "The harbour is ours, and the first pages are printed.\n\nSato played the opening bars through the harbour lights. For about three seconds every shard in the bay stopped moving. Then they came on again, faster.\n\nIt is not enough to play the song, he says. The Choir has to hear it all at once, from somewhere it is listening.",
    rules: { notes: [['minus', 'Dark water: light the bridges']] },
  },
  lanternline: {
    speaker: SATO,
    briefing:
      "After the Dimming, the caravans crossed the dark between cities by following a chain of beacon towers. People called it the Lantern Line. The Corps was named after it.\n\nThe Line runs through these hills, and the Choir has been putting it out one tower at a time. A few of the old beacons are still burning, barely. Repair them, power them, and the Line will light the whole valley for you.\n\nWhile the Line holds, the Countersong can be relayed down it to the coast. I need 18 waves to send it.",
    debrief:
      "The Line is burning end to end for the first time in forty years. You can see it from the coast.\n\nAnd someone answered the Countersong down the Line. A voice on the Synod band, Warden. It was Vane.\n\nShe said: \"If you want it to listen, bring it to my Vigil. I will show you where it is listening.\"",
    rules: { notes: [['plus', 'The old beacons still stand, damaged'], ['info', 'Repair and power them']] },
  },
  vigil: {
    speaker: VANE,
    briefing:
      "Warden. You know who I am, so I will not waste your night.\n\nI believed the Choir was coming home to forgive us. I built the Synod around that, and I sent the Starfall into the Lamplands myself. I was half right. It is coming home, but it is starving, and what it is growing in the dark is not a homecoming. It is a mouth. It calls itself the Umbra.\n\nMy Vigil stands where the Choir listens closest. Hold it until the Umbra comes, and break it. Its shadow puts out every light beneath it, so you will be fighting blind. When it falls I will give your Doctor the one thing he does not have: where to sing.\n\nFour roads, 20 waves. I am sorry.",
    debrief:
      "The Umbra is broken, and the sky over the Vigil has a grey edge, the first in four days.\n\nVane kept her word. The Choir is building itself a body in the Glass Wilds, in a vast crown of crystal where the Afterlight has been drawn down to the ground. That is where it listens. That is where the Countersong has to be sung.\n\nThe Synod hardliners have dug in on every road to the Crown, and they no longer answer to Vane. Quist is calling it Countersong. We are not defending any more, Warden. We are going in.",
    rules: { notes: [['minus', 'Boss: the Umbra eclipses light'], ['minus', 'Four roads, all at once']] },
  },

  // ============================================================== ACT V · COUNTERSONG
  firststrike: {
    speaker: QUIST,
    briefing:
      "Since the first Starfall we have stood and held. Now it is our turn to walk the roads.\n\nThe Synod have a stronghold on the first road to the Crown, with Thornspires, a Hymn Pylon, a Cantor Bunker, and the Synod Core at the far end. Break the Core and the road is ours.\n\nBuild squads from the ASSAULT tab and click a lane to send them in. They can only deploy inside your power field, so push Relays forward up the lane to deploy closer to the fight. Bastions take the fire, Rangers kill swarms, Breakers out-range every Synod tower, and Mender Drones and Aegis Plates keep the column alive.\n\nThe shards still walk the other way, toward your spire. Keep some towers at home.",
    debrief:
      "The Core is down and the first road is open.\n\nSato rode in behind your column with the Countersong in a crate, holding it on his knees the whole way like a baby. He says he has never felt safer. I think he was lying, but it was kind of him to say.",
    rules: { notes: [['info', 'Attack: break the Synod Core'], ['info', 'Squads deploy inside your power field'], ['plus', 'Steady income from home']] },
  },
  glasswall: {
    speaker: QUIST,
    briefing:
      "The Glass Wall is a line of Synod fortifications grown straight out of the Shard crystal. Two lanes run through it, with defences in depth and the Core behind them.\n\nThe Wall heals itself. Any Synod tower you destroy grows back after a while, unless your squads are standing on the ground where it fell. Break the Wall and hold the breach, or you will be breaking it again.\n\nVane has given us the Wall's schematics. Hit the Hymn Pylons first. They are what keeps the Wall singing.",
    debrief:
      "The Wall is down, and it stayed down.\n\nVane came through the breach on foot an hour later, alone, and asked to speak to Sato. They have been in his workshop ever since: the man who built the Silence Engine and the woman who worshipped what it exiled, writing the Countersong together.",
    rules: { notes: [['minus', 'Synod towers regrow unless you hold the ground']] },
  },
  spireroad: {
    speaker: VANE2,
    briefing:
      "This road leads to the Crown, Warden. I walked it as a pilgrim a hundred times.\n\nThe Choir-sworn hold all of it: the hardliners of my Synod, who believe the Choir should have its body whatever the price. They have built more on this road than anywhere else, and they will regrow it as fast as you can break it.\n\nDr. Sato and I have finished the Countersong. It needs the Crown's own voice to carry it, so we have to stand inside the Crown to sing it, and the Choir-sworn stand in the way.\n\nThey were my people. Go through them anyway.",
    debrief:
      "The Spire Road is open, all the way to the Crown.\n\nFrom here you can see it, Warden, a mountain of light where the Afterlight has come down to the ground and grown into a crown taller than Halcyon's spire. The whole sky is turning around it.\n\nSato is checking the Countersong one last time. Vane is standing beside him, saying nothing at all.",
    rules: { notes: [['minus', 'The road is fortified end to end'], ['minus', 'Fast regrowth']] },
  },
  crown: {
    speaker: SATO,
    briefing:
      "This is the end of the road, Warden.\n\nThe Crown is the Choir's new body, grown out of every falling light of the last forty years. It will defend itself with everything it has: towers on every approach, the Umbra and the Swarm-Queen made again, and every shard in the Wilds walking at your spire.\n\nVane and I will carry the Countersong into the Crown's heart behind your squads. When the Crown breaks open, we sing.\n\nForty years ago I silenced this voice, and that was a murder. Tonight we are going to answer it.\n\nBreak the Crown.",
    debrief:
      "We sang it at dawn.\n\nThe Countersong went into the Crown's heart and out through every piece of the Afterlight at once. For a long time nothing happened. Then the shards stopped, all across the world, and they knelt in the Lumen fields and went quiet.\n\nThe Afterlight is back in the sky tonight. It is gold now, not violet. Sato says it is listening, and humming the second line back to us.\n\nWe did not silence it this time, Warden. We answered it.\n\nStand down, and thank you.",
    rules: { notes: [['info', 'The finale: break the Crown'], ['minus', 'The Umbra and the Swarm-Queen return']] },
  },
};
