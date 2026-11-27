// Unified pointer / touch / keyboard input for the battlefield view.
import * as THREE from 'three';

export class Input {
  constructor(canvas, rtsCam, handler) {
    this.canvas = canvas;
    this.cam = rtsCam;
    this.h = handler; // { onClick(x,y,e), onRightClick(x,y), onHover(x,y), onKey(e) }
    this.keys = new Set();
    this.pointers = new Map();
    this.mouse = { x: -1, y: -1, inside: false };
    this.edgeScroll = true;
    this.enabled = true;
    this.dragging = false;
    this.lastPinch = null;
    const opts = { passive: false };
    canvas.addEventListener('pointerdown', (e) => this.down(e), opts);
    window.addEventListener('pointermove', (e) => this.move(e), opts);
    window.addEventListener('pointerup', (e) => this.up(e), opts);
    window.addEventListener('pointercancel', (e) => this.up(e), opts);
    canvas.addEventListener('wheel', (e) => this.wheel(e), opts);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mouseleave', () => (this.mouse.inside = false));
    canvas.addEventListener('mouseenter', () => (this.mouse.inside = true));
    window.addEventListener('keydown', (e) => this.keydown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  worldPerPixel() {
    const c = this.cam.camera;
    return (2 * this.cam.dist * Math.tan(THREE.MathUtils.degToRad(c.fov) / 2)) / window.innerHeight;
  }

  down(e) {
    if (!this.enabled) return;
    e.preventDefault();
    this.canvas.setPointerCapture?.(e.pointerId);
    this.fling = null;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, type: e.pointerType, moved: 0, t: performance.now() });
    if (this.pointers.size === 2) {
      this.lastPinch = this.pinchState();
      this.twist = 0; // rotation only starts once the fingers have clearly twisted
      this.twistOn = false;
    }
  }

  pinchState() {
    const p = [...this.pointers.values()];
    const dx = p[1].x - p[0].x, dy = p[1].y - p[0].y;
    return { d: Math.hypot(dx, dy), a: Math.atan2(dy, dx), mx: (p[0].x + p[1].x) / 2, my: (p[0].y + p[1].y) / 2 };
  }

  move(e) {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    if (e.pointerType === 'mouse') this.mouse.inside = e.target === this.canvas;
    const p = this.pointers.get(e.pointerId);
    if (!this.enabled) return;
    if (!p) {
      if (e.target === this.canvas) this.h.onHover?.(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    p.moved += Math.abs(dx) + Math.abs(dy);
    if (this.pointers.size === 2) {
      const s = this.pinchState();
      if (this.lastPinch) {
        this.cam.zoomBy(this.lastPinch.d / Math.max(10, s.d));
        let da = s.a - this.lastPinch.a;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        // a pinch always drifts a few degrees; ignore it until the twist passes ~12°
        this.twist += da;
        if (!this.twistOn && Math.abs(this.twist) > 0.21) this.twistOn = true;
        if (this.twistOn) this.cam.rotateBy(-da);
        const k = this.worldPerPixel();
        this.cam.panBy(-(s.mx - this.lastPinch.mx) * k, -(s.my - this.lastPinch.my) * k * 1.3);
      }
      this.lastPinch = s;
      this.dragging = true;
      this.lastPinchUsed = true; // no fling when the last finger lifts after a pinch
      return;
    }
    const threshold = p.type === 'touch' ? 10 : 6;
    const isPanButton = p.button === 2 || p.button === 1 || p.type === 'touch' || (p.button === 0 && this.h.canLeftDrag?.());
    if (p.moved > threshold && isPanButton) {
      this.dragging = true;
      if (e.altKey || (p.button === 1 && e.shiftKey)) {
        this.cam.rotateBy(-dx * 0.006);
      } else {
        const k = this.worldPerPixel();
        this.cam.panBy(-dx * k, -dy * k * 1.3);
        if (p.type === 'touch') {
          // smoothed drag velocity (world units / s) for the release fling
          const now = e.timeStamp || performance.now();
          const dtm = Math.max(4, now - (p.lastT || now - 16)) / 1000;
          p.lastT = now;
          const vx = (-dx * k) / dtm, vz = (-dy * k * 1.3) / dtm;
          p.vx = (p.vx || 0) * 0.6 + vx * 0.4;
          p.vz = (p.vz || 0) * 0.6 + vz * 0.4;
        }
      }
    }
    if (p.type !== 'touch') this.h.onHover?.(e.clientX, e.clientY);
    else this.h.onTouchMove?.(e.clientX, e.clientY);
  }

  up(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.lastPinch = null;
    if (!this.enabled) return;
    const threshold = p.type === 'touch' ? 12 : 6;
    const wasDrag = p.moved > threshold || this.dragging;
    // a one-finger flick keeps the map gliding briefly, as touch users expect
    if (p.type === 'touch' && this.pointers.size === 0 && !this.lastPinchUsed && p.lastT) {
      const idle = (e.timeStamp || performance.now()) - p.lastT;
      const speed = Math.hypot(p.vx || 0, p.vz || 0);
      if (idle < 60 && speed > this.cam.dist * 0.25) {
        const cap = this.cam.dist * 3;
        const f = speed > cap ? cap / speed : 1;
        this.fling = { vx: p.vx * f, vz: p.vz * f };
      }
    }
    if (this.pointers.size === 0) {
      this.dragging = false;
      this.lastPinchUsed = false;
    }
    if (wasDrag) return;
    if (p.button === 2) this.h.onRightClick?.(e.clientX, e.clientY);
    else if (p.button === 0) this.h.onClick?.(e.clientX, e.clientY, e, p.type);
  }

  wheel(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    this.cam.zoomBy(Math.exp(d * 0.0011));
  }

  keydown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    this.keys.add(e.code);
    this.h.onKey?.(e);
  }

  update(dt) {
    if (!this.enabled) return;
    const k = this.keys;
    const speed = this.cam.dist * 0.9 * dt;
    let px = 0, pz = 0;
    if (k.has('KeyA') || k.has('ArrowLeft')) px -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) px += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) pz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) pz += 1;
    if (this.edgeScroll && this.mouse.inside && this.pointers.size === 0 && document.hasFocus()) {
      const m = 6, W = window.innerWidth, H = window.innerHeight;
      const x = this.mouse.x, y = this.mouse.y;
      const sidebar = this.h.sidebarWidth?.() || 0;
      if (x >= 0 && x < m) px -= 1;
      if (x > W - m && sidebar === 0) px += 1;
      if (y >= 0 && y < m) pz -= 1;
      if (y > H - m) pz += 1;
    }
    if (px || pz) this.cam.panBy(px * speed, pz * speed);
    if (this.fling) {
      const f = this.fling;
      this.cam.panBy(f.vx * dt, f.vz * dt);
      const decay = Math.exp(-dt * 4.5);
      f.vx *= decay;
      f.vz *= decay;
      if (Math.hypot(f.vx, f.vz) < this.cam.dist * 0.05) this.fling = null;
    }
    if (k.has('KeyQ')) this.cam.rotateBy(dt * 1.6);
    if (k.has('KeyE')) this.cam.rotateBy(-dt * 1.6);
    if (k.has('Equal') || k.has('NumpadAdd')) this.cam.zoomBy(1 - dt * 1.5);
    if (k.has('Minus') || k.has('NumpadSubtract')) this.cam.zoomBy(1 + dt * 1.5);
  }
}
