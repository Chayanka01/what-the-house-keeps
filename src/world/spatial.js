// Spatial queries: solid occupancy grids per level (0.1 m), multi-level navigation grid (0.2 m) with
// stair links + door overlays, A* + string pulling, circle collision, floor heights, analytic floor raycast,
// room / surface lookup, line of sight. Pure logic on top of layout.js data + colliders from the builders.
import * as THREE from 'three';
import { ROOMS, STAIRS, DOORS, EXT_WALK, DRIVE_BOUNDS, LEVELS, terrainY, FLOOD_FLOOR } from './layout.js';

const F = 0.1;        // fine (collision) cell
const NC = 0.2;       // nav cell
const R_NAV = 0.25;   // clearance for navigation (nav cell centre to any solid fine cell; players collide at 0.28)
export const GRID_BOUNDS = {
  main: [-47.5, -35, 35, 47.5],
  lower: [-8.5, -16, 11, -2],
  attic: [-5.5, -9, 5.5, 7],
};
const LV_NAMES = ['main', 'lower', 'attic'];

export function createSpatial(colliders, opts = {}) {
  const roomsById = new Map(ROOMS.map(r => [r.id, r]));
  const surfOverrides = opts.surfaces || []; // [{level, rect:[x0,z0,x1,z1], surface}]
  const L = {};
  const opening = [];
  // ---------------------------------------------------------------- solid grids
  for (const name of LV_NAMES) {
    const [x0, z0, x1, z1] = GRID_BOUNDS[name];
    const W = Math.ceil((x1 - x0) / F), H = Math.ceil((z1 - z0) / F);
    const lv = { name, x0, z0, W, H, base: new Uint8Array(W * H).fill(1), door: new Uint8Array(W * H), y: LEVELS[name].y };
    L[name] = lv;
    const carve = (r, v = 0) => fill(lv, r[0], r[1], r[2], r[3], v);
    for (const room of ROOMS) {
      if (room.level !== name || room.id === 'stair_lo') continue;
      for (const q of room.rects) carve(q);
    }
    if (name === 'main') for (const q of EXT_WALK) carve(q);
    for (const st of STAIRS) {
      if (st.a.level !== name && st.b.level !== name) continue;
      carve(st.rect);
      // side rails keep you from stepping sideways onto the middle of a steep ladder (or off it into the hatch)
      for (const rl of st.rails || []) if (rl.level === name) fill(lv, ...rl.rect, 1);
    }
  }
  // door/arch openings: wall runs extended into a neighbouring opening must not narrow it
  for (const d of DOORS) {
    if (!d.b) continue;
    const lv = L[d.level]; if (!lv) continue;
    const hw = d.w / 2 - 0.03, t = 0.26;
    const r = d.axis === 'x' ? [d.x - hw, d.z - t, d.x + hw, d.z + t] : [d.x - t, d.z - hw, d.x + t, d.z + hw];
    opening.push({ level: d.level, r });
  }
  // colliders: bit 1 = tall (blocks sight), bit 2 = low furniture
  for (const c of colliders) {
    const lv = L[c.level]; if (!lv) continue;
    fillOr(lv, c.x0, c.z0, c.x1, c.z1, c.low ? 2 : 1);
  }
  for (const o of opening) fill(L[o.level], o.r[0], o.r[1], o.r[2], o.r[3], 0);
  // ---------------------------------------------------------------- door overlays
  const doorCells = new Map(); // id -> {fine:Int32Array, nav:Int32Array, level}
  const doorState = new Map();
  for (const d of DOORS) {
    if (d.type === 'arch' || d.type === 'gap') continue;
    const lv = L[d.level];
    const hw = d.w / 2 + 0.02, th = 0.3;
    const r = d.axis === 'x' ? [d.x - hw, d.z - th, d.x + hw, d.z + th] : [d.x - th, d.z - hw, d.x + th, d.z + hw];
    const fine = cellsIn(lv, r);
    doorCells.set(d.id, { fine, level: d.level, rect: r, nav: null });
    doorState.set(d.id, d.state || 'open');
  }
  for (const [id, dc] of doorCells) if (doorState.get(id) !== 'open') for (const c of dc.fine) L[dc.level].door[c]++;

  // ---------------------------------------------------------------- nav grids: a nav cell is free when a circle of
  // radius R_NAV at its centre touches no solid fine cell (exact, so 0.8 m doorways always get a lane)
  const nav = {};
  let offset = 0;
  const RC = Math.ceil(R_NAV / F) + 1;
  for (const name of LV_NAMES) {
    const lv = L[name];
    const W = Math.floor(lv.W / 2), H = Math.floor(lv.H / 2);
    const free = new Uint8Array(W * H);
    const r2 = R_NAV * R_NAV;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const fi = 2 * i + 1, fj = 2 * j + 1; // fine index of the cell whose min corner is the nav centre
      const k0 = fj * lv.W + fi;
      if (lv.base[k0] || lv.base[k0 - 1] || lv.base[k0 - lv.W] || lv.base[k0 - lv.W - 1]) continue;
      let ok = true;
      for (let dj = -RC; dj < RC && ok; dj++) {
        const jj = fj + dj; if (jj < 0 || jj >= lv.H) { ok = false; break; }
        const ez = dj >= 0 ? dj * F : (dj + 1) * F; // distance along z from the centre to the cell's nearest edge
        const ez2 = ez * ez; if (ez2 >= r2) continue;
        for (let di = -RC; di < RC; di++) {
          const ii = fi + di; if (ii < 0 || ii >= lv.W) { ok = false; break; }
          if (!lv.base[jj * lv.W + ii]) continue;
          const ex = di >= 0 ? di * F : (di + 1) * F;
          if (ex * ex + ez2 < r2 - 1e-9) { ok = false; break; }
        }
      }
      free[j * W + i] = ok ? 1 : 0;
    }
    nav[name] = { name, x0: lv.x0, z0: lv.z0, W, H, free, block: new Uint8Array(W * H), off: offset };
    offset += W * H;
  }
  const TOTAL = offset;
  for (const [id, dc] of doorCells) {
    const nv = nav[dc.level];
    const [x0, z0, x1, z1] = dc.rect;
    const pad = R_NAV;
    dc.nav = navCellsIn(nv, [x0 - pad, z0 - pad, x1 + pad, z1 + pad]);
    if (doorState.get(id) !== 'open') for (const c of dc.nav) nv.block[c]++;
  }
  // stair links between levels
  const links = new Map();
  for (const st of STAIRS) {
    if (st.a.level === st.b.level) continue;
    const A = nav[st.a.level], B = nav[st.b.level];
    for (const c of navCellsIn(A, st.rect)) {
      const x = A.x0 + (c % A.W + 0.5) * NC, z = A.z0 + (Math.floor(c / A.W) + 0.5) * NC;
      const cb = navCell(B, x, z); if (cb < 0) continue;
      const na = A.off + c, nb = B.off + cb;
      (links.get(na) || links.set(na, []).get(na)).push(nb);
      (links.get(nb) || links.set(nb, []).get(nb)).push(na);
    }
  }

  // ---------------------------------------------------------------- helpers
  function fill(lv, x0, z0, x1, z1, v) {
    const i0 = Math.max(0, Math.floor((x0 - lv.x0) / F + 1e-6)), i1 = Math.min(lv.W, Math.ceil((x1 - lv.x0) / F - 1e-6));
    const j0 = Math.max(0, Math.floor((z0 - lv.z0) / F + 1e-6)), j1 = Math.min(lv.H, Math.ceil((z1 - lv.z0) / F - 1e-6));
    for (let j = j0; j < j1; j++) lv.base.fill(v, j * lv.W + i0, j * lv.W + i1);
  }
  function fillOr(lv, x0, z0, x1, z1, v) {
    const i0 = Math.max(0, Math.floor((x0 - lv.x0) / F + 1e-6)), i1 = Math.min(lv.W, Math.ceil((x1 - lv.x0) / F - 1e-6));
    const j0 = Math.max(0, Math.floor((z0 - lv.z0) / F + 1e-6)), j1 = Math.min(lv.H, Math.ceil((z1 - lv.z0) / F - 1e-6));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) lv.base[j * lv.W + i] |= v;
  }
  function cellsIn(lv, r) {
    const out = [];
    const i0 = Math.max(0, Math.floor((r[0] - lv.x0) / F)), i1 = Math.min(lv.W, Math.ceil((r[2] - lv.x0) / F));
    const j0 = Math.max(0, Math.floor((r[1] - lv.z0) / F)), j1 = Math.min(lv.H, Math.ceil((r[3] - lv.z0) / F));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) out.push(j * lv.W + i);
    return Int32Array.from(out);
  }
  function navCellsIn(nv, r) {
    const out = [];
    const i0 = Math.max(0, Math.floor((r[0] - nv.x0) / NC)), i1 = Math.min(nv.W, Math.ceil((r[2] - nv.x0) / NC));
    const j0 = Math.max(0, Math.floor((r[1] - nv.z0) / NC)), j1 = Math.min(nv.H, Math.ceil((r[3] - nv.z0) / NC));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) out.push(j * nv.W + i);
    return out;
  }
  function navCell(nv, x, z) {
    const i = Math.floor((x - nv.x0) / NC), j = Math.floor((z - nv.z0) / NC);
    if (i < 0 || j < 0 || i >= nv.W || j >= nv.H) return -1;
    return j * nv.W + i;
  }
  // fine solid test (mask 1 = tall only, 3 = all)
  function solidAt(level, x, z, mask = 3) {
    const lv = L[level]; if (!lv) return true;
    const i = Math.floor((x - lv.x0) / F), j = Math.floor((z - lv.z0) / F);
    if (i < 0 || j < 0 || i >= lv.W || j >= lv.H) return true;
    const k = j * lv.W + i;
    return (lv.base[k] & mask) !== 0 || lv.door[k] > 0;
  }
  const navFree = (nv, c) => nv.free[c] === 1 && nv.block[c] === 0;

  // ---------------------------------------------------------------- rooms, heights
  const rectHit = (q, x, z) => x >= q[0] && x <= q[2] && z >= q[1] && z <= q[3];
  function roomRecAt(x, z, level) {
    for (const r of ROOMS) { if (r.level !== level) continue; for (const q of r.rects) if (rectHit(q, x, z)) return r; }
    return null;
  }
  const water = new Map([['flood_room', 0.5], ['pocket_ch4', 0.0]]); // depth above the floor
  function heightAt(x, z, level = 'main') {
    if (!L[level]) level = 'main';
    for (const st of STAIRS) {
      if (st.a.level !== level && st.b.level !== level) continue;
      const q = st.rect;
      if (x < q[0] || x > q[2] || z < q[1] || z > q[3]) continue;
      const t = Math.min(1, Math.max(0, ((st.along === 'x' ? x : z) - st.a.at) / (st.b.at - st.a.at)));
      let y;
      if (st.steps && !st.ladder) { const n = st.steps; const k = Math.min(n, Math.floor(t * n + 0.5)); y = st.a.y + (st.b.y - st.a.y) * (0.65 * k / n + 0.35 * t); }
      else y = st.a.y + (st.b.y - st.a.y) * t;
      return { y, level: t < 0.5 ? st.a.level : st.b.level, stair: st.id };
    }
    const r = roomRecAt(x, z, level);
    if (r) return { y: r.y, level, room: r.as || r.id };
    if (level === 'main') return { y: terrainY(x, z), level, room: 'drive', ext: true };
    return { y: LEVELS[level].y, level };
  }
  // which storey a point belongs to: the level whose floor is at or below it and whose room/ceiling contains it
  // (things on walls, in furniture or under water included); stairs report the level of their half.
  function levelOf(p) {
    let best = null, bd = Infinity, near = 'main', nd = Infinity;
    for (const name of LV_NAMES) {
      const b = GRID_BOUNDS[name];
      if (p.x < b[0] || p.x > b[2] || p.z < b[1] || p.z > b[3]) continue;
      const h = heightAt(p.x, p.z, name);
      const r = h.stair ? null : roomRecAt(p.x, p.z, name);
      if (name !== 'main' && !r && !h.stair) continue;
      const above = p.y - h.y;
      const top = h.stair ? 3.2 : r ? (r.open ? 12 : r.h + (r.attic ? 3 : 0.15)) : 40;
      const lvName = h.stair ? h.level : name;
      if (above >= -0.45 && above <= top) { const sc = above >= -0.05 ? above : 50 - above; if (sc < bd) { bd = sc; best = lvName; } }
      else if (Math.abs(above) < nd) { nd = Math.abs(above); near = lvName; }
    }
    return best || near;
  }
  function roomAt(p, level) {
    level = level || levelOf(p);
    const h = heightAt(p.x, p.z, level);
    if (h.stair === 'main_stair') return 'lower_hall';
    if (h.stair === 'attic_ladder') return h.level === 'attic' ? 'attic' : 'hall';
    if (h.stair === 'front_steps') return 'verandah';
    if (h.stair === 'flood_step') return 'flood_room';
    const r = roomRecAt(p.x, p.z, level);
    if (r) return r.as || r.id;
    if (level === 'main') { const b = DRIVE_BOUNDS; if (p.x >= b[0] && p.x <= b[2] && p.z >= b[1] && p.z <= b[3]) return 'drive'; }
    return null;
  }
  function surfaceAt(p, level) {
    level = level || levelOf(p);
    for (const s of surfOverrides) if (s.level === level && rectHit(s.rect, p.x, p.z)) return s.surface;
    const h = heightAt(p.x, p.z, level);
    if (h.stair) return h.stair === 'main_stair' || h.stair === 'attic_ladder' ? 'wood' : 'stone';
    const r = roomRecAt(p.x, p.z, level);
    if (r) {
      const id = r.id;
      if (water.has(id) && water.get(id) > 0.03) return 'water';
      if (id === 'flood_room') return 'stone';
      if (id === 'pocket_ch4') return 'water';
      return r.surface || 'wood';
    }
    // exterior
    if (Math.abs(p.x - driveX(p.z)) < 1.6 && p.z > 9.8) return 'gravel';
    if (p.z > 34) return Math.abs(p.x) < 3 ? 'gravel' : 'mud';
    return 'grass';
  }
  // the gravel drive wanders a little between the gate and the steps
  function driveX(z) { return Math.sin((z - 10) * 0.18) * 0.6 * Math.min(1, Math.max(0, (z - 11) / 4)) * Math.min(1, Math.max(0, (33 - z) / 4)); }

  // ---------------------------------------------------------------- collision
  const tmpV = new THREE.Vector3();
  function collide(pos, radius = 0.28, level) {
    level = level || levelOf(pos);
    const lv = L[level];
    const p = tmpV.copy(pos);
    const out = pos.clone();
    if (!lv) return out;
    const r = radius, r2 = r * r;
    for (let it = 0; it < 4; it++) {
      let moved = false;
      const i0 = Math.floor((p.x - r - lv.x0) / F), i1 = Math.floor((p.x + r - lv.x0) / F);
      const j0 = Math.floor((p.z - r - lv.z0) / F), j1 = Math.floor((p.z + r - lv.z0) / F);
      let px = 0, pz = 0, n = 0, inside = 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const solid = (i < 0 || j < 0 || i >= lv.W || j >= lv.H) ? true : (lv.base[j * lv.W + i] !== 0 || lv.door[j * lv.W + i] > 0);
        if (!solid) continue;
        const bx0 = lv.x0 + i * F, bz0 = lv.z0 + j * F;
        const cx = Math.max(bx0, Math.min(p.x, bx0 + F)), cz = Math.max(bz0, Math.min(p.z, bz0 + F));
        const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r2) continue;
        if (d2 < 1e-10) { inside++; continue; }
        const d = Math.sqrt(d2), k = (r - d);
        // accumulate the deepest push per axis direction
        const ux = dx / d, uz = dz / d;
        px += ux * k; pz += uz * k; n++;
      }
      if (n) {
        // average direction, max magnitude: robust against many small cells
        const m = Math.hypot(px, pz);
        if (m > 1e-6) {
          const k = Math.min(r, maxPen(lv, p, r, px / m, pz / m));
          p.x += px / m * k; p.z += pz / m * k; moved = k > 1e-5;
        }
      } else if (inside) { // centre inside solid: nudge toward the nearest free cell
        const f = nearestFreeFine(lv, p.x, p.z, 1.0);
        if (f) { p.x = f[0]; p.z = f[1]; moved = true; }
      }
      if (!moved) break;
    }
    out.x = p.x; out.z = p.z;
    return out;
  }
  // how far along (ux,uz) the circle must move to clear all solid cells (bisection)
  function maxPen(lv, p, r, ux, uz) {
    const hit = (x, z) => {
      const i0 = Math.floor((x - r - lv.x0) / F), i1 = Math.floor((x + r - lv.x0) / F);
      const j0 = Math.floor((z - r - lv.z0) / F), j1 = Math.floor((z + r - lv.z0) / F);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const solid = (i < 0 || j < 0 || i >= lv.W || j >= lv.H) ? true : (lv.base[j * lv.W + i] !== 0 || lv.door[j * lv.W + i] > 0);
        if (!solid) continue;
        const bx0 = lv.x0 + i * F, bz0 = lv.z0 + j * F;
        const cx = Math.max(bx0, Math.min(x, bx0 + F)), cz = Math.max(bz0, Math.min(z, bz0 + F));
        if ((x - cx) ** 2 + (z - cz) ** 2 < r * r - 1e-6) return true;
      }
      return false;
    };
    if (!hit(p.x + ux * r, p.z + uz * r)) {
      let a = 0, b = r;
      for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (hit(p.x + ux * m, p.z + uz * m)) a = m; else b = m; }
      return b + 0.001;
    }
    return r;
  }
  function nearestFreeFine(lv, x, z, maxR) {
    const ci = Math.floor((x - lv.x0) / F), cj = Math.floor((z - lv.z0) / F);
    const R = Math.ceil(maxR / F);
    for (let rr = 1; rr <= R; rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
      if (Math.abs(di) !== rr && Math.abs(dj) !== rr) continue;
      const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= lv.W || j >= lv.H) continue;
      const k = j * lv.W + i; if (lv.base[k] === 0 && lv.door[k] === 0) return [lv.x0 + (i + 0.5) * F, lv.z0 + (j + 0.5) * F];
    }
    return null;
  }

  // ---------------------------------------------------------------- doors
  function setDoorBlocking(id, state) {
    const dc = doorCells.get(id); if (!dc) return;
    const was = doorState.get(id) !== 'open', now = state !== 'open';
    doorState.set(id, state);
    if (was === now) return;
    const lv = L[dc.level], nv = nav[dc.level], s = now ? 1 : -1;
    for (const c of dc.fine) lv.door[c] = Math.max(0, lv.door[c] + s);
    for (const c of dc.nav) nv.block[c] = Math.max(0, nv.block[c] + s);
  }

  // ---------------------------------------------------------------- A*
  const gScore = new Float32Array(TOTAL), came = new Int32Array(TOTAL), stamp = new Uint32Array(TOTAL);
  let curStamp = 0;
  const heap = new MinHeap();
  const lvOfNode = (n) => n >= nav.attic.off ? nav.attic : n >= nav.lower.off ? nav.lower : nav.main;
  function nearestNav(nv, x, z, maxR = 2.5, ignoreDoors = false) {
    const ci = Math.floor((x - nv.x0) / NC), cj = Math.floor((z - nv.z0) / NC);
    const ok = (i, j) => i >= 0 && j >= 0 && i < nv.W && j < nv.H && nv.free[j * nv.W + i] === 1 && (ignoreDoors || nv.block[j * nv.W + i] === 0);
    if (ok(ci, cj)) return cj * nv.W + ci;
    const R = Math.ceil(maxR / NC);
    let best = -1, bd = Infinity;
    for (let rr = 1; rr <= R; rr++) {
      for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) {
        if (Math.abs(di) !== rr && Math.abs(dj) !== rr) continue;
        if (!ok(ci + di, cj + dj)) continue;
        const d = di * di + dj * dj; if (d < bd) { bd = d; best = (cj + dj) * nv.W + ci + di; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  function findPath(from, to, o = {}) {
    if (!from || !to) return null;
    const la = o.fromLevel || levelOf(from), lb = o.toLevel || levelOf(to);
    const A = nav[la], B = nav[lb];
    const ign = !!o.ignoreDoors;
    const sa = nearestNav(A, from.x, from.z, 2.5, ign), sb = nearestNav(B, to.x, to.z, 3, ign);
    if (sa < 0 || sb < 0) return null;
    const start = A.off + sa, goal = B.off + sb;
    const gx = B.x0 + (sb % B.W + 0.5) * NC, gz = B.z0 + (Math.floor(sb / B.W) + 0.5) * NC;
    curStamp++; heap.clear();
    stamp[start] = curStamp; gScore[start] = 0; came[start] = -1;
    heap.push(start, 0);
    let found = false, iter = 0;
    const maxIter = o.maxIter || 250000;
    while (heap.size && iter++ < maxIter) {
      const cur = heap.pop();
      if (cur === goal) { found = true; break; }
      const nv = lvOfNode(cur), c = cur - nv.off, ci = c % nv.W, cj = (c - ci) / nv.W;
      const g0 = gScore[cur];
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= nv.W || nj >= nv.H) continue;
        const nc = nj * nv.W + ni;
        if (!(nv.free[nc] === 1 && (ign || nv.block[nc] === 0))) continue;
        if (di && dj) { const a = cj * nv.W + ni, b = nj * nv.W + ci; if (!(nv.free[a] && nv.free[b] && (ign || (!nv.block[a] && !nv.block[b])))) continue; }
        relax(cur, nv.off + nc, g0 + (di && dj ? 1.4142 : 1), nv, ni, nj);
      }
      const lk = links.get(cur);
      if (lk) for (const nb of lk) { const nv2 = lvOfNode(nb), c2 = nb - nv2.off; if (nv2.free[c2] && (ign || !nv2.block[c2])) relax(cur, nb, g0 + 0.5, nv2, c2 % nv2.W, Math.floor(c2 / nv2.W)); }
    }
    if (!found) return null;
    function relax(cur, n, g, nv, i, j) {
      if (stamp[n] === curStamp && g >= gScore[n]) return;
      stamp[n] = curStamp; gScore[n] = g; came[n] = cur;
      const x = nv.x0 + (i + 0.5) * NC, z = nv.z0 + (j + 0.5) * NC;
      heap.push(n, g + Math.hypot(x - gx, z - gz) / NC);
    }
    // reconstruct
    const nodes = [];
    for (let n = goal; n !== -1; n = came[n]) nodes.push(n);
    nodes.reverse();
    // split into level runs, string-pull each
    const pts = [];
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const nv = lvOfNode(run[0]);
      const P = run.map(n => { const c = n - nv.off; return [nv.x0 + (c % nv.W + 0.5) * NC, nv.z0 + (Math.floor(c / nv.W) + 0.5) * NC]; });
      const keep = [0];
      let a = 0;
      for (let k = 2; k < P.length; k++) if (!navLine(nv, P[a], P[k], ign)) { keep.push(k - 1); a = k - 1; }
      if (P.length > 1) keep.push(P.length - 1);
      for (const k of keep) pts.push({ x: P[k][0], z: P[k][1], level: nv.name });
      run = [];
    };
    for (const n of nodes) { if (run.length && lvOfNode(run[0]) !== lvOfNode(n)) flush(); run.push(n); }
    flush();
    // replace the end with the exact target when it is reachable from the last cell
    const last = pts[pts.length - 1];
    if (last && navCell(B, to.x, to.z) >= 0 && navFree(B, navCell(B, to.x, to.z)) && navLine(B, [last.x, last.z], [to.x, to.z], ign)) { last.x = to.x; last.z = to.z; }
    // drop the first point if we're on it
    const out = [];
    for (const p of pts) {
      const h = heightAt(p.x, p.z, p.level);
      out.push(new THREE.Vector3(p.x, h.y, p.z));
    }
    if (out.length > 1 && Math.hypot(out[0].x - from.x, out[0].z - from.z) < 0.3) out.shift();
    return out;
  }
  function navLine(nv, a, b, ign) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const n = Math.ceil(Math.hypot(dx, dz) / (NC * 0.5));
    for (let k = 0; k <= n; k++) {
      const t = k / Math.max(1, n);
      const c = navCell(nv, a[0] + dx * t, a[1] + dz * t);
      if (c < 0 || nv.free[c] !== 1 || (!ign && nv.block[c] !== 0)) return false;
    }
    return true;
  }

  // ---------------------------------------------------------------- raycast to the floor (analytic march)
  function raycastWalkable(raycaster, o = {}) {
    const ray = raycaster.ray;
    const org = ray.origin, dir = ray.direction;
    const level = o.level || levelOf(new THREE.Vector3(org.x, org.y - 1.6, org.z));
    const far = Math.min(raycaster.far || 30, 30);
    const step = 0.04;
    let prevT = 0;
    for (let t = 0.15; t <= far; t += step) {
      const x = org.x + dir.x * t, y = org.y + dir.y * t, z = org.z + dir.z * t;
      const h = heightAt(x, z, level);
      const rr = h.stair ? null : roomRecAt(x, z, h.level);
      if (rr && !rr.open && y > rr.y + rr.h - 0.02) return null; // ceiling
      if (y <= h.y + 0.01) {
        // refine
        let a = prevT, b = t;
        for (let k = 0; k < 8; k++) { const m = (a + b) / 2; const yy = org.y + dir.y * m; const hh = heightAt(org.x + dir.x * m, org.z + dir.z * m, level); if (yy <= hh.y) b = m; else a = m; }
        const px = org.x + dir.x * b, pz = org.z + dir.z * b;
        const hh = heightAt(px, pz, level);
        return snapWalk(px, pz, hh.level);
      }
      if (y < h.y + 2.3 && solidAt(h.level, x, z, 1)) {
        // hit a wall / tall furniture: walk to its foot
        const bt = Math.max(0.1, t - 0.4);
        return snapWalk(org.x + dir.x * bt, org.z + dir.z * bt, h.level);
      }
      prevT = t;
    }
    return null;
  }
  function snapWalk(x, z, level) {
    const nv = nav[level];
    const c = nearestNav(nv, x, z, 0.8);
    if (c < 0) return null;
    let px = x, pz = z;
    if (!navFree(nv, navCell(nv, x, z))) { px = nv.x0 + (c % nv.W + 0.5) * NC; pz = nv.z0 + (Math.floor(c / nv.W) + 0.5) * NC; }
    const h = heightAt(px, pz, level);
    return { point: new THREE.Vector3(px, h.y, pz), level: h.level };
  }

  function lineOfSight(a, b, o = {}) {
    const la = o.levelA || levelOf(a), lb = o.levelB || levelOf(b);
    const onStair = (p, lv) => !!heightAt(p.x, p.z, lv).stair;
    if (la !== lb && !(onStair(a, la) || onStair(b, lb))) return false;
    const dx = b.x - a.x, dz = b.z - a.z;
    const n = Math.ceil(Math.hypot(dx, dz) / (F * 0.8));
    for (let k = 1; k < n; k++) { const t = k / n; if (solidAt(la, a.x + dx * t, a.z + dz * t, 1)) return false; }
    return true;
  }
  function isWalkable(p, level) {
    level = level || levelOf(p);
    const nv = nav[level]; const c = navCell(nv, p.x, p.z);
    return c >= 0 && navFree(nv, c);
  }
  function nearestWalkable(p, level, maxR = 2) {
    level = level || levelOf(p);
    const nv = nav[level]; const c = nearestNav(nv, p.x, p.z, maxR);
    if (c < 0) return null;
    const x = nv.x0 + (c % nv.W + 0.5) * NC, z = nv.z0 + (Math.floor(c / nv.W) + 0.5) * NC;
    return new THREE.Vector3(x, heightAt(x, z, level).y, z);
  }

  return {
    L, nav, collide, heightAt, levelOf, roomAt, surfaceAt, findPath, raycastWalkable, lineOfSight, solidAt,
    setDoorBlocking, isWalkable, nearestWalkable, driveX,
    setWater(roomId, depth) { water.set(roomId, depth); },
    roomRecAt,
  };
}

class MinHeap {
  constructor() { this.n = new Int32Array(1 << 16); this.p = new Float32Array(1 << 16); this.size = 0; }
  clear() { this.size = 0; }
  grow() { const n = new Int32Array(this.n.length * 2); n.set(this.n); this.n = n; const p = new Float32Array(this.p.length * 2); p.set(this.p); this.p = p; }
  push(node, pri) {
    if (this.size >= this.n.length) this.grow();
    let i = this.size++;
    const N = this.n, P = this.p;
    while (i > 0) { const par = (i - 1) >> 1; if (P[par] <= pri) break; N[i] = N[par]; P[i] = P[par]; i = par; }
    N[i] = node; P[i] = pri;
  }
  pop() {
    const N = this.n, P = this.p;
    const top = N[0];
    const n = N[--this.size], pri = P[this.size];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1; if (c >= this.size) break;
      if (c + 1 < this.size && P[c + 1] < P[c]) c++;
      if (P[c] >= pri) break;
      N[i] = N[c]; P[i] = P[c]; i = c;
    }
    N[i] = n; P[i] = pri;
    return top;
  }
}
