// Battle orchestration: world, economy, power, waves, interaction modes.
import * as THREE from 'three';
import { Level, T, TILE } from '../world/level.js';
import { THEMES } from '../world/maps.js';
import { Terrain } from '../world/terrain.js';
import { Environment, createWater } from '../world/environment.js';
import { Props } from '../world/props.js';
import { buildHQ } from '../models/structures.js';
import { buildUnitModel, UNIT_BUILDERS } from '../models/units.js';
import { buildTowerModel } from '../models/towers.js';
import { STRUCTURE_BUILDERS } from '../models/structures.js';
import { createHologramMaterial, createModelMaterial, globalUniforms } from '../core/materials.js';
import { RTSCamera } from '../core/camera.js';
import { Effects } from '../fx/effects.js';
import { Weather, RouteMarkers, Headlights } from '../fx/ambient.js';
import { NightLights } from '../world/nightlights.js';
import { InfantryRenderer } from './infantry.js';
import { Enemy } from './enemy.js';
import { Building } from './building.js';
import { Hero } from './hero.js';
import { PowerGrid } from './grid.js';
import { Darkness } from './dark.js';
import { Convoy, CrawlerGuns } from './convoy.js';
import { Offense, SQUADS } from './offense.js';
import { Weapons } from './weapons.js';
import { Powers } from './powers.js';
import { BUILDINGS, DIFFICULTY, ENEMIES, ARSENALS, totalCost } from './defs.js';
import { generateWaves, hpScale, summarize } from './waves.js';
import { TechState, OVERDRIVE_OP } from './tech.js';
import { clamp, damp, rand, touchUI, haptic } from '../core/util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _ray = new THREE.Ray(), _ndc = new THREE.Vector2();

export class Game {
  constructor(app, mapDef, difficulty = 'veteran', opts = {}) {
    this.app = app;
    this.audio = app.audio;
    this.def = mapDef;
    this.diffKey = difficulty;
    this.diff = DIFFICULTY[difficulty];
    this.endless = !!opts.endless || mapDef.mode === 'offense'; // Countersong runs until the Core falls
    this.listeners = {};
    this.time = 0;
    this.phase = 'loading';
    this.speed = 1;
    this.paused = false;
    this.storm = 0;
    this.orbitalCharge = 0;
    this.powerScale = 1;
    this.messages = [];
    this.stats = { kills: 0, built: 0, lost: 0, earned: 0, spent: 0, leaked: 0, start: 0 };
    this.rules = mapDef.rules || {};
    // which army you command; buildings the ground cannot take (torpedoes with no sea lanes, tidal
    // generators with no water, extractors with no crystal) are left out unless a map rule bans them by name
    const A = ARSENALS[mapDef.arsenal || 'lantern'];
    const sea = !!mapDef.lanes?.length, ore = !!mapDef.crystals?.length;
    const wet = sea || ((!!mapDef.water?.length || !!mapDef.islands?.length) && !THEMES[mapDef.theme]?.frozen); // no turbines in ice
    const fits = (t) => this.isLocked(t) || !((BUILDINGS[t].navalOnly && !sea) || (BUILDINGS[t].nearWater && !wet) || (BUILDINGS[t].nearCrystal && !ore));
    this.arsenal = { defense: [...A.defense, ...(mapDef.addDefense || [])].filter(fits).filter((t) => !mapDef.towers || mapDef.towers.includes(t)), support: A.support.filter(fits) };
    this.tech = new TechState(this);
    // Mk IV Overdrive kits arrive with Act II
    this.overdrive = (mapDef.n || 1) >= OVERDRIVE_OP;
  }

  /** From Act III (twenty years on) the story addresses the player as Commodore. */
  get commodore() {
    return (this.def.n || 1) >= 9;
  }
  /** Map rules can take structures off the table (with an in-world reason). */
  isLocked(type) {
    return !!this.rules.lock?.[type];
  }
  /** True when a buildable structure in this operation's arsenal fills the role (power, income, uplink). */
  hasRole(role) {
    return [...this.arsenal.defense, ...this.arsenal.support].some((t) => BUILDINGS[t].role === role && !this.isLocked(t));
  }
  /** The arsenal's anti-aircraft towers, for hints ("Vulcan Nests and Hydra SAM Sites"). */
  get antiAirNames() {
    const n = this.arsenal.defense.filter((t) => BUILDINGS[t].air && !this.isLocked(t)).map((t) => BUILDINGS[t].name + 's');
    return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || 'anti-air towers';
  }
  /** Tower names for tips, by role, in the arsenal this operation uses. */
  get arsenalNames() {
    const modern = this.arsenal.defense.includes('coil');
    return modern
      ? { modern, fire: false, fast: 'Coilguns or Storm Pylons', heavy: 'Pulse Lasers and Rail Batteries', long: 'Plasma Mortars, Harpoons or Pulse Lasers' }
      : { modern, fire: true, fast: 'Vulcans or Infernos', heavy: 'Lance Spires and Bulwark Cannons', long: 'Thumpers, Lances, Hydras or a Railgun' };
  }
  /** Income tip for whichever income building this arsenal uses (skipped when it is locked). */
  econHint() {
    const t = this.arsenal.support.find((k) => BUILDINGS[k].role === 'income');
    if (!t || this.isLocked(t)) return;
    const d = BUILDINGS[t];
    this.hint('econ', `TIP: ${d.name}s ${d.nearWater ? 'built on the shoreline, next to water,' : 'next to crystal fields'} generate steady income.`);
  }
  /** Name of the arsenal's power building and its power-hungry towers, for hints. */
  get powerNames() {
    const all = [...this.arsenal.defense, ...this.arsenal.support];
    const plant = all.find((t) => BUILDINGS[t].role === 'power');
    const hungry = this.arsenal.defense.filter((t) => BUILDINGS[t].needsPower).map((t) => BUILDINGS[t].name + 's');
    return { plant: BUILDINGS[plant].name + 's', key: BUILDINGS[plant].hotkey, hungry: hungry.join(' / ') };
  }
  powerLocked(key) {
    if (key === 'orbital' && !this.arsenal.support.includes('uplink')) return true;
    return !!this.rules.lockPowers?.[key];
  }

  on(evt, fn) {
    (this.listeners[evt] ||= []).push(fn);
  }
  emit(evt, data) {
    for (const fn of this.listeners[evt] || []) fn(data);
  }

  /** Build everything (call with progress callback). */
  async load(textures, progress = () => {}) {
    const app = this.app;
    const tick = () => new Promise((r) => setTimeout(r, 0));
    progress(0.05, 'Surveying terrain');
    await tick();
    this.level = new Level(this.def);
    const L = this.level;
    this.scene = new THREE.Scene();
    this.cam = new RTSCamera(innerWidth / innerHeight);
    this.cam.setBounds(L.bounds, 2);
    this.cam.heightAt = (x, z) => L.terrainHeight(x, z);
    progress(0.3, 'Rendering environment');
    await tick();
    this.env = new Environment(app.renderer.renderer, this.scene, L.theme, L.bounds);
    this.env.setShadowSize(app.renderer.q.shadow);
    this.terrain = new Terrain(L, textures.detail);
    this.scene.add(this.terrain.mesh);
    this.water = createWater(L, this.terrain, textures.detail);
    this.scene.add(this.water);
    progress(0.5, 'Deploying scenery');
    await tick();
    this.props = new Props(L);
    this.scene.add(this.props.group);
    if (this.def.mode === 'convoy') {
      // the Long Haul: the Ark-Crawler is the base
      this.convoy = new Convoy(this);
      this.hq = this.convoy.buildModel();
    } else if (this.def.hqModel === 'crawler' && UNIT_BUILDERS.crawler) {
      // Open Ground: the Ark-Crawler parked, the Lantern Core aboard
      const rig = buildUnitModel('crawler');
      rig.root.position.set(L.hqCenter.x, L.terrainHeight(L.hqCenter.x, L.hqCenter.z), L.hqCenter.z);
      rig.root.rotation.y = -Math.PI / 2;
      rig.root.traverse((o) => o.isMesh && ((o.castShadow = true), (o.receiveShadow = true)));
      rig.coreLight?.add(new THREE.PointLight(0xffc764, 14, 16, 1.6));
      this.hq = { root: rig.root, material: rig.material, radar: null, rig };
      this.crawlerGuns = new CrawlerGuns(this, rig);
    } else {
      if (STRUCTURE_BUILDERS.lanternspire) {
        // the Lantern Spire: the Corps' lighthouse-headquarters
        const mat = createModelMaterial();
        this.hq = { ...STRUCTURE_BUILDERS.lanternspire(1, mat), material: mat, radar: null };
        this.hq.root.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
      } else this.hq = buildHQ();
      this.hq.root.position.copy(L.hqCenter);
      this.hq.root.position.y = L.terrainHeight(L.hqCenter.x, L.hqCenter.z);
      // face the HQ gate toward the incoming road
      const last = L.routes[0].points[L.routes[0].points.length - 6];
      this.hq.root.rotation.y = Math.round(Math.atan2(last.x - L.hqCenter.x, last.z - L.hqCenter.z) / (Math.PI / 2)) * (Math.PI / 2);
    }
    this.scene.add(this.hq.root);
    this.hq.root.updateMatrixWorld(true);
    progress(0.7, 'Calibrating weapons');
    await tick();
    const q = app.renderer.q;
    this.fx = new Effects(this.scene, textures.atlas, textures.scorch, this.cam.camera, { particles: q.particles, lights: q.lights });
    this.fx.groundAt = (x, z) => L.groundHeight(x, z);
    this.fx.shake = (v) => this.shake(v);
    this.fx.onBlast = (pos, r) => this.props.blast(pos, r, this.fx);
    this.infantry = new InfantryRenderer(this.scene);
    this.weapons = new Weapons(this);
    this.powers = new Powers(this);
    this.weather = new Weather(this);
    if (L.theme.lamps) this.night = new NightLights(this, app.renderer.qualityName);
    this.holo = createHologramMaterial();
    this.ghosts = {};
    // state
    this.credits = Math.round(this.def.startCredits * this.diff.credits);
    this.maxIntegrity = this.diff.integrity;
    this.integrity = this.maxIntegrity;
    this.buildings = [];
    this.enemies = [];
    this.friendlies = [];
    this.waves = generateWaves(this.def, L.routes.map((r) => r.kind));
    this.routeMarkers = new RouteMarkers(this);
    if (L.theme.lamps) this.headlights = new Headlights(this);
    this.totalWaves = this.waves.length;
    this.waveIdx = 0;
    this.countdown = 35;
    this.spawnQueue = [];
    this.waveTime = 0;
    this.waveHpMul = 1;
    this.lowPower = false;
    this.supply = 0;
    this.demand = 0;
    this.placing = null;
    this.mode = null;
    this.selected = null;
    this.hover = { tile: null, point: null, enemy: null, building: null };
    this.placePresets();
    // the Warden: the player's own walker frame (every AFTERLIGHT operation unless a map opts out)
    this.hero = this.def.hero === false ? null : new Hero(this);
    this.grid = this.def.grid === false ? null : new PowerGrid(this);
    this.dark = this.def.dark ? new Darkness(this) : null;
    this.squads = [];
    this.synod = [];
    this.offense = this.def.mode === 'offense' ? new Offense(this) : null;
    this.heroSelected = false;
    // camera start: look at HQ, then sweep
    this.cam.jumpTo(L.hqCenter.x * 0.5, L.hqCenter.z * 0.5, 62);
    progress(0.85, 'Compiling shaders');
    await tick();
    app.renderer.setBloom(L.theme.bloom);
    app.renderer.setLens(L.theme.lens);
    app.renderer.setScene(this.scene, this.cam.camera);
    app.renderer.renderer.toneMappingExposure = L.theme.exposure;
    app.renderer.setGrade(L.theme.grade);
    // warm-up compile: render once with all tower types visible
    this.prewarm();
    app.renderer.renderer.compile(this.scene, this.cam.camera);
    progress(1, 'Ready');
    this.phase = 'battle';
    this.stats.start = 0;
  }

  prewarm() {
    const tmp = [];
    for (const t of ['vulcan', 'cannon', 'sam', 'arc', 'lance', 'howitzer', 'flame']) {
      const r = buildTowerModel(t, 1);
      r.root.position.set(0, -50, 0);
      this.scene.add(r.root);
      tmp.push(r.root);
    }
    this.app.renderer.renderer.compile(this.scene, this.cam.camera);
    for (const o of tmp) this.scene.remove(o);
  }

  makeShieldBubble(radius) {
    if (!this.bubbleGeo) this.bubbleGeo = new THREE.IcosahedronGeometry(1, 3);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: globalUniforms.uTime, uStrength: { value: 0 }, uHit: { value: 0 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vP = position; vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform float uTime, uStrength, uHit; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){
          float f = pow(1.0 - abs(dot(normalize(vN), vV)), 2.5);
          vec2 h = vec2(atan(vP.z, vP.x) * 6.0, vP.y * 9.0);
          vec2 g = abs(fract(h + vec2(0.5 * floor(h.y), 0.0)) - 0.5);
          float hex = smoothstep(0.38, 0.48, max(g.x, g.y));
          float wave = 0.5 + 0.5 * sin(vP.y * 10.0 - uTime * 3.0);
          float a = (f * 0.5 + hex * 0.09 * (0.4 + wave * 0.6)) * uStrength + uHit * (0.06 + f * 0.35);
          vec3 c = mix(vec3(1.0, 0.3, 0.16), vec3(1.4, 0.7, 0.4), uHit);
          if (vP.y < -0.15) a *= smoothstep(-0.35, -0.15, vP.y);
          gl_FragColor = vec4(c * a, a);
        }`,
    });
    const m = new THREE.Mesh(this.bubbleGeo, mat);
    m.scale.setScalar(radius);
    m.renderOrder = 15;
    m.frustumCulled = false;
    return m;
  }

  /** Opening flyover: sweep along the first enemy route from spawn to the HQ. */
  introFlyover(duration = 5.2) {
    const L = this.level, cam = this.cam;
    const r = L.routes[0];
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    let t = 0;
    cam.cinematic = {
      update(c, dt) {
        t += dt;
        const k = Math.min(1, t / duration);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        L.samplePath(r, r.length * (0.08 + 0.92 * e), p, d);
        const dist = 30 + 26 * e;
        const pitch = THREE.MathUtils.degToRad(38 + 14 * e);
        const yaw = c.yawGoal;
        c.camera.position.set(p.x + Math.sin(yaw) * Math.cos(pitch) * dist, p.y + Math.sin(pitch) * dist, p.z + Math.cos(yaw) * Math.cos(pitch) * dist);
        // open on the Afterlight overhead, then tilt down onto the field
        const sky = Math.max(0, 1 - t / 2.4), lift = 24 * sky * sky * (3 - 2 * sky);
        c.camera.lookAt(p.x, p.y + lift, p.z);
        if (k >= 1) {
          c.cinematic = null;
          c.target.copy(p);
          c.goal.set(p.x, 0, p.z);
          c.dist = c.distGoal = dist;
        }
      },
    };
  }

  skipIntro() {
    if (!this.cam.cinematic || this.phase !== 'battle') return false;
    const L = this.level;
    this.cam.cinematic = null;
    this.cam.jumpTo(L.hqCenter.x * 0.45, L.hqCenter.z * 0.45, 52);
    return true;
  }

  /** Slow victory orbit around the command centre. */
  victoryOrbit() {
    const c0 = this.level.hqCenter.clone();
    let a = this.cam.yaw, t = 0;
    this.cam.cinematic = {
      update(c, dt) {
        a += dt * 0.12;
        // drift low and tilt up past the Spire into the sky
        t += dt;
        const k = Math.min(1, t / 9), e = k * k * (3 - 2 * k);
        c.camera.position.set(c0.x + Math.sin(a) * 26, 16 - 11 * e, c0.z + Math.cos(a) * 26);
        c.camera.lookAt(c0.x, 1.5 + 24 * e, c0.z);
      },
    };
  }

  // ------------------------------------------------------------------ helpers
  say(key) {
    const text = this.audio.voice.say(key);
    if (text) this.emit('message', { text, key });
  }
  notify(text, kind = 'info') {
    this.emit('message', { text, kind });
  }
  /** One-time contextual tutorial hint. */
  hint(key, text) {
    this.hints ||= new Set();
    if (this.hints.has(key) || this.attract) return;
    this.hints.add(key);
    setTimeout(() => this.notify(text, 'warn'), 1800);
  }
  shake(v) {
    this.cam.addTrauma(v * (this.app.settings.shake ?? 1));
  }
  shakeAt(pos, v) {
    const d = pos.distanceTo(this.cam.target);
    const f = clamp(1 - d / (this.cam.viewRadius * 1.6), 0, 1);
    if (f > 0) this.shake(v * f);
  }
  screenFlash(v, color) {
    this.flashV = Math.max(this.flashV || 0, v * (this.app.settings.flashes === false ? 0.3 : 1));
    if (color) this.app.renderer.setGrade({ uFlashColor: color });
  }
  grade(o) {
    this.app.renderer.setGrade(o);
  }
  spend(n, silent = false) {
    this.credits -= n;
    this.stats.spent += n;
  }
  earn(n, pos, income = false) {
    this.credits += n;
    this.stats.earned += n;
    if (pos) this.emit('float', { pos: pos.clone(), text: `+$${Math.round(n)}`, kind: income ? 'income' : 'bounty' });
  }

  // ------------------------------------------------------------------ waves
  get waveNumber() {
    return this.waveIdx;
  }
  get nextWave() {
    return this.waves[this.waveIdx] || null;
  }
  nextWaveSummary() {
    const w = this.nextWave;
    return w ? summarize(w) : [];
  }

  callWave() {
    if (this.phase !== 'battle' || !this.nextWave) return;
    if (this.convoy?.moving || this.convoy?.pending) {
      this.notify('The Ark-Crawler has to reach its next stop first.', 'warn');
      return;
    }
    const bonus = Math.floor(this.countdown * 5);
    if (bonus > 0) this.earn(bonus, null);
    if (bonus > 0) this.notify(`Early deployment bonus: $${bonus}`, 'good');
    this.startWave();
  }

  startWave() {
    const w = this.waves[this.waveIdx];
    if (!w) return;
    this.waveIdx++;
    this.waveHpMul = hpScale(w.n) * this.diff.hp * (this.def.hpMul || 1) * (this.endless ? 1 + (this.waveIdx - this.def.waves) * 0.1 : 1);
    for (const gr of w.groups) {
      for (let k = 0; k < gr.count; k++) {
        this.spawnQueue.push({ t: this.waveTime + gr.delay + k * gr.spacing, type: gr.type, route: gr.route });
      }
    }
    this.spawnQueue.sort((a, b) => a.t - b.t);
    this.countdown = 0;
    this.audio.play('wave_start', { volume: 0.7 });
    this.audio.music.sting('wave');
    if (w.final) this.say('final_wave');
    else if (w.tags.includes('boss')) this.say('boss');
    if (w.tags.includes('air')) this.hint('air', `TIP: Aircraft cut across open ground. Only ${this.antiAirNames} can hit them.`);
    if (w.tags.includes('stealth')) this.hint('stealth', 'TIP: Cloaked tanks become visible when they pass close to any of your structures.');
    const has = (t) => w.groups.some((gr) => gr.type === t);
    // tips name the towers of the arsenal in use (the modern one has no flamethrower, Lance or Thumper)
    const A = this.arsenalNames;
    const BOSS_TIPS = {
      behemoth: `TIP: Behemoth Crawlers absorb enormous damage. Save your support powers and focus ${A.heavy} on them.`,
      colossus: 'TIP: The Colossus stomps out an EMP shockwave that knocks nearby towers offline, and shells your defences from long range. Spread your firepower along the road.',
      dreadnought: `TIP: The Dreadnought is an airship: only ${this.antiAirNames} can reach it. It bombs whatever it flies over and launches drone wings.`,
      matriarch: 'TIP: The Brood Matriarch regenerates when left alone and burrows to heal. Keep constant pressure on it and use splash damage on the brood.',
      herald: `TIP: The Herald is shielded until its bubble breaks${A.fire ? ' (fire ignores the shield)' : ''}. Later it pulses an EMP that disables towers near it. Hit it with everything.`,
      tidebreaker: 'TIP: The Tidebreaker shells every structure in reach with broadsides and launches skiffs as it takes damage. Rail Batteries, Pulse Lasers and torpedoes break its armour.',
      maelstrom: 'TIP: The Maelstrom rides on an air cushion over water and land. Its shield bubble protects nearby craft until it breaks, and it pulses an EMP that knocks towers offline.',
      leviathan: 'TIP: The Leviathan dives regularly. While it is under the surface only Torpedo Batteries can reach it, so ring its channel with them.',
    };
    for (const [type, tip] of Object.entries(BOSS_TIPS)) if (has(type)) this.hint('boss_' + type, tip);
    const UNIT_TIPS = {
      sapper: `TIP: Viper Sappers ram the first structure they pass and explode. Kill them on approach with ${A.fast}, and keep your towers a tile back from the road where you can.`,
      jammer: 'TIP: Choir Jammers cut the fire rate of every tower within 6 metres. Make them your first target.',
      burrower: 'TIP: Mole Borers tunnel under the road where nothing can hit them. Fast-firing towers catch them when they surface.',
      carrier: `TIP: Locust Carriers launch Hornet drones every few seconds. Bring them down quickly with ${this.antiAirNames}.`,
      brood: 'TIP: Brood Crawlers split into three Broodlings when they die. Splash weapons clean up the swarm.',
      submarine: 'TIP: Submarines dive between attacks. Underwater they can only be hit by Torpedo Batteries.',
      barge: 'TIP: Assault Barges carry two hovercraft. Sink them early or face the cargo too.',
      frigate: 'TIP: Corsair Frigates stop to shell your towers from 13 metres. Out-range them with Plasma Mortars or Harpoons, or hit them with torpedoes.',
      crab: 'TIP: Mudcrab Walkers wade through the shallows and walk up the beaches. Rail Batteries crack their shells.',
      hovercraft: 'TIP: Hovercraft ride over the water, so torpedoes pass beneath them. Coilguns, Rail Batteries and Storm Pylons make short work of them.',
    };
    for (const [type, tip] of Object.entries(UNIT_TIPS)) if (has(type)) this.hint('unit_' + type, tip);
    if (has('mender') && !this.sawMender) {
      this.sawMender = true;
      this.say('menders');
      this.hint('mender', 'TIP: Mender crawlers repair nearby units. Kill them first — set nearby towers to STRONG or FIRST targeting.');
    }
    if (has('aegis') && !this.sawAegis) {
      this.sawAegis = true;
      this.say('shields');
      this.hint('aegis', `TIP: Aegis projectors shield everything inside their bubble. Burst the bubble with heavy hits${A.fire ? '; fire damage ignores shields' : ''}.`);
    }
    if (has('mortar')) this.hint('mortar', `TIP: Mortar crawlers stop and shell your towers from 12m. Out-range them with ${A.long}.`);
    if (w.tags.includes('boss')) {
      this.audio.play('boss_horn', { volume: 0.9 });
      this.audio.music.sting('boss');
    }
    if (w.n === 2 && this.arsenal.defense.includes('silencer')) this.hint('silencer', 'TIP: A Silencer slows every Choir machine in its field, makes it take more damage, and switches off its shields, repairs, jamming and cloaking. Put it where your heavy guns already fire.');
    if (w.n === 4 && this.arsenal.defense.includes('requiem')) this.hint('requiem', 'TIP: The Requiem Cannon strips a share of its target\'s maximum armour with every shot and hunts the strongest machine in range. Keep it powered for the bosses.');
    if (w.n === 3) this.hint('upgrade', 'TIP: Select a tower to upgrade it, change its targeting, or repair it. High ground grants +15% range.');
    if (w.n === 5) this.econHint();
    else if (w.tags.includes('stealth') && !this.sawStealth) {
      this.sawStealth = true;
      this.say('stealth');
    } else if (w.tags.includes('air')) this.say('air_incoming');
    else this.say('wave_incoming');
    // wave bonus income, plus a reward for holding the perimeter
    if (w.n > 1) {
      this.earn(90 + w.n * 15, null);
      if (this.leaksThisWave === 0) {
        const bonus = 40 + w.n * 8;
        this.earn(bonus, null);
        this.notify('Perimeter held: no breaches. Bonus $' + bonus, 'good');
      }
    }
    this.leaksThisWave = 0;
    this.emit('wave', w);
  }

  spawnEnemy(type, route, opts = {}) {
    // veteran Legion units appear from wave 10 onward
    const eliteChance = Math.min(0.28, Math.max(0, (this.waveIdx - 9) * 0.018));
    const elite = !opts.noElite && !ENEMIES[type].boss && Math.random() < eliteChance;
    const e = new Enemy(this, type, route, { ...opts, hpMul: (opts.hpMul ?? this.waveHpMul) * (elite ? 1.7 : 1), bountyMul: this.diff.bounty * (this.rules.bountyMul || 1) * (elite ? 1.6 : 1), elite });
    this.enemies.push(e);
    return e;
  }

  updateWaves(dt) {
    this.waveTime += dt;
    while (this.spawnQueue.length && this.spawnQueue[0].t <= this.waveTime) {
      const s = this.spawnQueue.shift();
      this.spawnEnemy(s.type, s.route);
    }
    if (!this.spawnQueue.length) {
      // the Long Haul: once a stop's waves are beaten the Crawler drives on, and the next wave waits for it
      const cv = this.convoy;
      if (cv && !cv.moving && this.waveIdx > 0 && !this.enemies.some((e) => e.alive)) cv.onWaveCleared(this.waveIdx);
      if (cv?.moving || cv?.pending) this.countdown = Math.max(this.countdown, 8);
      if (this.nextWave) {
        if (this.countdown <= 0 && this.waveIdx > 0) this.countdown = this.rules.waveGap ?? (this.nextWave.n % 5 === 1 ? 24 : 16);
        this.countdown -= dt;
        if (this.countdown <= 0) this.startWave();
      } else if (this.endless) {
        // generate more waves
        const more = generateWaves({ ...this.def, waves: this.waves.length + 5, seed: this.def.seed + this.waves.length }, this.level.routes.map((r) => r.kind));
        this.waves.push(...more.slice(this.waves.length));
        this.countdown = 16;
      } else if (!this.enemies.some((e) => e.alive)) {
        this.victory();
      }
    }
  }

  // ------------------------------------------------------------------ power
  updatePower() {
    if (this.grid) {
      // the grid replaces supply and demand: coverage decides who is online
      this.grid.dirty = true;
      this.lowPower = false;
      return;
    }
    let supply = 0, demand = 0;
    for (const b of this.buildings) {
      if (b.state !== 'active' && !(b.state === 'building' && b.tier > 0)) continue;
      if (b.def.role === 'power') supply += b.stats.output;
      else demand += b.def.power;
    }
    this.supply = supply;
    this.demand = demand;
    const low = demand > supply;
    if (low !== this.lowPower) {
      this.lowPower = low;
      if (low) {
        const pn = this.powerNames;
        this.hint('power', `TIP: Build ${pn.plant} (${touchUI() ? 'Support tab' : 'key ' + pn.key}) — towers fire at half rate and ${pn.hungry} shut down while power is low.`);
        this.say('low_power');
        this.audio.play('power_down', { volume: 0.7 });
      } else if (this.buildings.length) {
        this.say('power_restored');
        this.audio.play('power_up', { volume: 0.7 });
      }
    }
  }

  // ------------------------------------------------------------------ building
  footprintAt(type, point) {
    const L = this.level, size = BUILDINGS[type].size;
    const fx = (point.x + L.halfW) / TILE, fz = (point.z + L.halfH) / TILE;
    const i = size === 1 ? Math.floor(fx) : Math.round(fx - size / 2);
    const j = size === 1 ? Math.floor(fz) : Math.round(fz - size / 2);
    return { i, j, size };
  }

  canPlace(type, i, j) {
    const L = this.level, def = BUILDINGS[type];
    if (this.isLocked(type)) return { ok: false, why: 'cant_build', reason: this.rules.lock[type].reason };
    for (let y = j; y < j + def.size; y++) for (let x = i; x < i + def.size; x++) if (!L.isBuildable(x, y)) return { ok: false, why: 'cant_build' };
    // multi-tile buildings must sit on one elevation
    if (def.size > 1) {
      const e0 = L.elev[L.idx(i, j)];
      for (let y = j; y < j + def.size; y++) for (let x = i; x < i + def.size; x++) if (L.elev[L.idx(x, y)] !== e0) return { ok: false, why: 'cant_build' };
    }
    if (def.nearCrystal && !L.nearCrystal(i, j, def.size, def.size)) return { ok: false, why: 'cant_build', reason: 'Must be built beside a Lumen deposit' };
    if (def.nearWater && !L.nearWater(i, j, def.size, def.size)) return { ok: false, why: 'cant_build', reason: 'Must be built on the shoreline, next to water' };
    if (def.unique && this.buildings.some((b) => b.type === type)) return { ok: false, why: 'cant_build', reason: 'Only one Uplink allowed' };
    if (L.flow) {
      const tiles = [];
      for (let y = j; y < j + def.size; y++) for (let x = i; x < i + def.size; x++) tiles.push([x, y]);
      if (!L.flow.allowsBlock(tiles, this.enemies.filter((e) => e.alive && !e.air))) return { ok: false, why: 'cant_build', reason: 'That would seal the way through: the Shardborn must always have a path' };
    }
    if (this.grid && (def.cat === 'defense' || def.grid?.relay)) {
      const c = L.tileCenter(i + (def.size - 1) / 2, j + (def.size - 1) / 2, new THREE.Vector3());
      if (!this.grid.fieldAt(c.x, c.z)) return { ok: false, why: 'cant_build', reason: def.grid ? 'A Relay must stand inside a powered field' : 'Outside the power grid: build a Relay or a Reactor nearer' };
    }
    if (this.credits < def.tiers[0].cost) return { ok: false, why: 'insufficient' };
    return { ok: true };
  }

  startPlacing(type) {
    if (this.phase !== 'battle') return;
    const def = BUILDINGS[type];
    if (this.isLocked(type)) {
      this.notify(this.rules.lock[type].reason || `${def.name} is unavailable in this operation.`, 'warn');
      this.audio.play('ui_error');
      return;
    }
    if (def.unique && this.buildings.some((b) => b.type === type)) {
      this.notify('Only one Orbital Uplink can be deployed.', 'warn');
      this.audio.play('ui_error');
      return;
    }
    if (this.credits < def.tiers[0].cost) {
      this.say('insufficient');
      this.audio.play('ui_error');
      return;
    }
    this.cancelModes();
    this.placing = type;
    this.touchPreview = null;
    this.terrain.setGrid(1);
    if (!this.ghosts[type]) {
      let rig;
      if (def.cat === 'defense') rig = buildTowerModel(type, 1);
      else rig = (STRUCTURE_BUILDERS[type] || STRUCTURE_BUILDERS[def.size > 1 ? 'reactor' : 'extractor'])(1, this.holo);
      rig.root.traverse((o) => {
        if (o.isMesh) {
          o.material = this.holo;
          o.castShadow = false;
        }
      });
      this.ghosts[type] = rig.root;
    }
    this.ghost = this.ghosts[type];
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    this.audio.play('ui_click');
    this.emit('mode');
  }

  placeAt(type, i, j) {
    const chk = this.canPlace(type, i, j);
    if (!chk.ok) {
      this.say(chk.why);
      if (chk.reason) this.notify(chk.reason, 'warn');
      this.audio.play('ui_error');
      return false;
    }
    const def = BUILDINGS[type];
    this.spend(def.tiers[0].cost);
    const b = new Building(this, type, i, j);
    const L = this.level;
    for (let y = j; y < j + def.size; y++) for (let x = i; x < i + def.size; x++) L.occupant[L.idx(x, y)] = b;
    this.terrain.refreshTiles();
    this.footprintChanged();
    this.buildings.push(b);
    this.stats.built++;
    this.audio.play('build_place', { x: b.pos.x, z: b.pos.z });
    if (!this.attract) haptic(12);
    this.say('deploying');
    this.fx.dust(b.pos, 2.5);
    for (let k = 0; k < 8; k++) this.fx.dust(_v.set(b.pos.x + rand(-1, 1) * b.size, b.pos.y + 0.2, b.pos.z + rand(-1, 1) * b.size), 1.4);
    this.shakeAt(b.pos, 0.08);
    this.emit('built', b);
    return b;
  }

  /**
   * Structures already standing when the operation starts (map `preset`): each entry is
   * { t: type, at: [i, j], tier, spec, hp (0..1), obsolete }. A position that is not buildable is moved
   * to the nearest tile that is (and, for drills and tidal turbines, next to crystal or water).
   */
  placePresets() {
    const L = this.level;
    const ok = (def, i, j) => {
      for (let y = j; y < j + def.size; y++) for (let x = i; x < i + def.size; x++) if (!L.isBuildable(x, y)) return false;
      if (def.size > 1) {
        const e0 = L.elev[L.idx(i, j)];
        for (let y = j; y < j + def.size; y++) for (let x = i; x < i + def.size; x++) if (L.elev[L.idx(x, y)] !== e0) return false;
      }
      if (def.nearCrystal && !L.nearCrystal(i, j, def.size, def.size)) return false;
      if (def.nearWater && !L.nearWater(i, j, def.size, def.size)) return false;
      return true;
    };
    for (const p of this.def.preset || []) {
      const def = BUILDINGS[p.t];
      let spot = null;
      for (let r = 0; r <= 4 && !spot; r++)
        for (let dj = -r; dj <= r && !spot; dj++)
          for (let di = -r; di <= r && !spot; di++) {
            if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
            if (ok(def, p.at[0] + di, p.at[1] + dj)) spot = [p.at[0] + di, p.at[1] + dj];
          }
      if (!spot) continue;
      const [i, j] = spot;
      const b = new Building(this, p.t, i, j);
      for (let y = j; y < j + def.size; y++) for (let x = i; x < i + def.size; x++) L.occupant[L.idx(x, y)] = b;
      this.buildings.push(b);
      for (let k = 0; k < (p.tier || 0) && k < b.maxTier; k++) b.upgrade(k === 1 ? p.spec || 'a' : undefined);
      b.state = 'active';
      b.setBuildProgress(1);
      b.placedAt = -1e9; // never counts as freshly placed, so selling returns salvage, not a full refund
      b.hp = Math.max(1, Math.round(b.maxHp * (p.hp ?? 1)));
      b.obsolete = !!p.obsolete;
      b.preset = true;
    }
    this.terrain.refreshTiles();
    this.footprintChanged();
    this.updatePower();
  }

  /** a temporary pool of light in the dark (Flares, Sunfall) */
  flareLight(pos, r, t) {
    this.dark?.flash(pos, r, t);
  }

  /** open ground: a building went up or came down, so the Shardborn re-plan their way through */
  footprintChanged() {
    const L = this.level;
    if (!L.flow) return;
    L.refreshMazeRoutes();
    for (const e of this.enemies) if (e.alive && !e.air) e.repath();
    this.routeMarkers?.rebuild();
  }

  onBuildingComplete(b) {
    this.audio.play('build_complete', { x: b.pos.x, z: b.pos.z });
    if (b.def.role === 'income' && b.tier === 0) this.say(b.def.nearWater ? 'tidal' : 'extractor');
    else if (b.specialised) {
      b.specialised = false;
      this.say('specialized');
    } else if (b.tier > 0) this.say('upgrade');
    else this.say('complete');
    this.updatePower();
  }

  upgradeBuilding(b, spec) {
    if (!b || !b.canUpgrade) return;
    if (b.choosingSpec && !spec) {
      this.emit('choose', b);
      return;
    }
    const c = b.choosingSpec ? b.specCost(spec) : b.upgradeCost;
    if (this.credits < c) {
      this.say('insufficient');
      this.audio.play('ui_error');
      return;
    }
    this.spend(c);
    const specialising = b.choosingSpec;
    b.upgrade(spec);
    this.audio.play(specialising ? 'ui_upgrade_choice' : 'upgrade', { x: b.pos.x, z: b.pos.z });
    haptic(specialising ? 24 : 12);
    if (specialising) b.specialised = true;
    this.emit('select', b);
  }

  sellBuilding(b) {
    if (!b || !b.alive) return;
    const v = b.sellValue;
    this.earn(v, _v.copy(b.pos).setY(b.pos.y + 2));
    this.removeBuilding(b);
    this.audio.play('sell', { x: b.pos.x, z: b.pos.z });
    haptic(12);
    this.say('sold');
    for (let k = 0; k < 6; k++) this.fx.dust(_v.set(b.pos.x + rand(-1, 1) * b.size, b.pos.y + 0.3, b.pos.z + rand(-1, 1) * b.size), 1.6);
  }

  removeBuilding(b) {
    b.alive = false;
    b.sound?.stop(0.3);
    const L = this.level;
    for (let y = b.j; y < b.j + b.size; y++) for (let x = b.i; x < b.i + b.size; x++) L.occupant[L.idx(x, y)] = null;
    this.terrain.refreshTiles();
    this.buildings.splice(this.buildings.indexOf(b), 1);
    this.footprintChanged();
    b.dispose();
    if (this.selected === b) this.select(null);
    this.updatePower();
  }

  destroyBuilding(b) {
    this.fx.explosion(_v.copy(b.pos).setY(b.pos.y + 0.8), 1.6 * b.size, { normal: this.level.terrainNormal(b.pos.x, b.pos.z) });
    this.fx.explosion(_v.copy(b.pos).setY(b.pos.y + 1.6), 1.0);
    this.audio.play('explosion_large', { x: b.pos.x, z: b.pos.z });
    this.say('lost');
    this.shakeAt(b.pos, 0.6);
    this.stats.lost++;
    this.removeBuilding(b);
  }

  toggleRepair(b) {
    if (!b || b.hp >= b.maxHp) return;
    b.repairing = !b.repairing;
    if (b.repairing) {
      this.say('repairing');
      this.audio.play('repair', { x: b.pos.x, z: b.pos.z });
    }
  }

  onPromoted(b) {
    this.audio.play('promote', { x: b.pos.x, z: b.pos.z });
    if (!this.promoSaid || this.time - this.promoSaid > 15) {
      this.promoSaid = this.time;
      this.say('promoted');
    }
    this.emit('float', { pos: _v.copy(b.pos).setY(b.pos.y + b.topY + 0.5), text: b.rank === 2 ? 'ELITE' : 'VETERAN', kind: 'rank' });
  }

  // ------------------------------------------------------------------ combat hooks
  onEnemyKilled(e, src) {
    if (e.selfDestruct) return;
    this.stats.kills++;
    this.hero?.onKill(e, src);
    if (!e.infantry) this.audio.play('kill_confirm', { x: e.pos.x, z: e.pos.z, volume: 0.35 });
    if (e.boss) this.say('boss_down');
    if (src && src.addKill) src.addKill();
    else if (e.burnSrc && e.burnSrc.alive) e.burnSrc.addKill();
    this.earn(e.bounty, _v.copy(e.pos).setY(e.pos.y + 1.2));
  }

  onEnemyLeak(e) {
    const L = this.level;
    this.integrity = Math.max(0, this.integrity - e.def.leak);
    this.leaksThisWave = (this.leaksThisWave || 0) + 1;
    this.stats.leaked++;
    const p = _v.copy(L.hqCenter).add(_w.set(rand(-1.5, 1.5), 1.5, rand(-1.5, 1.5)));
    this.fx.explosion(p, e.boss ? 2.5 : 1.0);
    this.audio.play('base_hit', { volume: 0.9 });
    this.shake(e.boss ? 0.8 : 0.3);
    this.damagePulse = 1;
    if (!this.attackSaid || this.time - this.attackSaid > 12) {
      this.attackSaid = this.time;
      this.say('under_attack');
      this.audio.play('alarm', { volume: 0.6 });
    }
    e.dispose && e.dispose();
    if (this.integrity <= 0) this.defeat();
  }

  isNearStructure(pos, r) {
    for (const f of this.friendlies) if (f.alive && f.pos.distanceTo(pos) < r) return true;
    for (const b of this.buildings) {
      if (Math.abs(b.pos.x - pos.x) < r && Math.abs(b.pos.z - pos.z) < r && b.pos.distanceTo(pos) < r) return true;
    }
    return false;
  }

  findStructureTarget(pos, range) {
    let best = null, bd = range;
    const h = this.hero;
    if (h?.alive) {
      const d = Math.hypot(h.pos.x - pos.x, h.pos.z - pos.z) - 0.6;
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    for (const f of [...this.friendlies, ...this.squads]) {
      if (!f.alive || f.drop > 0) continue;
      const d = Math.hypot(f.pos.x - pos.x, f.pos.z - pos.z) - 0.6;
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    for (const b of this.buildings) {
      if (!b.alive) continue;
      const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z) - b.size * 0.7;
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  enemyFire(e, target, w) {
    this.weapons.enemyFire(e, target, w);
  }

  /** Area damage to player structures and friendly tanks (sapper blasts, airship bombs). */
  damageStructures(pos, r, dmg) {
    for (const b of this.buildings) {
      if (!b.alive) continue;
      const d = Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z) - b.size * 0.5;
      if (d < r) b.takeDamage(dmg * (1 - (Math.max(0, d) / r) * 0.5));
    }
    for (const f of this.friendlies) if (f.alive && Math.hypot(f.pos.x - pos.x, f.pos.z - pos.z) < r) f.takeDamage(dmg * 0.6);
    const h = this.hero;
    if (h?.alive && Math.hypot(h.pos.x - pos.x, h.pos.z - pos.z) < r) h.takeDamage(dmg * 0.6);
  }

  /** Knock defences within r offline for t seconds. */
  empStructures(pos, r, t) {
    let n = 0;
    for (const b of this.buildings) {
      if (!b.alive || !b.isDefense) continue;
      if (Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z) < r) {
        b.empT = Math.max(b.empT || 0, t);
        n++;
      }
    }
    if (n && (!this.empSaid || this.time - this.empSaid > 10)) {
      this.empSaid = this.time;
      this.notify(`${n} tower${n > 1 ? 's' : ''} knocked offline by the shockwave.`, 'warn');
    }
  }

  // ------------------------------------------------------------------ end states
  victory() {
    if (this.phase !== 'battle') return;
    this.phase = 'victory';
    this.cancelModes();
    this.say(this.commodore ? 'victory_commodore' : 'victory');
    this.audio.music.sting('victory');
    this.victoryOrbit();
    const stars = this.integrity >= this.maxIntegrity ? 3 : this.integrity >= this.maxIntegrity * 0.5 ? 2 : 1;
    this.result = { win: true, stars };
    setTimeout(() => this.emit('end', this.result), 2500);
  }

  defeat() {
    if (this.phase !== 'battle') return;
    this.phase = 'defeat';
    this.cancelModes();
    this.say('defeat');
    this.audio.music.sting('defeat');
    const L = this.level;
    let n = 0;
    const boom = () => {
      if (n++ > 10) return;
      this.fx.explosion(_v.copy(L.hqCenter).add(_w.set(rand(-2.5, 2.5), rand(0.5, 3), rand(-2.5, 2.5))), rand(1.2, 2.4));
      this.audio.play('explosion_large', { x: L.hqCenter.x, z: L.hqCenter.z });
      this.shake(0.6);
      setTimeout(boom, rand(120, 320));
    };
    boom();
    this.hq.material.userData.uniforms.uChar.value = 0.85;
    this.cam.goal.set(L.hqCenter.x, 0, L.hqCenter.z);
    this.cam.distGoal = 32;
    this.result = { win: false, stars: 0 };
    setTimeout(() => this.emit('end', this.result), 3500);
  }

  // ------------------------------------------------------------------ input / picking
  groundPoint(sx, sy, out = new THREE.Vector3()) {
    const cam = this.cam.camera;
    _ndc.set((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1);
    _ray.origin.setFromMatrixPosition(cam.matrixWorld);
    _ray.direction.set(_ndc.x, _ndc.y, 0.5).unproject(cam).sub(_ray.origin).normalize();
    const L = this.level;
    let t = 0, prevT = 0;
    const o = _ray.origin, d = _ray.direction;
    for (let i = 0; i < 600; i++) {
      t += 0.5;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= Math.max(L.terrainHeight(x, z), -0.75)) {
        let lo = prevT, hi = t;
        for (let k = 0; k < 10; k++) {
          const m = (lo + hi) / 2;
          const yy = o.y + d.y * m;
          if (yy <= Math.max(L.terrainHeight(o.x + d.x * m, o.z + d.z * m), -0.75)) hi = m;
          else lo = m;
        }
        return out.set(o.x + d.x * hi, o.y + d.y * hi, o.z + d.z * hi);
      }
      prevT = t;
    }
    return null;
  }

  pickEnemy(sx, sy) {
    let best = null, bd = 28 * 28;
    const cam = this.cam.camera;
    for (const e of this.enemies) {
      if (!e.alive || (e.cloaked && e.revealT <= 0)) continue;
      _v.copy(e.aimPoint).project(cam);
      const x = (_v.x * 0.5 + 0.5) * innerWidth, y = (-_v.y * 0.5 + 0.5) * innerHeight;
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  pointerMove(sx, sy) {
    if (this.phase !== 'battle') return;
    const p = this.groundPoint(sx, sy);
    this.hover.point = p;
    this.hover.sx = sx;
    this.hover.sy = sy;
    if (!p) return;
    this.terrain.setCursor(p.x, p.z);
    const [ti, tj] = this.level.worldToTile(p.x, p.z);
    this.hover.tile = [ti, tj];
    const occ = this.level.inside(ti, tj) ? this.level.occupant[this.level.idx(ti, tj)] : null;
    // Synod defences occupy tiles too, but are not ours to select
    this.hover.building = occ?.hostile ? null : occ;
    this.hover.hostile = occ?.hostile ? occ : null;
    this.hover.enemy = this.placing ? null : this.pickEnemy(sx, sy);
    if (this.placing) this.updateGhost(p);
  }

  updateGhost(p) {
    const type = this.placing;
    const { i, j, size } = this.footprintAt(type, p);
    const chk = this.canPlace(type, i, j);
    this.ghostTile = [i, j];
    this.ghostOk = chk.ok;
    const L = this.level;
    const cx = (i + size / 2) * TILE - L.halfW, cz = (j + size / 2) * TILE - L.halfH;
    let h = Infinity;
    for (let y = j; y < j + size; y++) for (let x = i; x < i + size; x++) h = Math.min(h, L.inside(x, y) ? L.tileHeight[L.idx(x, y)] : L.terrainHeight(cx, cz));
    if (!isFinite(h)) h = L.terrainHeight(cx, cz);
    this.ghost.visible = true;
    this.ghost.position.set(cx, h, cz);
    this.holo.uniforms.uColor.value.set(chk.ok ? 0x40ffa0 : 0xff4030);
    this.terrain.setFootprint(i, j, size, size, chk.ok);
    const def = BUILDINGS[type];
    const r = def.tiers[0].range;
    if (r) {
      const hg = L.isHighGround(i, j) ? 1.15 : 1;
      this.terrain.setRange(cx, cz, r * hg, chk.ok ? 0x5fe8ff : 0xff4f8b, 1);
      if (def.minRange) this.terrain.setRange2(cx, cz, def.minRange, 0xff6030, 0.6);
    } else this.terrain.clearRange();
  }

  click(sx, sy, ev, pointerType) {
    if (this.phase !== 'battle') return;
    this.pointerMove(sx, sy);
    const p = this.hover.point;
    if (!p) return;
    if (this.placing) {
      const [i, j] = this.ghostTile;
      if (pointerType === 'touch') {
        const key = `${i},${j}`;
        if (this.touchPreview !== key) {
          this.touchPreview = key;
          this.audio.play('ui_hover');
          return;
        }
      }
      const type = this.placing;
      const b = this.placeAt(type, i, j);
      if (b && !(ev && ev.shiftKey) && pointerType !== 'touch-keep') this.cancelModes();
      else if (b) this.updateGhost(p);
      return;
    }
    if (this.mode === 'squad') {
      // Countersong: a squad deploys onto the lane nearest the click (shift keeps deploying)
      const ok = this.offense.deploy(this.squadType, p.clone());
      if (ok && !(ev && ev.shiftKey)) this.cancelModes();
      return;
    }
    if (this.mode === 'air' || this.mode === 'orbital' || this.mode === 'reinf') {
      const ok = this.mode === 'air' ? this.powers.launchAirstrike(p.clone()) : this.mode === 'reinf' ? this.powers.launchReinforcements(p.clone()) : this.powers.launchOrbital(p.clone());
      if (ok) this.cancelModes();
      return;
    }
    // the Warden: click it to select it; with it selected, a click on open ground sends it there
    const h = this.hero;
    if (h?.alive && Math.hypot(p.x - h.pos.x, p.z - h.pos.z) < 1.4 && !this.mode) {
      this.selectHero(!this.heroSelected);
      return;
    }
    const b = this.hover.building;
    if (this.heroSelected && !b && !this.mode) {
      if (h.order(p)) this.audio.play('ui_click');
      return;
    }
    if (this.mode === 'sell') {
      if (b) this.sellBuilding(b);
      else this.audio.play('ui_error');
      return;
    }
    if (this.mode === 'repair') {
      if (b) this.toggleRepair(b);
      else this.audio.play('ui_error');
      return;
    }
    if (b) {
      this.select(b === this.selected ? b : b);
      this.audio.play('select');
    } else {
      this.select(null);
    }
  }

  /** Select (or deselect) the Warden; selecting it clears any building selection. */
  selectHero(on, center = false) {
    if (!this.hero) return;
    this.heroSelected = on;
    if (on) {
      this.select(null);
      this.audio.play('select');
      if (center && this.hero.alive) this.cam.goal.set(this.hero.pos.x, 0, this.hero.pos.z);
    } else if (!this.selected && !this.placing) this.terrain.clearRange();
    this.emit('hero');
  }

  rightClick() {
    if (this.heroSelected && !this.placing && !this.mode && this.hover.point) {
      if (this.hero.order(this.hover.point)) this.audio.play('ui_click');
      return;
    }
    if (this.placing || this.mode) {
      this.cancelModes();
      this.audio.play('ui_click');
    } else if (this.selected) this.select(null);
  }

  select(b) {
    this.selected = b;
    if (b && this.heroSelected) {
      this.heroSelected = false;
      this.emit("hero");
    }
    if (b && b.range) this.terrain.setRange(b.pos.x, b.pos.z, b.range, 0x5fe8ff, 1);
    else this.terrain.clearRange();
    if (b && b.def.minRange) this.terrain.setRange2(b.pos.x, b.pos.z, b.def.minRange, 0xff6030, 0.6);
    this.emit('select', b);
  }

  /** Countersong: choose a squad, then click a lane inside the power field to deploy it */
  startSquad(type) {
    if (this.phase !== 'battle' || !this.offense) return;
    if (this.credits < SQUADS[type].cost) {
      this.say('insufficient');
      return this.audio.play('ui_error');
    }
    this.cancelModes();
    this.mode = 'squad';
    this.squadType = type;
    this.audio.play('ui_click');
    this.emit('mode');
  }

  setMode(m) {
    if (this.phase !== 'battle') return;
    if (this.mode === m) return this.cancelModes();
    this.cancelModes();
    if (this.powerLocked(m)) {
      this.notify(this.rules.lockPowers[m].reason || 'That support power is unavailable in this operation.', 'warn');
      return this.audio.play('ui_error');
    }
    if (m === 'air' && !this.powers.air.ready) return this.audio.play('ui_error');
    if (m === 'orbital' && !this.powers.orbital.ready) return this.audio.play('ui_error');
    if (m === 'reinf' && !this.powers.reinf.ready) return this.audio.play('ui_error');
    this.mode = m;
    if (m === 'air' || m === 'orbital' || m === 'reinf') this.say('select_target');
    this.audio.play('ui_click');
    this.emit('mode');
  }

  cancelModes() {
    if (this.ghost) {
      this.ghost.visible = false;
      this.scene.remove(this.ghost);
    }
    this.placing = null;
    this.ghost = null;
    this.mode = null;
    this.terrain?.setGrid(0);
    this.terrain?.clearFootprint();
    if (this.selected && this.selected.range) this.select(this.selected);
    else this.terrain?.clearRange();
    this.emit('mode');
  }

  setSpeed(s) {
    this.speed = s;
    this.emit('speed', s);
  }

  // ------------------------------------------------------------------ main update
  update(rawDt) {
    if (this.phase === 'loading') return;
    const dtReal = Math.min(rawDt, 0.1);
    const running = !this.paused && (this.phase === 'battle' || this.phase === 'victory' || this.phase === 'defeat');
    const scale = running ? (this.phase === 'defeat' ? 0.4 : this.speed) : 0;
    let simDt = dtReal * scale;
    globalUniforms.uTime.value += simDt || 0;
    // fixed-ish substeps for stability at high speed
    const steps = Math.max(1, Math.ceil(simDt / (1 / 45)));
    const h = simDt / steps;
    for (let s = 0; s < steps && simDt > 0; s++) this.step(h);
    // presentation (real time)
    this.cam.update(dtReal);
    this.env.update(dtReal);
    this.props.update(dtReal, globalUniforms.uTime.value);
    if (scale > 0) this.props.updateTrees(dtReal * scale, this.fx);
    if (this.hq.radar) this.hq.radar.rotation.y += dtReal * 0.8 * (scale > 0 ? 1 : 0);
    if (this.hq.spin) this.hq.spin.rotation.y += dtReal * 0.5 * (scale > 0 ? 1 : 0);
    if (this.hq.orbMat) this.hq.orbMat.emissiveIntensity = 2.1 + Math.sin(this.time * 1.6) * 0.5;
    const hqf = this.integrity / this.maxIntegrity;
    if (scale > 0 && hqf < 0.6) {
      const hp = this.level.hqCenter;
      if (Math.random() < dtReal * (hqf < 0.3 ? 10 : 4) * this.fx.q) this.fx.smokePuff(_v.set(hp.x + rand(-1.8, 1.8), hp.y + rand(1.8, 3.2), hp.z + rand(-1.8, 1.8)), 1.2, [0.1, 0.1, 0.1, 0.55], 3.5);
      if (hqf < 0.35 && Math.random() < dtReal * 8 * this.fx.q) this.fx.fire(_v.set(hp.x + rand(-1.6, 1.6), hp.y + rand(1.2, 2.4), hp.z + rand(-1.6, 1.6)), 1.1);
      this.hq.material.userData.uniforms.uChar.value = (0.6 - hqf) * 0.6;
    }
    this.infantry.update(this.enemies.filter((e) => e.infantry));
    if (scale > 0) this.weather.update(dtReal);
    this.routeMarkers.update(dtReal);
    this.headlights?.update();
    this.night?.update(dtReal);
    if (scale > 0 || this.phase !== 'battle') this.fx.update(simDt > 0 ? simDt : dtReal * (this.paused ? 0 : 1));
    // screen effects
    this.flashV = Math.max(0, (this.flashV || 0) - dtReal * 2.5);
    this.damagePulse = Math.max(0, (this.damagePulse || 0) - dtReal * 1.2);
    this.app.renderer.setGrade({ uFlash: this.flashV * 0.6, uDamage: this.damagePulse * 0.5, uDesat: this.paused ? 0.6 : this.phase === 'defeat' ? 0.5 : 0 });
    // audio listener + music intensity
    this.audio.setListener(this.cam.target.x, this.cam.target.z, this.cam.viewRadius);
    const alive = this.enemies.length;
    const intensity = clamp(this.waveIdx / this.totalWaves * 0.6 + Math.min(alive, 40) / 40 * 0.5, 0, 1);
    this.musicIntensity = damp(this.musicIntensity || 0, intensity, 0.5, dtReal);
    this.audio.music.setIntensity(this.musicIntensity);
  }

  step(dt) {
    this.time += dt;
    if (this.phase === 'battle') this.updateWaves(dt);
    this.protT = (this.protT || 0) - dt;
    if (this.protT <= 0) {
      this.protT = 0.2;
      const carriers = this.enemies.filter((e) => e.def.shield && e.shieldUp);
      for (const e of this.enemies) {
        if (!e.alive || e.air) {
          e.protector = null;
          continue;
        }
        let best = null, bd = Infinity;
        for (const c of carriers) {
          const d = Math.hypot(c.pos.x - e.pos.x, c.pos.z - e.pos.z);
          if (d < c.def.shield.radius && d < bd) {
            bd = d;
            best = c;
          }
        }
        e.protector = best;
      }
      // Dimmers jam towers and grid nodes; the Umbra's eclipse does the same under its shadow
      const jammers = this.enemies.filter((e) => e.alive && (e.def.jam || e.def.eclipse) && !e.submerged && !(e.silencedT > 0));
      const jamR = (e) => (e.def.jam ? e.def.jam.radius : e.def.eclipse.radius * (e.enraged ? 1.4 : 1));
      for (const b of this.buildings) {
        let j = false;
        if (b.isDefense || b.def.grid) for (const e of jammers) if (Math.hypot(e.pos.x - b.pos.x, e.pos.z - b.pos.z) < jamR(e) && !(e.def.eclipse && b.def.grid)) j = true;
        b.jammed = j;
      }
      const boss = this.enemies.some((e) => e.boss && e.alive);
      if (boss !== this.bossActive) {
        this.bossActive = boss;
        this.audio.music.setBoss?.(boss);
      }
    }
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      e.update(dt);
      if (e.removeMe) {
        this.enemies.splice(i, 1);
        i--;
      }
    }
    this.updatePower();
    for (const b of this.buildings.slice()) if (b.alive) b.update(dt);
    for (let i = 0; i < this.friendlies.length; i++) {
      const f = this.friendlies[i];
      f.update(dt);
      if (!f.alive) this.friendlies.splice(i--, 1);
    }
    this.hero?.update(dt);
    this.convoy?.update(dt);
    this.crawlerGuns?.update(dt);
    this.offense?.update(dt);
    this.grid?.update(dt);
    this.dark?.update(dt);
    this.weapons.update(dt);
    this.powers.update(dt);
  }

  startAmbience() {
    this.ambLoop?.stop(0.5);
    this.ambLoop = this.audio.loop('ambience_' + (this.level.theme.audio || this.def.theme), { volume: 0.55 });
  }

  dispose() {
    this.ambLoop?.stop(0.5);
    this.offense?.dispose();
    this.dark?.dispose();
    this.hero?.dispose();
    this.grid?.dispose();
    for (const e of this.enemies) e.stopSounds?.();
    for (const b of this.buildings) b.sound?.stop(0.2);
    for (const f of this.friendlies) f.dispose();
    this.weapons.clear();
    this.powers.clear();
    const mats = new Set();
    this.scene.traverse((o) => {
      if (o.geometry && !o.geometry.userData?.cached) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
    });
    for (const m of mats) {
      for (const k of ['tMask', 'tTiles', 'tHeight']) m.uniforms?.[k]?.value?.dispose?.();
      m.dispose();
    }
    this.terrain.maskTex.dispose();
    this.terrain.tileTex.dispose();
    this.terrain.heightTex.dispose();
    this.env.envRT.dispose();
    this.listeners = {};
  }
}
