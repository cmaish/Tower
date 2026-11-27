// RTS camera rig: target on ground, yaw/pitch/distance with smoothing and trauma shake.
import * as THREE from 'three';
import { clamp, damp, lerp } from './util.js';

export class RTSCamera {
  constructor(aspect) {
    this.camera = new THREE.PerspectiveCamera(30, aspect, 1, 900);
    this.target = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.yaw = 0;
    this.yawGoal = 0;
    this.dist = 50;
    this.distGoal = 50;
    this.minDist = 16;
    this.maxDist = 82;
    this.pitchNear = THREE.MathUtils.degToRad(42);
    this.pitchFar = THREE.MathUtils.degToRad(58);
    this.bounds = { minX: -30, maxX: 30, minZ: -20, maxZ: 20 };
    this.trauma = 0;
    this.shakeT = 0;
    this.heightAt = () => 0;
    this.cinematic = null; // {t, update(cam,dt)}
    this.update(1);
  }

  setBounds(b, pad = 4) {
    this.bounds = { minX: b.minX - pad, maxX: b.maxX + pad, minZ: b.minZ - pad, maxZ: b.maxZ + pad };
  }

  jumpTo(x, z, dist) {
    this.goal.set(x, 0, z);
    this.target.copy(this.goal);
    if (dist) this.dist = this.distGoal = dist;
  }

  panBy(dx, dz) {
    // dx,dz in screen-aligned world units
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.goal.x += dx * c + dz * s;
    this.goal.z += -dx * s + dz * c;
    this.clampGoal();
  }

  zoomBy(f) {
    this.distGoal = clamp(this.distGoal * f, this.minDist, this.maxDist);
  }

  rotateBy(a) {
    this.yawGoal += a;
  }

  clampGoal() {
    const b = this.bounds;
    this.goal.x = clamp(this.goal.x, b.minX, b.maxX);
    this.goal.z = clamp(this.goal.z, b.minZ, b.maxZ);
  }

  addTrauma(v) {
    this.trauma = Math.min(1, this.trauma + v);
  }

  get pitch() {
    const t = (this.dist - this.minDist) / (this.maxDist - this.minDist);
    return lerp(this.pitchNear, this.pitchFar, clamp(t, 0, 1));
  }

  /** Visible half-width at ground (approx) – used for audio listener & LOD. */
  get viewRadius() {
    return this.dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) * 0.5) * this.camera.aspect;
  }

  update(dt) {
    if (this.cinematic) {
      this.cinematic.update(this, dt);
      return;
    }
    this.target.x = damp(this.target.x, this.goal.x, 10, dt);
    this.target.z = damp(this.target.z, this.goal.z, 10, dt);
    this.dist = damp(this.dist, this.distGoal, 9, dt);
    this.yaw = damp(this.yaw, this.yawGoal, 8, dt);
    const gy = this.heightAt(this.target.x, this.target.z);
    this.target.y = damp(this.target.y, Math.max(0, gy * 0.5), 4, dt);
    const p = this.pitch;
    const cam = this.camera;
    const horiz = Math.cos(p) * this.dist;
    cam.position.set(
      this.target.x + Math.sin(this.yaw) * horiz,
      this.target.y + Math.sin(p) * this.dist,
      this.target.z + Math.cos(this.yaw) * horiz
    );
    cam.lookAt(this.target);
    // trauma shake (perlin-ish via sines)
    if (this.trauma > 0) {
      this.shakeT += dt * 30;
      const s = this.trauma * this.trauma;
      const t = this.shakeT;
      cam.rotation.z += (Math.sin(t * 1.3) * 0.5 + Math.sin(t * 2.9) * 0.5) * 0.012 * s;
      cam.position.x += (Math.sin(t * 1.7 + 1) + Math.sin(t * 3.1)) * 0.25 * s;
      cam.position.y += (Math.sin(t * 2.3 + 2) + Math.sin(t * 3.7)) * 0.2 * s;
      this.trauma = Math.max(0, this.trauma - dt * 1.4);
    }
  }
}
