// The Long Haul (Act II). There is no fixed base: the Lantern Core rides the Ark-Crawler down a
// haul road, stopping where the map says. After the waves scheduled for a stop are beaten, the
// Crawler drives on to the next one, and its power field goes with it. While it is moving,
// anything you sell is packed up for a full refund. The Shardborn cross open ground to hunt it,
// re-planning every time it parks.
import * as THREE from 'three';
import { T } from '../world/level.js';
import { buildUnitModel, UNIT_BUILDERS } from '../models/units.js';

const SPEED = 3.2;
const _v = new THREE.Vector3(), _d = new THREE.Vector3();

/** The Ark-Crawler's two sponson turrets: Kestrel's own guns, firing Lantern bolts at anything near */
export class CrawlerGuns {
  constructor(game, rig) {
    this.game = game;
    this.rig = rig;
    this.cd = [0, 0.17];
    // the turrets are a weapon source like a tower: shared damage code reads these
    this.src = { def: { name: 'Ark-Crawler' }, stats: {}, damageDealt: 0, dmgMul: () => 1, addKill() {} };
  }
  update(dt) {
    const g = this.game, turrets = this.rig.turrets || [];
    turrets.forEach((tu, k) => {
      const at = tu.yaw.getWorldPosition(_v);
      let best = null, bd = 10;
      for (const e of g.enemies) {
        if (!e.targetable) continue;
        const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      this.cd[k] -= dt;
      if (!best) return;
      const parentYaw = this.rig.root.rotation.y;
      const want = Math.atan2(best.pos.x - at.x, best.pos.z - at.z) - parentYaw;
      let dy = want - tu.yaw.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      tu.yaw.rotation.y += dy * Math.min(1, dt * 8);
      if (this.cd[k] > 0 || Math.abs(dy) > 0.4) return;
      this.cd[k] = 0.34;
      const mz = tu.muzzle.getWorldPosition(new THREE.Vector3());
      const aim = best.aimPoint.clone();
      g.fx.tracer(mz, aim, new THREE.Color(1.4, 3.6, 4.6), 0.06, 100);
      g.fx.sparks(aim, 3, [1.5, 3.5, 4.5], 3);
      g.weapons.hit(best, 24, 'bullet', this.src);
      if (Math.random() < 0.3) g.audio.play('laser_fire', { x: at.x, z: at.z, volume: 0.25 });
    });
  }
}

export class Convoy {
  constructor(game) {
    this.game = game;
    const L = game.level, d = game.def;
    this.path = L.haulPath;
    // stop k sits at arc length stopAt[k]; wave w is fought at stop legFor(w)
    this.stopAt = L.haulStops.map((s) => s.d);
    this.legs = d.legs; // { [wave]: stop index the Crawler drives to after that wave is cleared }
    this.stop = 0;
    this.s = this.stopAt[0];
    this.moving = false;
    this.target = 0;
    this.yaw = 0;
    this.pos = new THREE.Vector3();
  }

  /** the Crawler stands in for the headquarters building */
  buildModel() {
    const g = this.game, L = g.level;
    const rig = buildUnitModel(UNIT_BUILDERS.crawler ? 'crawler' : 'juggernaut');
    rig.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.rig = rig;
    this.guns = new CrawlerGuns(g, rig);
    this.light = new THREE.PointLight(0xffc764, 14, 16, 1.6);
    (rig.coreLight || rig.root).add(this.light);
    this.place(0);
    return { root: rig.root, material: rig.material, radar: null, rig };
  }

  place(dt) {
    const g = this.game, L = g.level;
    L.samplePath(this.path, this.s, this.pos, _d);
    const want = Math.atan2(_d.x, _d.z);
    let dy = want - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dt > 0 ? dy * Math.min(1, dt * 2.5) : dy;
    this.pos.y = L.terrainHeight(this.pos.x, this.pos.z);
    const r = this.rig.root;
    r.position.copy(this.pos);
    r.rotation.y = this.yaw;
    L.hqCenter.set(this.pos.x, 0, this.pos.z);
  }

  /** the stop the schedule says the Crawler should be at (or driving to) after wave n */
  due(waveN) {
    let want = this.stop;
    for (const [w, k] of Object.entries(this.legs)) if (waveN >= +w && k > want) want = k;
    return want;
  }

  /** a leg is owed: the next wave waits until the field is clear and the Crawler has moved */
  get pending() {
    return !this.moving && this.due(this.game.waveIdx) > this.stop;
  }

  /** the waves for the current stop are done: drive on, if the schedule says so */
  onWaveCleared(waveN) {
    const next = this.due(waveN);
    if (next <= this.stop || this.moving) return false;
    this.depart(next);
    return true;
  }

  depart(next) {
    const g = this.game, L = g.level;
    this.moving = true;
    this.target = next;
    // release the parking footprint so the field is grown from wherever the Crawler is
    this.setFootprint(false);
    g.notify('The Ark-Crawler is moving to the next stop. Defences sold while it moves are packed up for a full refund.', 'good');
    g.audio.play('power_up', { volume: 0.6 });
    g.emit('convoy');
  }

  arrive() {
    const g = this.game, L = g.level;
    this.moving = false;
    this.stop = this.target;
    this.s = this.stopAt[this.stop];
    this.place(0);
    this.setFootprint(true);
    g.footprintChanged();
    g.grid && (g.grid.dirty = true);
    g.notify(this.stop === this.stopAt.length - 1 ? 'The Ark-Crawler has reached the last stop. Hold here.' : 'The Ark-Crawler has parked. Dig in.', 'good');
    g.countdown = Math.max(g.countdown, 22); // time to build at the new stop
    // the crew strip whatever Lumen they find around each stop
    const salvage = g.def.salvage ?? 350;
    if (salvage) g.earn(salvage, _v.copy(this.pos).setY(this.pos.y + 4.5), true);
    g.audio.play('build_complete', { volume: 0.8 });
    g.shakeAt(this.pos, 0.3);
    g.emit('convoy');
  }

  /** claim (or give back) the 3x3 tiles the Crawler parks on */
  setFootprint(on) {
    const L = this.game.level;
    const st = L.haulStops[on ? this.stop : this.stop];
    const [hx, hy] = st.hq;
    for (let j = hy; j < hy + 3; j++)
      for (let i = hx; i < hx + 3; i++) if (L.inside(i, j)) L.type[L.idx(i, j)] = on ? T.HQ : T.ROAD;
    if (on) L.def.hq = [hx, hy];
    this.game.terrain.refreshTiles?.();
  }

  update(dt) {
    const g = this.game;
    let speed = 0;
    if (this.moving) {
      const goal = this.stopAt[this.target];
      const left = goal - this.s;
      speed = Math.min(SPEED, 0.6 + left * 0.5);
      this.s = Math.min(goal, this.s + speed * dt);
      this.place(dt);
      if (g.grid) g.grid.dirty = true;
      if (Math.random() < dt * 14 * g.fx.q) g.fx.dust(_v.copy(this.pos).add(_d.set((Math.random() - 0.5) * 3, 0.2, (Math.random() - 0.5) * 3)), 1.6);
      if (goal - this.s < 0.02) this.arrive();
    }
    this.rig.tick?.(dt, { speed, t: g.time });
    this.guns.update(dt);
  }
}
