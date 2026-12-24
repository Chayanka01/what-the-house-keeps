// CHARS — body spec, skeleton, and body-part generators (head, hands, feet, torso, limbs, skirts, hair, veil).
import * as THREE from 'three';
import { Geo, loft, frame, grid, ribbon, clamp, lerp, smooth, gauss, rng, vnoise, fbm, TAU, mixc, mulc } from './geo.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SIDES = [['L', 1], ['R', -1]];

// ---------------------------------------------------------------- spec + joints
export function makeSpec(o = {}) {
  const sp = Object.assign({ H: 1.72, sex: 'm', age: 'adult', build: 0.5, armMul: 1, handMul: 1, fingerMul: 1, shoulderMul: 1, hipMul: 1, headMul: 1, neckMul: 1, legMul: 1 }, o);
  const H = sp.H, child = sp.age === 'child';
  const s = H / 1.75;
  sp.s = s;
  const f = sp.sex === 'f';
  sp.ws = (child ? H / 1.75 * 1.08 : s * (f ? 0.94 : 1)) * lerp(0.86, 1.14, sp.build);
  const headH = (child ? (H < 1.15 ? 0.188 : 0.172) : 0.132) * H * sp.headMul;
  const neckLen = headH * (child ? 0.24 : 0.32) * sp.neckMul;
  const hipY = H * (child ? 0.445 : 0.5) * sp.legMul;
  const shW = H * (child ? 0.108 : f ? 0.098 : 0.106) * sp.shoulderMul * lerp(0.92, 1.08, sp.build);
  const hipW = H * (child ? 0.05 : f ? 0.058 : 0.051) * sp.hipMul;
  const ua = H * (child ? 0.165 : 0.172) * sp.armMul, fa = H * (child ? 0.138 : 0.146) * sp.armMul;
  const handL = H * (child ? 0.10 : 0.108) * sp.handMul;
  const chin = H - headH;
  const shoulderY = chin - neckLen;
  const kneeY = hipY * 0.53, ankY = H * 0.046;
  const hipsY = hipY + 0.05 * s;
  const J = {
    top: H, chin, headH, neckLen, shoulderY, hipY, kneeY, ankY,
    headC: V(0, H - headH * 0.5, 0.006 * s),
    head: V(0, chin + headH * 0.14, -0.012 * s),
    neck: V(0, shoulderY + 0.03 * s, -0.018 * s),
    hips: V(0, hipsY, -0.008 * s),
    spine: V(0, hipsY + (shoulderY - hipsY) * 0.33, -0.022 * s),
    chest: V(0, hipsY + (shoulderY - hipsY) * 0.66, -0.016 * s),
    crotchY: hipY - 0.055 * s, neckBaseY: shoulderY + 0.062 * s,
    shW, hipW, ua, fa, handLen: handL,
  };
  for (const [S, sg] of SIDES) {
    J['clav' + S] = V(sg * 0.025 * s, shoulderY + 0.015 * s, 0.004 * s);
    J['upperArm' + S] = V(sg * shW, shoulderY, -0.012 * s);
    J['foreArm' + S] = V(sg * (shW + 0.022 * s), shoulderY - ua, -0.03 * s);
    J['hand' + S] = V(sg * (shW + 0.036 * s), shoulderY - ua - fa, -0.004 * s);
    J['thigh' + S] = V(sg * hipW, hipY, 0);
    J['shin' + S] = V(sg * hipW * 0.9, kneeY, 0.012 * s);
    J['foot' + S] = V(sg * hipW * 0.84, ankY, -0.022 * s);
  }
  // head radii (skull+jaw ellipsoid)
  const hs = headH / 0.23;
  sp.headR = V(0.077 * hs * (f ? 0.97 : 1), 0.113 * hs, 0.099 * hs);
  if (child) { sp.headR.x *= 1.04; sp.headR.z *= 1.0; }
  sp.J = J;
  sp.hs = hs;
  return sp;
}

// ---------------------------------------------------------------- skeleton
export function buildSkeleton(sp, extra = {}) {
  const J = sp.J;
  const list = [], by = {};
  const mk = (name, pos, parent) => {
    const b = new THREE.Bone(); b.name = name;
    b.userData.bind = pos.clone();
    if (parent) { b.position.copy(pos).sub(parent.userData.bind); parent.add(b); }
    else b.position.copy(pos);
    b.userData.restPos = b.position.clone();
    list.push(b); by[name] = b; return b;
  };
  const hips = mk('hips', J.hips, null);
  const spine = mk('spine', J.spine, hips);
  const chest = mk('chest', J.chest, spine);
  const neck = mk('neck', J.neck, chest);
  const head = mk('head', J.head, neck);
  // veil pivot: crown, slightly forward
  mk('veil', V(0, J.top - sp.J.headH * 0.08, J.headC.z + sp.headR.z * 0.35), head);
  const hand = {};
  for (const [S, sg] of SIDES) {
    const clav = mk('clav' + S, J['clav' + S], chest);
    const ua = mk('upperArm' + S, J['upperArm' + S], clav);
    const fa = mk('foreArm' + S, J['foreArm' + S], ua);
    const h = mk('hand' + S, J['hand' + S], fa);
    hand[S] = h;
    const th = mk('thigh' + S, J['thigh' + S], hips);
    const sh = mk('shin' + S, J['shin' + S], th);
    mk('foot' + S, J['foot' + S], sh);
    // fingers: placed by handLayout
    const L = handLayout(sp, S, sg);
    sp.J['handLayout' + S] = L;
    for (let i = 0; i < 4; i++) {
      const a = mk(`f${i}a${S}`, L.fingers[i].base, h);
      mk(`f${i}b${S}`, L.fingers[i].mid, a);
    }
    const ta = mk('thumba' + S, L.thumb.base, h);
    mk('thumbb' + S, L.thumb.mid, ta);
  }
  const index = {}; list.forEach((b, i) => (index[b.name] = i));
  const skeleton = new THREE.Skeleton(list);
  return { root: hips, bones: by, list, index, skeleton };
}

// hand geometry layout in bind space (hand hangs down, palm faces medially, index finger at front)
function handLayout(sp, S, sg) {
  const J = sp.J, s = sp.s * (sp.age === 'child' ? 0.85 : 1);
  const wrist = J['hand' + S];
  const down = wrist.clone().sub(J['foreArm' + S]).normalize();
  const front = V(0, 0, 1).addScaledVector(down, -down.z).normalize();
  const lat = new THREE.Vector3().crossVectors(front, down).normalize(); // points... ensure lateral = sg*X
  if (lat.x * sg < 0) lat.negate();
  const palmLen = J.handLen * 0.47;
  const width = 0.084 * s * (sp.sex === 'f' ? 0.92 : 1) * (sp.handWidthMul || 1);
  const fl = sp.fingerMul;
  const lens = [0.074, 0.082, 0.077, 0.06].map((l) => l * s * fl * (sp.handMul * 0.5 + 0.5));
  const zoff = [0.37, 0.12, -0.12, -0.36].map((z) => z * width);
  const kn = wrist.clone().addScaledVector(down, palmLen);
  const fingers = lens.map((len, i) => {
    const base = kn.clone().addScaledVector(front, zoff[i]).addScaledVector(down, i === 1 ? 0.004 * s : i === 3 ? -0.008 * s : 0);
    const dir = down.clone().addScaledVector(front, (i - 1.5) * 0.06).normalize();
    const mid = base.clone().addScaledVector(dir, len * 0.46);
    return { base, mid, tip: base.clone().addScaledVector(dir, len), dir, len, r: (0.0092 - i * 0.0006) * s * (sp.fingerThin || 1) };
  });
  const tb = wrist.clone().addScaledVector(down, palmLen * 0.28).addScaledVector(front, width * 0.42).addScaledVector(lat, -0.012 * s);
  const tdir = down.clone().multiplyScalar(0.72).addScaledVector(front, 0.55).addScaledVector(lat, -0.35).normalize();
  const tlen = 0.068 * s * (fl * 0.6 + 0.4);
  return { wrist, down, front, lat, palmLen, width, kn, fingers, thumb: { base: tb, mid: tb.clone().addScaledVector(tdir, tlen * 0.5), dir: tdir, len: tlen, r: 0.0105 * s } };
}

// ---------------------------------------------------------------- torso profile
// u: 0 crotch .. 1 neck base. returns half width/depth at scale 1 and z centre and superellipse n.
const TORSO_M = [
  [0.00, 0.150, 0.100, -0.006, 2.2], [0.10, 0.168, 0.112, -0.012, 2.3], [0.26, 0.158, 0.102, -0.002, 2.4],
  [0.42, 0.146, 0.098, 0.006, 2.4], [0.56, 0.154, 0.106, 0.012, 2.5], [0.70, 0.168, 0.114, 0.014, 2.6],
  [0.82, 0.182, 0.110, 0.006, 2.9], [0.91, 0.176, 0.092, -0.006, 2.8], [0.965, 0.148, 0.074, -0.012, 2.5], [1.0, 0.062, 0.058, -0.014, 2.0],
];
const TORSO_F = [
  [0.00, 0.160, 0.104, -0.008, 2.2], [0.11, 0.182, 0.118, -0.018, 2.3], [0.27, 0.160, 0.100, -0.006, 2.3],
  [0.43, 0.128, 0.090, 0.004, 2.3], [0.56, 0.138, 0.098, 0.010, 2.4], [0.70, 0.152, 0.110, 0.014, 2.5],
  [0.82, 0.164, 0.100, 0.004, 2.8], [0.91, 0.160, 0.088, -0.006, 2.7], [0.965, 0.134, 0.07, -0.012, 2.5], [1.0, 0.056, 0.054, -0.014, 2.0],
];
const TORSO_C = [
  [0.00, 0.150, 0.110, -0.004, 2.2], [0.12, 0.160, 0.118, -0.008, 2.2], [0.30, 0.158, 0.122, 0.010, 2.2],
  [0.46, 0.152, 0.120, 0.014, 2.2], [0.62, 0.150, 0.112, 0.010, 2.3], [0.76, 0.152, 0.104, 0.004, 2.5],
  [0.86, 0.160, 0.096, 0.0, 2.7], [0.93, 0.15, 0.084, -0.006, 2.6], [0.97, 0.12, 0.068, -0.01, 2.4], [1.0, 0.055, 0.052, -0.012, 2.0],
];
export function torsoAt(sp, u) {
  const T = sp.age === 'child' ? TORSO_C : sp.sex === 'f' ? TORSO_F : TORSO_M;
  u = clamp(u, 0, 1);
  let i = 0; while (i < T.length - 2 && T[i + 1][0] < u) i++;
  const a = T[i], b = T[i + 1];
  const t = smooth(0, 1, (u - a[0]) / (b[0] - a[0]));
  const ws = sp.ws, ds = sp.ws * (sp.age === 'old' ? 0.96 : 1);
  const shoulderK = sp.shoulderMul;
  const sk = u > 0.7 ? lerp(1, shoulderK, smooth(0.7, 0.85, u)) : 1;
  return { w: lerp(a[1], b[1], t) * ws * sk, d: lerp(a[2], b[2], t) * ds, z: lerp(a[3], b[3], t) * sp.s, n: lerp(a[4], b[4], t) };
}
export const uToY = (sp, u) => lerp(sp.J.crotchY, sp.J.neckBaseY, u);
export const yToU = (sp, y) => (y - sp.J.crotchY) / (sp.J.neckBaseY - sp.J.crotchY);

function torsoWeights(u, th, sp) {
  const w = {};
  const add = (k, v) => { if (v > 0) w[k] = (w[k] || 0) + v; };
  const a = smooth(0.22, 0.42, u), b = smooth(0.52, 0.72, u), c = smooth(0.94, 1.02, u);
  add('hips', 1 - a); add('spine', a * (1 - b)); add('chest', b * (1 - c)); add('neck', c);
  // shoulders follow clavicles a little
  const side = Math.sin(th);
  if (u > 0.78 && Math.abs(side) > 0.55) {
    const k = smooth(0.78, 0.92, u) * smooth(0.55, 0.95, Math.abs(side)) * 0.45;
    const S = side > 0 ? 'L' : 'R';
    for (const key in w) w[key] *= (1 - k);
    add('clav' + S, k * 0.6); add('upperArm' + S, k * 0.4);
  }
  // upper thighs pull the bottom ring
  if (u < 0.12) {
    const k = (1 - smooth(0.0, 0.12, u)) * 0.35 * smooth(0.15, 0.7, Math.abs(side) + 0.3);
    const S = side >= 0 ? 'L' : 'R';
    for (const key in w) w[key] *= (1 - k);
    add('thigh' + S, k);
  }
  return w;
}

/** torso shell. o: {u0,u1, inflate(u,th)|number, col(th,u,p), rough, sway(u), seg, du, bust, belly, off(p,th,u), arc} */
export function buildTorso(geo, sp, o = {}) {
  const u0 = o.u0 ?? 0, u1 = o.u1 ?? 1;
  const n = Math.max(3, Math.ceil((u1 - u0) / (o.du || 0.05)));
  const rings = [];
  const inflate = typeof o.inflate === 'function' ? o.inflate : () => (o.inflate || 0);
  const bust = o.bust ?? (sp.sex === 'f' && sp.age !== 'child' ? 0.028 : 0.0);
  const belly = o.belly ?? 0;
  for (let i = 0; i <= n; i++) {
    const u = lerp(u0, u1, i / n);
    const P = torsoAt(sp, u);
    const y = uToY(sp, u);
    rings.push({
      c: V(0, y, P.z), ax: V(1, 0, 0), az: V(0, 0, 1), n: o.n ?? P.n,
      r: (th) => {
        const inf = inflate(u, th);
        let rz = P.d + inf;
        const fr = Math.max(0, Math.cos(th));
        if (bust) rz += bust * sp.s * gauss((u - 0.72) ** 2, 0.07) * Math.pow(fr, 1.5) * smooth(0.0, 0.5, Math.abs(Math.sin(th)) + 0.15);
        if (belly) rz += belly * sp.s * gauss((u - 0.42) ** 2, 0.12) * Math.pow(fr, 2);
        // buttocks / shoulder blades
        const bk = Math.max(0, -Math.cos(th));
        rz += 0.012 * sp.s * gauss((u - 0.1) ** 2, 0.06) * bk + 0.006 * sp.s * gauss((u - 0.8) ** 2, 0.06) * bk;
        return [P.w + inf, rz];
      },
      off: o.off ? (p, th) => o.off(p, th, u) : null,
      w: (th) => torsoWeights(u, th, sp),
      col: (th, p) => (o.col ? o.col(th, u, p) : [1, 1, 1]),
      rough: (th, p) => (typeof o.rough === 'function' ? o.rough(th, u, p) : (o.rough ?? 0.7)),
      sway: (th) => (typeof o.sway === 'function' ? o.sway(u, th) : (o.sway || 0)),
    });
  }
  return loft(geo, rings, { seg: o.seg || 20, uvScale: 3, capStart: o.capStart, capEnd: o.capEnd, arc: o.arc });
}

// ---------------------------------------------------------------- limbs
const ARM_PROF = [[0, 0.050, 0.92], [0.12, 0.049, 0.95], [0.3, 0.043, 0.95], [0.45, 0.035, 0.92], [0.52, 0.033, 0.9], [0.62, 0.038, 0.85], [0.82, 0.030, 0.7], [1.0, 0.025, 0.62]];
const LEG_PROF = [[0, 0.084, 1.0], [0.2, 0.074, 0.98], [0.42, 0.054, 0.95], [0.5, 0.047, 0.95], [0.58, 0.05, 1.05], [0.66, 0.053, 1.1], [0.84, 0.037, 1.0], [1.0, 0.032, 0.95]];
function profAt(P, t) {
  let i = 0; while (i < P.length - 2 && P[i + 1][0] < t) i++;
  const a = P[i], b = P[i + 1], k = smooth(0, 1, (t - a[0]) / (b[0] - a[0]));
  return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}
/** o: {t0,t1, inflate(t)|n, col(th,t), rough, sway(t), seg, flare (radius mult at t1), dt, thin} */
export function buildLimb(geo, sp, side, kind, o = {}) {
  const S = side, sg = S === 'L' ? 1 : -1, J = sp.J;
  const arm = kind === 'arm';
  const A = arm ? J['upperArm' + S] : J['thigh' + S], B = arm ? J['foreArm' + S] : J['shin' + S], C = arm ? J['hand' + S] : J['foot' + S];
  const b0 = arm ? 'upperArm' + S : 'thigh' + S, b1 = arm ? 'foreArm' + S : 'shin' + S, b2 = arm ? 'hand' + S : 'foot' + S;
  const parent = arm ? 'clav' + S : 'hips';
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C), L = l1 + l2;
  const tj = l1 / L;
  const t0 = o.t0 ?? 0, t1 = o.t1 ?? 1;
  const n = Math.max(3, Math.ceil((t1 - t0) / (o.dt || 0.06)));
  const P = arm ? ARM_PROF : LEG_PROF;
  const inflate = typeof o.inflate === 'function' ? o.inflate : () => (o.inflate || 0);
  const thin = (o.thin ?? sp.limbThin ?? 1) * sp.ws / sp.s;
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const t = lerp(t0, t1, i / n);
    const onUpper = t < tj;
    const c = onUpper ? A.clone().lerp(B, t / tj) : B.clone().lerp(C, (t - tj) / (1 - tj));
    const dir = (onUpper ? B.clone().sub(A) : C.clone().sub(B)).normalize();
    // smooth direction across the joint
    const jb = smooth(tj - 0.06, tj + 0.06, t);
    const d2 = B.clone().sub(A).normalize().lerp(C.clone().sub(B).normalize(), jb).normalize();
    const F = frame(d2, arm ? V(0, 0, 1) : V(0, 0, 1));
    const pt = t * (arm ? 1 : 1);
    const pr = profAt(P, (t - 0) / 1);
    const fl = o.flare ? lerp(1, o.flare, smooth(t1 - 0.25, t1, t)) : 1;
    const inf = inflate(t);
    const r = pr[0] * sp.s * thin * fl + inf;
    const rz = pr[0] * pr[1] * sp.s * thin * fl + inf;
    // weights
    const w = {};
    const kj = smooth(tj - 0.05, tj + 0.05, t);
    w[b0] = 1 - kj; w[b1] = kj;
    if (t < 0.08) { const k = (1 - smooth(0, 0.08, t)) * 0.5; w[b0] *= 1 - k; w[parent] = k; }
    if (t > 0.96) { const k = smooth(0.96, 1.02, t) * 0.5; w[b1] *= 1 - k; w[b2] = k; }
    rings.push({
      c, ax: F.ax, az: F.az, rx: arm ? r : r, rz: arm ? rz : rz,
      w, col: (th) => (o.col ? o.col(th, t) : [1, 1, 1]),
      rough: (th) => (typeof o.rough === 'function' ? o.rough(th, t) : (o.rough ?? 0.6)),
      sway: typeof o.sway === 'function' ? o.sway(t) : (o.sway || 0), n: o.n || 2,
      off: o.off ? (p, th) => o.off(p, th, t) : null,
    });
  }
  // shoulder cap: the top of an arm/sleeve curls in towards the neck and sinks into the torso, so there is no
  // open tube end standing above the shoulder line
  if (arm && t0 <= 0.01 && o.shoulderCap !== false) {
    const r0 = rings[0];
    const dirA = B.clone().sub(A).normalize();
    const caps = [];
    for (const k of [0.35, 0.7, 1.0]) {
      const c = A.clone().addScaledVector(V(-sg, 0, 0), 0.055 * sp.s * k).addScaledVector(V(0, 1, 0), 0.03 * sp.s * Math.sin(k * 1.4));
      const dir = dirA.clone().lerp(V(sg, -0.35, 0).normalize(), smooth(0, 1, k)).normalize();
      const F = frame(dir, V(0, 0, 1));
      const sh = 1 - 0.42 * k;
      caps.unshift(Object.assign({}, r0, { c, ax: F.ax, az: F.az, rx: r0.rx * sh, rz: r0.rz * sh, w: { [parent]: 0.45 + 0.3 * k, [b0]: 0.55 - 0.3 * k }, off: null }));
    }
    rings.unshift(...caps);
  }
  return loft(geo, rings, { seg: o.seg || 12, uvScale: 3, capEnd: o.capEnd, capStart: o.capStart });
}

// ---------------------------------------------------------------- hands
/** o: {col, nail, rough, seg, knuckle (bony bulge), ring:boolean} */
export function buildHand(geo, sp, S, o = {}) {
  const L = sp.J['handLayout' + S];
  const s = sp.s;
  const col = o.col || [0.8, 0.6, 0.5];
  const seg = o.seg || 8;
  const hb = 'hand' + S;
  const fb = 'foreArm' + S;
  // palm loft: wrist -> knuckles, cross-section: width along front, thickness along lat
  const rings = [];
  const steps = [[0, 0.52, 0.95], [0.25, 0.80, 0.95], [0.55, 0.96, 0.85], [0.85, 1.0, 0.78], [1.0, 0.98, 0.66]];
  for (const [t, wm, tm] of steps) {
    const c = L.wrist.clone().addScaledVector(L.down, L.palmLen * (t * 1.04 - 0.02)).addScaledVector(L.lat, 0.002 * s);
    rings.push({
      c, ax: L.lat, az: L.front, n: 2.6,
      rx: 0.0165 * s * tm * (o.thick || 1), rz: L.width * 0.5 * wm,
      w: t < 0.1 ? { [hb]: 0.6, [fb]: 0.4 } : { [hb]: 1 },
      col: (th) => mixc(col, mulc(col, 0.8), Math.max(0, -Math.sin(th)) * 0.2),
      rough: o.rough ?? 0.5,
    });
  }
  // close knuckle end
  rings[rings.length - 1].capOff = L.down.clone().multiplyScalar(0.004 * s);
  loft(geo, rings, { seg: 10, capEnd: true, uvScale: 2 });
  // fingers
  const finger = (base, dir, len, r, ba, bb, isThumb) => {
    const F = frame(dir, L.lat.clone().multiplyScalar(-1));
    const rs = [];
    const N = 6;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const c = base.clone().addScaledVector(dir, len * t);
      let rr = r * lerp(1.0, 0.74, t);
      if (o.knuckle) rr *= 1 + o.knuckle * (gauss((t - 0.46) ** 2, 0.06) + 0.7 * gauss((t - 0.75) ** 2, 0.05));
      if (t === 1) rr *= 0.55;
      const kb = smooth(0.38, 0.52, t);
      const tip = t > 0.8;
      rs.push({
        c, ax: F.ax, az: F.az, rx: rr, rz: rr * 0.88,
        w: i === 0 ? { [ba]: 0.7, [hb]: 0.3 } : { [ba]: 1 - kb, [bb]: kb },
        col: (th) => (tip && Math.cos(th) > 0.3 ? mixc(col, o.nail || [0.75, 0.62, 0.58], 0.6) : col),
        rough: (th) => (tip && Math.cos(th) > 0.3 ? 0.25 : (o.rough ?? 0.5)),
      });
    }
    rs[N].capOff = dir.clone().multiplyScalar(r * 0.4);
    loft(geo, rs, { seg: isThumb ? seg : seg - 1, capEnd: true, uvScale: 2 });
  };
  L.fingers.forEach((f, i) => finger(f.base.clone().addScaledVector(f.dir, -0.008 * s), f.dir, f.len + 0.008 * s, f.r, `f${i}a${S}`, `f${i}b${S}`));
  finger(L.thumb.base, L.thumb.dir, L.thumb.len, L.thumb.r, 'thumba' + S, 'thumbb' + S, true);
  return L;
}

// wedding ring on the left ring finger (gold), goes in the cloth geo (it's an object)
export function buildRing(geo, sp, S = 'L') {
  const L = sp.J['handLayout' + S];
  const f = L.fingers[2];
  const c = f.base.clone().addScaledVector(f.dir, f.len * 0.2);
  const F = frame(f.dir, L.front);
  const rings = [];
  for (let i = 0; i <= 2; i++) rings.push({ c: c.clone().addScaledVector(f.dir, (i - 1) * 0.0035 * sp.s), ax: F.ax, az: F.az, rx: f.r * 1.12 + (i === 1 ? 0.0012 : 0), rz: f.r * 1.05 + (i === 1 ? 0.0012 : 0), w: { [`f2a${S}`]: 1 }, col: [0.75, 0.52, 0.2], rough: 0.18 });
  loft(geo, rings, { seg: 10 });
}

// ---------------------------------------------------------------- feet
/** o: {col, shoe:boolean, inflate, rough, sole:[rgb]} */
export function buildFoot(geo, sp, S, o = {}) {
  const J = sp.J, s = sp.s * (sp.age === 'child' ? 0.9 : 1), sg = S === 'L' ? 1 : -1;
  const ank = J['foot' + S];
  const len = sp.H * 0.15 * (o.shoe ? 1.07 : 1) * (sp.footMul || 1);
  const inf = o.inflate || 0;
  const col = o.col || [0.8, 0.6, 0.5];
  const rings = [];
  const N = 9;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const z = ank.z - 0.055 * s + len * t;
    const hgt = lerp(0.075, 0.026, smooth(0.1, 0.85, t)) * s + inf;
    const wid = (lerp(0.03, 0.05, smooth(0, 0.7, t)) - (t > 0.85 ? (t - 0.85) * 0.12 : 0)) * s + inf;
    const cx = ank.x + sg * lerp(-0.003, 0.012, t) * s * (o.shoe ? 0.5 : 1) - sg * (t > 0.7 ? 0.004 * s : 0);
    const cy = hgt * 0.5 + 0.002;
    rings.push({
      c: V(cx, cy, z), ax: V(1, 0, 0), az: V(0, 1, 0), n: 3,
      rx: wid, rz: hgt * 0.5,
      off: (p) => { if (p.y < 0.004) p.y = 0.004; },
      w: t < 0.15 ? { ['foot' + S]: 0.8, ['shin' + S]: 0.2 } : { ['foot' + S]: 1 },
      col: (th, p) => (o.sole && p.y < 0.016 ? o.sole : col),
      rough: (th, p) => (o.sole && p.y < 0.016 ? 0.8 : (o.rough ?? 0.55)),
    });
  }
  rings[0].capOff = V(0, 0, -0.01 * s);
  rings[N].capOff = V(0, -0.004, 0.012 * s);
  loft(geo, rings, { seg: 12, capStart: true, capEnd: true, uvScale: 2 });
  // ankle connector (bare feet): short tube from shin bottom into foot
  if (!o.shoe && o.ankle !== false) {
    buildLimb(geo, sp, S, 'leg', { t0: 0.9, t1: 1.0, col: () => col, rough: o.rough ?? 0.55, dt: 0.05 });
  }
}

// ---------------------------------------------------------------- head
// Sculpt the head: unit direction d (z forward) -> radius-space point offset relative to head centre.
export function makeFace(sp, f = {}) {
  const R = sp.headR, k = sp.hs;
  const fem = sp.sex === 'f' ? 1 : 0;
  const child = sp.age === 'child' ? 1 : 0;
  const old = sp.age === 'old' ? 1 : 0;
  const gaunt = (f.gaunt ?? 0) + old * 0.6;
  const nose = (f.nose ?? 1) * (child ? 0.65 : 1);
  const brow = (f.brow ?? 1) * (fem ? 0.55 : 1) * (child ? 0.3 : 1);
  const jaw = (f.jaw ?? 1) * (fem ? 0.9 : 1.05);
  const mouthOpen = f.mouthOpen ?? 0;
  const eyeX = 0.355, eyeY = 0.095;
  const sock = (f.socket ?? 1) * (1 + old * 0.35);
  return {
    eyeDir: (sg) => V(sg * eyeX, eyeY, Math.sqrt(1 - eyeX * eyeX - eyeY * eyeY)),
    at(d) {
      const x = d.x, y = d.y, z = d.z;
      const p = V(x * R.x, y * R.y, z * R.z);
      let ao = 0, lip = 0, socket = 0, brw = 0;
      // jaw taper & chin
      if (y < 0) {
        const jt = smooth(0.0, -0.95, y);
        p.x *= 1 - 0.22 * jt * jt * (2 - jaw) * (child ? 0.6 : 1);
        p.y *= 1 - 0.06 * jt;
        p.z += (z > 0 ? 0.006 * k * jt : -0.0) ;
      }
      // back of skull fuller, nape tuck
      if (z < 0) { p.z *= 1 + 0.08 * smooth(0.6, -0.2, y) * (1 - smooth(-0.3, -0.8, y)); p.z *= 1 - 0.35 * smooth(-0.2, -0.85, y) * smooth(0.0, -0.8, z); }
      // temples narrower
      p.x *= 1 - 0.06 * gauss((y - 0.35) ** 2, 0.2) * smooth(0.2, 0.8, z);
      // face flattening
      if (z > 0.45) p.z -= 0.010 * k * smooth(0.45, 1, z) * (1 - Math.min(1, Math.abs(x) * 1.6));
      const fz = Math.max(0, z);
      const add = (dd) => p.addScaledVector(d, dd);
      // eye sockets
      for (const sg of [-1, 1]) {
        const dx = x - sg * eyeX, dy = y - eyeY;
        const g = gauss(dx * dx + dy * dy * 1.6, 0.12) * fz;
        add(-0.017 * k * g * sock);
        socket = Math.max(socket, g);
        // upper lid / brow
        const gb = gauss(dx * dx * 0.7 + (y - 0.27) ** 2 * 6, 0.1) * fz;
        add(0.0055 * k * gb * brow + 0.002 * k * gb);
        brw = Math.max(brw, gb);
        // upper lid hood over the eyeball
        const gl = gauss(dx * dx * 1.4 + ((y - 0.155) ** 2) * 9, 0.06) * fz;
        add(0.0085 * k * gl);
        // lower lid
        const gll = gauss(dx * dx * 1.4 + ((y - 0.035) ** 2) * 9, 0.055) * fz;
        add(0.0045 * k * gll);
        // cheekbones
        const gc = gauss((x - sg * 0.58) ** 2 + (y + 0.06) ** 2 * 1.5, 0.15) * fz;
        add(0.0055 * k * gc * (1 + gaunt * 0.5));
        // sunken cheeks
        const gs = gauss((x - sg * 0.55) ** 2 + (y + 0.36) ** 2, 0.14) * fz;
        add(-0.009 * k * gs * gaunt - 0.002 * k * gs);
        if (gaunt) ao = Math.max(ao, gs * gaunt * 0.5);
        // ears
        const ge = gauss((z + 0.06) ** 2 * 1.2 + (y - 0.02) ** 2 * 0.5, 0.09) * smooth(0.85, 0.99, Math.abs(x)) * (x * sg > 0 ? 1 : 0);
        add(0.016 * k * ge * (child ? 1.1 : 1));
        // nostril wings
        const gn = gauss((x - sg * 0.085) ** 2 + (y + 0.2) ** 2, 0.045) * fz;
        add(0.006 * k * gn * nose);
      }
      // nose ridge
      if (z > 0.5 && y > -0.32 && y < 0.25) {
        const tpos = smooth(0.24, -0.15, y) * (1 - smooth(-0.15, -0.3, y));
        const h = (0.004 + 0.024 * tpos) * nose;
        const wid = 0.055 + 0.05 * tpos;
        add(k * h * gauss(x * x, wid) * smooth(0.5, 0.85, z));
      }
      // nostril shadow
      const gnh = gauss(x * x * 4 + (y + 0.235) ** 2 * 6, 0.05) * fz;
      // mouth
      const my = -0.42 - mouthOpen * 0.03;
      const gu = gauss(x * x * 0.9 + ((y - (my + 0.045)) ** 2) * 6, 0.07) * fz;
      const gd = gauss(x * x * 0.9 + ((y - (my - 0.05 - mouthOpen * 0.06)) ** 2) * 6, 0.07) * fz;
      add(0.0055 * k * gu * (fem ? 1.15 : 1) + 0.006 * k * gd * (fem ? 1.15 : 1));
      const gm = gauss(x * x * 0.8 + ((y - my) ** 2) * 30 / (1 + mouthOpen * 25), 0.07) * fz;
      add(-(0.004 + mouthOpen * 0.02) * k * gm);
      lip = Math.max(gu, gd) * (1 - gm);
      // chin
      const gch = gauss(x * x * 1.5 + (y + 0.76) ** 2, 0.14) * fz;
      add(0.006 * k * gch * jaw);
      // under chin AO
      if (y < -0.6 && z < 0.5) ao = Math.max(ao, smooth(-0.6, -0.95, y) * 0.6);
      ao = Math.max(ao, socket * 0.9 * sock, gnh * 0.8, gm * (0.7 + mouthOpen * 0.3));
      return { p, ao, lip, socket, brow: brw };
    },
  };
}

/** head + eyes into skin geo. o: {skin, lips, eyes:'normal'|'hollow'|'milky'|'dark', res, socketDark, stubble, cheekFlush} */
export function buildHead(geo, sp, face, o = {}) {
  const J = sp.J, C = J.headC;
  const nu = o.resU || 28, nv = o.resV || 22;
  const skin = o.skin || [0.6, 0.42, 0.33];
  const lips = o.lips || mixc(skin, [0.45, 0.2, 0.2], 0.35);
  const sDark = o.socketDark ?? 0.7;
  const start = geo.count;
  grid(geo, nu, nv, (u, v) => {
    const th = v * Math.PI, ph = (u - 0.5) * TAU;
    const d = V(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th));
    const F = face.at(d);
    const p = F.p.add(C);
    // weights: neck for lower back
    const kn = smooth(-0.45, -0.95, d.y);
    const w = kn > 0 ? { head: 1 - kn * 0.6, neck: kn * 0.6 } : { head: 1 };
    let c = skin.slice();
    if (o.cheekFlush) { const g = gauss((Math.abs(d.x) - 0.55) ** 2 + (d.y + 0.15) ** 2, 0.15) * Math.max(0, d.z); c = mixc(c, o.cheekFlush, g * 0.5); }
    c = mixc(c, lips, F.lip * 0.8);
    if (o.stubble) { const g = smooth(-0.15, -0.5, d.y) * Math.max(0, d.z + 0.3) * (1 - F.lip); c = mixc(c, o.stubble, g * 0.55); }
    c = mulc(c, 1 - F.ao * sDark);
    return { p, w, col: c, uv: [u, v * 0.5], rough: 0.5 - F.lip * 0.15 - F.socket * 0.15 + (o.wet ? -0.18 : 0) };
  }, { outward: C });
  const gridEnd = geo.count;
  // the sphere poles are degenerate but hidden (top under hair, bottom inside the neck)
  // brows + upper lash line: without them a face reads as a mannequin (ghosts get none: wrongness)
  const brow = o.brows === undefined ? (o.eyes && o.eyes !== 'normal' ? null : [0.022, 0.018, 0.016]) : o.brows;
  if (brow) {
    const onFace = (x, y, out) => { const d = V(x, y, Math.sqrt(Math.max(0.05, 1 - x * x - y * y))).normalize(); return face.at(d).p.addScaledVector(d, out * sp.hs).add(C); };
    const fem = sp.sex === 'f', child = sp.age === 'child';
    for (const sg of [-1, 1]) {
      const bp = [];
      for (let i = 0; i <= 7; i++) { // from the outer end (+x side first so the strip faces out)
        const t = i / 7, x = sg > 0 ? lerp(0.6, 0.12, t) : lerp(-0.12, -0.6, t);
        const ax = Math.abs(x);
        bp.push(onFace(x, 0.255 + (fem ? 0.035 : 0.02) * Math.sin(smooth(0.6, 0.12, ax) * Math.PI) * 1.1 - 0.02 * smooth(0.35, 0.6, ax) - (o.browSad ? 0.05 * smooth(0.3, 0.12, ax) * -1 : 0), 0.0035));
      }
      if (!o.paintBrows) ribbon(geo, bp, { across: 2, width: (t) => { const ax = sg > 0 ? lerp(0.6, 0.12, t) : lerp(0.12, 0.6, t); return (fem || child ? 0.0062 : 0.0092) * sp.hs * (0.55 + 0.45 * smooth(0.62, 0.2, ax)); }, side: () => V(0, 1, 0), w: { head: 1 }, col: (t, a) => mulc(brow, 0.8 + 0.4 * a), rough: 0.75 });
      // lash line hugging the top of the eye slit
      const ex = sg * 0.355, lp = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6, x = sg > 0 ? lerp(ex + 0.13, ex - 0.12, t) : lerp(ex + 0.12, ex - 0.13, t); const k = 1 - ((x - ex) / 0.13) ** 2; lp.push(onFace(x, 0.095 + 0.058 * Math.max(0, k), 0.0012)); }
      ribbon(geo, lp, { across: 2, width: (t) => 0.005 * sp.hs * (0.4 + 0.6 * Math.sin(t * Math.PI)), side: () => V(0, 1, 0), w: { head: 1 }, col: [0.012, 0.01, 0.009], rough: 0.6 });
    }
  }
  // eyes
  if (o.eyes !== 'hollow') {
    for (const sg of [-1, 1]) {
      const ed = face.eyeDir(sg).normalize();
      // base ellipsoid point (pre-sculpt)
      const surf = V(ed.x * sp.headR.x, ed.y * sp.headR.y, ed.z * sp.headR.z);
      const er = 0.0112 * sp.hs * (sp.age === 'child' ? 1.08 : 1);
      const ec = surf.addScaledVector(ed, -(0.0195 * sp.hs) + er * 0.1).add(C); // set back under the lids, not goggling
      const fwd = V(sg * 0.05, 0.0, 1).normalize();
      const iris = o.eyes === 'milky' ? [0.26, 0.27, 0.26] : o.eyes === 'dark' ? [0.005, 0.005, 0.005] : (o.iris || [0.05, 0.03, 0.02]);
      const white = o.eyes === 'dark' ? [0.01, 0.01, 0.01] : (o.white || (o.eyes === 'milky' ? [0.17, 0.17, 0.155] : [0.2, 0.175, 0.15]));
      // eyelids: only an almond-shaped slit of the eyeball shows; the rest is lid skin (a little darker)
      const lidCol = mulc(skin, 0.62 * (1 - 0.4 * sDark));
      const open = (o.eyeOpen ?? 0.85) * 0.86;
      grid(geo, 14, 11, (u, v) => {
        const th = v * Math.PI, ph = u * TAU;
        const dd = V(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th));
        const a = dd.dot(fwd);
        const lx = (dd.x - fwd.x * a) * sg, ly = dd.y;     // lateral (+ = outer corner), vertical
        const halfH = (0.42 - 0.05 * lx) * open * Math.max(0, 1 - Math.pow(Math.abs(lx) / 0.86, 2.2)) - 0.04;
        const inSlit = a > 0 && ly < halfH && ly > -halfH * 0.75;
        let c, rough = 0.06, r = er;
        if (!inSlit) { c = lidCol; rough = 0.45; r = er * 1.08; }
        else {
          const dz = Math.min(halfH - ly, ly + halfH * 0.75);
          c = a > 0.8 ? (a > 0.93 && o.eyes !== 'milky' ? [0.004, 0.004, 0.004] : iris) : white;
          c = mulc(c, 0.45 + 0.55 * smooth(0.0, 0.12, dz));   // lash-line shadow
        }
        return { p: ec.clone().addScaledVector(dd, r), w: { head: 1 }, col: c, rough, uv: [0.0, 0.25] };
      }, { wrapU: true, outward: ec });
    }
  }
  // brows, lashes, eyeballs: sample a plain texel (the back of the head) of the face albedo / normal maps
  for (let i = gridEnd; i < geo.count; i++) { geo.uv[i * 2] = 0.0; geo.uv[i * 2 + 1] = 0.25; }
  return { start, end: geo.count, look: { eyes: o.eyes || 'normal', brows: !!brow } };
}

export function buildNeck(geo, sp, o = {}) {
  const J = sp.J, s = sp.s;
  const r = (o.r || 0.052) * sp.ws / s * s * (sp.sex === 'f' ? 0.86 : 1) * (sp.age === 'child' ? 0.72 : 1) * (o.thin || 1);
  const y0 = J.neckBaseY - 0.03 * s, y1 = J.chin + sp.J.headH * 0.32;
  const rings = [];
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const y = lerp(y0, y1, t);
    rings.push({ c: V(0, y, lerp(-0.012, J.headC.z - 0.02 * s, t)), ax: V(1, 0, 0), az: V(0, 0, 1), rx: r * lerp(1.25, 0.95, t), rz: r * lerp(1.05, 0.95, t),
      w: t < 0.3 ? { chest: 0.5 - t, neck: 0.5 + t } : t > 0.75 ? { neck: 0.5, head: 0.5 } : { neck: 1 }, col: o.col || [0.6, 0.45, 0.35], rough: o.rough ?? 0.5 });
  }
  loft(geo, rings, { seg: 12, uvScale: 2 });
}

// ---------------------------------------------------------------- skirts / coats / drapes
/** generic hanging tube. o: {yTop, yHem, rTop:[x,z], rHem:[x,z], zc, folds, foldDepth, col(th,t,p), rough, sway(t), seg, rings, legWeight, hemJag, arc, wTop} */
export function buildSkirt(geo, sp, o) {
  const N = o.rings || 10;
  const rnd = rng(o.seed || 7);
  const phases = Array.from({ length: 6 }, () => rnd() * TAU);
  const rings = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = lerp(o.yTop, o.yHem, t);
    const e = Math.pow(t, o.flarePow || 1.3);
    const rx = lerp(o.rTop[0], o.rHem[0], e), rz = lerp(o.rTop[1], o.rHem[1], e);
    const zc = typeof o.zc === 'function' ? o.zc(t) : (o.zc || 0);
    rings.push({
      c: V(0, y, zc), ax: V(1, 0, 0), az: V(0, 0, 1), n: o.n || 2.2,
      r: (th) => {
        const fd = (o.foldDepth || 0) * smooth(0, 0.6, t + 0.15);
        const fold = fd * (Math.sin(th * (o.folds || 7) + phases[0] + t * 1.2) * 0.6 + Math.sin(th * (o.folds || 7) * 2.1 + phases[1]) * 0.25 + vnoise(th * 3, t * 4, 3.3) * 0.5);
        const jag = (o.hemJag || 0) * smooth(0.8, 1, t) * vnoise(th * 5, 2, 9);
        return [rx + fold + jag * 0, rz + fold + jag * 0];
      },
      off: (p, th) => {
        if (o.hemJag) p.y += o.hemJag * smooth(0.75, 1, t) * (vnoise(th * 4.3, 1.1, 5.2) + 0.4);
        if (o.off) o.off(p, th, t);
      },
      w: (th, p) => {
        if (o.w) return o.w(th, t, p);
        const side = Math.sin(th);
        const lw = (o.legWeight ?? 0.4) * smooth(0.05, 1, t);
        const S = side >= 0 ? 'L' : 'R';
        const k = lw * smooth(0.0, 0.8, Math.abs(side) * 0.6 + Math.abs(Math.cos(th)) * 0.6);
        const top = o.wTop || 'hips';
        // below the knee the shin pulls a little
        const yk = sp.J.kneeY;
        const ks = p.y < yk ? smooth(yk, yk - 0.25, p.y) * 0.4 : 0;
        return { [top]: 1 - k, ['thigh' + S]: k * (1 - ks), ['shin' + S]: k * ks };
      },
      col: (th, p) => (o.col ? o.col(th, t, p) : [1, 1, 1]),
      rough: (th, p) => (typeof o.rough === 'function' ? o.rough(th, t, p) : (o.rough ?? 0.7)),
      sway: (th) => (typeof o.sway === 'function' ? o.sway(t, th) : (o.sway ?? t * 0.8)),
    });
  }
  return loft(geo, rings, { seg: o.seg || 28, uvScale: 3, arc: o.arc });
}

// ---------------------------------------------------------------- hair
/**
 * style: 'short'|'long'|'bun'|'plaits'|'boy'|'thin_old'|'ponytail'|'over_face'|'none'
 * o: {col, rough, len, seed, count, wet}
 */
export function buildHair(geo, sp, face, style, o = {}) {
  if (style === 'none') return;
  const J = sp.J, C = J.headC, R = sp.headR, s = sp.s;
  const rnd = rng(o.seed || 5);
  const col = o.col || [0.02, 0.018, 0.016];
  const rough = o.rough ?? (o.wet ? 0.3 : 0.58);
  const lift = (o.thick || 0.0095) * sp.hs;
  // hairline (angle from top) by longitude phi (0 front, pi back)
  const front = style === 'boy' || style === 'short' ? 0.36 : style === 'thin_old' ? 0.40 : 0.33;
  const hairline = (ph) => {
    const a = Math.abs(ph) / Math.PI; // 0 front .. 1 back
    return Math.PI * lerp(front, 0.74, smooth(0.05, 0.95, a)) - (a > 0.3 && a < 0.62 ? 0.10 * Math.sin((a - 0.3) / 0.32 * Math.PI) : 0) * Math.PI * 0.4;
  };
  const sparse = style === 'thin_old';
  const capCol = (u, v) => {
    const n = vnoise(u * 40, v * 10, 1);
    let c = mulc(col, 1 + n * 0.25);
    if (sparse) c = mixc(c, o.scalp || [0.5, 0.42, 0.38], 0.35 + 0.25 * n);
    return c;
  };
  // cap
  const nu = 24, nv = 9;
  grid(geo, nu, nv, (u, v) => {
    const ph = (u - 0.5) * TAU;
    const hl = hairline(ph) + (style === 'boy' ? 0.06 * vnoise(u * 18, 1, 2) : 0.02 * vnoise(u * 18, 1, 2));
    const th = v * hl;
    const d = V(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th));
    const F = face.at(d);
    const clump = 0.0035 * sp.hs * (vnoise(u * 30, v * 6, 4) + 0.5 * vnoise(u * 70, v * 14, 9)) * (1 - 0.7 * smooth(0.75, 1, v));
    const p = F.p.addScaledVector(d, lift * (1 - 0.6 * smooth(0.7, 1, v)) + clump + (style === 'bun' || style === 'ponytail' || style === 'plaits' ? 0 : 0.004 * sp.hs)).add(C);
    // wet fringe sticks down on the forehead for boys
    return { p, w: { head: 1 }, col: capCol(u, v), rough, uv: [u, v] };
  }, { wrapU: true, outward: C });
  const headPt = (ph, th, extra = 0) => {
    const d = V(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th));
    return face.at(d).p.addScaledVector(d, lift + extra).add(C);
  };
  const strand = (pts, width, ww) => ribbon(geo, pts, {
    width: (t) => width * (1 - 0.6 * t), side: (t, p, dir) => {
      const out = p.clone().sub(C); out.y = 0; return new THREE.Vector3(-out.z, 0, out.x).normalize();
    },
    normal: (t, p) => { const out = p.clone().sub(C); out.y *= 0.3; return out.normalize(); },
    w: ww, col: (t) => mulc(col, 1.0 + (rnd() - 0.5) * 0.3 - t * 0.1), rough, sway: (t) => t * 0.5 * (o.swayK ?? 1),
  });
  const shoulderY = J.shoulderY;
  const backZ = (y) => {
    const u = clamp((y - J.crotchY) / (J.neckBaseY - J.crotchY), 0, 1);
    const P = torsoAt(sp, u);
    return P.z - P.d - 0.012 * s - (o.overCoat || 0);
  };
  const longStrands = (count, len, fromBack, faceCover) => {
    for (let i = 0; i < count; i++) {
      const a = fromBack ? lerp(-1, 1, (i + rnd() * 0.6) / count) : o.sideSpread ? (i % 2 ? 1 : -1) * (o.sideSpread === 'wide' ? 1.0 + rnd() * 0.35 : 0.38 + rnd() * 0.4) : (rnd() - 0.5) * 0.6;
      const ph = fromBack ? Math.PI + a * Math.PI * 0.62 : a;
      const th0 = (fromBack ? 0.55 : 0.18) * Math.PI + rnd() * 0.12;
      const pts = [];
      const L = len * (0.85 + rnd() * 0.3);
      const M = 9;
      let p = headPt(ph, th0, 0.004 * sp.hs);
      const root = p.clone();
      for (let k = 0; k <= M; k++) {
        const t = k / M;
        const y = root.y - L * t;
        // follow the head surface while above the jaw, then hang
        let q;
        const thk = th0 + (Math.PI * 0.82 - th0) * Math.min(1, t * 2.6);
        if (o.up) {
          q = root.clone(); q.y += L * t * 1.1; q.x += Math.sin(ph) * t * 0.05 * s; q.z += Math.cos(ph) * t * 0.05 * s;
          if (t > 0) q.addScaledVector(q.clone().sub(C).setY(0).normalize(), 0.01 * s * Math.min(1, t * 4));
        } else if (y > J.chin - 0.01) q = headPt(ph, Math.min(thk, Math.PI * 0.8), 0.006 * sp.hs + t * 0.01);
        else {
          q = V(root.x * lerp(1, 0.75, t) + Math.sin(ph) * 0.02 * s, y, 0);
          if (faceCover) q.z = C.z + R.z * 0.98 + 0.012 * s + (rnd() - 0.5) * 0.006;
          else if (Math.cos(ph) < -0.2) q.z = Math.min(backZ(y), root.z);
          else { // side strands fall over shoulders/chest
            const u = clamp((y - J.crotchY) / (J.neckBaseY - J.crotchY), 0, 1); const P = torsoAt(sp, u);
            q.x = Math.sign(root.x || 1) * Math.max(Math.abs(q.x), y < shoulderY + 0.02 ? Math.min(P.w * 0.7, Math.abs(q.x) + 0.04 * s) : Math.abs(q.x));
            q.z = y < shoulderY ? P.z + P.d * 0.2 : root.z * 0.6;
          }
          if (y > shoulderY && !faceCover) q.z = lerp(root.z, q.z, 0.6);
        }
        q.x += (vnoise(i * 3.1, t * 3, 1) * 0.012) * s;
        pts.push(q);
      }
      strand(pts, (o.strandW || 0.034) * s * (0.7 + rnd() * 0.6), (t, p) => {
        if (p.y > J.chin) return { head: 1 };
        const k = smooth(J.chin, shoulderY - 0.05, p.y);
        return { head: 1 - k, chest: k };
      });
    }
  };
  if (style === 'long' || style === 'over_face') {
    longStrands(o.count || 26, o.len || 0.48 * s, true, false);
    longStrands(o.sideCount ?? 6, (o.len || 0.48 * s) * 0.8, false, style === 'over_face');
    if (style === 'over_face') longStrands(8, (o.len || 0.48 * s) * 0.75, false, true);
  } else if (style === 'bun' || style === 'ponytail') {
    // bun at the back
    const bc = headPt(Math.PI, Math.PI * (style === 'bun' ? 0.62 : 0.55), 0.02 * sp.hs);
    const br = 0.032 * sp.hs;
    grid(geo, 12, 8, (u, v) => {
      const th = v * Math.PI, ph = u * TAU;
      const d = V(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th));
      const p = bc.clone().add(V(d.x * br * 1.15, d.y * br * 0.9, d.z * br * 0.8 - 0.01 * sp.hs)).addScaledVector(d, 0.004 * vnoise(u * 20, v * 9, 2));
      return { p, w: { head: 1 }, col: capCol(u, v), rough };
    }, { wrapU: true, outward: bc });
    if (style === 'ponytail') longStrands(10, o.len || 0.3 * s, true, false);
    // a few loose wet strands at the temples
    for (const sg of [-1, 1]) {
      const pts = [];
      const r0 = headPt(sg * 0.9, 0.42 * Math.PI, 0.003);
      for (let k = 0; k <= 6; k++) { const t = k / 6; const q = headPt(sg * (0.9 + t * 0.35), (0.42 + t * 0.32) * Math.PI, 0.004 + t * 0.004); pts.push(q); }
      strand(pts, 0.012 * s, { head: 1 });
    }
  } else if (style === 'plaits') {
    for (const sg of [-1, 1]) {
      const st = headPt(Math.PI - sg * 1.6, 0.66 * Math.PI, 0.01);
      const rings = [];
      const L = o.len || 0.32 * s;
      for (let k = 0; k <= 12; k++) {
        const t = k / 12;
        const y = st.y - L * t;
        const c = V(st.x * lerp(1, 1.25, smooth(0, 0.4, t)), y, y < J.chin ? Math.min(st.z, backZ(y) + 0.03 * s) : st.z);
        rings.push({ c, ax: V(1, 0, 0), az: V(0, 0, 1), rx: 0.016 * s * (1 - 0.4 * t) * (0.85 + 0.3 * Math.abs(Math.sin(t * 40))), rz: 0.014 * s * (1 - 0.4 * t), w: y > J.chin ? { head: 1 } : { head: 0.4, chest: 0.6 },
          col: t > 0.9 ? (o.ribbon || [0.5, 0.03, 0.03]) : mulc(col, 0.9 + 0.2 * Math.abs(Math.sin(t * 40))), rough, sway: t * 0.4 });
      }
      loft(geo, rings, { seg: 8, capEnd: true });
    }
  } else if (style === 'thin_old') {
    longStrands(o.count || 16, o.len || 0.22 * s, true, false);
    // stringy wet strands stuck across the forehead/face
    for (let i = 0; i < (o.faceStrands ?? 6); i++) {
      const ph0 = (rnd() - 0.5) * 1.2, pts = [];
      for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(headPt(ph0 + (rnd() - 0.5) * 0.08 + t * ph0 * 0.3, (0.3 + t * (0.32 + rnd() * 0.12)) * Math.PI, 0.0025)); }
      strand(pts, 0.007 * s, { head: 1 });
    }
  } else if (style === 'boy') {
    // wet fringe clumps on forehead
    for (let i = 0; i < 7; i++) {
      const ph0 = (i / 6 - 0.5) * 1.3, pts = [];
      for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(headPt(ph0 + t * 0.05 * Math.sign(ph0), (0.28 + t * (0.12 + 0.05 * rnd())) * Math.PI, 0.004)); }
      strand(pts, 0.022 * s, { head: 1 });
    }
  }
}

// ---------------------------------------------------------------- veil (Mourner)
/** wet black cloth over the head, clinging to the face, falling onto the shoulders. */
export function buildVeil(geo, sp, face, o = {}) {
  const J = sp.J, C = J.headC, R = sp.headR, s = sp.s;
  const col = o.col || [0.0065, 0.0065, 0.007];
  const nu = o.nu || 36, nv = o.nv || 26;
  const bottom = J.shoulderY - (o.drop ?? 0.2) * s;
  const rnd = rng(o.seed || 9);
  const ph0 = rnd() * TAU;
  const open = o.open || 0;
  // a loose shroud falls straight from the widest part of the skull: below the ears it never tucks in to the neck
  const hang = (p, ph, th, front) => {
    if (!o.loose || th < Math.PI * 0.45) return p;
    const k = smooth(Math.PI * 0.45, Math.PI * 0.72, th) * (1 - smooth(0.3, 0.85, front));
    const rx = p.x - C.x, rz = p.z - C.z;
    const hx = Math.sin(ph) * R.x * 1.16, hz = Math.cos(ph) * R.z * 1.1 - (front < 0 ? 0.01 * sp.hs : 0);
    if (rx * rx + rz * rz < hx * hx + hz * hz) { p.x = C.x + lerp(rx, hx, k); p.z = C.z + lerp(rz, hz, k); }
    return p;
  };
  // part: null = one wrapped sheet; 'back' / 'face' / 'curtain' = the shroud split in three so the face panel
  // can be lifted (veil bone) without dragging a stretched strip of cloth across the face
  const cell = (ph, u, v, part) => {
    const front = Math.cos(ph);
    // vertical parameter: 0 crown .. 0.55 chin level .. 1 bottom
    const vh = 0.58;
    let p, d;
    const fold = (amp) => amp * (Math.sin(ph * 9 + ph0 + v * 2) * 0.5 + Math.sin(ph * 15.3 + v * 5) * 0.25 + vnoise(ph * 2.5, v * 6, 1.3) * 0.6);
    if (v <= vh) {
      const th = (v / vh) * Math.PI * 0.80;
      d = V(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th));
      const F = face.at(d);
      const loose = o.loose ?? 1;
      const gap = lerp(0.016 + 0.022 * loose, 0.0045, smooth(0.25, 0.95, front)) * sp.hs + Math.max(0, d.z) * 0.002 + (0.011 + 0.012 * loose) * sp.hs * smooth(0.22, 0.6, d.y) + 0.014 * loose * sp.hs * smooth(-0.1, -0.7, d.y) * (1 - smooth(0.2, 0.8, front)) + 0.006 * sp.hs * smooth(-0.15, -0.35, d.y) * smooth(0.5, 0.9, front); // lips/chin never poke through
      // the wet cloth is pulled tight over brow, nose and cheekbones but bridges the hollows: blend the sculpted
      // face with the plain ellipsoid (whichever sticks out more), so eyes/sockets never poke through
      const base = V(d.x * R.x, d.y * R.y, d.z * R.z);
      // eye sockets are bridged; nose, brow, lips and the open mouth still press through the wet cloth
      const sockK = smooth(0.25, 0.7, F.socket || 0);
      // cloth bridges the face's small forms: press a blurred face (tents over the nose instead of a hard ridge),
      // but never sink below the skin
      let Fb = F.p;
      if (o.press != null && d.z > 0.3) {
        const e = 0.075, at = (x, y) => face.at(V(d.x + x, d.y + y, d.z).normalize()).p;
        Fb = F.p.clone().add(at(e, 0)).add(at(-e, 0)).add(at(0, e)).add(at(0, -e)).multiplyScalar(0.2);
        if (Fb.length() < F.p.length() * 0.992) Fb.setLength(F.p.length() * 0.992);
      }
      const fp = Fb.length() > base.length() ? base.clone().lerp(Fb, o.press ?? 1) : F.p.clone().lerp(base, (0.12 + 0.42 * sockK) * smooth(0.4, 0.9, front));
      // creases: the soaked cloth is dragged down by its own weight from the brow and pulls into the mouth
      const crease = 0.0028 * sp.hs * Math.sin(ph * 23 + 3.0 * Math.sin(v * 9 + ph0)) * smooth(0.25, 0.8, v / vh) * (0.4 + 0.6 * vnoise(ph * 4, v * 7, 2.2));
      p = fp.addScaledVector(d, gap + crease + fold((0.006 + 0.008 * (o.loose ?? 1)) * smooth(0.15, 1, v / vh) * (1 - 0.6 * smooth(0.6, 0.95, front)))).add(C);
      // face front: bridge over the eye sockets (cloth doesn't go all the way in)
      if (front > 0.6 && d.y > -0.1 && d.y < 0.3) p.addScaledVector(d, 0.005 * smooth(0.6, 0.95, front) * gauss((d.y - 0.1) ** 2, 0.12));
      hang(p, ph, th, front);
    } else {
      const t = (v - vh) / (1 - vh);
      // start ring = chin-level ring of the head part
      const th = Math.PI * 0.80;
      d = V(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th));
      const startP = hang(face.at(d).p.addScaledVector(d, 0.008 * sp.hs).add(C), ph, th, front);
      const y = lerp(startP.y, bottom, t);
      // target: drape over shoulders (wide at sides), straight down at front
      const u2 = clamp((y - J.crotchY) / (J.neckBaseY - J.crotchY), 0, 1);
      const P = torsoAt(sp, u2);
      const sw = (o.coatInflate || 0.06) + 0.012 * s + 0.04 * s * (o.loose || 0) * Math.max(0, front);
      const tx = Math.sin(ph) * lerp(R.x * (o.loose ? 1.05 : 0.8), (P.w + sw) * 1.06, smooth(0, 0.55, t));
      const tz = (front > 0 ? lerp(startP.z, P.z + (P.d + sw) * 1.05, smooth(0.0, 0.8, t)) * (0.4 + 0.6 * front) + startP.z * 0 : lerp(startP.z, P.z - (P.d + sw) * 1.02, smooth(0, 0.7, t)) * (-front) ) ;
      const fx = front > 0 ? lerp(startP.x, tx, smooth(0, 0.6, t)) : lerp(startP.x, tx, smooth(0, 0.6, t));
      p = V(fx, y, front > 0 ? Math.max(tz, startP.z * (1 - t)) : tz);
      if (front > 0.2) p.z = lerp(startP.z, Math.max(P.z + P.d + sw + 0.01, startP.z + 0.012 * t), smooth(0, 1, t)) ;
      const radial = V(Math.sin(ph), 0, Math.cos(ph));
      p.addScaledVector(radial, fold((0.012 + 0.01 * (o.loose ?? 0)) * s * (0.4 + t)));
      // a shroud, not a hood: from the chin it falls over the shoulders, clear of the arms, then hangs
      // straight down in heavy vertical folds; in front it drops like a curtain from the face
      if (o.flare) {
        const Pc = torsoAt(sp, 0.86);
        const ex = J.shW + 0.075 * s + o.flare * s * smooth(0.25, 1, t);
        const ez = Pc.d + 0.06 * s + o.flare * 0.4 * s * smooth(0.25, 1, t);
        const kS = smooth(0.0, 0.3, t); // over the shoulders quickly
        const envX = Math.sin(ph) * ex, envZ = Pc.z + Math.cos(ph) * ez;
        const hx = lerp(startP.x, envX, kS);
        let hz = lerp(startP.z, envZ, kS);
        const kF = smooth(0.0, 0.6, front); // curtain from the chin (blended: no seam at its edge)
        if (kF > 0) hz = lerp(hz, Math.max(hz, lerp(startP.z, envZ, smooth(0.0, 0.9, t)), P.z + (P.d + (o.coatInflate || 0.06) + 0.01 * s) * front), kF);
        p = V(hx, y, hz);
        p.addScaledVector(radial, smooth(0.1, 0.6, t) * s * (0.022 * Math.sin(ph * 6 + ph0 * 2 + 0.4 * Math.sin(t * 5)) + 0.012 * Math.sin(ph * 13.3 + 1.3) + 0.012 * vnoise(ph * 2.2, t * 3, 5.5)));
      }
      p.y += (o.hemJag ?? 0.05) * s * smooth(0.7, 1, t) * (vnoise(ph * 3.3, 7.1, 2) + 0.3);
    }
    // weights: front face panel -> veil bone (for lifting); rest head/neck/chest
    let w;
    const vf = smooth(0.15, 0.55, front);
    if (part) {
      const t = v <= vh ? 0 : (v - vh) / (1 - vh), kc = smooth(0.1, 0.6, t);
      const kv = part === 'face' ? smooth(0.12, 0.35, v) : 0;
      w = v <= vh ? (kv > 0 ? { head: 1 - kv, veil: kv } : { head: 1 }) : { head: 1 - kc, chest: kc };
    } else if (open) {
      w = v <= vh ? { head: 1 } : { head: 1 - smooth(0.6, 0.75, v), chest: smooth(0.6, 0.75, v) };
    } else if (v <= vh) {
      const kv = vf * smooth(0.12, 0.35, v);
      w = kv > 0 ? { head: 1 - kv, veil: kv } : { head: 1 };
    } else {
      const t = (v - vh) / (1 - vh);
      const kc = smooth(0.1, 0.6, t);
      const kv = vf * (1 - smooth(0.1, 0.5, t));
      w = { head: (1 - kc) * (1 - kv), veil: kv, chest: kc * (1 - kv) };
    }
    const wetSpot = 0.5 + 0.5 * vnoise(ph * 4, v * 8, 4.2);
    const c = mulc(col, 0.75 + 0.35 * wetSpot);
    const c2 = o.colFn ? o.colFn(u, v, c) : c;
    return { p, w, col: c2, rough: o.rough ?? lerp(0.62, 0.3, smooth(0.6, 0.95, wetSpot)) + (v <= vh ? 0.15 * smooth(0.5, 0.9, front) : 0), sway: v > vh ? (v - vh) * 0.9 : 0.02, uv: [u * 3, v * 3] };
  };
  const vh = 0.58;
  if (o.split && !open) {
    const A = o.split, nf = Math.max(6, Math.round(nu * A / Math.PI)), nvF = Math.round(nv * vh);
    grid(geo, nu - nf, nv, (u, v) => cell(lerp(A, TAU - A, u), u, v, 'back'), { outward: C });
    grid(geo, nf, nvF, (u, v) => cell(lerp(-A, A, u), u, v * vh, 'face'), { outward: C });
    grid(geo, nf, nv - nvF, (u, v) => cell(lerp(-A, A, u), u, lerp(vh, 1, v), 'curtain'), { outward: C });
  } else grid(geo, nu, nv, (u, v) => cell(open ? lerp(open, TAU - open, u) : (u - 0.5) * TAU, u, v, null), { wrapU: !open, outward: C });
}

export { SIDES };
