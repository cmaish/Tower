// Friendly Guardian tanks delivered by the Armoured Support power. They drive
// up the road toward the enemy spawn, holding position to fight anything in range.
import * as THREE from 'three';
import { buildUnitModel, UNIT_BUILDERS } from '../models/units.js';
import { angleDiff, approachAngle, clamp, damp, rand } from '../core/util.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3();

export class Friendly {
  constructor(game, routeIdx, dist, hpMul = 1) {
    this.game = game;
    this.path = game.level.routes[routeIdx];
    this.dist = dist;
    this.lane = rand(-0.25, 0.25);
    this.maxHp = 1100 * hpMul;
    this.hp = this.maxHp;
    this.alive = true;
    this.size = 0.9;
    this.topY = 1.2;
    this.speed = 2.3;
    this.range = 8;
    this.dmg = 95;
    this.rof = 0.85;
    this.cooldown = rand(0.3, 0.9);
    this.rig = buildUnitModel(UNIT_BUILDERS.bastion ? 'bastion' : 'guardian');
    this.mat = this.rig.material;
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.flash = 0;
    this.drop = 1; // 1 = still falling from the dropship
    game.scene.add(this.rig.root);
    this.sound = game.audio.loop('tracks', { x: 0, z: 0, volume: 0 });
    this.place(0);
    this.pos.y += 6;
  }

  place(dt) {
    const L = this.game.level;
    L.samplePath(this.path, this.dist, _v, _d);
    _v.x += -_d.z * this.lane;
    _v.z += _d.x * this.lane;
    const gy = L.groundHeight(_v.x, _v.z);
    // driving toward the spawn = against the path direction
    const yaw = Math.atan2(-_d.x, -_d.z);
    this.yaw = dt > 0 ? approachAngle(this.yaw, yaw, 3 * dt) : yaw;
    this.pos.x = _v.x;
    this.pos.z = _v.z;
    if (this.drop <= 0) this.pos.y = gy;
    this.ground = gy;
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    this.flash = 1;
    if (this.hp <= 0) this.die();
  }

  die() {
    const g = this.game;
    this.alive = false;
    g.fx.explosion(_v.copy(this.pos).setY(this.pos.y + 0.6), 1.1, { normal: g.level.terrainNormal(this.pos.x, this.pos.z) });
    g.audio.play('explosion_medium', { x: this.pos.x, z: this.pos.z });
    this.dispose();
  }

  update(dt) {
    const g = this.game;
    if (!this.alive) return;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.mat.userData.uniforms.uFlash.value = this.flash * 0.25;
    if (this.drop > 0) {
      // descend under thrusters
      this.pos.y = Math.max(this.ground, this.pos.y - dt * 7);
      if (Math.random() < dt * 40 * g.fx.q) g.fx.p.emit({ additive: true, pos: _v.copy(this.pos).setY(this.pos.y - 0.1), vel: _n.set(rand(-0.5, 0.5), -4, rand(-0.5, 0.5)), size: 0.5, size1: 0.1, life: 0.25, cell: 3, color: [2, 3, 5, 1], color1: [0.5, 0.8, 2, 0] });
      if (this.pos.y <= this.ground + 0.01) {
        this.drop = 0;
        for (let k = 0; k < 6; k++) g.fx.dust(_v.set(this.pos.x + rand(-1, 1), this.ground + 0.2, this.pos.z + rand(-1, 1)), 1.6);
        g.audio.play('reinforce_land', { x: this.pos.x, z: this.pos.z, volume: 0.8 });
        g.shakeAt(this.pos, 0.15);
      }
      this.sync(dt);
      return;
    }
    // acquire target
    this.scan = (this.scan || 0) - dt;
    if (this.scan <= 0 || !this.target || !this.target.alive) {
      this.scan = 0.3;
      let best = null, bd = this.range;
      for (const e of g.enemies) {
        if (!e.targetable || e.air) continue;
        const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      this.target = best;
    }
    const t = this.target;
    // advance unless engaging at close range
    const engaged = t && Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < 6.5;
    if (!engaged) this.dist = Math.max(0, this.dist - this.speed * dt);
    this.moving = !engaged;
    this.place(dt);
    if (this.dist <= 3) {
      // reached the enemy staging area: withdraw
      this.alive = false;
      for (let k = 0; k < 5; k++) g.fx.dust(_v.set(this.pos.x + rand(-1, 1), this.pos.y + 0.3, this.pos.z + rand(-1, 1)), 1.4);
      this.dispose();
      return;
    }
    const r = this.rig;
    if (t) {
      const want = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z) - this.yaw;
      const aimer = r.turret || r.body;
      aimer.rotation.y = approachAngle(aimer.rotation.y, want, 3 * dt);
      this.cooldown -= dt;
      if (this.cooldown <= 0 && Math.abs(angleDiff(aimer.rotation.y, want)) < 0.15) {
        this.cooldown = 1 / this.rof;
        r.root.updateMatrixWorld(true);
        const mz = r.muzzles[0].getWorldPosition(new THREE.Vector3());
        const aim = t.aimPoint.clone();
        g.fx.muzzle(mz, aim.clone().sub(mz).normalize(), 1.0, [0.5, 0.9, 1]);
        if (r.recoil?.[0]) r.recoil[0].position.z = -0.2;
        g.audio.play('cannon', { x: this.pos.x, z: this.pos.z, volume: 0.7 });
        g.weapons.shell(mz, aim, 45, () => {
          g.fx.energyBurst(aim, [1.4, 3.4, 4.4], 0.8);
          g.weapons.hit(t, this.dmg, 'ap', null);
          g.weapons.splash(aim, 1.0, this.dmg * 0.3, 'ap', null);
        });
      }
    } else if (r.turret) r.turret.rotation.y = damp(r.turret.rotation.y, 0, 2, dt);
    if (r.recoil?.[0]) r.recoil[0].position.z = damp(r.recoil[0].position.z, 0, 8, dt);
    r.tick?.(dt, { speed: this.moving ? this.speed : 0, t: g.time });
    if (this.moving && Math.random() < dt * 6 * g.fx.q) g.fx.dust(_v.copy(this.pos).setY(this.pos.y + 0.15), 0.7);
    if (this.moving) {
      this.trackD = (this.trackD || 0) + this.speed * dt;
      if (this.trackD > 0.55) {
        this.trackD = 0;
        g.fx.tracks.add(this.pos, this.yaw, 1.05, g.level.terrainNormal(this.pos.x, this.pos.z, _n));
      }
    }
    if (this.hp < this.maxHp * 0.4 && Math.random() < dt * 4 * g.fx.q) g.fx.smokePuff(_v.copy(this.pos).setY(this.pos.y + 1), 0.5, [0.15, 0.15, 0.15, 0.5], 1.6);
    this.sync(dt);
    if (this.sound) {
      this.sound.setPosition(this.pos.x, this.pos.z);
      this.sound.setVolume(this.moving ? 0.55 : 0.2);
    }
  }

  sync(dt) {
    const r = this.rig;
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.yaw;
    const L = this.game.level;
    L.terrainNormal(this.pos.x, this.pos.z, _n);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    r.body.rotation.x = damp(r.body.rotation.x, -Math.atan2(_n.x * fx + _n.z * fz, _n.y) * 0.8, 6, dt);
    r.body.rotation.z = damp(r.body.rotation.z, Math.atan2(_n.x * fz - _n.z * fx, _n.y) * 0.8, 6, dt);
  }

  dispose() {
    this.sound?.stop(0.3);
    this.sound = null;
    if (!this.rig) return;
    this.game.scene.remove(this.rig.root);
    this.mat.dispose();
    this.rig = null;
  }
}
