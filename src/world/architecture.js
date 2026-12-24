// House shell: walls with openings, floors, ceilings, door frames, windows, stairs, roofs, verandah,
// courtyard, the well. Registers colliders and glass panes.
import * as THREE from 'three';
import { ROOMS, DOORS, WINDOWS, STAIRS, WELL, MAIN_H, ATTIC_Y, RIDGE_Y, EAVE_X, FLOOD_WATER, ATTIC_HATCH } from './layout.js';
import { wallFaceGeo, floorGeo, boxGeo, cylGeo } from './geom.js';

export const T_IN = 0.1;   // interior half thickness
export const T_EXT = 0.25; // exterior extra thickness outward

const byId = Object.fromEntries(ROOMS.map(r => [r.id, r]));

export function roomRectAt(x, z, level, exclude) {
  for (const r of ROOMS) {
    if (r.level !== level || r.id === exclude) continue;
    for (const q of r.rects) if (x > q[0] && x < q[2] && z > q[1] && z < q[3]) return r;
  }
  return null;
}

function inwardFace(g) { // reverse winding + normals (for seeing a cylinder from inside)
  const idx = g.index.array;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

// openings on a wall line: returns [{s0,s1,y0,y1,kind,ref}] in along-distance from the edge start
function openingsOn(axis, line, a0, a1, level, roomY) {
  const out = [];
  for (const d of DOORS) {
    if (d.axis !== axis || d.level !== level) continue;
    const dl = axis === 'x' ? d.z : d.x, dp = axis === 'x' ? d.x : d.z;
    if (Math.abs(dl - line) > 0.01 || dp < a0 - 0.01 || dp > a1 + 0.01) continue;
    const baseY = Math.min(...[d.a, d.b].filter(Boolean).map(r => byId[r]?.y ?? roomY));
    const y0 = d.type === 'gap' ? -99 : (level === 'lower' ? -3.2 : 0);
    out.push({ s0: dp - d.w / 2 - a0, s1: dp + d.w / 2 - a0, y0: y0 - 0.5, y1: y0 + d.h + (y0 === -99 ? 99 + roomY : 0), kind: 'door', ref: d });
    if (d.transom) out.push({ s0: dp - d.w / 2 - a0, s1: dp + d.w / 2 - a0, y0: y0 + d.h + 0.14, y1: y0 + d.h + 0.72, kind: 'transom', ref: d });
  }
  for (const w of WINDOWS) {
    const r = byId[w.room];
    if (w.axis !== axis || r.level !== level) continue;
    const wl = axis === 'x' ? w.z : w.x, wp = axis === 'x' ? w.x : w.z;
    if (Math.abs(wl - line) > 0.01 || wp < a0 - 0.01 || wp > a1 + 0.01) continue;
    out.push({ s0: wp - w.w / 2 - a0, s1: wp + w.w / 2 - a0, y0: r.y + w.sill, y1: r.y + w.sill + w.h, kind: 'window', ref: w });
  }
  // the breach: the flood room's north wall is broken through into the well shaft (walls stay colliders)
  if (axis === 'x' && level === 'lower' && Math.abs(line - (WELL.z + 0.7)) < 0.02 && WELL.x > a0 && WELL.x < a1)
    out.push({ s0: WELL.x - 0.55 - a0, s1: WELL.x + 0.55 - a0, y0: -4.0, y1: -2.05, kind: 'breach' });
  return out;
}

export function buildArchitecture(ctx) {
  const { kit, colliders, glass } = ctx;
  const col = (level, x0, z0, x1, z1, extra = {}) => colliders.push({ level, x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), ...extra });

  // interior doors get transoms (fanlights) on the main level
  for (const d of DOORS) if (d.level === 'main' && (d.type === 'door' || d.type === 'double') && d.b && !byId[d.b]?.open && !byId[d.a]?.open && d.h <= 2.6 && d.id !== 'locked_room_door' && !d.glow) d.transom = true;

  // ------------------------------------------------------------ rooms: floors, ceilings, walls
  for (const room of ROOMS) {
    if (room.open || room.attic) continue;
    const g = room.as || room.id;
    kit.group = room.pocket ? room.id : g;
    const y0 = room.y, y1 = room.y + room.h;
    const dadoH = room.dado ? (room.level === 'lower' ? 0.9 : 1.05) : 0;
    for (const q of room.rects) {
      const [x0, z0, x1, z1] = q;
      // floor
      if (room.floor) {
        const fg = floorGeo(x0, z0, x1, z1, y0, kit.span(room.floor), false, [], room.floor === 'planks' && room.id !== 'attic');
        if (fg) kit.geo(room.floor, fg);
      }
      // ceiling
      if (room.ceil && room.ceil !== 'rafters') {
        const holes = [];
        if (room.id === 'hall') holes.push(ATTIC_HATCH);
        const cg = floorGeo(x0 + T_IN * 0.5, z0 + T_IN * 0.5, x1 - T_IN * 0.5, z1 - T_IN * 0.5, y1, kit.span(room.ceil === 'joists' ? 'joists' : 'ceiling'), true, holes);
        if (cg) kit.geo(room.ceil === 'joists' ? 'joists' : 'ceiling', cg);
        if (room.ceil === 'joists') { // exposed joists
          for (let x = x0 + 0.45; x < x1 - 0.2; x += 0.75) kit.box('joists', x, y1 - 0.09, (z0 + z1) / 2, 0.1, 0.18, z1 - z0 - 0.2);
        } else if (room.level === 'main' && !room.pocket) { // cornice
          kit.box('wood_dark', (x0 + x1) / 2, y1 - 0.05, z0 + T_IN + 0.02, x1 - x0 - 0.2, 0.1, 0.05);
          kit.box('wood_dark', (x0 + x1) / 2, y1 - 0.05, z1 - T_IN - 0.02, x1 - x0 - 0.2, 0.1, 0.05);
          kit.box('wood_dark', x0 + T_IN + 0.02, y1 - 0.05, (z0 + z1) / 2, 0.05, 0.1, z1 - z0 - 0.2);
          kit.box('wood_dark', x1 - T_IN - 0.02, y1 - 0.05, (z0 + z1) / 2, 0.05, 0.1, z1 - z0 - 0.2);
        }
      }
      // 4 edges: [axis, line, a0, a1, inward sign]
      const edges = [['x', z0, x0, x1, +1], ['x', z1, x0, x1, -1], ['z', x0, z0, z1, +1], ['z', x1, z0, z1, -1]];
      for (const [axis, line, a0, a1, inw] of edges) {
        // segment the edge by neighbour
        const segs = [];
        const step = 0.05;
        for (let s = a0; s < a1 - 1e-6; s += step) {
          const m = Math.min(s + step / 2, a1);
          const px = axis === 'x' ? m : line - inw * 0.2, pz = axis === 'x' ? line - inw * 0.2 : m;
          const nb = roomRectAt(px, pz, room.level, null);
          const key = nb ? nb.id : null;
          const last = segs[segs.length - 1];
          if (last && last.nb === key) last.s1 = Math.min(s + step, a1);
          else segs.push({ s0: s, s1: Math.min(s + step, a1), nb: key });
        }
        for (const sg of segs) {
          if (sg.nb === room.id) continue;
          const nbRoom = sg.nb ? byId[sg.nb] : null;
          const exterior = !nbRoom || nbRoom.open;
          let s0 = sg.s0, s1 = sg.s1;
          const atStart = Math.abs(s0 - a0) < 1e-3, atEnd = Math.abs(s1 - a1) < 1e-3;
          const fs0 = s0 + (atStart ? T_IN : 0), fs1 = s1 - (atEnd ? T_IN : 0);
          const off = line + inw * T_IN;
          const P = (s) => axis === 'x' ? [s, off] : [off, s];
          const ops = openingsOn(axis, line, a0, a1, room.level, room.y).map(o => ({ ...o, s0: o.s0 + a0 - fs0, s1: o.s1 + a0 - fs0 }));
          // face direction: want normal = inward
          const [ax_, az_] = P(fs0), [bx_, bz_] = P(fs1);
          // non-flipped normal of a->b is (-dz, dx). For axis x (dx=1): +z. inward for edge z0 is +z (inw=+1) -> no flip
          // for axis z (dz=1): normal (-1,0) -> -x; inward for edge x0 is +x (inw=+1) -> flip
          const flip = axis === 'x' ? inw < 0 : inw > 0;
          const L = fs1 - fs0;
          const wallMat = room.wall;
          if (dadoH > 0) {
            const gd = wallFaceGeo(ax_, az_, bx_, bz_, y0, y0 + dadoH, ops, kit.span(room.dado), kit.span(room.dado), y0, flip);
            if (gd) kit.geo(room.dado, gd);
          }
          const gw = wallFaceGeo(ax_, az_, bx_, bz_, y0 + dadoH, y1, ops, kit.span(wallMat), room.h, y0, flip);
          if (gw) kit.geo(wallMat, gw);
          // trims: skirting and dado rail, interrupted by door openings
          if (room.level !== 'lower' || room.id === 'servants_rooms') {
            const doorOps = ops.filter(o => o.kind === 'door').sort((a, b) => a.s0 - b.s0);
            let s = 0;
            const trimRun = (sa, sb) => {
              if (sb - sa < 0.05) return;
              const mid = (sa + sb) / 2, len = sb - sa;
              const [mx, mz] = P(fs0 + mid);
              const tx = mx + (axis === 'z' ? inw * 0.012 : 0), tz = mz + (axis === 'x' ? inw * 0.012 : 0);
              const w = axis === 'x' ? len : 0.024, d = axis === 'x' ? 0.024 : len;
              kit.box('wood_dark', tx, y0 + 0.08, tz, w, 0.16, d);
              if (dadoH > 0) kit.box('wood_dark', tx, y0 + dadoH, tz, w * (axis === 'x' ? 1 : 1.4), 0.05, d * (axis === 'x' ? 1.4 : 1));
            };
            for (const o of doorOps) { trimRun(s, Math.max(s, o.s0)); s = Math.max(s, o.s1); }
            trimRun(s, L);
          }
          // collider for this wall run, minus door openings
          {
            const t0 = line - (inw > 0 ? T_IN : (exterior ? T_EXT : T_IN)) * 1, t1 = line + (inw > 0 ? (exterior ? T_EXT : T_IN) : T_IN);
            // inw>0 means room is on + side; outside is - side
            const lo = inw > 0 ? line - (exterior ? T_EXT : T_IN) : line - T_IN;
            const hi = inw > 0 ? line + T_IN : line + (exterior ? T_EXT : T_IN);
            const doorOps = ops.filter(o => o.kind === 'door').map(o => [fs0 + o.s0, fs0 + o.s1]).sort((a, b) => a[0] - b[0]);
            let s = s0 - (atStart ? T_EXT : 0);
            const end = s1 + (atEnd ? T_EXT : 0);
            const run = (sa, sb) => { if (sb - sa > 0.01) { if (axis === 'x') col(room.level, sa, lo, sb, hi); else col(room.level, lo, sa, hi, sb); } };
            for (const [da, db] of doorOps) { run(s, da); s = Math.max(s, db); }
            run(s, end);
            void t0; void t1;
          }
          // exterior face
          if (exterior) {
            const eo = line - inw * T_EXT;
            // extend at convex corners
            const probe = (s, dir) => {
              const px = axis === 'x' ? s + dir * 0.3 : line - inw * 0.3, pz = axis === 'x' ? line - inw * 0.3 : s + dir * 0.3;
              const r = roomRectAt(axis === 'x' ? s + dir * 0.15 : line + inw * 0.15, axis === 'x' ? line + inw * 0.15 : s + dir * 0.15, room.level, null);
              void px; void pz;
              return !r || r.open; // nothing continues along the inside -> convex corner
            };
            const es0 = s0 - (atStart && probe(s0, -1) ? T_EXT : 0), es1 = s1 + (atEnd && probe(s1, +1) ? T_EXT : 0);
            const Q = (s) => axis === 'x' ? [s, eo] : [eo, s];
            const [ex0, ez0] = Q(es0), [ex1, ez1] = Q(es1);
            const eops = openingsOn(axis, line, a0, a1, room.level, room.y).map(o => ({ ...o, s0: o.s0 + a0 - es0, s1: o.s1 + a0 - es0 }));
            const top = room.level === 'main' ? (room.id === 'kitchen' ? 3.1 : MAIN_H) : 0;
            // a main-level plinth must not hang down into a lower-level room (or a stairwell) under the outside strip
            let overLower = false;
            if (room.level === 'main') for (let k = 0; k <= 8 && !overLower; k++) { const sm = es0 + (es1 - es0) * k / 8; const ox = axis === 'x' ? sm : line - inw * 0.3, oz = axis === 'x' ? line - inw * 0.3 : sm; if (roomRectAt(ox, oz, 'lower', null)) overLower = true; }
            const bot = room.level === 'main' ? (overLower ? -0.3 : -1.6) : room.y - 0.4;
            const plinthTop = room.level === 'main' ? 0.05 : room.y;
            const ge = wallFaceGeo(ex0, ez0, ex1, ez1, Math.max(bot, plinthTop), top, eops, kit.span('extwall'), top - plinthTop, plinthTop, !flip);
            const keepGroup = kit.group;
            if (room.level === 'main' && !room.pocket) kit.group = 'ext';
            if (ge) kit.geo('extwall', ge);
            if (room.level === 'main') {
              const gp = wallFaceGeo(ex0, ez0, ex1, ez1, bot, plinthTop, eops, 2.0, 2.0, bot, !flip);
              if (gp) kit.geo('plinth', gp);
              // plinth top ledge
              const [mx, mz] = Q((es0 + es1) / 2);
              const len = es1 - es0;
              kit.box('plinth', mx - (axis === 'z' ? inw * 0.04 : 0), 0.04, mz - (axis === 'x' ? inw * 0.04 : 0), axis === 'x' ? len : 0.1, 0.08, axis === 'x' ? 0.1 : len);
            }
            kit.group = keepGroup;
          }
        }
      }
    }
  }

  // ------------------------------------------------------------ opening details
  for (const d of DOORS) buildDoorFrame(ctx, d, col);
  for (const w of WINDOWS) buildWindow(ctx, w, col);

  // stair landing floor + stairs
  kit.group = 'lower_hall';
  kit.geo('planks', floorGeo(1.5, -3.9, 3.3, -3.0, 0, 1.6, false));
  buildStairs(ctx, col);
  buildRoofs(ctx, col);
  buildVerandah(ctx, col);
  buildCourtyard(ctx, col);
  buildWell(ctx, col);
  buildAttic(ctx, col);
}

// ------------------------------------------------------------------ doors
function buildDoorFrame(ctx, d, col) {
  const { kit, glass } = ctx;
  const ra = byId[d.a], rb = d.b ? byId[d.b] : null;
  kit.group = (ra.pocket ? ra.id : (ra.as || ra.id));
  const ext = !rb || rb.open || ra.open;
  if (ext && d.level === 'main' && !ra.pocket) kit.group = 'ext';
  const y0 = d.level === 'lower' ? -3.2 : 0;
  const lineT0 = -T_IN - (ext ? (rb && rb.open ? 0 : 0) : 0);
  // thickness span along the wall normal
  let n0 = -T_IN, n1 = T_IN;
  if (ext) { // which side is outside?  a is inside for our layouts (b open/null)
    const outsideSign = sideOf(d, rb && !rb.open ? ra : (rb && rb.open ? rb : null));
    if (outsideSign > 0) n1 = T_EXT; else n0 = -T_EXT;
  }
  void lineT0;
  const P = (s, n) => d.axis === 'x' ? [d.x + s, d.z + n] : [d.x + n, d.z + s];
  const thick = n1 - n0, nc = (n0 + n1) / 2;
  const hw = d.w / 2;
  if (d.type === 'gap') return;
  const lining = d.type === 'arch' ? 'plaster' : 'wood_dark';
  // jamb linings + head
  const jamb = (s) => { const [x, z] = P(s, nc); kit.box(lining, x, y0 + d.h / 2, z, d.axis === 'x' ? 0.04 : thick, d.h, d.axis === 'x' ? thick : 0.04); };
  jamb(-hw - 0.02); jamb(hw + 0.02);
  { const [x, z] = P(0, nc); kit.box(lining, x, y0 + d.h + 0.02, z, d.axis === 'x' ? d.w + 0.08 : thick, 0.04, d.axis === 'x' ? thick : d.w + 0.08); }
  // threshold
  if (d.type !== 'arch') { const [x, z] = P(0, nc); kit.box('wood_dark', x, y0 + 0.012, z, d.axis === 'x' ? d.w : thick, 0.024, d.axis === 'x' ? thick : d.w); }
  // architraves on both faces
  for (const n of [n0 - 0.012, n1 + 0.012]) {
    const mk = d.type === 'arch' ? 'wood_dark' : 'wood_dark';
    const side = (s) => { const [x, z] = P(s, n); kit.box(mk, x, y0 + (d.h + 0.1) / 2, z, d.axis === 'x' ? 0.1 : 0.03, d.h + 0.1, d.axis === 'x' ? 0.03 : 0.1); };
    side(-hw - 0.05); side(hw + 0.05);
    const [x, z] = P(0, n); kit.box(mk, x, y0 + d.h + 0.08, z, d.axis === 'x' ? d.w + 0.24 : 0.04, 0.14, d.axis === 'x' ? 0.04 : d.w + 0.24);
    if (d.transom) { // fanlight frame
      const [tx, tz] = P(0, n);
      kit.box(mk, tx, y0 + d.h + 0.76, tz, d.axis === 'x' ? d.w + 0.16 : 0.035, 0.08, d.axis === 'x' ? 0.035 : d.w + 0.16);
      for (const s of [-hw - 0.03, hw + 0.03]) { const [sx, sz] = P(s, n); kit.box(mk, sx, y0 + d.h + 0.45, sz, d.axis === 'x' ? 0.06 : 0.035, 0.62, d.axis === 'x' ? 0.035 : 0.06); }
    }
  }
  if (d.transom) {
    const [x, z] = P(0, nc);
    const yb = y0 + d.h + 0.14, yt = y0 + d.h + 0.72;
    // radial glazing bars
    for (let i = 1; i < 6; i++) {
      const a = Math.PI * i / 6;
      const r = Math.min(hw, yt - yb) * 0.98;
      const sx = Math.cos(a) * r, sy = Math.sin(a) * r * 0.95;
      const [bx, bz] = P(sx / 2, nc);
      kit.box('wood_dark', bx, yb + sy / 2, bz, d.axis === 'x' ? Math.max(0.02, Math.abs(sx)) : 0.02, Math.max(0.02, sy), d.axis === 'x' ? 0.02 : Math.max(0.02, Math.abs(sx)), { rz: d.axis === 'x' ? 0 : 0 });
    }
    kit.box('wood_dark', x, (yb + yt) / 2, z, d.axis === 'x' ? 0.025 : 0.02, yt - yb, d.axis === 'x' ? 0.02 : 0.025);
    glass.push({ x, y: (yb + yt) / 2, z, w: d.w, h: yt - yb, axis: d.axis, group: kit.group, dirty: 0.7 });
  }
  if (d.type === 'arch') { // arch: decorative fretwork spandrels
    for (const s of [-hw + 0.2, hw - 0.2]) { const [x, z] = P(s, nc); kit.box('wood_dark', x, y0 + d.h - 0.18, z, d.axis === 'x' ? 0.4 : 0.06, 0.36, d.axis === 'x' ? 0.06 : 0.4); }
  }
}

function sideOf(d, outsideRoom) {
  // returns +1 if the outside is on the + side of the wall normal, −1 otherwise
  if (!outsideRoom) {
    // b is null (pocket exit) -> outside is the side not containing a
    const ra = byId[d.a]; const q = ra.rects[0];
    const c = d.axis === 'x' ? (q[1] + q[3]) / 2 - d.z : (q[0] + q[2]) / 2 - d.x;
    return c > 0 ? -1 : 1;
  }
  const q = outsideRoom.rects.find(r => (d.axis === 'x' ? d.x > r[0] - 0.1 && d.x < r[2] + 0.1 : d.z > r[1] - 0.1 && d.z < r[3] + 0.1)) || outsideRoom.rects[0];
  const c = d.axis === 'x' ? (q[1] + q[3]) / 2 - d.z : (q[0] + q[2]) / 2 - d.x;
  return c > 0 ? 1 : -1;
}

// ------------------------------------------------------------------ windows
function buildWindow(ctx, w, col) {
  const { kit, glass } = ctx;
  const room = byId[w.room];
  kit.group = room.pocket ? room.id : (room.level === 'main' ? 'ext' : (room.as || room.id));
  const y0 = room.y + w.sill, y1 = y0 + w.h;
  const out = w.out; // + along the normal axis is outside
  const P = (s, n) => w.axis === 'x' ? [w.x + s, w.z + n] : [w.x + n, w.z + s];
  const hw = w.w / 2;
  const nIn = -out * T_IN, nOut = out * T_EXT;
  const thick = T_IN + T_EXT, nc = (nIn + nOut) / 2;
  const B = (mk, s, y, n, ws, h, tn, o) => { const [x, z] = P(s, n); return kit.box(mk, x, y, z, w.axis === 'x' ? ws : tn, h, w.axis === 'x' ? tn : ws, o); };
  // reveals (plaster)
  B('plaster', -hw - 0.01, (y0 + y1) / 2, nc, 0.02, w.h, thick);
  B('plaster', hw + 0.01, (y0 + y1) / 2, nc, 0.02, w.h, thick);
  B('plaster', 0, y1 + 0.01, nc, w.w, 0.02, thick);
  // sill: interior wooden sill + exterior sloped stone sill
  B('wood_dark', 0, y0 - 0.02, nIn * 0.6, w.w + 0.16, 0.04, T_IN * 1.4);
  B('plinth', 0, y0 - 0.04, nOut + out * 0.05, w.w + 0.2, 0.06, 0.14);
  // frame
  const fn = out * 0.02; // frame plane slightly outside centre
  const fr = 'wood_dark';
  B(fr, -hw + 0.03, (y0 + y1) / 2, fn, 0.06, w.h, 0.08);
  B(fr, hw - 0.03, (y0 + y1) / 2, fn, 0.06, w.h, 0.08);
  B(fr, 0, y1 - 0.03, fn, w.w, 0.06, 0.08);
  B(fr, 0, y0 + 0.03, fn, w.w, 0.06, 0.08);
  if (w.fanlight) {
    B(fr, 0, (y0 + y1) / 2, fn, 0.03, w.h, 0.05);
    glass.push({ x: P(0, fn)[0], y: (y0 + y1) / 2, z: P(0, fn)[1], w: w.w, h: w.h, axis: w.axis, group: kit.group, dirty: 0.5 });
    return;
  }
  const fanH = w.h > 1.6 ? 0.45 : 0;
  const yc = y1 - fanH;
  if (fanH) {
    B(fr, 0, yc, fn, w.w, 0.06, 0.08);
    for (let i = 1; i < 4; i++) B(fr, (i / 4 - 0.5) * w.w, yc + fanH / 2, fn, 0.025, fanH, 0.04);
  }
  // casement leaves: centre mullion + glazing bars
  if (w.w > 0.75) B(fr, 0, (y0 + yc) / 2, fn, 0.05, yc - y0, 0.07);
  const rows = Math.max(2, Math.round((yc - y0) / 0.45));
  for (let i = 1; i < rows; i++) B(fr, 0, y0 + (yc - y0) * i / rows, fn, w.w, 0.025, 0.04);
  if (w.w > 0.75) for (const s of [-w.w / 4, w.w / 4]) B(fr, s, (y0 + yc) / 2, fn, 0.022, yc - y0, 0.04);
  if (!w.boarded || true) {
    const [gx, gz] = P(0, fn);
    glass.push({ x: gx, y: (y0 + y1) / 2, z: gz, w: w.w - 0.06, h: w.h - 0.06, axis: w.axis, group: kit.group, dirty: w.grate ? 0.9 : 0.35, broken: w.boarded, out });
  }
  // iron grill bars (inside the glass, typical of Assam bungalows)
  if (!w.memory) {
    const nb = Math.max(3, Math.round(w.w / 0.13));
    for (let i = 1; i < nb; i++) { const s = -hw + w.w * i / nb; const [x, z] = P(s, nIn * 0.35); kit.cyl('iron', x, y0, z, 0.008, 0.008, w.h, 5); }
    B('iron', 0, y0 + w.h * 0.5, nIn * 0.35, w.w, 0.02, 0.012);
  }
  // shutters (louvred, folded back against the outside wall)
  if (w.shutters) {
    for (const side of [-1, 1]) {
      const lw = w.w / 2;
      const s = side * (hw + lw / 2 + 0.06);
      const n = nOut + out * 0.03;
      const sh = w.h - 0.05;
      B('shutter', s - side * (lw / 2 - 0.025), y0 + sh / 2, n, 0.05, sh, 0.035);
      B('shutter', s + side * (lw / 2 - 0.025), y0 + sh / 2, n, 0.05, sh, 0.035);
      B('shutter', s, y0 + 0.04, n, lw, 0.08, 0.035);
      B('shutter', s, y0 + sh - 0.04, n, lw, 0.08, 0.035);
      for (let yy = y0 + 0.12; yy < y0 + sh - 0.1; yy += 0.06) B('shutter', s, yy, n, lw - 0.08, 0.045, 0.012, { rx: 0.6 * (w.axis === 'x' ? 1 : 0), rz: w.axis === 'z' ? 0.6 : 0 });
    }
  }
  if (w.boarded) { // planks nailed across inside
    for (let i = 0; i < 5; i++) {
      const yy = y0 + 0.15 + i * (w.h - 0.3) / 4;
      B('wood_grey', 0, yy, nIn - 0.03 * (-out), w.w + 0.3, 0.13, 0.025, { rz: w.axis === 'x' ? (i % 2 ? 0.06 : -0.05) : 0, rx: w.axis === 'z' ? (i % 2 ? 0.06 : -0.05) : 0 });
    }
  }
  if (w.grate) { const [x, z] = P(0, nOut); kit.box('iron', x, y0 - 0.02, z, w.axis === 'x' ? w.w : 0.3, 0.02, w.axis === 'x' ? 0.3 : w.w); }
}

// ------------------------------------------------------------------ stairs
function buildStairs(ctx, col) {
  const { kit } = ctx;
  for (const st of STAIRS) {
    const [x0, z0, x1, z1] = st.rect;
    const za = st.a.at, zb = st.b.at;
    if (st.ladder) {
      // ship's ladder along x: foot at a.at (hall floor), top at b.at (attic floor level), through ATTIC_HATCH
      kit.group = 'hall';
      const xa = st.a.at, xb = st.b.at, top = ATTIC_Y + 0.9, run = xb - xa;
      const zc = (z0 + z1) / 2;
      const along = (t) => xa + run * t / (ATTIC_Y / top);
      for (const sz of [-0.29, 0.29]) kit.rod('wood_raw', [xa + 0.06, 0, zc + sz], [along(1) - 0.1, top, zc + sz], 0.032, 6);
      const n = 12;
      for (let i = 1; i <= n; i++) { const y = i * ATTIC_Y / (n + 0.6), t = y / top; kit.rod('wood_raw', [xa + 0.06 + (along(1) - 0.16 - xa) * t, y, zc - 0.29], [xa + 0.06 + (along(1) - 0.16 - xa) * t, y, zc + 0.29], 0.02, 5); }
      // hatch frame in the hall ceiling
      const [hx0, hz0, hx1, hz1] = ATTIC_HATCH;
      kit.box('wood_dark', (hx0 + hx1) / 2, MAIN_H - 0.05, hz0 - 0.03, hx1 - hx0 + 0.1, 0.12, 0.06);
      kit.box('wood_dark', (hx0 + hx1) / 2, MAIN_H - 0.05, hz1 + 0.03, hx1 - hx0 + 0.1, 0.12, 0.06);
      kit.box('wood_dark', hx1 + 0.03, MAIN_H - 0.05, (hz0 + hz1) / 2, 0.06, 0.12, hz1 - hz0);
      // the hatch door, propped open in the attic (hinged on the east edge of the hole)
      kit.group = 'attic';
      kit.box('wood_grey', hx1 + 0.12, ATTIC_Y + 0.55, (hz0 + hz1) / 2, 0.04, 1.1, hz1 - hz0 - 0.05, { rz: 0.22 });
      kit.box('wood_dark', hx1 + 0.02, ATTIC_Y + 0.04, (hz0 + hz1) / 2, 0.08, 0.08, hz1 - hz0 + 0.1);
      // a crude safety rail round the hatch (south + east), open to the west where you step off
      kit.box('wood_raw', -0.45, ATTIC_Y + 0.9, hz1 + 0.04, 1.2, 0.06, 0.06);
      kit.box('wood_raw', hx1 + 0.04, ATTIC_Y + 0.9, (hz0 + hz1) / 2, 0.06, 0.06, hz1 - hz0);
      for (const [px, pz] of [[-1.03, hz1 + 0.04], [hx1 + 0.04, hz1 + 0.04], [hx1 + 0.04, hz0 + 0.06]]) kit.box('wood_raw', px, ATTIC_Y + 0.46, pz, 0.07, 0.92, 0.07);
      continue;
    }
    const steps = st.steps;
    const dz = (zb - za) / steps, dy = (st.b.y - st.a.y) / steps;
    const mat = st.id === 'main_stair' ? 'wood' : (st.id === 'front_steps' ? 'redoxide' : 'stone');
    kit.group = st.id === 'main_stair' ? 'lower_hall' : (st.id === 'front_steps' ? 'verandah' : 'flood_room');
    const w = x1 - x0, cx = (x0 + x1) / 2;
    for (let i = 0; i < steps; i++) {
      // tread i: top at y = a.y + dy*(i+1) for descending stairs (dy<0): tread surfaces between
      const ty = st.a.y + dy * (i + 1);
      const zc = za + dz * (i + 0.5);
      const top = ty;
      const bottom = Math.min(st.a.y, st.b.y) - 0.05;
      kit.box(mat, cx, (top + bottom) / 2, zc, w, top - bottom, Math.abs(dz) + 0.02);
      if (mat === 'wood') kit.box('wood_dark', cx, top - 0.015, zc - Math.sign(dz) * Math.abs(dz) * 0.5, w + 0.02, 0.035, 0.05); // nosing
    }
    if (st.id === 'main_stair') {
      // stringers + wall handrails
      for (const sx of [x0 + 0.02, x1 - 0.02]) {
        kit.rod('wood_dark', [sx, st.a.y + 0.15, za], [sx, st.b.y + 0.15, zb], 0.03, 6);
        kit.rod('brass', [sx + (sx < cx ? 0.07 : -0.07), st.a.y + 0.95, za], [sx + (sx < cx ? 0.07 : -0.07), st.b.y + 0.95, zb], 0.022, 8);
      }
    }
    if (st.id === 'front_steps') {
      for (const sx of [x0 - 0.15, x1 + 0.15]) kit.boxB('plinth', sx, -0.7, (za + zb) / 2, 0.3, 0.75, Math.abs(zb - za));
      col('main', x0 - 0.3, za, x0, zb); col('main', x1, za, x1 + 0.3, zb);
    }
  }
}

// ------------------------------------------------------------------ roofs
function slopeQuad(kit, mk, xa, ya, xb, yb, z0, z1, down) {
  // a sloped rect between x=xa (height ya) and x=xb (height yb), along z0..z1. UV: u along z, v along slope
  const L = Math.hypot(xb - xa, yb - ya);
  const s = kit.span(mk);
  const p = [[xa, ya, z0], [xa, ya, z1], [xb, yb, z1], [xb, yb, z0]];
  const uv = [[z0 / s, 0], [z1 / s, 0], [z1 / s, L / s], [z0 / s, L / s]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2));
  // choose winding so the normal points up (or down)
  const n = new THREE.Vector3().crossVectors(new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])), new THREE.Vector3(...p[3]).sub(new THREE.Vector3(...p[0])));
  const up = n.y > 0;
  g.setIndex((up !== !!down) ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  g.computeVertexNormals();
  kit.geo(mk, g);
}
function slopeQuadZ(kit, mk, za, ya, zb, yb, x0, x1, down) { // sloped along z
  const L = Math.hypot(zb - za, yb - ya);
  const s = kit.span(mk);
  const p = [[x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb]];
  const uv = [[x0 / s, 0], [x1 / s, 0], [x1 / s, L / s], [x0 / s, L / s]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2));
  const n = new THREE.Vector3().crossVectors(new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])), new THREE.Vector3(...p[3]).sub(new THREE.Vector3(...p[0])));
  const up = n.y > 0;
  g.setIndex((up !== !!down) ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  g.computeVertexNormals();
  kit.geo(mk, g);
}

function gable(kit, mk, z, x0, x1, yb, yt, facing, holes = [], span) {
  // triangle wall in plane z (x0..x1 base at yb, apex at centre yt), facing +z (1) or −z (−1), with rect holes [x0,y0,x1,y1]
  const sh = new THREE.Shape();
  const cx = (x0 + x1) / 2;
  sh.moveTo(x0, yb); sh.lineTo(x1, yb); sh.lineTo(cx, yt); sh.lineTo(x0, yb);
  for (const h of holes) { const p = new THREE.Path(); p.moveTo(h[0], h[1]); p.lineTo(h[0], h[3]); p.lineTo(h[2], h[3]); p.lineTo(h[2], h[1]); p.lineTo(h[0], h[1]); sh.holes.push(p); }
  const g = new THREE.ShapeGeometry(sh);
  const s = span || kit.span(mk);
  const uv = g.attributes.uv, pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / s, (pos.getY(i) - yb) / s);
  if (facing < 0) { g.scale(-1, 1, 1); g.translate(2 * cx, 0, 0); } // the mirror alone flips the winding (faces -z)
  g.translate(0, 0, z);
  g.computeVertexNormals();
  kit.geo(mk, g);
}

function buildRoofs(ctx, col) {
  const { kit } = ctx;
  // main house roof: ridge along z at x=0
  kit.group = 'roof';
  const zf = 6.55, zb = -8.55, ex = EAVE_X + 0.3, ey = MAIN_H - 0.12;
  const slopeY = (x) => RIDGE_Y - (RIDGE_Y - ey) * Math.abs(x) / ex;
  slopeQuad(kit, 'tin', -ex, ey, 0, RIDGE_Y + 0.02, zb, zf, false);
  slopeQuad(kit, 'tin', ex, ey, 0, RIDGE_Y + 0.02, zb, zf, false);
  // undersides (seen from the attic and below the eaves)
  slopeQuad(kit, 'tin_under', -ex, ey - 0.03, 0, RIDGE_Y - 0.01, zb, zf, true);
  slopeQuad(kit, 'tin_under', ex, ey - 0.03, 0, RIDGE_Y - 0.01, zb, zf, true);
  // ridge cap, fascia, barge boards
  kit.box('rust', 0, RIDGE_Y + 0.05, (zf + zb) / 2, 0.36, 0.06, zf - zb + 0.05);
  for (const sx of [-1, 1]) kit.box('wood_dark', sx * ex, ey - 0.1, (zf + zb) / 2, 0.05, 0.22, zf - zb);
  for (const z of [zf, zb]) for (const sx of [-1, 1]) {
    const L = Math.hypot(ex, RIDGE_Y - ey);
    kit.box('wood_dark', sx * ex / 2, (ey + RIDGE_Y) / 2 - 0.08, z, L, 0.24, 0.05, { rz: -sx * Math.atan2(RIDGE_Y - ey, ex) });
  }
  // gables (exterior faces + attic interior faces)
  const gHoleF = [[-0.5, ATTIC_Y + 0.6, 0.5, ATTIC_Y + 2.0]];
  const gHoleB = [[-0.4, ATTIC_Y + 0.8, 0.4, ATTIC_Y + 1.7]];
  gable(kit, 'extwall', 6.25, -10.25, 10.25, MAIN_H, slopeY(0) - 0.05 + (RIDGE_Y - slopeY(0)), 1, gHoleF, 3.6);
  gable(kit, 'extwall', -8.25, -10.25, 10.25, MAIN_H, RIDGE_Y, -1, gHoleB, 3.6);
  kit.group = 'attic';
  gable(kit, 'plaster_damp', 5.9, -10.25, 10.25, MAIN_H, RIDGE_Y, -1, gHoleF, 3.0);
  gable(kit, 'plaster_damp', -7.9, -10.25, 10.25, MAIN_H, RIDGE_Y, 1, gHoleB, 3.0);
  // gable windows
  for (const [z, h, out] of [[6.07, gHoleF[0], 1], [-8.07, gHoleB[0], -1]]) {
    const [hx0, hy0, hx1, hy1] = h; const cx = (hx0 + hx1) / 2, w = hx1 - hx0, hh = hy1 - hy0;
    kit.box('plaster', hx0 - 0.01, (hy0 + hy1) / 2, z, 0.02, hh, 0.36); kit.box('plaster', hx1 + 0.01, (hy0 + hy1) / 2, z, 0.02, hh, 0.36);
    kit.box('plaster', cx, hy1 + 0.01, z, w, 0.02, 0.36); kit.box('wood_dark', cx, hy0 - 0.02, z, w + 0.1, 0.04, 0.4);
    kit.box('wood_dark', cx, (hy0 + hy1) / 2, z + out * 0.05, 0.05, hh, 0.06); kit.box('wood_dark', cx, (hy0 + hy1) / 2, z + out * 0.05, w, 0.04, 0.06);
    for (const s of [-1, 1]) kit.box('wood_dark', cx + s * (w / 2 - 0.03), (hy0 + hy1) / 2, z + out * 0.05, 0.06, hh, 0.07);
    kit.box('wood_dark', cx, hy1 - 0.03, z + out * 0.05, w, 0.06, 0.07); kit.box('wood_dark', cx, hy0 + 0.03, z + out * 0.05, w, 0.06, 0.07);
    ctx.glass.push({ x: cx, y: (hy0 + hy1) / 2, z: z + out * 0.05, w: w - 0.05, h: hh - 0.05, axis: 'x', group: 'attic', dirty: 0.6, out });
  }
  // kitchen roof (ridge along x at z=-21)
  kit.group = 'kitchen';
  const kz0 = -24.45, kz1 = -17.55, kx0 = -13.45, kx1 = -5.55, ky = 3.0, kr = 5.0;
  slopeQuadZ(kit, 'tin', kz0, ky, -21, kr, kx0, kx1, false);
  slopeQuadZ(kit, 'tin', kz1, ky, -21, kr, kx0, kx1, false);
  slopeQuadZ(kit, 'tin_under', kz0, ky - 0.03, -21, kr - 0.03, kx0, kx1, true);
  slopeQuadZ(kit, 'tin_under', kz1, ky - 0.03, -21, kr - 0.03, kx0, kx1, true);
  for (let x = -12.6; x < -6; x += 0.9) for (const zz of [kz0 + 0.5, kz1 - 0.5]) kit.rod('joists', [x, 3.05, zz], [x, kr - 0.1, -21], 0.045, 4);
  kit.box('joists', -9.5, kr - 0.12, -21, 7.6, 0.14, 0.12);
  for (const zz of [-22.8, -19.2]) kit.box('joists', -9.5, 3.05, zz, 7.0, 0.1, 0.1);
  // gable triangles of the kitchen (x-facing): build as rotated shapes
  {
    const sh = new THREE.Shape(); sh.moveTo(-3.25, 0); sh.lineTo(3.25, 0); sh.lineTo(0, kr - 3.1); sh.lineTo(-3.25, 0);
    for (const [x, rot, mk] of [[-13.27, -Math.PI / 2, 'extwall'], [-5.73, Math.PI / 2, 'extwall'], [-12.92, Math.PI / 2, 'plaster_soot'], [-6.08, -Math.PI / 2, 'plaster_soot']]) {
      const g = new THREE.ShapeGeometry(sh); const uv = g.attributes.uv; const pos = g.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 3.4, pos.getY(i) / 3.4 + 0.9);
      g.rotateY(rot); g.translate(x, 3.1, -21); kit.geo(mk, g);
    }
  }
  // chimney (stove flue) through the kitchen roof
  kit.boxB('brick', -11.9, 3.0, -23.2, 0.7, 3.0, 0.7);
  kit.boxB('brick', -11.9, 5.95, -23.2, 0.85, 0.12, 0.85);

  // passage roof (lean-to)
  kit.group = 'passage';
  slopeQuad(kit, 'tin', -9.95, 3.0, -12.85, 2.62, -18.3, -2.8, false);
  slopeQuad(kit, 'ceiling', -9.95, 2.93, -12.85, 2.55, -18.3, -2.8, true);
  for (let z = -17.9; z <= -3.1; z += 2.95) {
    kit.cyl('plaster', -12.35, 0, z, 0.1, 0.12, 2.6, 10); col('main', -12.5, z - 0.13, -12.2, z + 0.13);
    if (z < -8) { kit.cyl('plaster', -10.0, 0, z, 0.1, 0.12, 2.95, 10); }
  }
  kit.box('wood_dark', -12.35, 2.6, -10.55, 0.14, 0.12, 15.2);
  kit.box('wood_dark', -10.0, 2.95, -13, 0.14, 0.12, 10.2);
  // balustrade along the west side + south end
  for (const [a, b] of [[-17.8, -3.1]]) { kit.boxB('plaster', -12.4, 0, (a + b) / 2, 0.18, 0.8, b - a); kit.boxB('wood_dark', -12.4, 0.8, (a + b) / 2, 0.24, 0.05, b - a); col('main', -12.6, a, -12.2, b); }
  kit.boxB('plaster', -11.25, 0, -3.05, 2.5, 0.8, 0.18); kit.boxB('wood_dark', -11.25, 0.8, -3.05, 2.5, 0.05, 0.24); col('main', -12.5, -3.25, -10, -2.85);
  // passage floor + plinth edge
  kit.geo('redoxide', floorGeo(-12.5, -18, -10, -3, 0, 2.0));
  kit.box('plinth', -12.5, -0.4, -10.5, 0.2, 0.8, 15);
}

// ------------------------------------------------------------------ verandah
function buildVerandah(ctx, col) {
  const { kit } = ctx;
  kit.group = 'verandah';
  // floor (with a thin edge band) + plinth faces down to the ground
  kit.geo('redoxide', floorGeo(-12, 6.25, 12.5, 9, 0, 2.0));
  kit.geo('redoxide', floorGeo(10.25, -8, 12.5, 6.25, 0, 2.0));
  kit.box('plinth', 0.25, -0.75, 9.0, 24.5, 1.5, 0.1);
  kit.box('plinth', 12.5, -0.75, 0.5, 0.1, 1.5, 17);
  kit.box('plinth', -12, -0.75, 7.6, 0.1, 1.5, 2.9);
  kit.box('plinth', 11.3, -0.75, -8, 2.5, 1.5, 0.1);
  // roof (lean-to)
  const ry0 = 3.32, ry1 = 2.78;
  slopeQuadZ(kit, 'tin', 6.2, ry0 + 0.1, 9.5, ry1 + 0.05, -12.4, 12.9, false);
  slopeQuadZ(kit, 'ceiling', 6.25, ry0 - 0.02, 9.45, ry1 - 0.06, -12.35, 12.85, true);
  slopeQuad(kit, 'tin', 10.2, ry0 + 0.1, 12.95, ry1 + 0.05, -8.45, 6.2, false);
  slopeQuad(kit, 'ceiling', 10.25, ry0 - 0.02, 12.9, ry1 - 0.06, -8.4, 6.25, true);
  kit.box('wood_dark', 0.25, ry1 - 0.05, 9.45, 25.3, 0.2, 0.05);
  kit.box('wood_dark', 12.9, ry1 - 0.05, -1.1, 0.05, 0.2, 14.7);
  // beams over the posts
  kit.box('wood_dark', 0.25, ry1 - 0.18, 8.95, 24.8, 0.16, 0.16);
  kit.box('wood_dark', 12.55, ry1 - 0.18, -0.9, 0.16, 0.16, 14.6);
  // columns
  const posts = [];
  for (const x of [-11.7, -8.6, -5.6, -2.05, 2.05, 5.6, 8.6, 12.55]) posts.push([x, 8.95]);
  for (const z of [5.0, 2.0, -1.0, -4.0, -7.7]) posts.push([12.55, z]);
  for (const [x, z] of posts) {
    kit.lathe('plaster', x, 0, z, [[0, 0], [0.2, 0], [0.2, 0.25], [0.16, 0.32], [0.13, 0.4], [0.11, ry1 - 0.5], [0.15, ry1 - 0.35], [0.17, ry1 - 0.27], [0, ry1 - 0.26]], 12, { span: 1.2 });
    col('main', x - 0.18, z - 0.18, x + 0.18, z + 0.18);
  }
  // balustrade (low wall with cap) with gaps for the steps
  const bal = (x0, z0, x1, z1) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = Math.max(0.18, Math.abs(x1 - x0)), lz = Math.max(0.18, Math.abs(z1 - z0));
    kit.boxB('plaster', cx, 0, cz, lx, 0.72, lz);
    kit.boxB('wood_dark', cx, 0.72, cz, lx + (lx > 0.2 && lz < 0.2 ? 0 : 0.08), 0.06, lz + (lz > 0.2 && lx < 0.2 ? 0 : 0.08));
    col('main', Math.min(x0, x1) - 0.1, Math.min(z0, z1) - 0.1, Math.max(x0, x1) + 0.1, Math.max(z0, z1) + 0.1);
  };
  bal(-12, 8.95, -1.8, 8.95); bal(1.8, 8.95, 12.5, 8.95);
  bal(-11.95, 6.3, -11.95, 8.95);
  bal(12.55, -7.95, 12.55, 8.95);
  bal(10.3, -7.95, 12.5, -7.95);
}

// ------------------------------------------------------------------ courtyard
function buildCourtyard(ctx, col) {
  const { kit } = ctx;
  kit.group = 'courtyard';
  // paving with a hole for the well (cell-based)
  const cs = 0.5;
  const pos = [], uv = [], idx = []; let vi = 0;
  for (let x = -10; x < 10 - 1e-6; x += cs) for (let z = -18; z < -8 - 1e-6; z += cs) {
    const cx = x + cs / 2, cz = z + cs / 2;
    if (Math.hypot(cx - WELL.x, cz - WELL.z) < WELL.rOut - 0.05) continue;
    const P = [[x, 0, z + cs], [x + cs, 0, z + cs], [x + cs, 0, z], [x, 0, z]];
    for (const p of P) { pos.push(...p); uv.push(p[0] / 3, -p[2] / 3); }
    idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  kit.geo('stone_wet', g);
  // the iron grating over the lower hall's light well (moonlight falls through it below; see atmos)
  kit.box('iron', 4.4, 0.012, -9.3, 0.9, 0.025, 0.64);
  for (let i = 0; i < 7; i++) kit.box('black', 4.4 - 0.36 + i * 0.12, 0.028, -9.3, 0.07, 0.01, 0.5);
  // grass beds + puddles
  kit.geo('grass', floorGeo(-9.8, -17.8, -6.5, -13.5, 0.015, 2.0));
  kit.geo('grass', floorGeo(6.5, -12.5, 9.8, -8.6, 0.015, 2.0));
  for (const [x, z, w, d] of [[-2, -12, 1.8, 1.1], [1.5, -10.2, 1.2, 0.8], [6.8, -16.8, 1.5, 0.9], [-4.5, -16.3, 1.0, 0.7]]) kit.geo('puddle', floorGeo(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0.012, 2.5));
  // boundary walls
  const wall = (x0, z0, x1, z1, h) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, lx = Math.max(0.3, Math.abs(x1 - x0)), lz = Math.max(0.3, Math.abs(z1 - z0));
    kit.boxB('brick', cx, -0.3, cz, lx, h + 0.3, lz);
    kit.boxB('plinth', cx, h, cz, lx + 0.08, 0.08, lz + 0.08);
    col('main', Math.min(x0, x1) - 0.15, Math.min(z0, z1) - 0.15, Math.max(x0, x1) + 0.15, Math.max(z0, z1) + 0.15);
  };
  wall(10.15, -18.15, 10.15, -8.0, 2.2);
  wall(-6, -18.15, 10.15, -18.15, 2.2);
}

// ------------------------------------------------------------------ the well
function buildWell(ctx, col) {
  const { kit } = ctx;
  const { x, z, rIn, rOut, top } = WELL;
  kit.group = 'courtyard';
  // parapet: outer + inner + coping
  kit.cyl('brick', x, -0.05, z, rOut, rOut + 0.04, top + 0.05, 24, { open: true, span: 1.6 });
  kit.lathe('plinth', x, top, z, [[rIn - 0.03, 0], [rOut + 0.08, 0], [rOut + 0.08, 0.08], [rIn - 0.03, 0.1], [rIn - 0.03, 0]], 24, { span: 1.0 });
  // wooden frame with pulley, rope, bucket
  for (const s of [-1, 1]) kit.box('wood_grey', x + s * (rOut + 0.05), top + 0.8, z, 0.1, 1.7, 0.1);
  kit.box('wood_grey', x, top + 1.62, z, rOut * 2 + 0.3, 0.1, 0.1);
  kit.cyl('iron', x, top + 1.5, z - 0.05, 0.12, 0.12, 0.05, 14, { rx: Math.PI / 2 });
  kit.rod('fabric_dark', [x + 0.1, top + 1.5, z], [x + 0.1, top - 0.5, z], 0.008, 4);
  kit.lathe('iron', x + rOut + 0.35, 0, z + 0.3, [[0, 0], [0.13, 0], [0.16, 0.26], [0.15, 0.27], [0, 0.03]], 12);
  col('main', x - rOut - 0.2, z - rOut - 0.2, x + rOut + 0.2, z + rOut + 0.2);
  // shaft (inside surface), full ring above the breach, partial ring below
  const inner = (y0, y1, ts, tl) => { const g = inwardFace(cylGeo(rIn, rIn, y1 - y0, 20, 1.6, true, ts, tl)); g.translate(x, (y0 + y1) / 2, z); kit.geo('brick', g); };
  const outer = (y0, y1, ts, tl) => { const g = cylGeo(rOut, rOut, y1 - y0, 20, 1.6, true, ts, tl); g.translate(x, (y0 + y1) / 2, z); kit.geo('brick', g); };
  // three.js cylinder theta: 0 at +z, increasing toward +x
  const br = 0.95; // breach half-angle (rad)
  kit.group = 'courtyard';
  inner(-2.0, top, 0, Math.PI * 2);
  kit.group = 'flood_room';
  inner(-4.6, -2.0, br, Math.PI * 2 - 2 * br);
  // brick bulge into the flood room with the breach
  const ob = 1.3;
  outer(-2.0, -0.3, -ob, 2 * ob);
  outer(-3.55, -2.0, br, ob - br);
  outer(-3.55, -2.0, -ob, ob - br);
  // breach edges + rubble
  for (const s of [-1, 1]) {
    const a = s * br;
    const ex = x + Math.sin(a) * (rIn + rOut) / 2, ez = z + Math.cos(a) * (rIn + rOut) / 2;
    kit.box('brick', ex, -2.8, ez, rOut - rIn, 1.5, 0.05, { ry: a + Math.PI / 2 });
  }
  kit.box('brick', x, -2.0, z + (rIn + rOut) / 2 * 0.8, 2 * Math.sin(br) * rOut, 0.05, rOut - rIn + 0.1);
  const rr = mulberry(4);
  for (let i = 0; i < 22; i++) {
    const a = (rr() - 0.5) * 2.2, d = rOut + rr() * 1.2;
    kit.box('brick', x + Math.sin(a) * d * 0.8, -3.5 + rr() * 0.25, z + Math.cos(a) * d * 0.5 + 0.3, 0.22, 0.07, 0.11, { ry: rr() * 3, rx: (rr() - 0.5) * 0.8, rz: (rr() - 0.5) * 0.8 });
  }
  // well water (dark disc) — inside the shaft
  ctx.waterDiscs.push({ x, z, r: rIn + 0.01, y: FLOOD_WATER, group: 'flood_room' });
  col('lower', x - rOut, z - rOut, x + rOut, -14.62);
}

// ------------------------------------------------------------------ attic interior
function buildAttic(ctx, col) {
  const { kit } = ctx;
  kit.group = 'attic';
  const y = ATTIC_Y;
  // floor boards over the joists (walkable middle) + joists toward the eaves
  kit.geo('planks', floorGeo(-4.6, -7.85, 4.6, 5.85, y, 1.6, false, [ATTIC_HATCH], true));
  for (let z = -7.6; z < 5.8; z += 0.6) { kit.box('joists', -7.5, y - 0.05, z, 5.8, 0.1, 0.1); kit.box('joists', 7.5, y - 0.05, z, 5.8, 0.1, 0.1); }
  kit.geo('joists', floorGeo(-10.3, -7.9, -4.6, 5.9, y - 0.12, 1.2, false));
  kit.geo('joists', floorGeo(4.6, -7.9, 10.3, 5.9, y - 0.12, 1.2, false));
  // rafters + purlins + ridge beam
  const ey = MAIN_H, ex = EAVE_X;
  for (let z = -7.6; z <= 5.7; z += 0.85) for (const s of [-1, 1]) kit.rod('joists', [s * (ex - 0.3), ey + 0.05, z], [s * 0.05, RIDGE_Y - 0.12, z], 0.05, 4);
  kit.box('joists', 0, RIDGE_Y - 0.14, -1, 0.12, 0.18, 14);
  for (const f of [0.3, 0.6]) for (const s of [-1, 1]) {
    const px = s * ex * (1 - f), py = ey + (RIDGE_Y - ey) * f - 0.12;
    kit.box('joists', px, py, -1, 0.1, 0.1, 14);
  }
  // collar ties + king posts
  for (let z = -6.8; z <= 5; z += 2.55) { kit.box('joists', 0, 5.45, z, 6.6, 0.12, 0.1); kit.box('joists', 0, (5.45 + RIDGE_Y) / 2, z, 0.1, RIDGE_Y - 5.45, 0.1); }
  // walkable region walls
  col('attic', -5.0, -8.3, 5.0, -7.85); col('attic', -5.0, 5.85, 5.0, 6.3);
  col('attic', -5.0, -8.3, -4.6, 6.3); col('attic', 4.6, -8.3, 5.0, 6.3);
}

export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
