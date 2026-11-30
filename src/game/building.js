// Player structures: defence towers and support buildings.
import * as THREE from 'three';
import { BUILDINGS, RANKS, totalCost, REPAIR_COST, REPAIR_RATE, WARHEADS } from './defs.js';
import { buildTowerModel } from '../models/towers.js';
import { STRUCTURE_BUILDERS } from '../models/structures.js';
import { createModelMaterial } from '../core/materials.js';
import { TILE, T } from '../world/level.js';
import { angleDiff, approachAngle, clamp, damp, rand } from '../core/util.js';
import { RAILGUN_DELAY } from '../audio/audio.js';
import { OVERDRIVE } from './tech.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Vector3();
let NEXT_ID = 1;
const BUILD_TIME = 1.6;

export class Building {
  constructor(game, type, i, j) {
    this.id = NEXT_ID++;
    this.game = game;
    this.type = type;
    this.def = BUILDINGS[type];
    this.i = i;
    this.j = j;
    this.size = this.def.size;
    this.tier = 0;
    const L = game.level;
    this.pos = new THREE.Vector3((i + this.size / 2) * TILE - L.halfW, 0, (j + this.size / 2) * TILE - L.halfH);
    // base height: min of footprint corners so nothing floats
    let h = Infinity;
    for (let y = j; y < j + this.size; y++) for (let x = i; x < i + this.size; x++) h = Math.min(h, L.tileHeight[L.idx(x, y)]);
    this.pos.y = h;
    this.highGround = L.isHighGround(i, j);
    this.maxHp = Math.round(this.def.hp * this.hpMul);
    this.hp = this.maxHp;
    this.alive = true;
    this.state = 'building';
    this.buildT = 0;
    // Veteran Crews research: new towers arrive already ranked up
    const vet = this.def.cat === 'defense' && game.tech?.has('crews');
    this.kills = vet ? RANKS[1].kills : 0;
    this.rank = vet ? 1 : 0;
    this.empT = 0;
    this.jammed = false;
    this.damageDealt = 0;
    this.cooldown = 0.3;
    this.scanT = 0;
    this.target = null;
    this.targetMode = this.def.targetMode || 'first';
    this.repairing = false;
    this.flash = 0;
    this.charge = 0;
    this.spin = 0;
    this.salvoLeft = 0;
    this.placedAt = game.time;
    this.incomeT = 0;
    this.invested = this.def.tiers[0].cost;
    this.buildModel();
  }

  get stats() {
    if (this.tier >= 2 && this.def.specs) return this.def.specs[this.spec === 'b' ? 1 : 0];
    return this.def.tiers[this.tier];
  }
  /** Weapon behaviour: specialisations may change it (flak, rail, swarm, ...). */
  get mode() {
    return this.stats.mode || this.type;
  }
  get warhead() {
    return this.stats.warhead || this.def.warhead;
  }
  get minRange() {
    return this.stats.minRange ?? this.def.minRange ?? 0;
  }
  /** True when the next upgrade is a choice between two specialisations. */
  get choosingSpec() {
    return !!this.def.specs && this.tier === 1 && this.state === 'active' && !this.obsolete;
  }
  get isDefense() {
    return this.def.cat === 'defense';
  }
  get hpMul() {
    return this.game.tech?.has('plating') ? 1.3 : 1;
  }
  refreshMaxHp() {
    const f = this.hp / this.maxHp;
    this.maxHp = Math.round(this.def.hp * (1 + Math.min(this.tier, 2) * 0.35 + (this.overdriven ? 0.2 : 0)) * this.hpMul);
    this.hp = this.maxHp * f;
  }
  /** Mk IV Overdrive: a fourth level after specialising (from Act II). */
  get overdriven() {
    return this.tier >= 3;
  }
  /** Fire-rate multiplier from research, Overdrive and jamming. */
  get rofFactor() {
    const g = this.game;
    let f = g.tech?.has('loaders') ? 1.15 : 1;
    if (this.overdriven) f *= OVERDRIVE.rof;
    if (this.jammed) f *= 0.45;
    return f;
  }
  get range() {
    const s = this.stats;
    if (!s.range) return 0;
    let r = s.range * (this.highGround ? 1.15 : 1) * (this.game.tech?.has('optics') ? 1.1 : 1) * (this.overdriven ? OVERDRIVE.range : 1) * (this.game.rules?.rangeMul || 1);
    if (this.mode === 'arc' && this.game.storm > 0.5) r *= 1.25;
    return r;
  }
  get maxTier() {
    return this.def.specs ? (this.game.overdrive ? 3 : 2) : this.def.tiers.length - 1;
  }
  get canUpgrade() {
    return this.tier < this.maxTier && this.state === 'active' && !this.obsolete;
  }
  get upgradeCost() {
    if (!this.canUpgrade) return 0;
    if (this.choosingSpec) return Math.min(this.def.specs[0].cost, this.def.specs[1].cost);
    if (this.tier === 2 && this.def.specs) return this.overdriveCost;
    return this.def.tiers[this.tier + 1].cost;
  }
  get overdriveCost() {
    return Math.round((this.specCost(this.spec) * OVERDRIVE.costMul) / 50) * 50;
  }
  /** The next plain upgrade ({label, cost}) for the HUD, or null when a spec choice or nothing is next. */
  get nextUpgrade() {
    if (!this.canUpgrade || this.choosingSpec) return null;
    if (this.tier === 2 && this.def.specs) return { label: 'Mk IV Overdrive', cost: this.overdriveCost };
    return this.def.tiers[this.tier + 1];
  }
  specCost(key) {
    return this.def.specs[key === 'b' ? 1 : 0].cost;
  }
  get sellValue() {
    if (this.game.convoy?.moving) return this.invested; // packed up onto the Crawler
    const fresh = this.game.time - this.placedAt < 8 && this.tier === 0;
    return Math.floor(this.invested * (fresh ? 1 : this.game.tech?.has('engineers') ? 0.85 : 0.6));
  }
  get powered() {
    if (this.game.grid) return this.gridOn !== false;
    return !this.def.needsPower || !this.game.lowPower;
  }
  get dpsLabel() {
    const s = this.stats;
    if (!s.dmg) return 0;
    const m = this.mode;
    let mult = 1;
    if (m === 'sam' || m === 'swarm') mult = s.salvo || 1;
    else if (m === 'arc') mult = 1 + (s.chain - 1) * 0.5;
    else if (m === 'cluster') mult = s.bomblets * 0.6;
    else if (m === 'prism') mult = 1 + s.split * s.splitMul * 0.6;
    else if (m === 'napalm') mult = 1 + (s.poolDps * s.poolTime) / s.dmg * 0.4;
    else if (this.rig?.muzzles?.length > 1 && (m === 'cannon' || m === 'howitzer')) mult = this.rig.muzzles.length;
    return Math.round(s.dmg * s.rof * mult * RANKS[this.rank].dmg * RANKS[this.rank].rof * this.rofFactor * (this.overdriven ? OVERDRIVE.dmg : 1));
  }

  buildModel() {
    const g = this.game;
    if (this.rig) {
      g.scene.remove(this.rig.root);
    }
    const t = this.type, tier = Math.min(this.tier, 2) + 1;
    if (this.isDefense) {
      this.rig = buildTowerModel(t, tier, this.spec);
      this.mat = this.rig.material;
    } else {
      this.mat = this.mat || createModelMaterial();
      this.rig = (STRUCTURE_BUILDERS[t] || STRUCTURE_BUILDERS[this.def.size > 1 ? 'reactor' : 'extractor'])(tier, this.mat);
    }
    this.rig.root.position.copy(this.pos);
    // shoreline structures (the tidal turbine reaches out along +Z) turn to face the most open water
    if (this.def.nearWater) {
      const L = g.level;
      let best = [0, 1], bs = -1;
      for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        let sc = dx && dz ? -0.5 : 0;
        for (let k = 1; k <= 2; k++) if (L.getType(this.i + dx * k, this.j + dz * k) === T.WATER) sc += k === 1 ? 2 : 1;
        if (sc > bs) { bs = sc; best = [dx, dz]; }
      }
      this.rig.root.rotation.y = Math.atan2(best[0], best[1]);
    }
    this.rig.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    // face roughly toward nearest road
    if (this.rig.yaw) this.rig.yaw.rotation.y = rand(0, Math.PI * 2);
    g.scene.add(this.rig.root);
    this.topY = this.rig.topY || 2;
    this.setBuildProgress(this.state === 'building' ? 0 : 1);
  }

  setBuildProgress(t) {
    const u = this.mat.userData.uniforms;
    if (t >= 1) {
      u.uBuild.value.y = 0;
      if (this.rig.orb) this.rig.orb.visible = true;
      if (this.rig.emitter) this.rig.emitter.visible = true;
      return;
    }
    u.uBuild.value.y = 1;
    u.uBuild.value.x = this.pos.y + (this.topY + 0.3) * t;
    if (this.rig.orb) this.rig.orb.visible = t > 0.9;
    if (this.rig.emitter) this.rig.emitter.visible = t > 0.9;
  }

  upgrade(spec) {
    if (this.tier === 2 && this.def.specs) this.invested += this.overdriveCost;
    this.tier++;
    if (this.tier === 2 && this.def.specs) {
      this.spec = spec === 'b' ? 'b' : 'a';
      this.invested += this.specCost(this.spec);
    } else if (this.tier < 3) this.invested += this.def.tiers[this.tier].cost;
    const ratio = this.hp / this.maxHp;
    this.maxHp = Math.round(this.def.hp * (1 + Math.min(this.tier, 2) * 0.35 + (this.overdriven ? 0.2 : 0)) * this.hpMul);
    this.hp = Math.max(this.maxHp * ratio, this.maxHp * 0.5);
    this.state = 'building';
    this.buildT = 0.15;
    this.buildModel();
  }

  addKill() {
    this.kills++;
    const nr = RANKS.findLastIndex((r) => this.kills >= r.kills);
    if (nr > this.rank) {
      this.rank = nr;
      this.game.onPromoted(this);
    }
  }

  takeDamage(amount) {
    if (!this.alive) return;
    if (this.state === 'building' && this.buildT < 0.2) amount *= 0.5;
    if (this.game.hero?.guards(this.pos)) amount *= 0.5; // inside the Warden's Bulwark
    this.hp -= amount;
    this.flash = 1;
    if (this.hp <= 0 && this.alive) {
      this.hp = 0;
      this.game.destroyBuilding(this);
    }
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    const g = this.game;
    this.flash = Math.max(0, this.flash - dt * 8);
    const u = this.mat.userData.uniforms;
    u.uFlash.value = this.flash * 0.12;
    const sel = g.selected === this, hov = g.hover.building === this;
    u.uRim.value = sel ? 0.7 : hov ? 0.5 : 0.12;
    if (sel) u.uRimColor.value.setRGB(0.4, 1.4, 0.7);
    else if (g.mode === 'sell' && hov) u.uRimColor.value.setRGB(1.6, 1.1, 0.3);
    else if (g.mode === 'repair' && hov) u.uRimColor.value.setRGB(0.4, 1.1, 1.8);
    else u.uRimColor.value.setRGB(1, 0.9, 0.75);
    if (this.state === 'building') {
      this.buildT += dt / BUILD_TIME;
      this.setBuildProgress(this.buildT);
      if (Math.random() < dt * 14 * g.fx.q) {
        const y = this.pos.y + (this.topY + 0.3) * this.buildT;
        g.fx.sparks(_v.set(this.pos.x + rand(-0.7, 0.7) * this.size, y, this.pos.z + rand(-0.7, 0.7) * this.size), 1, [1.5, 4, 6], 2.5);
      }
      if (this.buildT >= 1) {
        this.state = 'active';
        this.setBuildProgress(1);
        g.onBuildingComplete(this);
      }
      return;
    }
    // power flicker; on the grid an unpowered defence goes dark, with a dying flicker as it drops
    const lowPow = g.grid ? false : g.lowPower;
    if (g.grid && !this.powered && this.isDefense) {
      this.flashOff = Math.max(0, (this.flashOff || 0) - dt * 1.5);
      u.uEmissiveBoost.value = this.flashOff > 0 ? (Math.random() < 0.5 ? 1 : 0.05) : 0.06;
    } else u.uEmissiveBoost.value = lowPow ? (Math.random() < 0.1 ? 0.15 : 0.55) : 1;
    // self heal (elite, nanites) + repair
    const rk = RANKS[this.rank];
    const heal = rk.heal + (g.tech?.has('engineers') ? 0.005 : 0);
    if (heal && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * heal * dt);
    // knocked offline by an EMP shockwave: sparks, dark lights, no firing
    if (this.empT > 0) {
      this.empT -= dt;
      u.uEmissiveBoost.value = 0.08;
      u.uRim.value = Math.max(u.uRim.value, 0.5);
      u.uRimColor.value.setRGB(0.5, 0.9, 2.2);
      if (Math.random() < dt * 9 * g.fx.q) g.fx.sparks(_v.set(this.pos.x + rand(-0.5, 0.5), this.pos.y + rand(0.4, this.topY), this.pos.z + rand(-0.5, 0.5)), 2, [1.5, 2.6, 6], 3);
      if (this.isDefense) return;
    }
    if (this.jammed && Math.random() < dt * 3 * g.fx.q) g.fx.sparks(_v.set(this.pos.x + rand(-0.4, 0.4), this.pos.y + this.topY * rand(0.5, 1), this.pos.z + rand(-0.4, 0.4)), 1, [4, 0.8, 0.6], 2);
    if (this.overdriven && !sel && !hov) {
      u.uRim.value = 0.32 + Math.sin(g.time * 2.5 + this.id) * 0.08;
      u.uRimColor.value.setRGB(1.5, 1.0, 0.3);
    }
    if (this.repairing) {
      if (this.hp >= this.maxHp) this.repairing = false;
      else {
        const costPerSec = this.invested * REPAIR_COST * REPAIR_RATE * (g.tech?.has('engineers') ? 0.6 : 1);
        const c = costPerSec * dt;
        if (g.credits >= c) {
          g.spend(c, true);
          this.hp = Math.min(this.maxHp, this.hp + this.maxHp * REPAIR_RATE * dt);
          if (Math.random() < dt * 5) g.fx.sparks(_v.set(this.pos.x + rand(-0.5, 0.5), this.pos.y + rand(0.4, 1.2), this.pos.z + rand(-0.5, 0.5)), 2, [3, 4, 6], 3);
        } else this.repairing = false;
      }
    }
    // damage states: scorching on the hull as armour drops
    const hpf = this.hp / this.maxHp;
    u.uChar.value = damp(u.uChar.value, Math.max(0, 0.55 - hpf) * 0.7, 3, dt);
    if (hpf < 0.5 && Math.random() < dt * (hpf < 0.25 ? 9 : 4) * g.fx.q) g.fx.smokePuff(_v.set(this.pos.x + rand(-0.4, 0.4), this.pos.y + this.topY * 0.6, this.pos.z + rand(-0.4, 0.4)), 0.7, [0.12, 0.12, 0.12, 0.55], 2.2);
    if (hpf < 0.25 && Math.random() < dt * 8 * g.fx.q) g.fx.fire(_v.set(this.pos.x + rand(-0.5, 0.5), this.pos.y + this.topY * 0.4, this.pos.z + rand(-0.5, 0.5)), 0.8);

    if ((this.mode === 'arc' || this.mode === 'emp') && !this.sound) this.sound = g.audio.loop('tesla_hum', { x: this.pos.x, z: this.pos.z, volume: 0.35 });
    if (this.sound) this.sound.setVolume(this.powered ? 0.35 : 0.05);
    switch (this.def.role) {
      case 'power':
        if (this.rig.fan) this.rig.fan.rotation.y += dt * 8;
        if (this.rig.spin) this.rig.spin.rotation.y += dt * 1.5;
        for (const s of this.rig.smoke || []) if (Math.random() < dt * 3 * g.fx.q) g.fx.smokePuff(_v.copy(s).applyMatrix4(this.rig.root.matrixWorld), 0.8, [0.55, 0.55, 0.55, 0.3], 3.5, _d.set(0.3, 1.2, 0.1));
        return;
      case 'income':
        if (this.rig.drill) {
          this.rig.drill.rotation.y += dt * (lowPow ? 2 : 6);
          this.rig.drill.position.y = this.pos.y * 0 + 0.2 + Math.sin(g.time * 3) * 0.05;
        }
        if (this.rig.rotor) this.rig.rotor.rotation.z += dt * (lowPow ? 1.2 : 3.5);
        this.incomeT += dt * (lowPow ? 0.5 : 1);
        if (this.incomeT >= this.stats.interval) {
          this.incomeT = 0;
          g.earn(Math.round(this.stats.income * (g.rules?.incomeMul || 1)), _v.copy(this.pos).setY(this.pos.y + 2.2), true);
          g.fx.p.emit({ additive: true, pos: _v.copy(this.pos).setY(this.pos.y + 1.2), size: 1.2, size1: 2.4, life: 0.5, cell: 0, color: g.grid ? [3.4, 2.3, 0.6, 1] : [0.4, 3, 0.8, 1], color1: g.grid ? [0.8, 0.4, 0, 0] : [0, 0.5, 0.1, 0] });
        }
        return;
      case 'grid': {
        // reactors and relays: rings turn and the core breathes while the node is live
        const on = this.gridOn !== false;
        const k = on ? 1 : 0.08;
        for (const r of this.rig.spinners || []) r.rotation.y += dt * 1.2 * k;
        for (const r of this.rig.spinRings || []) r.rotation.y += dt * 0.8 * k;
        if (this.rig.spin) this.rig.spin.rotation.y += dt * 1.5 * k;
        if (this.rig.orbMat) this.rig.orbMat.emissiveIntensity = on ? 2 + Math.sin(g.time * 3 + this.id) * 0.8 : 0.15;
        if (!on) u.uEmissiveBoost.value = Math.random() < 0.04 ? 0.6 : 0.1;
        return;
      }
      case 'uplink':
        if (this.rig.dish) this.rig.dish.rotation.y += dt * 0.15;
        if (this.rig.emitterMat) this.rig.emitterMat.emissiveIntensity = 1 + Math.sin(g.time * 4) * 0.5 + g.orbitalCharge * 2;
        return;
    }
    this.updateTower(dt);
  }

  findTarget() {
    const g = this.game;
    const R = this.range, R2 = R * R;
    const minR = this.minRange;
    const def = this.def;
    const preferAir = this.stats.preferAir;
    let best = null, bestScore = -Infinity;
    for (const e of g.enemies) {
      if (!this.canSee(e)) continue;
      if (e.air ? !def.air : !def.ground) continue;
      if (def.navalOnly && !e.def.naval) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > R2 || d2 < minR * minR) continue;
      let score;
      switch (this.targetMode) {
        case 'last': score = -e.dist + e.remaining * 0; score = e.remaining; break;
        case 'strong': score = e.hp; break;
        case 'close': score = -d2; break;
        default: score = -e.remaining;
      }
      // light preference for effective targets
      const eff = WARHEADS[this.warhead][e.armor] || 0;
      score += eff * 0.001;
      if (preferAir && e.air) score += 1e6;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  /** Submerged submarines can only be seen by anti-submarine towers. */
  canSee(e) {
    if (e.submerged && e.def.sub) return e.alive && !!this.def.antiSub;
    return e.targetable;
  }

  targetValid(e) {
    if (!e || !this.canSee(e)) return false;
    const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
    const d2 = dx * dx + dz * dz;
    const minR = this.minRange;
    return d2 <= this.range * this.range * 1.04 && d2 >= minR * minR;
  }

  /** Silencer: no target; everything in the field is silenced, and Shatter Pulse also rings for damage. */
  updateAura(dt, powered, rofMul) {
    const g = this.game, rig = this.rig, s = this.stats;
    const on = powered && !(this.empT > 0);
    if (rig.orbMat) {
      rig.orbMat.emissiveIntensity = damp(rig.orbMat.emissiveIntensity, on ? 1.6 + Math.sin(g.time * 2.2 + this.id) * 0.5 : 0.1, 6, dt);
      rig.orb.rotation.y += dt * 0.6;
    }
    this.ringKick = Math.max(0, (this.ringKick || 0) - dt * 2);
    if (rig.spinRings) rig.spinRings.rotation.y += dt * (on ? 1.4 + this.ringKick * 9 : 0.1);
    if (!on) return;
    const R = this.range, R2 = R * R;
    const inField = (e) => e.alive && !e.submerged && (e.pos.x - this.pos.x) ** 2 + (e.pos.z - this.pos.z) ** 2 <= R2;
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 0.25;
      for (const e of g.enemies) if (inField(e)) e.silence(0.5, s.slow, s.vuln);
    }
    // the field is visible as a slow, soft ring
    this.ringT = (this.ringT ?? Math.random() * 2) - dt;
    if (this.ringT <= 0) {
      this.ringT = 2.4;
      g.fx.shockwave(this.pos, R, [0.9, 0.8, 1.8, 0.3], 1.4);
    }
    if (s.pulse) {
      this.cooldown -= dt * rofMul;
      if (this.cooldown <= 0) {
        this.cooldown = s.pulse.every;
        let n = 0;
        for (const e of g.enemies) {
          if (!inField(e)) continue;
          g.weapons.hit(e, s.pulse.dmg + s.pulse.pct * e.maxHp * (e.boss ? 0.33 : 1), 'sonic', this);
          n++;
        }
        if (n) {
          this.ringKick = 1;
          g.fx.shockwave(this.pos, R, [1.8, 1.4, 3.4, 0.9], 0.45);
          g.audio.play('emp_pulse', { x: this.pos.x, z: this.pos.z, volume: 0.6 });
        }
      }
    }
  }

  updateTower(dt) {
    const g = this.game;
    const rig = this.rig;
    const powered = this.powered;
    const rk = RANKS[this.rank];
    const rofMul = (g.lowPower ? 0.5 : 1) * rk.rof * this.rofFactor;
    if (this.mode === 'aura') return this.updateAura(dt, powered, rofMul);
    this.cooldown -= dt * rofMul;
    this.scanT -= dt;
    if (this.scanT <= 0 || !this.targetValid(this.target)) {
      this.scanT = 0.2;
      const t = powered ? this.findTarget() : null;
      if (t !== this.target) {
        this.target = t;
      }
    }
    const t = this.target;
    // charge visuals for energy towers
    if (rig.orbMat) {
      const want = !powered ? 0.1 : this.charge > 0 ? 1.5 + this.charge * 4 : 1.2 + Math.sin(g.time * 3) * 0.3;
      rig.orbMat.emissiveIntensity = damp(rig.orbMat.emissiveIntensity, want, 10, dt);
      rig.orb.rotation.y += dt * (this.mode === 'lance' || this.mode === 'prism' ? 1.5 : 0.5);
    }
    if (rig.spinRings) rig.spinRings.rotation.y += dt * (this.charge > 0 ? 7 : 0.8);
    // idle scanning
    if (!t) {
      this.spin = damp(this.spin, 0, 2, dt);
      this.charge = Math.max(0, this.charge - dt);
      if (rig.yaw && powered) rig.yaw.rotation.y += Math.sin(g.time * 0.4 + this.id) * dt * 0.3;
      if (rig.spinners) for (const s of rig.spinners) s.rotation.z += this.spin * dt;
      if ((this.mode === 'arc' || this.mode === 'emp') && powered && Math.random() < dt * 0.8) this.idleArc();
      for (const rc of rig.recoil) rc.position.z = damp(rc.position.z, 0, 8, dt);
      if (rig.radar) rig.radar.rotation.y += dt * 1.5;
      return;
    }
    if (rig.radar) rig.radar.rotation.y += dt * 5;
    // aim
    let aligned = true;
    const aim = t.aimPoint;
    if (rig.yaw) {
      const want = Math.atan2(aim.x - this.pos.x, aim.z - this.pos.z);
      rig.yaw.rotation.y = approachAngle(rig.yaw.rotation.y, want, this.def.turn * dt);
      aligned = Math.abs(angleDiff(rig.yaw.rotation.y, want)) < (this.mode === 'vulcan' ? 0.25 : 0.12);
      if (rig.pitch && !rig.fixedPitch && !rig.lob) {
        const muzzleY = this.pos.y + (rig.yaw.position.y + rig.pitch.position.y);
        const dist = Math.hypot(aim.x - this.pos.x, aim.z - this.pos.z);
        const p = -Math.atan2(aim.y - muzzleY, dist);
        rig.pitch.rotation.x = damp(rig.pitch.rotation.x, clamp(p, -0.9, 0.3), 8, dt);
      }
      if (rig.lob) {
        const dist = Math.hypot(aim.x - this.pos.x, aim.z - this.pos.z);
        rig.pitch.rotation.x = damp(rig.pitch.rotation.x, -0.45 - (dist / this.range) * 0.5, 4, dt);
      }
    }
    for (const rc of rig.recoil) rc.position.z = damp(rc.position.z, 0, 8, dt);
    if (rig.spinners) {
      this.spin = damp(this.spin, 40, 4, dt);
      for (const s of rig.spinners) s.rotation.z += this.spin * dt;
    }
    if (!aligned) return;
    const fire = () => {
      if (this.cooldown > 0) return false;
      this.cooldown = 1 / this.stats.rof;
      return true;
    };
    switch (this.mode) {
      case 'vulcan':
        if (this.cooldown <= 0 && this.spin > 15) {
          this.cooldown += 1 / this.stats.rof;
          if (this.cooldown < -0.2) this.cooldown = 0;
          g.weapons.fireVulcan(this, t);
        }
        break;
      case 'flak':
        if (fire()) g.weapons.fireFlak(this, t);
        break;
      case 'cannon':
        if (fire()) g.weapons.fireCannon(this, t);
        break;
      case 'rail':
        if (fire()) {
          // capacitor whine first; the slug leaves on the audible crack
          g.audio.play('railgun', { x: this.pos.x, z: this.pos.z });
          const mz = rig.muzzles[0].getWorldPosition(new THREE.Vector3());
          for (let k = 0; k < 10; k++) g.fx.p.emit({ additive: true, pos: _w.copy(mz).add(_d.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.6)), vel: _q.copy(_d).multiplyScalar(-1.6), size: 0.1, size1: 0.02, life: RAILGUN_DELAY, cell: 12, color: [1.2, 2.4, 5, 1], color1: [0.5, 1, 3, 0] });
          g.weapons.after(RAILGUN_DELAY ?? 0.36, () => this.alive && g.weapons.fireRail(this, t));
        }
        break;
      case 'sam':
        if (this.salvoLeft > 0) {
          this.salvoT -= dt;
          if (this.salvoT <= 0) {
            this.salvoT = 0.14;
            g.weapons.fireMissile(this, t, this.stats.salvo - this.salvoLeft);
            this.salvoLeft--;
          }
        } else if (fire()) {
          this.salvoLeft = this.stats.salvo;
          this.salvoT = 0;
        }
        if (rig.missiles) {
          const fired = this.salvoLeft > 0 ? this.stats.salvo - this.salvoLeft : this.cooldown > 0.5 / this.stats.rof ? this.stats.salvo : 0;
          rig.missiles.forEach((m, i) => (m.visible = i >= fired));
        }
        break;
      case 'swarm':
        if (fire()) g.weapons.fireSwarm(this, t);
        if (rig.missiles) {
          const ready = this.cooldown < 0.55 / this.stats.rof;
          rig.missiles.forEach((m) => (m.visible = ready));
        }
        break;
      case 'flame':
        if (this.cooldown <= 0) {
          this.cooldown = 0.2;
          g.weapons.fireFlame(this, t);
        }
        g.weapons.flameVisual(this, t, dt);
        break;
      case 'napalm':
        if (fire()) g.weapons.fireNapalm(this, t);
        break;
      case 'howitzer':
        if (fire()) g.weapons.fireArtillery(this, t);
        break;
      case 'torpedo':
        if (fire()) {
          // twin tubes send a second torpedo at another ship in range when there is one
          const n = this.stats.salvo || 1;
          for (let k = 0; k < n; k++) {
            const tk = k === 0 ? t : g.enemies.find((e) => e !== t && e.def.naval && this.canSee(e) && Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < this.range) || t;
            g.weapons.after(k * 0.18, () => this.alive && g.weapons.fireTorpedo(this, tk, k));
          }
        }
        break;
      case 'cluster':
        if (fire()) g.weapons.fireCluster(this, t);
        break;
      case 'arc':
      case 'emp':
      case 'lance':
      case 'prism':
      case 'requiem': {
        const m = this.mode;
        const electric = m === 'arc' || m === 'emp';
        const chargeTime = m === 'arc' ? 0.45 : m === 'emp' ? 0.7 : m === 'requiem' ? 1.8 : 1.1;
        if (this.cooldown <= 0) {
          if (this.charge === 0) g.audio.play(electric ? 'tesla_charge' : m === 'requiem' ? 'orbital_charge' : 'laser_charge', { x: this.pos.x, z: this.pos.z, volume: m === 'requiem' ? 0.55 : 0.7 });
          this.charge += dt;
          if (Math.random() < dt * 30 * g.fx.q) {
            const mz = rig.muzzles[0].getWorldPosition(_v);
            const c = m === 'arc' ? [1.5, 3, 6] : m === 'emp' ? [1, 2.2, 6] : m === 'prism' ? [4, 1.5, 6] : m === 'requiem' ? [3, 2.6, 6] : [6, 3, 1];
            g.fx.p.emit({ additive: true, pos: _w.copy(mz).add(_d.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.9)), vel: _q.copy(_d).multiplyScalar(-2.2), size: 0.12, size1: 0.02, life: 0.35, cell: 12, color: [...c, 1], color1: [c[0], c[1], c[2], 0] });
          }
          if (this.charge >= chargeTime) {
            this.charge = 0;
            this.cooldown = 1 / this.stats.rof;
            if (m === 'arc') g.weapons.fireArc(this, t);
            else if (m === 'emp') g.weapons.fireEmp(this, t);
            else if (m === 'prism') g.weapons.firePrism(this, t);
            else if (m === 'requiem') g.weapons.fireRequiem(this, t);
            else g.weapons.fireLance(this, t);
          }
        }
        break;
      }
    }
  }

  idleArc() {
    const g = this.game;
    const mz = this.rig.muzzles[0].getWorldPosition(new THREE.Vector3());
    const to = mz.clone().add(new THREE.Vector3(rand(-1, 1), rand(-1.6, -0.6), rand(-1, 1)).multiplyScalar(0.9));
    g.fx.lightning(mz, to, new THREE.Color(1.2, 2.2, 4.5), 0.05, 0.12, 0);
  }

  /** Damage dealt by this tower applies veterancy & low-power penalties. */
  dmgMul(e) {
    const tech = this.game.tech;
    let m = RANKS[this.rank].dmg * (this.mode === 'arc' && this.game.storm > 0.5 ? 1.3 : 1);
    if (this.overdriven) m *= OVERDRIVE.dmg;
    if (tech?.has('munitions')) m *= 1.2;
    return m;
  }

  /** Sell / repair helpers for the HUD. */
  get tierLabel() {
    if (this.tier >= 3 && this.def.specs) return this.stats.label + ' Mk IV';
    if (this.tier >= 2 && this.def.specs) return this.stats.label;
    return this.tier === 1 ? this.def.tiers[1].label : '';
  }

  dispose() {
    this.game.scene.remove(this.rig.root);
    this.mat.dispose();
  }
}
