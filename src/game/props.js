// Fallback readables: if WORLD has not placed one of the extra story readables (docs/CONTRACT_CHANGES.md),
// GAMEPLAY places a small paper / card / scratched-wall decal itself so every twist stays plantable.
// Only ids missing from world.interactables are added. Visibility per role/chapter handled here.

// id: [x, y, z, rotY (decal faces +z rotated by this), room, kind, visibleTo, chFrom]
const SPOTS = {
  photo_wedding: [-9.86, 1.55, 3.0, Math.PI / 2, 'drawing_room', 'photo', 'both', 1],
  photo_funeral: [6.4, 0.95, -2.8, 0, 'master_bedroom', 'photoFlat', 'both', 1],
  rintu_drawings: [3.36, 1.15, -6.6, Math.PI / 2, 'nursery', 'paper', 'heir', 3],
  drawing_well: [7.44, 1.0, -5.0, -Math.PI / 2, 'nursery', 'paper', 'spouse', 3],
  budhni_card: [-12.9, 1.4, -21.0, Math.PI / 2, 'kitchen', 'card', 'both', 1],
  scratch_go: [2.5, -1.75, -10.45, 0, 'lower_hall', 'scratch', 'both', 2],
  scratch_take: [-5.94, -1.8, -5.6, Math.PI / 2, 'godown', 'scratch', 'both', 2],
  scratch_keep: [7.94, -1.7, -13.0, -Math.PI / 2, 'flood_room', 'scratch', 'both', 4],
  scratch_wait: [1.44, 1.5, 2.4, -Math.PI / 2, 'hall', 'scratch', 'spouse', 2],
  maa_box: null, // placed relative to locked_room_center
  place_card: null,
};

// Single-stroke capitals on a 4×6 grid (y down): scratched words are cut as LINES by a nail, not drawn as
// outlined type. Unknown characters are skipped.
const O_ = [[1, 0], [3, 0], [4, 1.2], [4, 4.8], [3, 6], [1, 6], [0, 4.8], [0, 1.2], [1, 0]];
const P_ = [[0, 6], [0, 0], [3, 0], [4, 0.9], [4, 2.3], [3, 3.2], [0, 3.2]];
const GLYPHS = {
  A: [[[0, 6], [2, 0], [4, 6]], [[0.8, 3.9], [3.2, 3.9]]],
  B: [[[0, 0], [0, 6], [3, 6], [4, 5.1], [4, 4], [3, 3], [0, 3]], [[0, 0], [2.8, 0], [3.7, 0.8], [3.7, 2.2], [3, 3]]],
  C: [[[4, 0.7], [3, 0], [1, 0], [0, 1.2], [0, 4.8], [1, 6], [3, 6], [4, 5.3]]],
  D: [[[0, 0], [0, 6], [2.6, 6], [4, 4.6], [4, 1.4], [2.6, 0], [0, 0]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
  F: [[[4, 0], [0, 0], [0, 6]], [[0, 3], [3, 3]]],
  G: [[[4, 0.8], [3, 0], [1, 0], [0, 1.2], [0, 4.8], [1, 6], [3, 6], [4, 5], [4, 3.4], [2.2, 3.4]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[2, 0], [2, 6]], [[0.9, 0], [3.1, 0]], [[0.9, 6], [3.1, 6]]],
  J: [[[4, 0], [4, 4.8], [3, 6], [1, 6], [0, 4.8]]],
  K: [[[0, 0], [0, 6]], [[4, 0], [0, 3.7]], [[1.3, 2.8], [4, 6]]],
  L: [[[0, 0], [0, 6], [4, 6]]],
  M: [[[0, 6], [0, 0], [2, 3.6], [4, 0], [4, 6]]],
  N: [[[0, 6], [0, 0], [4, 6], [4, 0]]],
  O: [O_],
  P: [P_],
  Q: [O_, [[2.4, 4.3], [4.3, 6.5]]],
  R: [P_, [[1.8, 3.2], [4, 6]]],
  S: [[[4, 0.8], [3, 0], [1, 0], [0, 0.9], [0, 2.1], [1, 3], [3, 3], [4, 3.9], [4, 5.1], [3, 6], [1, 6], [0, 5.2]]],
  T: [[[0, 0], [4, 0]], [[2, 0], [2, 6]]],
  U: [[[0, 0], [0, 4.8], [1, 6], [3, 6], [4, 4.8], [4, 0]]],
  V: [[[0, 0], [2, 6], [4, 0]]],
  W: [[[0, 0], [1, 6], [2, 2.6], [3, 6], [4, 0]]],
  X: [[[0, 0], [4, 6]], [[4, 0], [0, 6]]],
  Y: [[[0, 0], [2, 3], [4, 0]], [[2, 3], [2, 6]]],
  Z: [[[0, 0], [4, 0], [0, 6], [4, 6]]],
  "'": [[[2, 0], [1.7, 1.7]]], '’': [[[2, 0], [1.7, 1.7]]],
  '.': [[[1.8, 5.5], [2.1, 6]]], ',': [[[2.1, 5.3], [1.6, 6.6]]],
  '!': [[[2, 0], [2, 4.2]], [[1.9, 5.5], [2.1, 6]]],
  '?': [[[0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [2, 3.2], [2, 4.3]], [[1.9, 5.5], [2.1, 6]]],
  '-': [[[0.8, 3.2], [3.2, 3.2]]],
};
const NARROW = { "'": 0.45, '’': 0.45, '.': 0.45, ',': 0.45, '!': 0.45, I: 0.8 };

// Words gouged into old lime plaster with a nail, in a hurry, more than once: each stroke is a dark wet groove
// with a pale scraped lip below it (lit from above), a scuffed halo of lime dust, and repeat drags that wander
// and overshoot. Transparent canvas → decal. Deterministic per text.
export function gougeCanvas(text, W = 1024, H = 512) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext && c.getContext('2d');
  if (!g) return null;
  let seed = 7; for (const ch of String(text)) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const t = String(text || 'GO').toUpperCase().replace(/\s+/g, ' ').trim();
  const words = t.split(' ');
  const adv = (ch) => (ch === ' ' ? 3 : 4 * (NARROW[ch] || 1)) + 1.7;
  const wordW = (w) => [...w].reduce((a, ch) => a + adv(ch), 0) - 1.7;
  // largest letter size whose wrap fits the canvas (≤4 lines)
  let s = 62, lines = [];
  for (; s > 6; s -= 1) {
    lines = []; let cur = '';
    for (const w of words) { const n = cur ? cur + ' ' + w : w; if (wordW(n) * s > W - 90 && cur) { lines.push(cur); cur = w; } else cur = n; }
    if (cur) lines.push(cur);
    const h = lines.length * 6 * s + (lines.length - 1) * 3.2 * s;
    if (lines.length <= 4 && h < H - 70 && lines.every((l) => wordW(l) * s < W - 70)) break;
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  const totalH = lines.length * 6 * s + (lines.length - 1) * 3.2 * s;
  const strokes = [];
  lines.forEach((ln, li) => {
    let x = (W - wordW(ln) * s) / 2 + (r() - 0.5) * s * 2;
    const y0 = (H - totalH) / 2 + li * 9.2 * s;
    const slope = (r() - 0.5) * 0.05;   // the line drifts as the hand tires
    for (const ch of ln) {
      const gl = GLYPHS[ch];
      if (gl) {
        const rot = (r() - 0.5) * 0.16, sc = 0.86 + r() * 0.28, dy = (r() - 0.5) * s * 0.8 + (x - W / 2) * slope;
        const cx = x + 2 * s * (NARROW[ch] || 1), cy = y0 + 3 * s + dy;
        const cs = Math.cos(rot), sn = Math.sin(rot);
        for (const poly of gl) {
          const pts = poly.map(([px, py]) => {
            const lx = (px * (NARROW[ch] || 1) - 2 * (NARROW[ch] || 1)) * s * sc + (r() - 0.5) * s * 0.3;
            const ly = (py - 3) * s * sc + (r() - 0.5) * s * 0.3;
            return [cx + lx * cs - ly * sn, cy + lx * sn + ly * cs];
          });
          // a hand-cut line wanders: split long runs and nudge each piece sideways
          const out = [pts[0]];
          for (let i = 1; i < pts.length; i++) {
            const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(l / (s * 1.3)));
            for (let k = 1; k <= n; k++) {
              const f = k / n, j = k < n ? (r() - 0.5) * s * 0.22 : 0;
              out.push([ax + (bx - ax) * f + (-(by - ay) / (l || 1)) * j, ay + (by - ay) * f + ((bx - ax) / (l || 1)) * j]);
            }
          }
          strokes.push(out);
        }
      }
      x += adv(ch) * s;
    }
  });
  const path = (pts, ox = 0, oy = 0, jit = 0, over = 0) => {
    g.beginPath();
    pts.forEach(([x, y], i) => {
      let px = x + ox + (r() - 0.5) * jit, py = y + oy + (r() - 0.5) * jit;
      if (over && (i === 0 || i === pts.length - 1) && pts.length > 1) {   // nail overshoot at the ends
        const [qx, qy] = pts[i === 0 ? 1 : pts.length - 2]; const dx = x - qx, dy = y - qy, l = Math.hypot(dx, dy) || 1;
        const k = over * (0.3 + r()); px += (dx / l) * k; py += (dy / l) * k;
      }
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    });
    g.stroke();
  };
  // 1 · scuffed lime dust around the cuts
  g.strokeStyle = 'rgba(206,198,178,0.10)'; g.lineWidth = s * 1.1;
  for (const p of strokes) path(p, 0, s * 0.1, s * 0.3);
  // 2 · the groove (dark, wet), its pale lower lip, then the deep core
  for (const p of strokes) {
    g.strokeStyle = 'rgba(30,22,16,0.8)'; g.lineWidth = s * 0.44; path(p, 0, -s * 0.03, s * 0.05, s * 0.15);
    g.strokeStyle = 'rgba(222,214,194,0.6)'; g.lineWidth = s * 0.13; path(p, s * 0.03, s * 0.21, s * 0.07);
    g.strokeStyle = 'rgba(8,6,5,0.94)'; g.lineWidth = s * 0.18; path(p, 0, -s * 0.05, s * 0.04);
  }
  // 3 · repeat drags: thin bright scrapes that wander off the line and overshoot
  for (const p of strokes) {
    const n = 2 + (r() * 3 | 0);
    for (let k = 0; k < n; k++) { g.strokeStyle = `rgba(226,218,198,${(0.25 + r() * 0.35).toFixed(2)})`; g.lineWidth = 0.8 + r() * 1.4; path(p, (r() - 0.5) * s * 0.3, (r() - 0.5) * s * 0.3, s * 0.12, s * 0.7); }
  }
  // 4 · stray gouges, and grime run down from the deepest cuts
  for (let i = 0; i < 26; i++) {
    const x0 = 40 + r() * (W - 80), y0 = 30 + r() * (H - 60), a = (r() - 0.5) * 1.6 + (r() < 0.5 ? Math.PI / 2 : 0), l = s * (0.5 + r() * 2.5);
    g.strokeStyle = `rgba(${r() < 0.5 ? '214,206,186' : '24,18,14'},${(0.12 + r() * 0.3).toFixed(2)})`; g.lineWidth = 0.7 + r() * 1.5;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); g.stroke();
  }
  for (let i = 0; i < 7 && strokes.length; i++) {
    const p = strokes[(r() * strokes.length) | 0]; const [x, y] = p[(r() * p.length) | 0];
    const gr = g.createLinearGradient(x, y, x, y + s * (2 + r() * 4));
    gr.addColorStop(0, 'rgba(28,22,16,0.32)'); gr.addColorStop(1, 'rgba(28,22,16,0)');
    g.fillStyle = gr; g.fillRect(x - s * 0.08, y, s * (0.12 + r() * 0.1), s * (2 + r() * 4));
  }
  return c;
}

export function createProps(S) {
  const { G, H } = S;
  const THREE = G.THREE;
  const added = [];

  function scratchTex(text) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext ? c.getContext('2d') : null;
    if (!x) return null;
    x.clearRect(0, 0, 512, 256);
    const t = String(text || 'GO').toUpperCase();
    const size = t.length > 14 ? 34 : t.length > 6 ? 56 : 120;
    x.font = `bold ${size}px Georgia, serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const lines = wrap(x, t, 470);
    lines.forEach((ln, i) => {
      const y = 128 + (i - (lines.length - 1) / 2) * size * 1.1;
      for (let k = 0; k < 5; k++) {
        x.strokeStyle = `rgba(${60 + k * 10},${45 + k * 8},${38 + k * 6},${0.55 - k * 0.08})`;
        x.lineWidth = 3 + (k % 2);
        x.save(); x.translate(256 + (k - 2) * 1.6, y + (k % 3) - 1); x.rotate(((k - 2) * 0.6 * Math.PI) / 180);
        x.strokeText(ln, 0, 0); x.restore();
      }
      x.fillStyle = 'rgba(70,52,42,0.75)'; x.fillText(ln, 256, y);
    });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  // gouged (ours) → VISUAL's world.scratchTexture → the old outline fallback
  function scratchTexture(text) {
    try { const c = gougeCanvas(text); if (c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; } } catch (e) { console.warn('[game] gouge', e); }
    try { const t = G.world?.scratchTexture?.(text); if (t) return t; } catch (e) { console.warn('[game] scratchTexture', e); }
    return scratchTex(text);
  }
  function wrap(x, t, w) {
    const words = t.split(/\s+/); const out = []; let cur = '';
    for (const wd of words) { const n = cur ? cur + ' ' + wd : wd; if (x.measureText(n).width > w && cur) { out.push(cur); cur = wd; } else cur = n; }
    if (cur) out.push(cur);
    return out.slice(0, 4);
  }
  function paperMat(col) { return new THREE.MeshStandardMaterial({ color: col, roughness: 0.92, metalness: 0 }); }

  function build(kind, id) {
    let mesh;
    if (kind === 'scratch') {
      const n = G.story?.notes?.[id];
      const role = G.local.role;
      const body = (role === 'heir' ? n?.bodyHeir : n?.bodySpouse) || n?.body || 'GO';
      // VISUAL's gouged-plaster texture (thin jittered nail drags, scraped lime + wet groove); own fallback otherwise
      const tex = scratchTexture(H.text(body));
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : 0x3a2c24, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    } else if (kind === 'photo') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.025), [paperMat(0x3a2a1c), paperMat(0x3a2a1c), paperMat(0x3a2a1c), paperMat(0x3a2a1c), paperMat(0x9c8a72), paperMat(0x3a2a1c)]);
    } else if (kind === 'photoFlat') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.03), paperMat(0x4a3424));
      mesh.rotation.x = -0.25;
    } else if (kind === 'card') {
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.14), paperMat(0xb08a5a));
    } else if (kind === 'box') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.24), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.6 }));
    } else { // paper
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), paperMat(0xd8cdb4));
    }
    return mesh;
  }

  function place(id, x, y, z, rotY, room, kind, visibleTo, chFrom, chTo = 5) {
    const mesh = build(kind, id);
    mesh.position.set(x, y, z);
    // scratches: stand a little proud of the wall line (the plaster face is ~1 cm out in places → z-fighting/clipping)
    if (kind === 'scratch') mesh.position.add(new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY)).multiplyScalar(0.04));
    if (kind !== 'photoFlat') mesh.rotation.y = rotY;
    mesh.userData.visibleTo = visibleTo; mesh.userData.chapters = [chFrom, chTo]; mesh.userData.gpId = id;
    G.scene?.add?.(mesh);
    const prompt = H.text(G.story?.ui?.[kind === 'scratch' ? 'p_look' : 'p_read'] || 'Look');
    try { G.world.addInteractable({ id, pos: new THREE.Vector3(x, y, z), room, radius: kind === 'scratch' ? 1.8 : 1.3, prompt, mesh, visibleTo }); } catch (e) { console.warn('[game] addInteractable', id, e); return; }
    added.push(mesh);
  }

  function ensure() {
    const w = G.world;
    if (!w?.interactables || !w.addInteractable || !THREE) return [];
    const placed = [];
    for (const id of Object.keys(SPOTS)) {
      if (w.interactables.has(id)) continue;
      const sp = SPOTS[id];
      if (sp) { place(id, ...sp); placed.push(id); continue; }
      const c = H.anchorPos('locked_room_center');
      if (!c) continue;
      if (id === 'maa_box') place(id, c.x + 0.9, c.y + 0.6, c.z - 0.6, 0.3, 'locked_room', 'box', 'heir', 5);
      if (id === 'place_card') place(id, c.x - 0.4, c.y + 0.47, c.z + 0.2, 0, 'locked_room', 'card', 'spouse', 5);
      placed.push(id);
    }
    if (placed.length) S.warnOnce('props', 'GAMEPLAY placed fallback readables:', placed.join(' '));
    return placed;
  }

  // WORLD places its own scratched warnings (src/world/props2.js) drawn as a bold Georgia outline, which reads like
  // WordArt. VISUAL's G.world.scratchTexture(text) draws them gouged into lime plaster: swap the map on WORLD's
  // decal meshes (same material → no shader recompile). Found once by position; text re-checked every ~2 s
  // (names/genders can arrive late). Harmless no-op if WORLD adopts the helper itself.
  const SCRATCH_IDS = ['scratch_go', 'scratch_take', 'scratch_keep', 'scratch_wait'];
  let worldScr = null, scrT = 0;
  function scratchBody(id) {
    const n = G.story?.notes?.[id];
    const role = G.local.role;
    return H.text((role === 'heir' ? n?.bodyHeir : n?.bodySpouse) || n?.body || '');
  }
  function findWorldScratches() {
    const w = G.world, out = [];
    if (!w?.interactables || !G.scene) return out;
    const want = SCRATCH_IDS.map((id) => ({ id, it: w.interactables.get(id) })).filter((o) => o.it?.pos && !added.some((m) => m.userData.gpId === o.id));
    if (!want.length) return out;
    const cands = [];
    G.scene.traverse((o) => {
      const m = o.isMesh && o.material, img = m?.map?.image;
      if (img && img.width === 512 && img.height === 256 && m.transparent && o.userData?.chapters) cands.push(o);
    });
    const wp = new THREE.Vector3();
    for (const { id, it } of want) {
      let best = null, bd = 0.35;
      for (const c of cands) { c.getWorldPosition(wp); const d = wp.distanceTo(it.pos); if (d < bd) { bd = d; best = c; } }
      if (best) out.push({ id, mesh: best, key: '' });
    }
    return out;
  }
  function upgradeWorldScratches(dt) {
    scrT -= dt || 0; if (scrT > 0) return; scrT = 2;
    if (!worldScr) { worldScr = findWorldScratches(); if (worldScr.length) S.warnOnce?.('scratch', 'scratched warnings re-textured:', worldScr.map((s) => s.id).join(' ')); }
    for (const s of worldScr) {
      const text = scratchBody(s.id);
      if (!text || text === s.key) continue;
      const tex = scratchTexture(text.toUpperCase());
      if (!tex) continue;
      s.key = text;
      const mat = s.mesh.material, old = mat.map;
      mat.map = tex;
      if (old && old !== tex && s.mine) old.dispose();
      s.mine = true;
    }
  }

  let lastKey = '';
  function clientUpdate(dt) {
    try { upgradeWorldScratches(dt); } catch (e) { console.warn('[game] scratches', e); worldScr = []; }
    if (!added.length) return;
    const key = G.local.role + ':' + S.chapter();
    if (key === lastKey) return;
    lastKey = key;
    const ch = S.chapter(), role = G.local.role;
    for (const m of added) {
      const vt = m.userData.visibleTo, cr = m.userData.chapters;
      m.visible = (!vt || vt === 'both' || vt === role) && (!cr || (ch >= cr[0] && ch <= cr[1]));
    }
  }
  return { ensure, clientUpdate, added };
}
