// Texture loading (pre-generated WebP in tex/) + runtime canvas atlas (photos, portraits, clock face,
// drawings, signs). All self-generated.
import * as THREE from 'three';

const TEX_BASE = new URL('../../tex/', import.meta.url).href;

export const TEX_SETS = {
  plaster: ['a', 'n'], extwall: ['a', 'n'], dado_teal: ['a'], dado_red: ['a'], dado_blue: ['a'], dado: ['n'],
  walltile: ['a'], wood: ['a', 'n'], planks: ['a', 'n', 'r'], tiles: ['a', 'n', 'r'], bathtiles: ['a', 'n'],
  redoxide: ['a', 'n', 'r'], stone: ['a', 'n', 'r'], brick: ['a', 'n'], tin: ['a', 'n'],
  ground: ['a', 'n', 'r'], grass: ['a', 'n'], foliage: ['a', 'n'], rug: ['a'], runner: ['a'], linen: ['a'],
  ceiling: ['a', 'n'],
};
export const TEX_SINGLE = ['grime', 'clouds', 'water_n', 'mist'];

export async function loadTextures(renderer, tier, onProgress) {
  const loader = new THREE.TextureLoader();
  const out = {};
  const jobs = [], pending = [];
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy?.() || 1, tier === 'low' ? 2 : tier === 'med' ? 4 : 8);
  const list = [];
  for (const [k, kinds] of Object.entries(TEX_SETS)) for (const kind of kinds) list.push([k + '_' + kind, kind]);
  for (const k of TEX_SINGLE) list.push([k, k === 'water_n' ? 'n' : 'g']);
  let done = 0;
  for (const [name, kind] of list) {
    jobs.push(new Promise((res) => {
      loader.load(TEX_BASE + name + '.webp', (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = aniso;
        // PERF: on 'low' the 1024² maps are halved (each 5.3 MB of GPU memory with mips → 1.3 MB). At a phone's
        // ~700 px render width their top mip is only sampled closer than ~0.7 m. ImageBitmap (not a canvas: no 2D
        // backing store or Skia caches left behind); the bitmap is flipped here since GL ignores FLIP_Y for it.
        const im = t.image;
        if (tier === 'low' && im && Math.max(im.width, im.height) > 512 && window.createImageBitmap) {
          pending.push(createImageBitmap(im, { resizeWidth: Math.max(1, im.width >> 1), resizeHeight: Math.max(1, im.height >> 1), resizeQuality: 'high', imageOrientation: 'flipY' })
            .then((bm) => { t.image = bm; t.flipY = false; t.needsUpdate = true; }).catch(() => { }));
        }
        out[name] = t;
        done++; onProgress && onProgress(done / list.length);
        res();
      }, undefined, () => { done++; onProgress && onProgress(done / list.length); res(); });
    }));
  }
  await Promise.all(jobs);
  await Promise.all(pending);
  return out;
}

// ---------------------------------------------------------------- canvas atlas
// 1024x1024, 8x8 cells of 128 px. Regions in cells: [cx, cy, cw, ch]
export const ATLAS_REGIONS = {
  portrait_deuta: [0, 0, 2, 2], portrait_maa: [2, 0, 2, 2], portrait_grandfather: [4, 0, 2, 2], portrait_lady: [6, 0, 2, 2],
  photo_family: [0, 2, 2, 2], photo_family_x: [2, 2, 2, 2], clock_face: [4, 2, 2, 2], estate_map: [6, 2, 2, 2],
  photo_rintu: [0, 4, 1, 1], photo_rintu_x: [1, 4, 1, 1], photo_wedding: [2, 4, 1, 1], photo_code: [3, 4, 1, 1],
  photo_code_back: [4, 4, 1, 1], photo_tea: [5, 4, 1, 1], calendar: [6, 4, 1, 1], letter: [7, 4, 1, 1],
  draw_house: [0, 5, 1, 1], draw_family: [1, 5, 1, 1], draw_well: [2, 5, 1, 1], draw_frog: [3, 5, 1, 1],
  draw_melody: [4, 5, 1, 1], ledger_page: [5, 5, 1, 1], book_spines: [6, 5, 2, 1],
  sign: [0, 6, 2, 1], piano_keys: [2, 6, 2, 1], scrawl_go: [4, 6, 2, 1], scrawl_take: [6, 6, 2, 1],
  tea_chest: [0, 7, 1, 1], fuse_label: [1, 7, 1, 1], photo_couple: [2, 7, 1, 1], photo_budhni: [3, 7, 1, 1],
  dial: [4, 7, 1, 1], handprint: [5, 7, 1, 1], drip: [6, 7, 1, 1], flame: [7, 7, 1, 1],
};
const CELL = 128;

function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function createAtlas(opts = {}) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1024;
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const R = (name) => { const [x, y, w, h] = ATLAS_REGIONS[name]; return [x * CELL, y * CELL, w * CELL, h * CELL]; };
  const atlas = {
    canvas: cv, ctx: g, texture: tex,
    uv(name) { // returns [u0, v0, u1, v1] in texture space (flipY true: v from bottom)
      const [x, y, w, h] = ATLAS_REGIONS[name];
      const p = 2 / 1024; // inset to avoid bleeding
      return [x / 8 + p, 1 - (y + h) / 8 + p, (x + w) / 8 - p, 1 - y / 8 - p];
    },
    redraw(name, fn) { const r = R(name); g.save(); g.beginPath(); g.rect(...r); g.clip(); fn(g, ...r); g.restore(); tex.needsUpdate = true; },
  };
  g.fillStyle = '#222'; g.fillRect(0, 0, 1024, 1024);
  const r = rnd(7);

  // ---- helpers
  const grain = (x, y, w, h, amt = 18, seed = 1) => {
    const id = g.getImageData(x, y, w, h); const d = id.data; const rr = rnd(seed);
    for (let i = 0; i < d.length; i += 4) { const n = (rr() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(id, x, y);
  };
  const vignette = (x, y, w, h, a = 0.6) => {
    const gr = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.2, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${a})`);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  };
  const figure = (cx, by, s, skin, cloth, opts = {}) => { // simple painted/photographed person bust/standing
    g.fillStyle = cloth;
    g.beginPath();
    if (opts.full) { // standing figure
      g.moveTo(cx - s * 0.32, by); g.lineTo(cx - s * 0.36, by - s * 1.25); g.quadraticCurveTo(cx, by - s * 1.5, cx + s * 0.36, by - s * 1.25); g.lineTo(cx + s * 0.32, by);
    } else {
      g.moveTo(cx - s * 0.9, by); g.quadraticCurveTo(cx - s * 0.85, by - s * 0.75, cx - s * 0.25, by - s * 0.85); g.lineTo(cx + s * 0.25, by - s * 0.85); g.quadraticCurveTo(cx + s * 0.85, by - s * 0.75, cx + s * 0.9, by);
    }
    g.closePath(); g.fill();
    const hy = opts.full ? by - s * 1.62 : by - s * 1.2; const hr = opts.full ? s * 0.16 : s * 0.38;
    g.fillStyle = opts.hair || '#1a120c';
    g.beginPath(); g.ellipse(cx, hy - hr * 0.12, hr * 1.05, hr * 1.18, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = skin; g.beginPath(); g.ellipse(cx, hy + hr * 0.08, hr * 0.82, hr * 1.0, 0, 0, Math.PI * 2); g.fill();
    if (opts.veil) { g.fillStyle = opts.veil; g.beginPath(); g.ellipse(cx, hy - hr * 0.2, hr * 1.25, hr * 1.2, 0, Math.PI, 0); g.lineTo(cx + hr * 1.5, hy + hr * 1.9); g.lineTo(cx + hr * 0.9, hy + hr * 0.6); g.lineTo(cx - hr * 0.9, hy + hr * 0.6); g.lineTo(cx - hr * 1.5, hy + hr * 1.9); g.fill(); }
    g.fillStyle = 'rgba(20,10,5,0.55)';
    g.fillRect(cx - hr * 0.45, hy - hr * 0.05, hr * 0.28, hr * 0.12); g.fillRect(cx + hr * 0.17, hy - hr * 0.05, hr * 0.28, hr * 0.12);
    g.fillRect(cx - hr * 0.2, hy + hr * 0.5, hr * 0.4, hr * 0.08);
    return { hx: cx, hy, hr };
  };
  const oil = (name, bg, skin, cloth, seed, extra) => {
    const [x, y, w, h] = R(name);
    const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]);
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    const f = figure(x + w / 2, y + h, w * 0.42, skin, cloth, extra);
    // painterly strokes
    const rr = rnd(seed);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rr() * 60 | 0},${rr() * 40 | 0},${rr() * 30 | 0},0.07)`; g.fillRect(x + rr() * w, y + rr() * h, 3 + rr() * 14, 2 + rr() * 5); }
    vignette(x, y, w, h, 0.75); grain(x, y, w, h, 14, seed);
    // craquelure
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 0.6;
    for (let i = 0; i < 40; i++) { g.beginPath(); let px = x + rr() * w, py = y + rr() * h; g.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (rr() - 0.5) * 20; py += (rr() - 0.5) * 20; g.lineTo(px, py); } g.stroke(); }
    return f;
  };
  const sepia = (x, y, w, h, seed) => {
    const id = g.getImageData(x, y, w, h); const d = id.data; const rr = rnd(seed);
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) + (rr() - 0.5) * 22;
      d[i] = l * 1.07 + 12; d[i + 1] = l * 0.92 + 6; d[i + 2] = l * 0.7;
    }
    g.putImageData(id, x, y);
  };
  const photoBase = (name, bg = '#8a8070') => { const [x, y, w, h] = R(name); g.fillStyle = '#e9e1cf'; g.fillRect(x, y, w, h); g.fillStyle = bg; g.fillRect(x + w * 0.06, y + h * 0.06, w * 0.88, h * 0.88); return [x + w * 0.06, y + h * 0.06, w * 0.88, h * 0.88]; };
  const scratchOut = (cx, cy, rad, seed) => {
    const rr = rnd(seed);
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      g.strokeStyle = rr() < 0.7 ? 'rgba(245,240,230,0.95)' : 'rgba(40,30,25,0.9)';
      g.lineWidth = 0.8 + rr() * 2.2;
      g.beginPath();
      const a = rr() * Math.PI * 2;
      g.moveTo(cx + Math.cos(a) * rad * rr(), cy + Math.sin(a) * rad * rr());
      g.lineTo(cx + Math.cos(a + Math.PI + (rr() - 0.5)) * rad * 1.2, cy + Math.sin(a + Math.PI + (rr() - 0.5)) * rad * 1.2);
      g.stroke();
    }
  };

  // ---- portraits (oil)
  oil('portrait_deuta', ['#2a2418', '#0f0c08'], '#a07a58', '#1d1d22', 3, { hair: '#15100c' });
  oil('portrait_maa', ['#2b1c18', '#100908'], '#b0835e', '#6b1f1c', 4, { hair: '#0c0806', veil: 'rgba(200,180,140,0.85)' });
  oil('portrait_grandfather', ['#1d2219', '#090b08'], '#9c7d62', '#e2d8c4', 5, { hair: '#cfcac0' });
  oil('portrait_lady', ['#202028', '#0a0a10'], '#c79f80', '#3a3046', 6, { hair: '#2a1d14' });

  // ---- family photo (Deuta, Maa, Moyna, Rintu) normal + scratched
  const familyPhoto = (name, scratched) => {
    const [x, y, w, h] = photoBase(name, '#6d6658');
    const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, '#8d877a'); gr.addColorStop(0.62, '#5f5a50'); gr.addColorStop(1, '#3d3a33');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.fillStyle = '#4c483f'; g.fillRect(x, y + h * 0.15, w * 0.1, h * 0.85); g.fillRect(x + w * 0.9, y + h * 0.15, w * 0.1, h * 0.85); // verandah posts
    figure(x + w * 0.28, y + h, w * 0.2, '#b7a690', '#2a2a2a', { full: true });
    figure(x + w * 0.5, y + h, w * 0.19, '#c1ad94', '#8a7f70', { full: true, veil: 'rgba(225,220,205,0.9)' });
    figure(x + w * 0.7, y + h, w * 0.13, '#c9b49b', '#dcd6c9', { full: true });
    const rf = figure(x + w * 0.84, y + h, w * 0.095, '#cbb69d', '#d8d2c4', { full: true });
    sepia(x, y, w, h, 9);
    vignette(x, y, w, h, 0.45);
    if (scratched) scratchOut(rf.hx, rf.hy, rf.hr * 2.4, 12);
  };
  familyPhoto('photo_family', false);
  familyPhoto('photo_family_x', true);
  const rintuPhoto = (name, scratched) => {
    const [x, y, w, h] = photoBase(name, '#777');
    const f = figure(x + w * 0.5, y + h, w * 0.36, '#cbb69d', '#e8e2d4', {});
    sepia(x, y, w, h, 13); vignette(x, y, w, h, 0.5);
    if (scratched) scratchOut(f.hx, f.hy, f.hr * 1.4, 14);
  };
  rintuPhoto('photo_rintu', false); rintuPhoto('photo_rintu_x', true);
  { const [x, y, w, h] = photoBase('photo_wedding', '#777'); figure(x + w * 0.35, y + h, w * 0.26, '#c4ae92', '#222', {}); figure(x + w * 0.66, y + h, w * 0.25, '#cdb497', '#9a2a22', { veil: 'rgba(200,60,40,0.8)' }); sepia(x, y, w, h, 15); vignette(x, y, w, h, 0.5); }
  { const [x, y, w, h] = photoBase('photo_couple', '#666'); figure(x + w * 0.38, y + h, w * 0.24, '#bba58a', '#333', {}); figure(x + w * 0.64, y + h, w * 0.23, '#c7ae90', '#555', {}); sepia(x, y, w, h, 16); vignette(x, y, w, h, 0.6); }
  { const [x, y, w, h] = photoBase('photo_budhni', '#666'); figure(x + w * 0.5, y + h, w * 0.3, '#9a7a5e', '#8a2a20', { veil: 'rgba(160,40,30,0.85)' }); sepia(x, y, w, h, 17); vignette(x, y, w, h, 0.6); }
  { // tea garden photo: rows of bushes and pluckers
    const [x, y, w, h] = photoBase('photo_tea', '#777');
    g.fillStyle = '#9a9488'; g.fillRect(x, y, w, h * 0.4);
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgb(${70 - i * 6},${70 - i * 6},${60 - i * 5})`; g.beginPath(); g.ellipse(x + w / 2, y + h * (0.45 + i * 0.1), w * 0.8, h * 0.06, 0, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 5; i++) figure(x + w * (0.15 + i * 0.18), y + h * (0.62 + (i % 2) * 0.1), w * 0.06, '#8a7560', '#aaa', { full: true });
    sepia(x, y, w, h, 18); vignette(x, y, w, h, 0.5);
  }
  // photo for the safe code (front: the godown/estate staff; back: the code)
  { const [x, y, w, h] = photoBase('photo_code', '#777'); figure(x + w * 0.32, y + h, w * 0.2, '#bca68b', '#2d2d2d', { full: true }); figure(x + w * 0.6, y + h, w * 0.13, '#cbb69d', '#ddd', { full: true }); figure(x + w * 0.75, y + h, w * 0.1, '#cbb69d', '#ddd', { full: true }); sepia(x, y, w, h, 19); vignette(x, y, w, h, 0.5); }
  atlas.setPhotoCode = (code) => atlas.redraw('photo_code_back', (c, x, y, w, h) => {
    c.fillStyle = '#ddd3bd'; c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(120,100,70,0.25)'; for (let i = 0; i < 30; i++) c.fillRect(x + Math.random() * w, y + Math.random() * h, 6, 6);
    c.fillStyle = '#2a2a55'; c.font = 'italic 17px Georgia, serif'; c.textAlign = 'center';
    c.fillText('Chaiguri, Aug 1994', x + w / 2, y + h * 0.3);
    c.font = 'bold 30px Georgia, serif'; c.fillText(String(code), x + w / 2, y + h * 0.62);
    c.font = 'italic 13px Georgia, serif'; c.fillText('— for the safe —', x + w / 2, y + h * 0.82);
  });
  atlas.setPhotoCode(opts.safeCode || '2417');

  // ---- clock face
  atlas.redraw('clock_face', (c, x, y, w, h) => {
    const cx = x + w / 2, cy = y + h / 2, R0 = w * 0.47;
    c.fillStyle = '#2a1c10'; c.fillRect(x, y, w, h);
    const gr = c.createRadialGradient(cx, cy, 10, cx, cy, R0); gr.addColorStop(0, '#e8dcc0'); gr.addColorStop(1, '#b9a57e');
    c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, R0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.arc(cx, cy, R0 * 0.78, 0, Math.PI * 2); c.lineWidth = 1.2; c.stroke();
    const rom = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    c.fillStyle = '#1b130c'; c.font = 'bold 22px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.save(); c.translate(cx + Math.sin(a) * R0 * 0.64, cy - Math.cos(a) * R0 * 0.64); c.rotate(a); c.fillText(rom[i], 0, 0); c.restore(); }
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; c.beginPath(); c.moveTo(cx + Math.sin(a) * R0 * 0.86, cy - Math.cos(a) * R0 * 0.86); c.lineTo(cx + Math.sin(a) * R0 * (i % 5 ? 0.9 : 0.94), cy - Math.cos(a) * R0 * (i % 5 ? 0.9 : 0.94)); c.lineWidth = i % 5 ? 1 : 2.5; c.stroke(); }
    c.font = 'italic 11px Georgia, serif'; c.fillText('J. W. Benson · London', cx, cy + R0 * 0.32);
    c.fillStyle = 'rgba(90,70,40,0.35)'; for (let i = 0; i < 40; i++) c.fillRect(cx + (Math.random() - 0.5) * R0 * 1.6, cy + (Math.random() - 0.5) * R0 * 1.6, 3, 3);
  });

  // ---- estate map
  atlas.redraw('estate_map', (c, x, y, w, h) => {
    c.fillStyle = '#cdbf98'; c.fillRect(x, y, w, h);
    c.strokeStyle = '#6a5a3c'; c.lineWidth = 1;
    for (let i = 0; i < 14; i++) { c.beginPath(); c.ellipse(x + w * 0.45, y + h * 0.5, w * (0.08 + i * 0.03), h * (0.06 + i * 0.025), 0.3, 0, Math.PI * 2); c.stroke(); }
    c.fillStyle = 'rgba(70,110,60,0.35)'; for (let i = 0; i < 9; i++) c.fillRect(x + w * (0.1 + (i % 3) * 0.28), y + h * (0.12 + Math.floor(i / 3) * 0.28), w * 0.2, h * 0.18);
    c.strokeStyle = '#3a5a8a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y + h * 0.8); c.bezierCurveTo(x + w * 0.3, y + h * 0.7, x + w * 0.6, y + h * 0.95, x + w, y + h * 0.85); c.stroke();
    c.fillStyle = '#2a1d10'; c.font = 'bold 15px Georgia, serif'; c.textAlign = 'center'; c.fillText('CHAIGURI TEA ESTATE', x + w / 2, y + 22);
    c.font = '10px Georgia, serif'; ['Sec. 4', 'Sec. 7', 'Factory', 'Bungalow', 'Line', 'Nullah'].forEach((s, i) => c.fillText(s, x + w * (0.2 + (i % 3) * 0.3), y + h * (0.3 + Math.floor(i / 3) * 0.35)));
    grain(x, y, w, h, 20, 31); vignette(x, y, w, h, 0.4);
  });
  atlas.redraw('calendar', (c, x, y, w, h) => {
    c.fillStyle = '#efe6d2'; c.fillRect(x, y, w, h);
    c.fillStyle = '#b0402a'; c.fillRect(x, y, w, h * 0.55);
    c.fillStyle = '#e6b24a'; c.beginPath(); c.arc(x + w / 2, y + h * 0.28, w * 0.18, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#222'; c.font = 'bold 14px sans-serif'; c.textAlign = 'center'; c.fillText('AUGUST 1994', x + w / 2, y + h * 0.66);
    c.font = '9px sans-serif'; for (let i = 0; i < 31; i++) c.fillText(String(i + 1), x + 12 + (i % 7) * 17, y + h * 0.75 + Math.floor(i / 7) * 10);
  });
  atlas.redraw('letter', (c, x, y, w, h) => {
    c.fillStyle = '#e8dcc2'; c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(30,30,80,0.7)'; c.lineWidth = 1;
    for (let i = 0; i < 12; i++) { c.beginPath(); let px = x + 10; const py = y + 16 + i * 9; c.moveTo(px, py); while (px < x + w - 12) { px += 3 + Math.random() * 5; c.lineTo(px, py + (Math.random() - 0.5) * 3); } c.stroke(); }
  });
  // child drawings (crayon)
  const crayonBg = (c, x, y, w, h) => { c.fillStyle = '#ece6d6'; c.fillRect(x, y, w, h); c.lineCap = 'round'; c.lineJoin = 'round'; };
  atlas.redraw('draw_house', (c, x, y, w, h) => { crayonBg(c, x, y, w, h); c.strokeStyle = '#b0402a'; c.lineWidth = 3; c.strokeRect(x + 25, y + 55, 78, 50); c.beginPath(); c.moveTo(x + 18, y + 58); c.lineTo(x + 64, y + 22); c.lineTo(x + 110, y + 58); c.stroke(); c.strokeStyle = '#2a6a2a'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(x + 10 + i * 22, y + 118, 9, Math.PI, 0); c.stroke(); } c.fillStyle = '#e8c838'; c.beginPath(); c.arc(x + 105, y + 18, 9, 0, 7); c.fill(); });
  atlas.redraw('draw_family', (c, x, y, w, h) => { crayonBg(c, x, y, w, h); const stick = (px, s, col) => { c.strokeStyle = col; c.lineWidth = 2.5; c.beginPath(); c.arc(px, y + 120 - s * 1.0, s * 0.18, 0, 7); c.stroke(); c.beginPath(); c.moveTo(px, y + 120 - s * 0.82); c.lineTo(px, y + 120 - s * 0.35); c.lineTo(px - s * 0.15, y + 120); c.moveTo(px, y + 120 - s * 0.35); c.lineTo(px + s * 0.15, y + 120); c.moveTo(px - s * 0.25, y + 120 - s * 0.65); c.lineTo(px + s * 0.25, y + 120 - s * 0.65); c.stroke(); }; stick(x + 22, 90, '#333'); stick(x + 50, 84, '#a02a6a'); stick(x + 78, 60, '#2a4aa0'); stick(x + 104, 44, '#2a7a2a'); c.fillStyle = '#333'; c.font = '11px sans-serif'; c.fillText('RINTU', x + 86, y + 70); });
  atlas.redraw('draw_well', (c, x, y, w, h) => { crayonBg(c, x, y, w, h); c.strokeStyle = '#555'; c.lineWidth = 4; c.beginPath(); c.ellipse(x + 64, y + 70, 36, 12, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(x + 28, y + 70); c.lineTo(x + 28, y + 108); c.moveTo(x + 100, y + 70); c.lineTo(x + 100, y + 108); c.stroke(); c.fillStyle = '#1a2a5a'; c.beginPath(); c.ellipse(x + 64, y + 70, 30, 8, 0, 0, 7); c.fill(); c.strokeStyle = '#2a7a2a'; c.lineWidth = 2.5; c.beginPath(); c.arc(x + 64, y + 40, 6, 0, 7); c.moveTo(x + 64, y + 46); c.lineTo(x + 64, y + 62); c.stroke(); });
  atlas.redraw('draw_frog', (c, x, y, w, h) => { crayonBg(c, x, y, w, h); c.fillStyle = '#3a9a3a'; c.beginPath(); c.ellipse(x + 64, y + 74, 34, 24, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 50, y + 52, 8, 0, 7); c.arc(x + 78, y + 52, 8, 0, 7); c.fill(); c.fillStyle = '#000'; c.beginPath(); c.arc(x + 50, y + 52, 3, 0, 7); c.arc(x + 78, y + 52, 3, 0, 7); c.fill(); });
  atlas.setMelody = (colors) => atlas.redraw('draw_melody', (c, x, y, w, h) => {
    crayonBg(c, x, y, w, h);
    c.strokeStyle = 'rgba(60,40,30,0.5)'; c.lineWidth = 1; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(x + 6, y + 40 + i * 10); c.lineTo(x + w - 6, y + 40 + i * 10); c.stroke(); }
    colors.forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x + 16 + i * ((w - 30) / Math.max(1, colors.length - 1)), y + 60 + Math.sin(i * 1.7) * 18, 7, 0, 7); c.fill(); });
    c.fillStyle = '#444'; c.font = '10px sans-serif'; c.fillText('Maa\u2019s song', x + 8, y + 118);
  });
  atlas.setMelody(opts.melody || ['#d33', '#e83', '#ec3', '#3a3', '#33c', '#ec3', '#e83', '#d33']);
  atlas.redraw('ledger_page', (c, x, y, w, h) => { c.fillStyle = '#e4d8b8'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(150,40,40,0.6)'; c.beginPath(); c.moveTo(x + 30, y); c.lineTo(x + 30, y + h); c.moveTo(x + 95, y); c.lineTo(x + 95, y + h); c.stroke(); c.strokeStyle = 'rgba(40,40,120,0.35)'; for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(x, y + 10 + i * 8.6); c.lineTo(x + w, y + 10 + i * 8.6); c.stroke(); } c.fillStyle = 'rgba(30,30,60,0.75)'; c.font = '7px monospace'; for (let i = 0; i < 13; i++) c.fillText(`${(1990 + i % 5)}  ${'#'.repeat(3 + (i * 7) % 9)}  ${(i * 37) % 900}`, x + 4, y + 17 + i * 8.6); });
  atlas.redraw('book_spines', (c, x, y, w, h) => { let px = x; const rr = rnd(41); while (px < x + w) { const bw = 8 + rr() * 16; c.fillStyle = `hsl(${rr() * 40 | 0},${25 + rr() * 30 | 0}%,${12 + rr() * 22 | 0}%)`; c.fillRect(px, y, bw, h); c.fillStyle = 'rgba(200,170,90,0.6)'; c.fillRect(px + 2, y + h * 0.15, bw - 4, 3); c.fillRect(px + 2, y + h * 0.8, bw - 4, 3); px += bw + 1; } });
  atlas.redraw('sign', (c, x, y, w, h) => { c.fillStyle = '#1e2a1e'; c.fillRect(x, y, w, h); c.strokeStyle = '#c8c0a0'; c.lineWidth = 4; c.strokeRect(x + 6, y + 6, w - 12, h - 12); c.fillStyle = '#ddd5b5'; c.font = 'bold 30px Georgia, serif'; c.textAlign = 'center'; c.fillText('CHAIGURI T.E.', x + w / 2, y + 62); c.font = '15px Georgia, serif'; c.fillText('MANAGER\u2019S BUNGALOW', x + w / 2, y + 92); grain(x, y, w, h, 30, 43); });
  atlas.redraw('piano_keys', (c, x, y, w, h) => { c.fillStyle = '#ddd6c2'; c.fillRect(x, y, w, h); const n = 52, kw = w / n; c.strokeStyle = '#555'; for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(x + i * kw, y); c.lineTo(x + i * kw, y + h); c.stroke(); } c.fillStyle = '#111'; for (let i = 0; i < n; i++) { const m = i % 7; if (m === 0 || m === 1 || m === 3 || m === 4 || m === 5) c.fillRect(x + (i + 0.65) * kw, y, kw * 0.7, h * 0.62); } });
  const scrawl = (name, text, size) => atlas.redraw(name, (c, x, y, w, h) => { c.clearRect(x, y, w, h); c.fillStyle = 'rgba(0,0,0,0)'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(30,22,18,0.92)'; c.lineWidth = 3; c.font = `bold ${size}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const rr = rnd(text.length * 7); for (let k = 0; k < 3; k++) { c.save(); c.translate(x + w / 2 + (rr() - 0.5) * 3, y + h / 2 + (rr() - 0.5) * 3); c.rotate((rr() - 0.5) * 0.06); c.strokeText(text, 0, 0); c.restore(); } });
  scrawl('scrawl_go', 'GO', 90); scrawl('scrawl_take', 'TAKE THEM AND GO', 24);
  atlas.redraw('tea_chest', (c, x, y, w, h) => { c.fillStyle = '#7a5a3a'; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(30,20,10,0.8)'; c.font = 'bold 16px monospace'; c.textAlign = 'center'; c.fillText('CHAIGURI', x + w / 2, y + 50); c.font = 'bold 12px monospace'; c.fillText('ASSAM  BOP', x + w / 2, y + 72); c.fillText('No. 1994', x + w / 2, y + 92); grain(x, y, w, h, 40, 44); });
  atlas.redraw('fuse_label', (c, x, y, w, h) => { c.fillStyle = '#d8d0b8'; c.fillRect(x, y, w, h); c.fillStyle = '#222'; c.font = 'bold 12px monospace'; ['MAIN', 'HALL', 'BED', 'KITCH', 'LOWER', 'PUMP'].forEach((s, i) => c.fillText(s, x + 6 + (i % 2) * 62, y + 20 + Math.floor(i / 2) * 40)); });
  atlas.redraw('dial', (c, x, y, w, h) => { c.fillStyle = '#222'; c.fillRect(x, y, w, h); c.fillStyle = '#bbb'; c.beginPath(); c.arc(x + 64, y + 64, 58, 0, 7); c.fill(); c.fillStyle = '#333'; c.font = '10px monospace'; c.textAlign = 'center'; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; c.fillText(String(i * 10), x + 64 + Math.sin(a) * 46, y + 68 - Math.cos(a) * 46); } c.fillStyle = '#555'; c.beginPath(); c.arc(x + 64, y + 64, 22, 0, 7); c.fill(); });
  atlas.redraw('handprint', (c, x, y, w, h) => { c.clearRect(x, y, w, h); c.fillStyle = 'rgba(40,30,20,0.55)'; c.beginPath(); c.ellipse(x + 64, y + 80, 22, 26, 0, 0, 7); c.fill(); [[-20, -30, 0.5], [-8, -42, 0.2], [6, -44, -0.1], [19, -38, -0.3], [27, -6, -1.1]].forEach(([dx, dy, a]) => { c.save(); c.translate(x + 64 + dx, y + 80 + dy); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 6, 15, 0, 0, 7); c.fill(); c.restore(); }); });
  atlas.redraw('drip', (c, x, y, w, h) => { c.clearRect(x, y, w, h); const gr = c.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, 'rgba(30,25,15,0.7)'); gr.addColorStop(1, 'rgba(30,25,15,0)'); c.fillStyle = gr; for (let i = 0; i < 9; i++) c.fillRect(x + 8 + i * 13 + Math.random() * 4, y, 3 + Math.random() * 4, h * (0.3 + Math.random() * 0.7)); });
  atlas.redraw('flame', (c, x, y, w, h) => { c.clearRect(x, y, w, h); const gr = c.createRadialGradient(x + 64, y + 84, 2, x + 64, y + 70, 54); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.25, 'rgba(255,190,80,0.95)'); gr.addColorStop(0.6, 'rgba(220,90,20,0.4)'); gr.addColorStop(1, 'rgba(120,30,0,0)'); c.fillStyle = gr; c.beginPath(); c.moveTo(x + 64, y + 8); c.bezierCurveTo(x + 104, y + 70, x + 92, y + 120, x + 64, y + 122); c.bezierCurveTo(x + 36, y + 120, x + 24, y + 70, x + 64, y + 8); c.fill(); });
  tex.needsUpdate = true;
  return atlas;
}

// Small standalone canvas textures
export function makeGlowTexture(size = 64, soft = 2.0) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25 / soft, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(cv); return t;
}

// Words gouged into damp plaster (for GAMEPLAY's scratched-word decals: world.scratchTexture(text)).
// Not a font outline: each letter is redrawn as several thin, jittered, slightly rotated strokes (a nail dragged
// again and again), pale where the lime-wash is scraped through, with a dark wet groove and grime in the cuts.
export function makeScratchTexture(text, o = {}) {
  const W = o.w || 512, H = o.h || 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  let s = 1234567; for (const ch of String(text)) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const t = String(text || 'GO').toUpperCase();
  const size = t.length > 22 ? 46 : t.length > 6 ? 78 : 128;
  g.font = `${size}px "Courier New", Courier, monospace`;
  g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
  // wrap into ≤4 lines
  const words = t.split(/\s+/), lines = []; let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (g.measureText(n).width > W - 50 && cur) { lines.push(cur); cur = w; } else cur = n; }
  if (cur) lines.push(cur);
  const L = lines.slice(0, 4);
  L.forEach((ln, li) => {
    const y0 = H / 2 + (li - (L.length - 1) / 2) * size * 1.08;
    const total = g.measureText(ln).width;
    let x = (W - total) / 2;
    for (const ch of ln) {
      const cw = g.measureText(ch).width;
      if (ch !== ' ') {
        const rot = (r() - 0.5) * 0.18, sc = 0.9 + r() * 0.25, dy = (r() - 0.5) * size * 0.12;
        const pass = (style, lw, a, jit) => {
          g.save(); g.translate(x + cw / 2 + (r() - 0.5) * jit, y0 + dy + (r() - 0.5) * jit); g.rotate(rot + (r() - 0.5) * 0.04); g.scale(sc, sc * (0.95 + r() * 0.1));
          g.strokeStyle = style.replace('A', a.toFixed(3)); g.lineWidth = lw; g.strokeText(ch, -cw / 2, 0); g.restore();
        };
        pass('rgba(18,13,10,A)', size * 0.07, 0.6, 2);           // the wet groove
        for (let k = 0; k < 4; k++) pass('rgba(205,196,176,A)', size * (0.018 + r() * 0.02), 0.55 + r() * 0.35, size * 0.05); // scraped-through lime, several drags
        pass('rgba(60,48,38,A)', size * 0.008, 0.5, 1);            // grime in the cut
      }
      x += cw * 0.98;
    }
  });
  // stray scratches and gouges
  for (let i = 0; i < 14; i++) {
    const x0 = r() * W, y0 = r() * H, a = (r() - 0.5) * 1.2, l = 10 + r() * 60;
    g.strokeStyle = `rgba(200,190,170,${0.15 + r() * 0.35})`; g.lineWidth = 0.6 + r() * 1.2;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
