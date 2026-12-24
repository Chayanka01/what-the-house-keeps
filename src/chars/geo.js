// CHARS — geometry accumulation helpers: skinned lofts (ring stacks), parametric surfaces, ribbons.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export const gauss = (d2, s) => Math.exp(-d2 / (2 * s * s));

// Deterministic PRNG
export function rng(seed) {
  let s = (typeof seed === 'string' ? hashStr(seed) : seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// Cheap smooth value noise (3D), deterministic.
function hash3(x, y, z) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (a, b, d) => hash3(xi + a, yi + b, zi + d);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u), x10 = lerp(c(0, 1, 0), c(1, 1, 0), u);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u), x11 = lerp(c(0, 1, 1), c(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w) * 2 - 1;
}
export const fbm = (x, y, z, o = 3) => { let a = 0, f = 1, s = 0.5; for (let i = 0; i < o; i++) { a += vnoise(x * f, y * f, z * f) * s; f *= 2.03; s *= 0.5; } return a; };

const _v = new THREE.Vector3();

// Accumulates one skinned mesh's vertex data.
export class Geo {
  constructor(boneIndex) {
    this.bi = boneIndex; // name -> index
    this.pos = []; this.col = []; this.uv = []; this.rough = []; this.sway = []; this.emit = [];
    this.si = []; this.sw = []; this.idx = [];
  }
  get count() { return this.pos.length / 3; }
  // w: {boneName: weight} or string bone name
  v(p, w, c = [1, 1, 1], uv = [0, 0], rough = 0.6, sway = 0, emit = 0) {
    this.pos.push(p.x, p.y, p.z);
    this.col.push(c[0], c[1], c[2]);
    this.uv.push(uv[0], uv[1]);
    this.rough.push(rough); this.sway.push(sway); this.emit.push(emit);
    let arr;
    if (typeof w === 'string') arr = [[w, 1]];
    else arr = Object.entries(w).filter((e) => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4);
    let tot = 0; for (const e of arr) tot += e[1];
    for (let i = 0; i < 4; i++) {
      const e = arr[i];
      const bi = e ? this.bi[e[0]] : 0;
      if (e && bi === undefined) throw new Error('unknown bone ' + e[0]);
      this.si.push(e ? bi : 0); this.sw.push(e ? e[1] / (tot || 1) : 0);
    }
    return this.count - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aRough', new THREE.Float32BufferAttribute(this.rough, 1));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.setAttribute('aEmit', new THREE.Float32BufferAttribute(this.emit, 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

/**
 * Loft a stack of rings. rings: [{c:Vector3, ax:Vector3 (unit, "x" side), az:Vector3 (unit, "front"),
 *   r(theta)-> [rx, rz] or rx/rz numbers, w(theta) -> weights, col(theta)->rgb, rough, sway, n (superellipse exp)}]
 * theta 0 = +az (front), +PI/2 = +ax.  Options: seg (radial count), capStart, capEnd, arc:[a0,a1] (open surface),
 * uvScale. Winding is fixed automatically so normals point outward.
 */
// Global tessellation scale (low quality tier builds lighter figures). Set by index.js before building.
export const RES = { k: 1 };

export function loft(geo, rings, o = {}) {
  const seg = RES.k !== 1 ? Math.max(4, Math.round((o.seg || 12) * RES.k)) : (o.seg || 12);
  const open = !!o.arc;
  const a0 = open ? o.arc[0] : 0, a1 = open ? o.arc[1] : TAU;
  const cols = open ? seg + 1 : seg;
  const base = geo.count;
  let vlen = 0;
  const ringPts = [];
  for (let i = 0; i < rings.length; i++) {
    const R = rings[i];
    if (i > 0) vlen += R.c.distanceTo(rings[i - 1].c);
    const pts = [], vs = [];
    for (let j = 0; j < cols; j++) {
      const th = a0 + (a1 - a0) * (j / seg);
      let rx, rz;
      if (R.r) { const rr = R.r(th, i); rx = rr[0]; rz = rr[1]; } else { rx = R.rx; rz = R.rz; }
      const n = R.n || 2;
      const s = Math.sin(th), c = Math.cos(th);
      let sx = s, sz = c;
      if (n !== 2) { sx = Math.sign(s) * Math.pow(Math.abs(s), 2 / n); sz = Math.sign(c) * Math.pow(Math.abs(c), 2 / n); }
      const p = R.c.clone().addScaledVector(R.ax, sx * rx).addScaledVector(R.az, sz * rz);
      if (R.off) R.off(p, th, i);
      pts.push(p);
      const w = typeof R.w === 'function' ? R.w(th, p) : R.w;
      const col = typeof R.col === 'function' ? R.col(th, p) : (R.col || [1, 1, 1]);
      const rough = typeof R.rough === 'function' ? R.rough(th, p) : (R.rough ?? 0.6);
      const sway = typeof R.sway === 'function' ? R.sway(th, p) : (R.sway ?? 0);
      vs.push([p, w, col, rough, sway]);
    }
    // u follows the real arc length (same texel density as v); closed rings mirror u at the back so there is no seam
    let per = 0;
    for (let j = 1; j < cols; j++) per += pts[j].distanceTo(pts[j - 1]);
    if (!open) per += pts[0].distanceTo(pts[cols - 1]);
    const uS = o.uRep ? o.uRep : Math.max(0.5, per * (o.uvScale || 4));
    for (let j = 0; j < cols; j++) {
      const t = j / seg, V = vs[j];
      const u = open ? t * uS : (1 - Math.abs(1 - 2 * ((t + 0.25) % 1))) * uS * 0.5; // mirror lines under the arms, not at the front
      geo.v(V[0], V[1], V[2], [u, vlen * (o.uvScale || 4)], V[3], V[4], R.emit || 0);
    }
    ringPts.push(pts);
  }
  // decide winding from first quad vs radial direction
  let flip = false;
  if (rings.length > 1) {
    const r0 = ringPts[0], r1 = ringPts[1];
    let acc = 0;
    for (let j = 0; j < Math.min(cols - 1, seg); j += Math.max(1, Math.floor(seg / 4))) {
      const a = r0[j], b = r0[j + 1], c = r1[j];
      const n = new THREE.Vector3().subVectors(b, a).cross(_v.subVectors(c, a));
      const radial = a.clone().sub(rings[0].c);
      acc += n.dot(radial);
    }
    flip = acc < 0;
    if (o.invert) flip = !flip;
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < (open ? seg : seg); j++) {
      const j2 = open ? j + 1 : (j + 1) % seg;
      const a = base + i * cols + j, b = base + i * cols + j2, c = base + (i + 1) * cols + j2, d = base + (i + 1) * cols + j;
      if (!flip) geo.quad(a, b, c, d); else geo.quad(a, d, c, b);
    }
  }
  const cap = (ri, atStart) => {
    const R = rings[ri];
    const tip = R.c.clone();
    if (R.capOff) tip.add(R.capOff);
    const w = typeof R.w === 'function' ? R.w(0, tip) : R.w;
    const col = typeof R.col === 'function' ? R.col(0, tip) : (R.col || [1, 1, 1]);
    const rough = typeof R.rough === 'function' ? R.rough(0, tip) : (R.rough ?? 0.6);
    const ci = geo.v(tip, w, col, [0.5, 0], rough, 0);
    for (let j = 0; j < seg; j++) {
      const j2 = (j + 1) % cols;
      const a = base + ri * cols + j, b = base + ri * cols + j2;
      // start cap faces backwards along the stack
      if (atStart !== flip) geo.tri(a, ci, b); else geo.tri(a, b, ci);
    }
  };
  if (!open && o.capStart) cap(0, true);
  if (!open && o.capEnd) cap(rings.length - 1, false);
  return ringPts;
}

// Frame helper: unit vectors perpendicular to dir, with 'front' close to hint.
export function frame(dir, hint = new THREE.Vector3(0, 0, 1)) {
  const d = dir.clone().normalize();
  let az = hint.clone().addScaledVector(d, -hint.dot(d));
  if (az.lengthSq() < 1e-6) az = new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x);
  az.normalize();
  const ax = new THREE.Vector3().crossVectors(d, az).normalize();
  return { d, ax, az };
}

// Parametric grid surface: f(u,v) -> {p, w, col, rough, sway, uv?}. nu x nv quads. Optional wrapU.
export function grid(geo, nu, nv, f, o = {}) {
  if (RES.k !== 1) { nu = Math.max(o.wrapU ? 4 : 2, Math.round(nu * RES.k)); nv = Math.max(2, Math.round(nv * RES.k)); }
  const base = geo.count;
  const cu = o.wrapU ? nu : nu + 1;
  const pts = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i < cu; i++) {
      const s = f(i / nu, j / nv, i, j);
      pts.push(s.p);
      geo.v(s.p, s.w, s.col || [1, 1, 1], s.uv || [i / nu, j / nv], s.rough ?? 0.6, s.sway || 0, s.emit || 0);
    }
  }
  // winding check
  let flip = !!o.flip;
  if (o.outward) {
    const a = pts[0 + cu * Math.floor(nv / 2)], b = pts[1 + cu * Math.floor(nv / 2)], c = pts[0 + cu * (Math.floor(nv / 2) + 1)];
    const n = new THREE.Vector3().subVectors(b, a).cross(_v.subVectors(c, a));
    flip = n.dot(a.clone().sub(o.outward)) < 0;
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const i2 = o.wrapU ? (i + 1) % nu : i + 1;
      const a = base + j * cu + i, b = base + j * cu + i2, c = base + (j + 1) * cu + i2, d = base + (j + 1) * cu + i;
      if (!flip) geo.quad(a, b, c, d); else geo.quad(a, d, c, b);
    }
  }
  return pts;
}

// A ribbon/strip along a polyline. pts: Vector3[], width(t), side fn(t,p,dir)->Vector3, w(t,p)->weights,
// col(t, a) where a in [0,1] across the width. across = vertices across (>=2).
export function ribbon(geo, pts, o) {
  const base = geo.count;
  const n = pts.length, A = o.across || 3;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = pts[i];
    const dir = (i < n - 1 ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1])).normalize();
    let side = o.side ? o.side(t, p, dir).clone() : new THREE.Vector3(1, 0, 0);
    side.addScaledVector(dir, -side.dot(dir)).normalize();
    const hw = o.width(t) * 0.5;
    const w = typeof o.w === 'function' ? o.w(t, p) : o.w;
    const rough = typeof o.rough === 'function' ? o.rough(t) : (o.rough ?? 0.4);
    const sway = typeof o.sway === 'function' ? o.sway(t) : (o.sway || 0);
    const nrm = o.normal ? o.normal(t, p).clone() : null;
    for (let k = 0; k < A; k++) {
      const a = k / (A - 1), x = a * 2 - 1;
      const q = p.clone().addScaledVector(side, x * hw);
      if (nrm) q.addScaledVector(nrm, hw * (o.bulge ?? 0.35) * (1 - x * x));
      const col = typeof o.col === 'function' ? o.col(t, a) : o.col;
      geo.v(q, w, col, [a, t * (o.vRep || 1)], rough, sway);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < A - 1; k++) {
      const a = base + i * A + k;
      geo.quad(a, a + 1, a + 1 + A, a + A);
    }
  }
}

export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const mulc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export function hex(h) { const c = new THREE.Color(h); return [c.r, c.g, c.b]; } // linear (ColorManagement on)
