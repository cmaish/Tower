// Procedurally generated textures (no image assets are shipped).
import * as THREE from 'three';
import { fbm2, ridged2, worley2, RNG, clamp } from './util.js';

function dataTex(data, size, { repeat = true, srgb = false, mips = true } = {}) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.generateMipmaps = mips;
  tex.anisotropy = 8;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Seamless terrain detail: R fine grain, G mid blotches, B ridged cracks, A pebble cells. */
export function makeTerrainDetail(size = 512) {
  const data = new Uint8Array(size * size * 4);
  const P1 = 16, P2 = 4, P3 = 6, P4 = 24;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const r = fbm2(u * P1, v * P1, { octaves: 3, seed: 3, period: P1 }) * 0.5 + 0.5;
      const g = fbm2(u * P2, v * P2, { octaves: 4, seed: 7, period: P2 }) * 0.5 + 0.5;
      const b = ridged2(u * P3, v * P3, { octaves: 3, seed: 11, period: P3 });
      const [f1, f2] = worley2(u * P4, v * P4, 5, P4);
      const a = clamp((f2 - f1) * 2.2, 0, 1);
      const i = (y * size + x) * 4;
      data[i] = clamp(r * 255, 0, 255);
      data[i + 1] = clamp(g * 255, 0, 255);
      data[i + 2] = clamp(b * 255, 0, 255);
      data[i + 3] = clamp(a * 255, 0, 255);
    }
  }
  return dataTex(data, size);
}

/** Seamless sci-fi panel texture for vehicles/structures.
 *  R: albedo multiplier, G: grime (roughness up), B: height (bump), A: wear/scratch. */
export function makePanelTexture(size = 512) {
  const rng = new RNG(1337);
  const data = new Float32Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = 1;
    data[i * 4 + 2] = 0.5;
  }
  const cells = 4, cs = size / cells;
  const rects = [];
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      // recursive split
      const split = (x, y, w, h, depth) => {
        if (depth > 2 || (depth > 0 && rng.chance(0.35)) || w < 40 || h < 40) {
          rects.push([x, y, w, h]);
          return;
        }
        if (w > h ? rng.chance(0.8) : rng.chance(0.2)) {
          const s = Math.round(w * rng.float(0.3, 0.7));
          split(x, y, s, h, depth + 1);
          split(x + s, y, w - s, h, depth + 1);
        } else {
          const s = Math.round(h * rng.float(0.3, 0.7));
          split(x, y, w, s, depth + 1);
          split(x, y + s, w, h - s, depth + 1);
        }
      };
      split(cx * cs, cy * cs, cs, cs, 0);
    }
  }
  for (const [rx, ry, rw, rh] of rects) {
    const tone = rng.float(0.86, 1.04);
    const rivets = rng.chance(0.45);
    const inset = rng.chance(0.25);
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        const dx = Math.min(x - rx, rx + rw - 1 - x);
        const dy = Math.min(y - ry, ry + rh - 1 - y);
        const d = Math.min(dx, dy);
        const i = (y * size + x) * 4;
        let alb = tone, h = 0.55, grime = Math.exp(-d / 9) * 0.6;
        if (d < 1.5) {
          alb = 0.35;
          h = 0.1;
          grime = 1;
        } else if (d < 3) {
          alb = tone * 1.12; // edge highlight bevel
          h = 0.7;
        }
        if (inset && d > 10 && d < 12.5) {
          alb *= 0.7;
          h = 0.3;
        }
        if (rivets && d > 4 && d < 9) {
          const along = dx < dy ? y - ry : x - rx;
          if ((along % 18) > 13 && Math.abs(d - 6.5) < 2) {
            alb = 1.25;
            h = 0.95;
          }
        }
        data[i] = alb;
        data[i + 1] = grime;
        data[i + 2] = h;
      }
    }
  }
  // grime noise + scratches
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm2(u * 8, v * 8, { octaves: 4, seed: 21, period: 8 }) * 0.5 + 0.5;
      const i = (y * size + x) * 4;
      data[i + 1] = clamp(data[i + 1] * 0.7 + Math.pow(n, 2.2) * 0.9, 0, 1);
      data[i] *= 1 - Math.pow(n, 3) * 0.25;
    }
  }
  for (let s = 0; s < 260; s++) {
    let x = rng.float(0, size), y = rng.float(0, size);
    const a = rng.float(0, Math.PI * 2), len = rng.float(6, 40);
    for (let t = 0; t < len; t++) {
      const px = ((Math.floor(x + Math.cos(a) * t) % size) + size) % size;
      const py = ((Math.floor(y + Math.sin(a) * t) % size) + size) % size;
      data[(py * size + px) * 4 + 3] = rng.float(0.5, 1);
    }
  }
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < out.length; i++) out[i] = clamp(Math.round(data[i] * (i % 4 === 0 ? 200 : 255)), 0, 255);
  return dataTex(out, size);
}

// ---------------------------------------------------------------------------
// Particle atlas (4x4 cells) drawn with canvas.
// ---------------------------------------------------------------------------
export const ATLAS = {
  GLOW: 0,
  SMOKE: 1,
  SMOKE2: 2,
  FLAME: 3,
  SPARK: 4,
  RING: 5,
  DUST: 6,
  STAR: 7,
  FLAME2: 8,
  DEBRIS: 9,
  SMOKE3: 10,
  MUZZLE: 11,
  SOFTDOT: 12,
  BEAMCAP: 13,
  CROSS: 14,
  SHOCK: 15,
};

export function makeParticleAtlas() {
  const S = 256, N = 4;
  const c = document.createElement('canvas');
  c.width = c.height = S * N;
  const g = c.getContext('2d');
  const rng = new RNG(99);

  const cell = (idx, fn) => {
    const cx = (idx % N) * S, cy = Math.floor(idx / N) * S;
    g.save();
    g.beginPath();
    g.rect(cx, cy, S, S);
    g.clip();
    g.translate(cx, cy);
    fn(g);
    g.restore();
  };
  const radial = (gg, x, y, r, stops) => {
    const grd = gg.createRadialGradient(x, y, 0, x, y, r);
    for (const [o, col] of stops) grd.addColorStop(o, col);
    gg.fillStyle = grd;
    gg.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const noiseImg = (seed, scale, fn) => {
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S - 0.5, v = y / S - 0.5;
        const n = fbm2(x / S * scale, y / S * scale, { octaves: 5, seed }) * 0.5 + 0.5;
        const [r, gg, b, a] = fn(u, v, n);
        const i = (y * S + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = gg;
        img.data[i + 2] = b;
        img.data[i + 3] = a;
      }
    }
    return img;
  };
  const putCell = (idx, img) => {
    const cx = (idx % N) * S, cy = Math.floor(idx / N) * S;
    g.putImageData(img, cx, cy);
  };

  // GLOW
  cell(ATLAS.GLOW, (gg) =>
    radial(gg, S / 2, S / 2, S / 2, [
      [0, 'rgba(255,255,255,1)'],
      [0.15, 'rgba(255,255,255,0.8)'],
      [0.4, 'rgba(255,255,255,0.25)'],
      [1, 'rgba(255,255,255,0)'],
    ])
  );
  // SMOKE puffs (pre-lit: lighter top-left, darker bottom-right)
  const smoke = (seed, lumps) => (u, v, n) => {
    let d = Math.hypot(u, v) * 2;
    d += (n - 0.5) * 0.55;
    let a = clamp(1 - d, 0, 1);
    a = Math.pow(a, 0.9) * clamp(n * 1.6 - 0.15, 0, 1);
    const light = clamp(0.62 + (-u - v) * 0.55 + (n - 0.5) * 0.5, 0.15, 1);
    const l = Math.round(light * 255);
    return [l, l, l, Math.round(clamp(a * 1.25, 0, 1) * 255)];
  };
  putCell(ATLAS.SMOKE, noiseImg(41, 4, smoke(41)));
  putCell(ATLAS.SMOKE2, noiseImg(57, 5, smoke(57)));
  putCell(ATLAS.SMOKE3, noiseImg(73, 3, smoke(73)));
  // FLAME (white-hot core alpha, colorized in shader)
  const flame = (u, v, n) => {
    let d = Math.hypot(u * 1.1, v) * 2;
    d += (n - 0.5) * 0.7;
    const a = clamp(1 - d, 0, 1);
    const core = Math.pow(a, 1.3);
    const l = Math.round(clamp(core * 1.4, 0, 1) * 255);
    return [l, l, l, Math.round(Math.pow(a, 0.8) * 255)];
  };
  putCell(ATLAS.FLAME, noiseImg(13, 5, flame));
  putCell(ATLAS.FLAME2, noiseImg(29, 6, flame));
  // SPARK streak (horizontal line, stretched in shader)
  cell(ATLAS.SPARK, (gg) => {
    const grd = gg.createLinearGradient(0, 0, S, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.75, 'rgba(255,255,255,0.9)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    gg.fillStyle = grd;
    const vg = gg.createLinearGradient(0, S / 2 - 30, 0, S / 2 + 30);
    gg.fillRect(0, S / 2 - 14, S, 28);
    gg.globalCompositeOperation = 'destination-in';
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.5, 'rgba(0,0,0,1)');
    vg.addColorStop(1, 'rgba(0,0,0,0)');
    gg.fillStyle = vg;
    gg.fillRect(0, 0, S, S);
  });
  // RING
  cell(ATLAS.RING, (gg) =>
    radial(gg, S / 2, S / 2, S / 2, [
      [0, 'rgba(255,255,255,0)'],
      [0.62, 'rgba(255,255,255,0)'],
      [0.82, 'rgba(255,255,255,0.9)'],
      [0.9, 'rgba(255,255,255,0.5)'],
      [1, 'rgba(255,255,255,0)'],
    ])
  );
  // DUST (soft wide noisy)
  putCell(
    ATLAS.DUST,
    noiseImg(88, 3, (u, v, n) => {
      const d = Math.hypot(u, v) * 2 + (n - 0.5) * 0.4;
      const a = clamp(1 - d, 0, 1) * clamp(n * 1.3, 0, 1);
      return [235, 225, 205, Math.round(Math.pow(a, 1.4) * 200)];
    })
  );
  // STAR flare
  cell(ATLAS.STAR, (gg) => {
    radial(gg, S / 2, S / 2, S * 0.3, [
      [0, 'rgba(255,255,255,1)'],
      [0.3, 'rgba(255,255,255,0.5)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    gg.globalCompositeOperation = 'lighter';
    for (const [w, h] of [
      [S, 10],
      [10, S],
    ]) {
      const grd = gg.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      grd.addColorStop(0, 'rgba(255,255,255,0.9)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      gg.fillStyle = grd;
      gg.fillRect(S / 2 - w / 2, S / 2 - h / 2, w, h);
    }
  });
  // DEBRIS chunk (small dark irregular)
  cell(ATLAS.DEBRIS, (gg) => {
    gg.fillStyle = 'rgba(40,36,32,1)';
    gg.beginPath();
    const pts = 7;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = S * rng.float(0.22, 0.42);
      const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
      i ? gg.lineTo(x, y) : gg.moveTo(x, y);
    }
    gg.closePath();
    gg.fill();
  });
  // MUZZLE flash (star burst petals)
  cell(ATLAS.MUZZLE, (gg) => {
    gg.translate(S / 2, S / 2);
    gg.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      gg.save();
      gg.rotate((i / 7) * Math.PI * 2 + rng.float(-0.2, 0.2));
      const len = S * rng.float(0.32, 0.5);
      const grd = gg.createLinearGradient(0, 0, len, 0);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      gg.fillStyle = grd;
      gg.beginPath();
      gg.moveTo(0, -S * 0.06);
      gg.lineTo(len, 0);
      gg.lineTo(0, S * 0.06);
      gg.fill();
      gg.restore();
    }
    radial(gg, 0, 0, S * 0.22, [
      [0, 'rgba(255,255,255,1)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
  });
  // SOFTDOT (tight)
  cell(ATLAS.SOFTDOT, (gg) =>
    radial(gg, S / 2, S / 2, S / 2, [
      [0, 'rgba(255,255,255,1)'],
      [0.5, 'rgba(255,255,255,0.6)'],
      [1, 'rgba(255,255,255,0)'],
    ])
  );
  // BEAMCAP (vertical soft bar)
  cell(ATLAS.BEAMCAP, (gg) => {
    const grd = gg.createLinearGradient(0, 0, S, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.5, 'rgba(255,255,255,1)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    gg.fillStyle = grd;
    gg.fillRect(0, 0, S, S);
  });
  // CROSS (lens glint)
  cell(ATLAS.CROSS, (gg) => {
    gg.globalCompositeOperation = 'lighter';
    for (const rot of [0, Math.PI / 4]) {
      gg.save();
      gg.translate(S / 2, S / 2);
      gg.rotate(rot);
      for (const [w, h, a] of [
        [S, 6, 0.9],
        [6, S, 0.9],
      ]) {
        const grd = gg.createRadialGradient(0, 0, 0, 0, 0, S / 2);
        grd.addColorStop(0, `rgba(255,255,255,${a})`);
        grd.addColorStop(1, 'rgba(255,255,255,0)');
        gg.fillStyle = grd;
        gg.fillRect(-w / 2, -h / 2, w, h);
      }
      gg.restore();
    }
  });
  // SHOCK (distorted thick ring with noise)
  putCell(
    ATLAS.SHOCK,
    noiseImg(111, 8, (u, v, n) => {
      const d = Math.hypot(u, v) * 2;
      const ring = Math.exp(-Math.pow((d - 0.8) / 0.12, 2));
      const a = clamp(ring * (0.6 + n * 0.6), 0, 1);
      return [255, 255, 255, Math.round(a * 255)];
    })
  );

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Scorch mark decal (RGBA, alpha = darkness). */
export function makeScorchTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size - 0.5, v = y / size - 0.5;
      const ang = Math.atan2(v, u);
      const n = fbm2(x / size * 6, y / size * 6, { octaves: 5, seed: 404 }) * 0.5 + 0.5;
      const spikes = Math.pow(Math.abs(Math.sin(ang * 7 + n * 3)), 6) * 0.18;
      let d = Math.hypot(u, v) * 2 - spikes;
      d += (n - 0.5) * 0.35;
      const a = clamp(1 - d, 0, 1);
      const alpha = Math.pow(a, 0.7) * (0.6 + n * 0.5);
      const ember = Math.pow(clamp(1 - d * 1.8, 0, 1), 3) * (n > 0.55 ? 1 : 0.2);
      const i = (y * size + x) * 4;
      data[i] = 18 + ember * 60;
      data[i + 1] = 14 + ember * 18;
      data[i + 2] = 12;
      data[i + 3] = clamp(alpha * 255, 0, 255);
    }
  }
  const tex = dataTex(data, size, { repeat: false, srgb: true });
  return tex;
}

/** Simple gradient used for UI-ish ground rings (range / selection). */
export function makeCanvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
