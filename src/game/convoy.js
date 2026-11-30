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

  /** the waves for the current stop are done: drive on, if the schedule says so */
  onWaveCleared(waveN) {
    const next = this.legs[waveN];
    if (next === undefined || next <= this.stop || this.moving) return false;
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
  }
}
