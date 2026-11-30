// Countersong (Act V): the roles reversed. The Synod has dug in along the lanes with its own
// defences, and its Core (or, at the last, the Crown) sits at the far end. You win by breaking
// it. Assault squads are bought like towers and deployed onto any lane inside your power
// field, then push outward along it, stopping to fight whatever is in range: Synod defences,
// the Core, and the Shardborn still walking the other way toward your spire. Extend the grid
// forward with relays to deploy further up a lane.
import * as THREE from 'three';
import { buildUnitModel, UNIT_BUILDERS } from '../models/units.js';
import { TOWER_BUILDERS } from '../models/towers.js';
import { STRUCTURE_BUILDERS } from '../models/structures.js';
import { createModelMaterial } from '../core/materials.js';
import { angleDiff, approachAngle, clamp, damp, rand } from '../core/util.js';
import { WARHEADS } from './defs.js';

const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3();
const CYAN = new THREE.Color(1.4, 3.6, 4.6), MAGENTA = new THREE.Color(5.5, 1.3, 6.5);

/** Lantern Corps assault squads (one vehicle or frame each). */
export const SQUADS = {
  ranger: { name: 'Ranger', short: 'RANGER', cost: 225, hp: 420, armor: 'light', speed: 4.0, range: 7, dmg: 14, rof: 4, warhead: 'bullet', air: true, hotkey: '1', desc: 'Fast scout skimmer with a rapid light-repeater. Shreds swarms and flyers; fragile.' },
  bastion: { name: 'Bastion', short: 'BASTION', cost: 650, hp: 2200, armor: 'heavy', speed: 1.9, range: 7.5, dmg: 90, rof: 0.8, warhead: 'ap', guard: 0.65, hotkey: '2', desc: 'Shielded assault walker. Soaks fire for the squads behind it.' },
  breaker: { name: 'Breaker', short: 'BREAKER', cost: 1000, hp: 1300, armor: 'heavy', speed: 1.5, range: 13, dmg: 260, rof: 0.35, warhead: 'he', siege: true, splash: 1.6, hotkey: '3', desc: 'Siege walker. Its sun-shells outrange every Synod tower; it stops to bombard structures.' },
  mendrone: { name: 'Mender Drone', short: 'MENDER', cost: 450, hp: 380, armor: 'air', speed: 2.6, heal: 45, healR: 5.5, flying: true, hotkey: '4', desc: 'Repair drone. Mends the most damaged squad near it; cannot fight.' },
  aegisplate: { name: 'Aegis Plate', short: 'AEGIS', cost: 750, hp: 1500, armor: 'heavy', speed: 2.0, shieldR: 4.5, shieldMul: 0.55, hotkey: '5', desc: 'Carries a shield dome: squads inside it take little more than half damage.' },
};
export const SQUAD_LIST = Object.keys(SQUADS);

/** The Synod's defences: magenta fire control of their own. */
export const SYNOD = {
  thornspire: { name: 'Thornspire', hp: 3000, range: 9, dmg: 14, rof: 6, fire: 'needles', air: true, bounty: 120 },
  refractower: { name: 'Refractower', hp: 3400, range: 11, dmg: 190, rof: 0.6, fire: 'beam', split: 2, bounty: 160 },
  hymnpylon: { name: 'Hymn Pylon', hp: 3600, range: 7.5, dps: 30, slow: 0.6, fire: 'hymn', air: true, bounty: 160 },
  cantorbunker: { name: 'Cantor Bunker', hp: 5200, range: 10, dmg: 260, rof: 0.45, fire: 'cannon', splash: 1.8, bounty: 220 },
  synodcore: { name: 'Synod Core', hp: 40000, range: 8, dmg: 220, rof: 1 / 7, fire: 'pulse', core: true, size: 3, bounty: 0 },
  crown: { name: 'The Crown of Afterlight', hp: 90000, range: 14, dmg: 260, rof: 0.5, fire: 'crown', core: true, size: 3, bounty: 0 },
};

// ------------------------------------------------------------------------------------ squads
export class Squad {
  constructor(game, type, routeIdx, dist) {
    this.game = game;
    this.type = type;
    this.def = SQUADS[type];
    this.isSquad = true;
    this.path = game.level.routes[routeIdx];
    this.dist = dist;
    this.lane = rand(-0.45, 0.45);
    const hm = game.rules?.squadHp || 1;
    this.maxHp = this.def.hp * hm;
    this.hp = this.maxHp;
    this.armor = this.def.armor;
    this.alive = true;
    this.air = !!this.def.flying;
    this.radius = 0.8;
    this.cooldown = rand(0.2, 0.8);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.flash = 0;
    this.stats = this.def;
    this.damageDealt = 0;
    this.rig = buildUnitModel(UNIT_BUILDERS[type] ? type : this.air ? 'hornet' : 'guardian');
    this.mat = this.rig.material;
    this.rig.root.traverse((o) => o.isMesh && (o.castShadow = true));
    game.scene.add(this.rig.root);
    this.place(0);
    if (this.def.shieldR) {
      const m = new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      this.dome = new THREE.Mesh(new THREE.SphereGeometry(this.def.shieldR, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m);
      game.scene.add(this.dome);
    }
  }

  get aimPoint() {
    return _w.set(this.pos.x, this.pos.y + (this.rig?.height || 1.2) * 0.5, this.pos.z);
  }
  dmgMul() {
    return this.game.rules?.squadDmg || 1;
  }
  addKill() {}

  place(dt) {
    const L = this.game.level;
    L.samplePath(this.path, this.dist, _v, _d);
    _v.x += -_d.z * this.lane;
    _v.z += _d.x * this.lane;
    const yaw = Math.atan2(-_d.x, -_d.z); // squads head out, against the route
    this.yaw = dt > 0 ? approachAngle(this.yaw, yaw, 3 * dt) : yaw;
    const y = L.groundHeight(_v.x, _v.z) + (this.air ? 3.2 + Math.sin(this.game.time * 2 + this.lane * 9) * 0.15 : 0);
    if (dt > 0) this.vel.set(_v.x - this.pos.x, 0, _v.z - this.pos.z).divideScalar(dt);
    this.pos.set(_v.x, y, _v.z);
  }

  /** incoming damage: the Aegis dome and a Bastion's guard soak some of it */
  damage(amount) {
    if (!this.alive) return 0;
    let a = amount * (this.def.guard || 1);
    for (const s of this.game.squads) if (s.alive && s.def.shieldR && s !== this && Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z) < s.def.shieldR) {
      a *= s.def.shieldMul;
      break;
    }
    this.hp -= a;
    this.flash = 1;
    if (this.hp <= 0) this.die();
    return a;
  }
  takeDamage(a) {
    return this.damage(a);
  }

  die() {
    const g = this.game;
    this.alive = false;
    g.fx.explosion(_v.copy(this.pos).setY(this.pos.y + 0.6), 1.1, { normal: g.level.terrainNormal(this.pos.x, this.pos.z) });
    g.fx.energyBurst(_v, [1.2, 3, 4], 1);
    g.audio.play('explosion_medium', { x: this.pos.x, z: this.pos.z });
    g.notify(`${this.def.name} lost.`, 'warn');
    this.dispose();
  }

  /** nearest thing worth shooting: Synod structures first for a Breaker, anything for the rest */
  findTarget() {
    const g = this.game, d = this.def;
    let best = null, bd = Infinity;
    const R = d.range;
    for (const s of g.synod) {
      if (!s.alive) continue;
      const dd = Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z) - s.radius;
      if (dd < R && dd - (d.siege ? 100 : 0) < bd) {
        bd = dd - (d.siege ? 100 : 0);
        best = s;
      }
    }
    for (const e of g.enemies) {
      if (!e.targetable || (e.air && !d.air)) continue;
      const dd = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
      if (dd < R && dd < bd) {
        bd = dd;
        best = e;
      }
    }
    return best;
  }

  update(dt) {
    const g = this.game, d = this.def;
    if (!this.alive) return;
    this.flash = Math.max(0, this.flash - dt * 6);
    if (this.mat?.userData.uniforms) this.mat.userData.uniforms.uFlash.value = this.flash * 0.25;
    let engaged = false, firing = false, t = null;
    if (d.heal) {
      // the drone mends the most hurt squad near it, and waits for the line to move
      let worst = null, wf = 0.98;
      for (const s of g.squads) {
        if (!s.alive || s === this) continue;
        const dd = Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z);
        if (dd < d.healR && s.hp / s.maxHp < wf) {
          wf = s.hp / s.maxHp;
          worst = s;
        }
      }
      if (worst) {
        engaged = true;
        worst.hp = Math.min(worst.maxHp, worst.hp + d.heal * dt);
        this.healT = (this.healT || 0) - dt;
        if (this.healT <= 0) {
          this.healT = 0.12;
          g.fx.beam(_v.copy(this.pos).setY(this.pos.y - 0.2), worst.aimPoint, new THREE.Color(1.2, 3.2, 2.2), 0.06, 0.12);
        }
      }
      // never lead the column: hold behind the frontmost squad on this lane
      const front = Math.min(...g.squads.filter((s) => s.alive && s.path === this.path && s !== this && !s.def.heal).map((s) => s.dist), Infinity);
      if (isFinite(front) && this.dist < front + 2.5) engaged = true;
    } else if (d.dmg) {
      this.scan = (this.scan || 0) - dt;
      if (this.scan <= 0 || !this.target?.alive) {
        this.scan = 0.25;
        this.target = this.findTarget();
      }
      t = this.target;
      if (t) {
        const dd = Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - (t.radius || 0);
        engaged = dd < d.range * 0.92 && (!d.siege || t.isSynod || dd < 6);
        this.cooldown -= dt;
        if (this.cooldown <= 0 && dd < d.range) {
          this.cooldown = 1 / d.rof;
          this.fire(t);
          firing = true;
        }
      }
    } else {
      // the Aegis Plate keeps pace with the squads it covers
      const near = g.synod.some((s) => s.alive && Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z) < s.def.range + 1.5);
      const others = g.squads.some((s) => s.alive && s !== this && s.path === this.path && s.dist > this.dist - 1);
      engaged = near && others;
    }
    if (!engaged) this.dist = Math.max(0.5, this.dist - d.speed * dt * (this.slowT > 0 ? 0.5 : 1));
    this.slowT = Math.max(0, (this.slowT || 0) - dt);
    this.place(dt);
    // pose
    const r = this.rig;
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.yaw;
    if (t && r.turret) {
      const want = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - this.yaw;
      r.turret.rotation.y = approachAngle(r.turret.rotation.y, want, 4 * dt);
    }
    for (const rc of r.recoil || []) rc.position.z = damp(rc.position.z, 0, 8, dt);
    r.tick?.(dt, { speed: engaged ? 0 : d.speed, aiming: !!t, firing, t: g.time });
    if (!engaged) this.walk = (this.walk || 0) + dt * d.speed * 2.5;
    for (const lg of r.crawlLegs || []) lg.g.rotation.x = Math.sin((this.walk || 0) * 2.2 + lg.phase) * 0.45 * (engaged ? 0.1 : 1);
    for (const ro of r.rotors || []) ro.rotation.y += dt * 26;
    if (this.dome) {
      this.dome.position.copy(this.pos);
      this.dome.material.opacity = 0.08 + Math.sin(g.time * 3) * 0.02;
    }
    if (!engaged && !this.air && Math.random() < dt * 5 * g.fx.q) g.fx.dust(_v.copy(this.pos).setY(this.pos.y + 0.15), 0.6);
    if (this.hp < this.maxHp * 0.4 && Math.random() < dt * 4 * g.fx.q) g.fx.smokePuff(_v.copy(this.pos).setY(this.pos.y + 1), 0.5, [0.15, 0.15, 0.15, 0.5], 1.6);
  }

  fire(t) {
    const g = this.game, d = this.def, r = this.rig;
    r.root.updateMatrixWorld(true);
    const mz = (r.muzzles?.[(this.shot = (this.shot || 0) + 1) % (r.muzzles?.length || 1)] || r.root).getWorldPosition(new THREE.Vector3());
    if (!r.muzzles?.length) mz.y += 1.2;
    const aim = t.aimPoint.clone();
    if (r.recoil?.[0]) r.recoil[0].position.z = -0.15;
    if (d.siege) {
      // a sun-shell lobbed over the Synod's reach
      g.fx.muzzle(mz, aim.clone().sub(mz).normalize(), 1.2, [1, 0.8, 0.4]);
      g.audio.play('howitzer', { x: this.pos.x, z: this.pos.z, volume: 0.6 });
      const to = aim.clone().setY(g.level.groundHeight(aim.x, aim.z));
      g.weapons.lob(mz, to, 1.4 + mz.distanceTo(to) * 0.04, () => {
        g.fx.explosion(to, 1.1, { normal: g.level.terrainNormal(to.x, to.z) });
        g.fx.energyBurst(to, [4, 3, 1.2], 1.2);
        g.audio.play('explosion_medium', { x: to.x, z: to.z });
        if (t.alive) g.weapons.hit(t, d.dmg, d.warhead, this);
        for (const e of g.enemies) if (e.alive && !e.air && e !== t && Math.hypot(e.pos.x - to.x, e.pos.z - to.z) < d.splash) g.weapons.hit(e, d.dmg * 0.4, d.warhead, this);
      }, { glow: true });
    } else if (d.rof >= 2) {
      g.fx.tracer(mz, aim, CYAN, 0.05, 110);
      g.fx.sparks(aim, 2, [1.5, 3.5, 4.5], 3);
      g.weapons.hit(t, d.dmg, d.warhead, this);
      if (this.shot % 3 === 0) g.audio.play('laser_fire', { x: this.pos.x, z: this.pos.z, volume: 0.3 });
    } else {
      g.fx.muzzle(mz, aim.clone().sub(mz).normalize(), 0.9, [0.5, 0.9, 1]);
      g.audio.play('cannon', { x: this.pos.x, z: this.pos.z, volume: 0.6 });
      g.weapons.shell(mz, aim, 45, () => {
        g.fx.energyBurst(aim, [1.4, 3.4, 4.4], 0.7);
        if (t.alive) g.weapons.hit(t, d.dmg, d.warhead, this);
      }, { r: 1.5, g: 4, b: 5.5 });
    }
  }

  dispose() {
    if (!this.rig) return;
    this.game.scene.remove(this.rig.root);
    if (this.dome) {
      this.game.scene.remove(this.dome);
      this.dome.geometry.dispose();
      this.dome.material.dispose();
    }
    this.rig = null;
  }
}

// ------------------------------------------------------------------------------- the Synod
export class SynodDefence {
  constructor(game, type, i, j, tier = 1) {
    this.game = game;
    this.type = type;
    this.def = SYNOD[type];
    this.isSynod = true;
    this.hostile = true;
    this.armor = 'heavy';
    this.size = this.def.size || 1;
    this.i = i;
    this.j = j;
    const L = game.level;
    const c = L.tileCenter(i + (this.size - 1) / 2, j + (this.size - 1) / 2, new THREE.Vector3());
    c.y = L.terrainHeight(c.x, c.z);
    this.pos = c;
    this.radius = this.size * 0.9;
    const hm = (game.diff?.hp || 1) * (game.rules?.synodHp || 1) * (tier > 1 ? 1.35 : 1);
    this.maxHp = this.def.hp * hm;
    this.hp = this.maxHp;
    this.alive = true;
    this.air = false;
    this.cooldown = rand(0.5, 1.5);
    this.flash = 0;
    this.mat = createModelMaterial();
    const build = TOWER_BUILDERS[type] || STRUCTURE_BUILDERS[type];
    this.rig = build ? build(tier, this.mat) : STRUCTURE_BUILDERS.reactor(1, this.mat);
    this.rig.root.position.copy(c);
    this.rig.root.rotation.y = Math.PI; // face the player's end of the map (they mostly sit east)
    this.rig.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    game.scene.add(this.rig.root);
    this.topY = this.rig.topY || 2.5;
    for (let y = j; y < j + this.size; y++) for (let x = i; x < i + this.size; x++) if (L.inside(x, y)) L.occupant[L.idx(x, y)] = this;
  }

  get aimPoint() {
    return _w.set(this.pos.x, this.pos.y + this.topY * 0.45, this.pos.z);
  }

  damage(amount, warhead, src) {
    if (!this.alive) return 0;
    const a = Math.min(this.hp, amount);
    this.hp -= amount;
    this.flash = 1;
    if (this.hp <= 0) this.die(src);
    return a;
  }
  takeDamage(a) {
    return this.damage(a);
  }

  die() {
    const g = this.game, L = g.level;
    this.alive = false;
    g.fx.explosion(_v.copy(this.pos).setY(this.pos.y + 1), 1.6 * this.size, { normal: L.terrainNormal(this.pos.x, this.pos.z) });
    g.fx.energyBurst(_v, [5, 1.4, 6], 2 * this.size);
    g.fx.shockwave(this.pos, 3 * this.size, [3, 0.8, 4, 1], 0.6);
    g.audio.play('explosion_large', { x: this.pos.x, z: this.pos.z });
    g.shakeAt(this.pos, 0.5);
    if (this.def.bounty) g.earn(this.def.bounty, _v.copy(this.pos).setY(this.pos.y + 2.5), true);
    for (let y = this.j; y < this.j + this.size; y++) for (let x = this.i; x < this.i + this.size; x++) if (L.inside(x, y) && L.occupant[L.idx(x, y)] === this) L.occupant[L.idx(x, y)] = null;
    this.mat.userData.uniforms.uChar.value = 0.9;
    this.deadT = 0;
    if (this.def.core) g.offense.coreDown(this);
    else g.notify(`${this.def.name} destroyed.`, 'good');
  }

  /** squads, the Warden and any of our buildings in reach */
  findTarget() {
    const g = this.game, R = this.def.range;
    let best = null, bd = R;
    const consider = (u, air) => {
      if (!u?.alive) return;
      if (air && !this.def.air) return;
      const d = Math.hypot(u.pos.x - this.pos.x, u.pos.z - this.pos.z) - (u.radius || 0.5) * 0.5;
      if (d < bd) {
        bd = d;
        best = u;
      }
    };
    for (const s of g.squads) consider(s, s.air);
    consider(g.hero, false);
    for (const b of g.buildings) consider(b, false);
    return best;
  }

  update(dt) {
    const g = this.game, d = this.def, r = this.rig;
    if (!this.alive) {
      this.deadT += dt;
      if (this.deadT > 2.5 && this.rig.root.visible) this.rig.root.position.y -= dt * 0.5;
      return;
    }
    this.flash = Math.max(0, this.flash - dt * 6);
    const u = this.mat.userData.uniforms;
    u.uFlash.value = this.flash * 0.3;
    u.uChar.value = Math.max(0, 0.5 - this.hp / this.maxHp) * 0.8;
    for (const s of list(r.spinRings)) s.rotation.y += dt * 0.8;
    if (r.spin) r.spin.rotation.y += dt * 0.6;
    for (const s of list(r.spinners)) s.rotation.z += dt * (this.firing ? 22 : 2);
    if (r.orbMat) r.orbMat.emissiveIntensity = 1.8 + Math.sin(g.time * 3 + this.i) * 0.6;
    this.scan = (this.scan || 0) - dt;
    if (this.scan <= 0 || !this.target?.alive) {
      this.scan = 0.3;
      this.target = this.findTarget();
    }
    const t = this.target;
    if (d.fire === 'hymn') return this.hymn(dt);
    if (d.fire === 'pulse') return this.pulse(dt, !!t);
    this.firing = !!t;
    if (!t) return;
    if (r.yaw) {
      const want = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - this.rig.root.rotation.y;
      r.yaw.rotation.y = approachAngle(r.yaw.rotation.y, want, 4 * dt);
    }
    this.cooldown -= dt;
    if (this.cooldown > 0) return;
    this.cooldown = 1 / d.rof;
    const dmg = d.dmg * (g.diff?.enemyDmg || 1);
    r.root.updateMatrixWorld(true);
    const mz = (r.muzzles?.[(this.shot = (this.shot || 0) + 1) % (r.muzzles?.length || 1)] || r.root).getWorldPosition(new THREE.Vector3());
    const aim = t.aimPoint ? t.aimPoint.clone() : t.pos.clone().setY(t.pos.y + 1);
    if (d.fire === 'needles') {
      g.fx.tracer(mz, aim, MAGENTA, 0.05, 90);
      g.fx.sparks(aim, 2, [4, 1.2, 5], 3);
      t.takeDamage(dmg);
      if (this.shot % 4 === 0) g.audio.play('laser_fire', { x: this.pos.x, z: this.pos.z, volume: 0.25 });
    } else if (d.fire === 'beam' || d.fire === 'crown') {
      g.fx.beam(mz, aim, MAGENTA, 0.16, 0.25);
      g.fx.beam(mz, aim, new THREE.Color(5, 4, 5), 0.05, 0.2);
      g.fx.energyBurst(aim, [4.5, 1.3, 5.5], 0.7);
      t.takeDamage(dmg);
      // the beam refracts on into the next targets
      let from = aim, hits = 0;
      for (const s of [...g.squads, g.hero].filter((s) => s?.alive && s !== t)) {
        if (hits >= (d.split || 0)) break;
        if (Math.hypot(s.pos.x - t.pos.x, s.pos.z - t.pos.z) > 5) continue;
        const to = s.aimPoint.clone();
        g.fx.beam(from, to, MAGENTA, 0.08, 0.2);
        s.takeDamage(dmg * 0.5);
        hits++;
      }
      g.audio.play('laser_fire', { x: this.pos.x, z: this.pos.z, volume: 0.6 });
      if (d.fire === 'crown') this.pulse(0, true, 1 / 9);
    } else if (d.fire === 'cannon') {
      if (r.recoil?.[0]) r.recoil[0].position.z = -0.22;
      g.fx.energyBurst(mz, [3.5, 1, 4.5], 0.5);
      g.audio.play('enemy_cannon', { x: this.pos.x, z: this.pos.z, volume: 0.7 });
      g.weapons.shell(mz, aim, 32, () => {
        g.fx.energyBurst(aim, [4.5, 1.3, 5.5], 1.1);
        g.fx.sparks(aim, 10, [4.5, 1.4, 5.5], 6);
        for (const s of g.squads) if (s.alive && Math.hypot(s.pos.x - aim.x, s.pos.z - aim.z) < d.splash) s.takeDamage(s === t ? dmg : dmg * 0.5);
        if (t === g.hero || t.isDefense !== undefined) t.takeDamage?.(dmg);
      }, { r: 6, g: 1.4, b: 7 });
    }
    for (const rc of list(r.recoil)) rc.position.z = damp(rc.position.z, 0, 8, dt);
  }

  /** Hymn Pylon: everything of ours in range slows and is worn down */
  hymn(dt) {
    const g = this.game, d = this.def;
    let any = false;
    for (const s of g.squads) {
      if (!s.alive || Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z) > d.range) continue;
      s.slowT = 0.3;
      s.damage(d.dps * dt * (g.diff?.enemyDmg || 1));
      any = true;
    }
    if (g.hero?.alive && Math.hypot(g.hero.pos.x - this.pos.x, g.hero.pos.z - this.pos.z) < d.range) {
      g.hero.takeDamage(d.dps * dt);
      any = true;
    }
    this.ringT = (this.ringT || 0) - dt;
    if (any && this.ringT <= 0) {
      this.ringT = 1.2;
      g.fx.shockwave(this.pos, d.range, [2.4, 0.6, 3, 0.6], 0.9);
    }
  }

  /** the Core rings out: everything of ours near it is struck */
  pulse(dt, armed, every = this.def.rof) {
    const g = this.game, d = this.def;
    this.pulseT = (this.pulseT ?? 3) - dt;
    if (dt === 0) this.pulseT -= 1 / every / 4;
    if (this.pulseT > 0 || !armed) return;
    this.pulseT = 1 / every;
    const R = d.core ? 8 : d.range;
    g.fx.shockwave(this.pos, R, [4, 1.1, 5, 1], 0.8);
    g.fx.energyBurst(_v.copy(this.pos).setY(this.pos.y + this.topY * 0.6), [5, 1.4, 6], 3);
    g.audio.play('shield_break', { x: this.pos.x, z: this.pos.z, volume: 0.9 });
    g.shakeAt(this.pos, 0.3);
    const dmg = d.dmg * (g.diff?.enemyDmg || 1);
    for (const s of g.squads) if (s.alive && Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z) < R) s.takeDamage(dmg);
    if (g.hero?.alive && Math.hypot(g.hero.pos.x - this.pos.x, g.hero.pos.z - this.pos.z) < R) g.hero.takeDamage(dmg);
  }

  dispose() {
    this.game.scene.remove(this.rig.root);
    this.mat.dispose();
  }
}

// ----------------------------------------------------------------------------- the operation
export class Offense {
  constructor(game) {
    this.game = game;
    const d = game.def;
    game.squads = [];
    game.synod = [];
    for (const p of d.synod || []) game.synod.push(new SynodDefence(game, p.t, p.at[0], p.at[1], p.tier || 1));
    const [ci, cj] = d.core;
    this.core = new SynodDefence(game, d.coreType || 'synodcore', ci, cj, 1);
    game.synod.push(this.core);
    this.income = d.income || 0;
    this.incomeAcc = 0;
    this.regrow = d.regrow || 0;
    this.graves = [];
  }

  /** a squad deploys at the lane point nearest the click, if that point lies in a powered field */
  deploy(type, point) {
    const g = this.game, L = g.level, def = SQUADS[type];
    if (g.credits < def.cost) {
      g.say('insufficient');
      g.audio.play('ui_error');
      return false;
    }
    const road = g.powers.nearestRoad(point);
    if (!road || road.d > 5) {
      g.notify('Squads deploy onto a lane.', 'warn');
      g.audio.play('ui_error');
      return false;
    }
    const at = new THREE.Vector3();
    L.samplePath(L.routes[road.route], road.dist, at, _d);
    if (g.grid && !g.grid.fieldAt(at.x, at.z)) {
      g.notify('Squads can only deploy inside your power field. Push relays forward to deploy further up a lane.', 'warn');
      g.audio.play('ui_error');
      return false;
    }
    g.spend(def.cost);
    const s = new Squad(g, type, road.route, road.dist);
    g.squads.push(s);
    g.fx.energyBurst(_v.copy(s.pos).setY(s.pos.y + 1), [1.4, 3.4, 4.4], 1.4);
    g.fx.shockwave(s.pos, 2.2, [0.8, 2.4, 3, 1], 0.4);
    g.audio.play('reinforce_land', { x: s.pos.x, z: s.pos.z, volume: 0.7 });
    g.stats.built++;
    return true;
  }

  coreDown(c) {
    const g = this.game;
    g.notify(c.type === 'crown' ? 'The Crown is breaking. The Countersong is through!' : 'The Synod Core is down!', 'good');
    for (const s of g.synod) if (s.alive && s !== c) s.damage(s.hp + 1);
    g.weapons.after(2.5, () => g.victory());
  }

  update(dt) {
    const g = this.game;
    // the war chest: a steady stipend from home
    this.incomeAcc += this.income * dt;
    if (this.incomeAcc >= 10) {
      g.earn(Math.floor(this.incomeAcc), null, false);
      this.incomeAcc -= Math.floor(this.incomeAcc);
    }
    for (const s of g.squads) s.update(dt);
    g.squads = g.squads.filter((s) => s.alive);
    for (const s of g.synod) s.update(dt);
    // the Synod regrows what it has lost, unless our forces hold the ground
    if (this.regrow) {
      for (const s of g.synod) {
        if (s.alive || s.def.core || s.regrown) continue;
        s.graveT = (s.graveT || 0) + dt;
        const held = g.squads.some((q) => q.alive && Math.hypot(q.pos.x - s.pos.x, q.pos.z - s.pos.z) < 7);
        if (held) s.graveT = 0;
        if (s.graveT > this.regrow) {
          s.regrown = true;
          s.dispose();
          const n = new SynodDefence(g, s.type, s.i, s.j, 1);
          g.synod.push(n);
          g.fx.energyBurst(_v.copy(n.pos).setY(n.pos.y + 1.5), [4.5, 1.3, 5.5], 2.5);
          g.notify(`The Synod has regrown a ${n.def.name}.`, 'warn');
        }
      }
      g.synod = g.synod.filter((s) => s.alive || !s.regrown);
    }
  }

  dispose() {
    for (const s of this.game.squads) s.dispose();
    for (const s of this.game.synod) s.dispose();
  }
}

export { WARHEADS };
