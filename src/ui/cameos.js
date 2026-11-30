// Renders build-menu "cameo" portraits and enemy icons from the real 3D models.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTowerModel } from '../models/towers.js';
import { STRUCTURE_BUILDERS } from '../models/structures.js';
import { buildUnitModel, UNIT_BUILDERS } from '../models/units.js';
import { createModelMaterial } from '../core/materials.js';
import { Mesher, PAL } from '../core/modeling.js';

function makeBg(w, h, tint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(w * 0.5, h * 0.42, 4, w * 0.5, h * 0.5, w * 0.75);
  grd.addColorStop(0, tint[0]);
  grd.addColorStop(1, tint[1]);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.08;
  g.strokeStyle = '#9fe9ff';
  for (let x = 0; x < w; x += 16) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, h);
    g.stroke();
  }
  for (let y = 0; y < h; y += 16) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function renderCameos() {
  const W = 220, H = 168;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
  r.setPixelRatio(1);
  r.setSize(W, H, false);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.15;
  r.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xffe2c0, 3.2);
  key.position.set(4, 7, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -4;
  key.shadow.camera.right = key.shadow.camera.top = 4;
  key.shadow.bias = -0.0005;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fb8ff, 2.2);
  rim.position.set(-5, 3, -5);
  scene.add(rim);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.6, metalness: 0.2 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 100);
  const bgPlayer = makeBg(W, H, ['#22405a', '#060b14']);
  const bgEnemy = makeBg(W, H, ['#3a1a4a', '#0c0614']);
  const bgPower = makeBg(W, H, ['#2c3d4a', '#080c10']);

  const out = {};
  const shoot = (obj, frame, bg) => {
    scene.background = bg;
    scene.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const rad = Math.max(size.x, size.z, size.y * 0.9) * (frame || 1);
    cam.position.set(center.x + rad * 1.55, center.y + rad * 1.25, center.z + rad * 1.9);
    cam.lookAt(center.x, center.y - size.y * 0.05, center.z);
    ground.position.y = box.min.y + 0.01;
    r.render(scene, cam);
    scene.remove(obj);
    return canvas.toDataURL('image/png');
  };

  const sm = createModelMaterial();
  // Perimeter Command towers, then the Tidebreak maritime arsenal
  // the Lantern Corps' towers and grid structures
  const defs = ['spark', 'lancer', 'halo', 'sunmortar', 'prism', 'sunspear', 'beacon'];
  for (const t of defs) {
    const rig = buildTowerModel(t, 2);
    if (rig.yaw) rig.yaw.rotation.y = -0.5;
    out[t] = shoot(rig.root, t === 'prism' || t === 'sunspear' || t === 'beacon' ? 0.95 : 0.85, bgPlayer);
    await new Promise((res) => setTimeout(res, 0));
  }
  out.lumenreactor = shoot(STRUCTURE_BUILDERS.lumenreactor(2, sm).root, 0.75, bgPower);
  out.relay = shoot(STRUCTURE_BUILDERS.relay(2, sm).root, 1.05, bgPower);
  out.lumenwell = shoot(STRUCTURE_BUILDERS.lumenwell(2, sm).root, 0.9, bgPower);
  // support power icons
  {
    const m = new Mesher();
    m.extrudeY([[0, 1.3], [0.18, 0.4], [1.1, -0.5], [1.1, -0.7], [0.25, -0.55], [0.35, -0.95], [-0.35, -0.95], [-0.25, -0.55], [-1.1, -0.7], [-1.1, -0.5], [-0.18, 0.4]], 0.1, { c: PAL.olive, m: 0.5, ro: 0.45 });
    m.cyl(0.15, 0.13, 1.9, { p: [0, 0.12, 0.1], r3: [Math.PI / 2, 0, 0], c: PAL.oliveDark, m: 0.5, ro: 0.45, seg: 10 });
    m.cyl(0.11, 0.11, 0.08, { p: [0, 0.12, -0.86], r3: [Math.PI / 2, 0, 0], c: 0xffa040, m: 0, ro: 0.3, e: 5, seg: 10 });
    const jet = new THREE.Mesh(m.build(), sm);
    jet.castShadow = true;
    jet.position.y = 1;
    jet.rotation.set(0.25, 0.7, -0.35);
    ground.visible = false;
    out.air = shoot(jet, 0.7, makeBg(W, H, ['#4a4a30', '#0e0e08']));
    const beam = new THREE.Group();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 5, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 2.5, 4), transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
    col.position.y = 2.5;
    beam.add(col);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 5, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4, 4) }));
    core.position.y = 2.5;
    beam.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 3, 5) }));
    ring.rotation.x = Math.PI / 2;
    beam.add(ring);
    out.orbital = shoot(beam, 0.55, makeBg(W, H, ['#1d3550', '#05080e']));
    // Sunfall: the same column, in captured sunlight
    col.material.color.setRGB(4, 2.6, 0.8);
    ring.material.color.setRGB(5, 3.2, 1);
    out.air = shoot(beam, 0.55, makeBg(W, H, ['#5a3a12', '#0e0804']));
    ground.visible = true;
  }
  // enemy icons
  {
    const rig = buildUnitModel(UNIT_BUILDERS.bastion ? 'bastion' : 'guardian');
    rig.root.rotation.y = -0.6;
    out.reinf = shoot(rig.root, 0.8, makeBg(W, H, ['#1f4a5c', '#060c14']));
  }
  {
    // the Warden's portrait: a close crop of the upper frame
    const rig = buildUnitModel(UNIT_BUILDERS.warden ? 'warden' : 'strider');
    rig.root.rotation.y = -0.45;
    out.hero = shoot(rig.root, 0.62, makeBg(W, H, ['#1f4a5c', '#060c14']));
  }
  // Countersong assault squads
  for (const t of ['ranger', 'bastion', 'breaker', 'mendrone', 'aegisplate']) {
    const rig = buildUnitModel(UNIT_BUILDERS[t] ? t : 'guardian');
    rig.root.rotation.y = -0.6;
    if (t === 'mendrone') ground.visible = false;
    out['s_' + t] = shoot(rig.root, 0.85, bgPlayer);
    ground.visible = true;
  }
  const enemies = ['mote', 'glider', 'walker', 'refractor', 'splinter', 'wisp', 'dimmer', 'phaser', 'choirmender', 'obelisk', 'hymnal', 'zealot', 'choirmother', 'glassleviathan', 'swarmqueen', 'umbra'];
  for (const t of enemies) {
    if (!UNIT_BUILDERS[t]) continue; // model not built yet
    const rig = buildUnitModel(t);
    rig.root.rotation.y = -0.6;
    if (rig.air) ground.visible = false;
    out['e_' + t] = shoot(rig.root, 0.85, bgEnemy);
    ground.visible = true;
  }
  pm.dispose();
  r.dispose();
  r.forceContextLoss?.();
  return out;
}
