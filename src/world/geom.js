// Geometry kit: per-group, per-material buckets that are merged into one mesh each (draw-call budget),
// a transform stack for writing props in local space, and world-scaled UV primitives.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

// ---------------------------------------------------------------- primitive geometries (local, unit transforms)
// Box with UVs in metres / span on every face (so textures keep a constant texel density)
export function boxGeo(w, h, d, span = 1, opts = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // face order: +x, -x, +y, -y, +z, -z ; each 4 verts
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [fu, fv] = dims[f];
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * fu / span + (opts.u0 || 0), uv.getY(k) * fv / span + (opts.v0 || 0));
    }
  }
  return g;
}

export function cylGeo(rt, rb, h, seg = 12, span = 1, open = false, thetaStart = 0, thetaLen = Math.PI * 2) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, thetaStart, thetaLen);
  const uv = g.attributes.uv;
  const circ = Math.max(rt, rb) * thetaLen;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ / span, uv.getY(i) * h / span);
  return g;
}

export function sphereGeo(r, ws = 10, hs = 8, span = 1) {
  const g = new THREE.SphereGeometry(r, ws, hs);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 6.28 / span, uv.getY(i) * r * 3.14 / span);
  return g;
}

export function latheGeo(pts, seg = 16, span = 1) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const uv = g.attributes.uv;
  let maxR = 0, H = 0; for (const [r, y] of pts) { maxR = Math.max(maxR, r); H = Math.max(H, Math.abs(y)); }
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * maxR * 6.28 / span, uv.getY(i) * H / span);
  return g;
}

export function planeGeo(w, h, span = 1, uvRect = null) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    if (uvRect) uv.setXY(i, uvRect[0] + uv.getX(i) * (uvRect[2] - uvRect[0]), uvRect[1] + uv.getY(i) * (uvRect[3] - uvRect[1]));
    else uv.setXY(i, uv.getX(i) * w / span, uv.getY(i) * h / span);
  }
  return g;
}

// quad from 4 points (counter-clockwise seen from the front), with explicit uvs
export function quadGeo(p0, p1, p2, p3, uv0, uv1, uv2, uv3) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p3], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([...uv0, ...uv1, ...uv2, ...uv3], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- buckets
export class Buckets {
  constructor(mats) {
    this.mats = mats; // key -> material
    this.groups = new Map(); // groupKey -> Map(matKey -> geometry[])
    this.tris = 0;
  }
  add(group, matKey, geo, color) {
    if (!this.mats[matKey]) { console.warn('[world] missing material', matKey); matKey = 'plaster'; }
    const rm = this.mats.__remap?.[matKey];
    if (rm && !this.noRemap) { // fold into the family's vertex-coloured material (tint × any per-call colour)
      if (rm[1]) { const c = rm[1].clone(); if (color) c.multiply(color); color = c; }
      matKey = rm[0];
    }
    let gm = this.groups.get(group);
    if (!gm) { gm = new Map(); this.groups.set(group, gm); }
    let arr = gm.get(matKey);
    if (!arr) { arr = []; gm.set(matKey, arr); }
    const mat = this.mats[matKey];
    if (geo.index === null) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (mat.vertexColors) {
      if (!geo.attributes.color || color) {
        const c = color || new THREE.Color(1, 1, 1);
        const n = geo.attributes.position.count; const a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
        geo.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
      }
    } else if (geo.attributes.color) geo.deleteAttribute('color');
    arr.push(geo);
    this.tris += geo.index.count / 3;
  }
  // build: returns Map(groupKey -> THREE.Group)
  build(opts = {}) {
    const out = new Map();
    for (const [gk, gm] of this.groups) {
      const grp = new THREE.Group(); grp.name = 'g:' + gk;
      for (const [mk, arr] of gm) {
        if (!arr.length) continue;
        const merged = arr.length === 1 ? arr[0] : mergeGeometries(arr, false);
        if (!merged) { console.warn('[world] merge failed', gk, mk); continue; }
        merged.computeBoundingSphere(); merged.computeBoundingBox();
        const mesh = new THREE.Mesh(merged, this.mats[mk]);
        mesh.name = gk + ':' + mk;
        const mat = this.mats[mk];
        mesh.castShadow = !mat.transparent && !mat.userData.noShadow;
        mesh.receiveShadow = !mat.userData.noReceive;
        mesh.matrixAutoUpdate = false; mesh.updateMatrix();
        grp.add(mesh);
      }
      out.set(gk, grp);
    }
    this.groups.clear();
    return out;
  }
}

// ---------------------------------------------------------------- Kit: transform stack + primitive adders
export class Kit {
  constructor(buckets, mats) {
    this.b = buckets; this.mats = mats;
    this.group = 'misc';
    this.stack = [new THREE.Matrix4()];
  }
  get M() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _s.set(s, s, s); _p.set(x, y, z);
    const m = new THREE.Matrix4().compose(_p, _q, _s);
    this.stack.push(this.M.clone().multiply(m));
    return this;
  }
  pop() { if (this.stack.length > 1) this.stack.pop(); return this; }
  span(mk) { return this.mats[mk]?.userData?.span || 1; }
  _add(mk, geo, x, y, z, o = {}) {
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _q.setFromEuler(_e);
    _s.set(o.sx || 1, o.sy || 1, o.sz || 1); _p.set(x, y, z);
    _m.compose(_p, _q, _s).premultiply(this.M);
    geo.applyMatrix4(_m);
    this.b.add(o.group || this.group, mk, geo, o.color ? (o.color.isColor ? o.color : new THREE.Color(o.color)) : null);
    return geo;
  }
  // centre-positioned box
  box(mk, x, y, z, w, h, d, o = {}) { return this._add(mk, boxGeo(w, h, d, o.span || this.span(mk)), x, y, z, o); }
  // box resting on y (bottom at y)
  boxB(mk, x, y, z, w, h, d, o = {}) { return this.box(mk, x, y + h / 2, z, w, h, d, o); }
  cyl(mk, x, y, z, rt, rb, h, seg = 12, o = {}) { return this._add(mk, cylGeo(rt, rb, h, seg, o.span || this.span(mk), o.open, o.t0 || 0, o.tl || Math.PI * 2), x, y + h / 2, z, o); }
  sphere(mk, x, y, z, r, o = {}) { return this._add(mk, sphereGeo(r, o.ws || 10, o.hs || 8, o.span || this.span(mk)), x, y, z, o); }
  lathe(mk, x, y, z, pts, seg = 16, o = {}) { return this._add(mk, latheGeo(pts, seg, o.span || this.span(mk)), x, y, z, o); }
  plane(mk, x, y, z, w, h, o = {}) { return this._add(mk, planeGeo(w, h, o.span || this.span(mk), o.uv), x, y, z, o); }
  geo(mk, g, x = 0, y = 0, z = 0, o = {}) { return this._add(mk, g, x, y, z, o); }
  // a thin rod between two local points
  rod(mk, a, b, r, seg = 6, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const L = A.distanceTo(B);
    const g = cylGeo(r, r, L, seg, o.span || this.span(mk));
    const mid = A.clone().add(B).multiplyScalar(0.5);
    const dir = B.clone().sub(A).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.applyQuaternion(q);
    return this._add(mk, g, mid.x, mid.y, mid.z, o);
  }
}

// ---------------------------------------------------------------- wall face with rectangular holes
// Builds a vertical face from (ax,az) to (bx,bz) between y0..y1, facing `nrm` side (+1 = left-hand normal).
// holes: [{s0, s1, y0, y1}] in along-distance from a. uvMode: {uSpan, vSpan, vBase}
export function wallFaceGeo(ax, az, bx, bz, y0, y1, holes, uSpan, vSpan, vBase, flip) {
  const L = Math.hypot(bx - ax, bz - az);
  if (L < 1e-3 || y1 - y0 < 1e-3) return null;
  const dx = (bx - ax) / L, dz = (bz - az) / L;
  const cuts = new Set([0, L]);
  const hs = holes.filter(h => h.s1 > 0 && h.s0 < L && h.y1 > y0 && h.y0 < y1).map(h => ({ s0: Math.max(0, h.s0), s1: Math.min(L, h.s1), y0: Math.max(y0, h.y0), y1: Math.min(y1, h.y1) }));
  for (const h of hs) { cuts.add(h.s0); cuts.add(h.s1); }
  const cs = [...cuts].sort((a, b) => a - b);
  const pos = [], uvs = [], idx = [];
  let vi = 0;
  const pushQuad = (s0, s1, ya, yb) => {
    const P = (s, y) => [ax + dx * s, y, az + dz * s];
    const U = (s, y) => [s / uSpan, (y - vBase) / vSpan];
    const q = [P(s0, ya), P(s1, ya), P(s1, yb), P(s0, yb)];
    const u = [U(s0, ya), U(s1, ya), U(s1, yb), U(s0, yb)];
    for (let i = 0; i < 4; i++) { pos.push(...q[i]); uvs.push(...u[i]); }
    if (flip) idx.push(vi, vi + 2, vi + 1, vi, vi + 3, vi + 2); else idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
    vi += 4;
  };
  for (let i = 0; i < cs.length - 1; i++) {
    const s0 = cs[i], s1 = cs[i + 1];
    if (s1 - s0 < 1e-4) continue;
    const mid = (s0 + s1) / 2;
    const inH = hs.filter(h => mid > h.s0 && mid < h.s1).sort((a, b) => a.y0 - b.y0);
    let y = y0;
    for (const h of inH) { if (h.y0 > y) pushQuad(s0, s1, y, h.y0); y = Math.max(y, h.y1); }
    if (y < y1) pushQuad(s0, s1, y, y1);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// horizontal rect face (floor faces up, ceiling faces down) with rectangular holes, world UVs
export function floorGeo(x0, z0, x1, z1, y, span, down = false, holes = [], rot90 = false) {
  // split into strips along x
  const xs = new Set([x0, x1]);
  const hs = holes.filter(h => h[2] > x0 && h[0] < x1 && h[3] > z0 && h[1] < z1);
  for (const h of hs) { xs.add(Math.max(x0, h[0])); xs.add(Math.min(x1, h[2])); }
  const xa = [...xs].sort((a, b) => a - b);
  const pos = [], uvs = [], idx = []; let vi = 0;
  const quad = (ax, az, bx, bz) => {
    const P = [[ax, y, bz], [bx, y, bz], [bx, y, az], [ax, y, az]];
    for (const p of P) { pos.push(...p); uvs.push(rot90 ? p[2] / span : p[0] / span, rot90 ? p[0] / span : -p[2] / span); }
    if (down) idx.push(vi, vi + 2, vi + 1, vi, vi + 3, vi + 2); else idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
    vi += 4;
  };
  for (let i = 0; i < xa.length - 1; i++) {
    const a = xa[i], b = xa[i + 1]; if (b - a < 1e-4) continue;
    const mid = (a + b) / 2;
    const inH = hs.filter(h => mid > h[0] && mid < h[2]).sort((p, q) => p[1] - q[1]);
    let z = z0;
    for (const h of inH) { if (h[1] > z) quad(a, z, b, h[1]); z = Math.max(z, h[3]); }
    if (z < z1) quad(a, z, b, z1);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// a dust sheet thrown over furniture: a subdivided box, rounded on top, folds hanging down the sides, flared hem.
// Centred like boxGeo(w, h, d). seed varies the folds.
export function drapeGeo(w, h, d, span = 1.2, seed = 1) {
  const g = new THREE.BoxGeometry(w, h, d, Math.max(3, Math.round(w * 10)), Math.max(3, Math.round(h * 8)), Math.max(3, Math.round(d * 10)));
  const p = g.attributes.position, uv = g.attributes.uv;
  const r = (k) => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const ph = [r(1), r(2), r(3), r(4)].map(v => v * 6.28), fr = [5 + r(5) * 5, 5 + r(6) * 5];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const u = Math.min(1, Math.max(0, y / h + 0.5)); // 0 hem .. 1 top
    const ex = Math.abs(x) / (w / 2), ez = Math.abs(z) / (d / 2);
    // round the top edges: corners slump
    if (u > 0.75) { const k = (u - 0.75) / 0.25; const e = Math.max(ex, ez); const s = Math.max(0, e - 0.6) / 0.4; y -= k * s * s * Math.min(0.12, h * 0.2); x *= 1 - k * s * 0.06; z *= 1 - k * s * 0.06; }
    // folds hang from the top edge, deepest at the hem
    const hang = Math.pow(1 - u, 1.3);
    if (ex > 0.98) x += Math.sign(x) * hang * 0.035 * Math.sin(z * fr[0] + ph[0]) + Math.sign(x) * hang * 0.05;
    if (ez > 0.98) z += Math.sign(z) * hang * 0.035 * Math.sin(x * fr[1] + ph[1]) + Math.sign(z) * hang * 0.05;
    // the top sags a little between supports
    if (u > 0.99) y -= 0.02 * Math.sin(x * 4 + ph[2]) * Math.sin(z * 4 + ph[3]) + 0.01;
    p.setXYZ(i, x, y, z);
    uv.setXY(i, uv.getX(i) * Math.max(w, d) / span, uv.getY(i) * Math.max(h, d) / span);
  }
  g.computeVertexNormals();
  return g;
}
