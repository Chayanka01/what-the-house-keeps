// CHARS — character recipes: who wears what, how they stand.
import * as THREE from 'three';
import { Geo, loft, grid, ribbon, clamp, lerp, smooth, gauss, rng, vnoise, fbm, TAU, mixc, mulc, hex } from './geo.js';
import {
  makeSpec, buildSkeleton, makeFace, buildHead, buildNeck, buildHand, buildFoot, buildTorso, buildLimb,
  buildSkirt, buildHair, buildVeil, buildRing, torsoAt, uToY, yToU,
} from './body.js';
import { makeCharMaterial, skinNormal, clothNormal, skinAlbedo, cfg } from './materials.js';
import { P, add, curl } from './anim.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const nz = (p, f = 9, o = 0) => vnoise(p.x * f + o, p.y * f, p.z * f);
const vary = (c, p, a = 0.15, f = 9) => mulc(c, 1 + a * nz(p, f));
const wetDark = (c, p, k = 0.35) => mulc(c, 1 - k * Math.max(0, nz(p, 4, 3.3)));

// ---------------------------------------------------------------- assembly
function assemble(spOpts, fig, fn, mat = {}) {
  const sp = makeSpec(spOpts);
  const rig = buildSkeleton(sp);
  const skin = new Geo(rig.index), cloth = new Geo(rig.index);
  const face = makeFace(sp, fig.face || {});
  const ctx = { sp, rig, skin, cloth, face, fig, extras: [], drips: null, inner: null, head: null };
  fn(ctx);
  // non-head skin UVs into the bottom half of the skin normal map
  if (ctx.head) {
    const uv = skin.uv;
    for (let i = 0; i < skin.count; i++) {
      if (i >= ctx.head.start && i < ctx.head.end) continue;
      const u = uv[i * 2], v = uv[i * 2 + 1];
      uv[i * 2] = u - Math.floor(u); uv[i * 2 + 1] = 0.52 + 0.46 * (v * 0.5 - Math.floor(v * 0.5));
    }
  }
  // skin is never plastic: pull roughness toward 0.62 (wet skin stays a little glossier)
  for (let i = 0; i < skin.rough.length; i++) skin.rough[i] = lerp(skin.rough[i], 0.64, 0.5);
  // cloth is never latex: under a torch held at the eye, low roughness reads as vinyl/plastic streaks.
  // Wet cloth keeps a soft sheen (0.38+), dry cloth stays matte.
  for (let i = 0; i < cloth.rough.length; i++) cloth.rough[i] = lerp(cloth.rough[i], 0.72, 0.38);
  // apparitions (the dead): drained colour, a grey-green cast, darker and damp toward the hem
  if (mat.apparition) {
    const k = mat.apparition;
    for (const g of [skin, cloth]) {
      const c = g.col, P = g.pos;
      for (let i = 0; i < c.length; i += 3) {
        const l = c[i] * 0.3 + c[i + 1] * 0.55 + c[i + 2] * 0.15;
        const low = 1 - 0.35 * k * smooth(0.6 * sp.s, 0.0, P[i + 1]);
        c[i] = lerp(c[i], l * 0.92, k) * (1 - 0.18 * k) * low;
        c[i + 1] = lerp(c[i + 1], l * 1.0, k) * (1 - 0.18 * k) * low;
        c[i + 2] = lerp(c[i + 2], l * 1.04, k) * (1 - 0.18 * k) * low;
      }
    }
  }
  const old = sp.age === 'old' || mat.oldSkin;
  const look = ctx.head?.look;
  const albedo = look ? skinAlbedo({ fem: sp.sex === 'f', old, child: sp.age === 'child', ghost: !!(fig.ghost || mat.apparition || fig.mourner || mat.deadFace || /hollow|dark|milky/.test(look.eyes)), brows: look.brows, mouthOpen: fig.face?.mouthOpen || 0, gaunt: fig.face?.gaunt || 0, tier: cfg.tier }) : null;
  const skinMat = makeCharMaterial('skin', { map: albedo, normalMap: skinNormal(old), normalScale: mat.skinNormal ?? (old ? 0.9 : 0.45), sss: mat.sss || [0.85, 0.42, 0.32], wrap: mat.wrap ?? 0.5, rim: mat.skinRim ?? 0 });
  const clothMat = cloth.count ? makeCharMaterial('cloth', { normalMap: clothNormal(), normalScale: mat.clothNormal ?? 0.55, sway: mat.sway ?? 1, specK: mat.clothSpec }) : null;
  fig.legScale = (sp.J.hipY - sp.J.ankY);
  return { sp, rig, skinGeo: skin.build(), clothGeo: cloth.count ? cloth.build() : null, skinMat, clothMat, fig, extras: ctx.extras, drips: ctx.drips, inner: ctx.inner };
}

// standard bare-skin parts
function headNeckHands(c, o = {}) {
  const { sp, skin, face } = c;
  c.head = buildHead(skin, sp, face, Object.assign({ skin: o.skin, resU: o.resU || 30, resV: o.resV || 24, paintBrows: true }, o.head || {}));
  buildNeck(skin, sp, { col: o.neckCol || o.skin, thin: o.neckThin });
  if (o.hands !== false) for (const S of ['L', 'R']) buildHand(skin, sp, S, { col: o.handCol || o.skin, knuckle: o.knuckle, nail: o.nail, thick: o.handThick });
}
function bareFeet(c, col, o = {}) { for (const S of ['L', 'R']) buildFoot(c.skin, c.sp, S, Object.assign({ col }, o)); }
function shoes(c, col, sole) { for (const S of ['L', 'R']) buildFoot(c.cloth, c.sp, S, { col, shoe: true, inflate: 0.01, sole, rough: 0.35 }); }
function legs(geo, sp, o) { for (const S of ['L', 'R']) buildLimb(geo, sp, S, 'leg', o); }
function arms(geo, sp, o) { for (const S of ['L', 'R']) buildLimb(geo, sp, S, 'arm', o); }
function collar(geo, sp, o) {
  const J = sp.J, s = sp.s;
  const rings = [];
  const r0 = (o.r || 0.07) * s;
  for (let i = 0; i <= 3; i++) {
    const t = i / 3;
    rings.push({ c: V(0, J.neckBaseY - 0.02 * s + (o.h || 0.07) * s * t, -0.012 * s), ax: V(1, 0, 0), az: V(0, 0, 1), rx: r0 * lerp(1.15, 1 + (o.flare || 0.08), t), rz: r0 * lerp(1.05, 0.98 + (o.flare || 0.08), t),
      w: t < 0.5 ? { chest: 0.6, neck: 0.4 } : { neck: 0.8, chest: 0.2 }, col: o.col, rough: o.rough ?? 0.6 });
  }
  loft(geo, rings, { seg: 16, arc: [o.open || 0.4, TAU - (o.open || 0.4)] });
}
function blob(geo, c, r, w, col, rough, seed = 1) { // lumpy ellipsoid (hood bunch, bun, knot)
  grid(geo, 10, 7, (u, v) => {
    const th = v * Math.PI, ph = u * TAU;
    const d = V(Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th));
    const k = 1 + 0.18 * vnoise(d.x * 3 + seed, d.y * 3, d.z * 3);
    return { p: c.clone().add(V(d.x * r.x * k, d.y * r.y * k, d.z * r.z * k)), w, col: typeof col === 'function' ? col(d) : col, rough };
  }, { wrapU: true, outward: c });
}

// colours (linear)
const SKIN = {
  heir_m: hex('#9a6a4f'), heir_f: hex('#a3735a'), spouse_m: hex('#8f654c'), spouse_f: hex('#b08068'),
  maa: hex('#946a55'), deuta: hex('#8e644a'), budhni: hex('#6a4c3c'), child: hex('#9b735e'),
  rintu: hex('#968b84'), ghost: hex('#8a8580'), mourner: hex('#857a70'), old: hex('#a2948a'),
};

// ---------------------------------------------------------------- players
export function buildPlayer(role, gender, o = {}) {
  const f = gender === 'f';
  const fig = { player: true, torch: !o.mimic, role, mimic: !!o.mimic, still: !!o.mimic, face: { nose: f ? 0.85 : 1.05, jaw: f ? 0.9 : 1.1 }, fingerRest: 0.3 };
  const skinCol = SKIN[role + '_' + (f ? 'f' : 'm')];
  const jacket = role === 'heir' ? hex('#2c3a2b') : hex('#4a1c1f');
  const jacketHi = role === 'heir' ? hex('#3c4b38') : hex('#5c2629');
  const denim = hex('#1d2533');
  return assemble({ H: f ? 1.64 : 1.77, sex: gender, build: f ? 0.45 : 0.55 }, fig, (c) => {
    const { sp, skin, cloth, face } = c;
    headNeckHands(c, { skin: skinCol, head: { stubble: f ? null : mulc(skinCol, 0.55), cheekFlush: f ? hex('#a0574c') : null, socketDark: 0.55, wet: true } });
    buildHair(cloth, sp, face, f ? 'ponytail' : 'short', { col: hex(role === 'heir' ? '#0f0b09' : '#18110d'), wet: true, seed: role === 'heir' ? 3 : 8, len: 0.26 * sp.s });
    // rain jacket
    const jcol = (th, u, p) => {
      let c0 = vary(jacket, p, 0.12, 6);
      if (Math.abs(th) < 0.06 || Math.abs(th - TAU) < 0.06) c0 = mulc(c0, 0.45);               // zip
      c0 = wetDark(c0, p, 0.25);
      return c0;
    };
    const jr = (th, u, p) => 0.36 + 0.24 * Math.max(0, nz(p, 5, 1.7)); // waxed nylon, wet in patches
    const inflJ = (u, th) => 0.024 * sp.s + 0.004 * vnoise(th * 3, u * 6, 1) * sp.s;
    buildTorso(cloth, sp, { u0: 0.2, u1: 1.0, inflate: inflJ, col: jcol, rough: jr, seg: 22 });
    const Pt = torsoAt(sp, 0.2);
    buildSkirt(cloth, sp, { yTop: uToY(sp, 0.2), yHem: sp.J.crotchY - 0.09 * sp.s, rTop: [Pt.w + 0.024 * sp.s, Pt.d + 0.024 * sp.s], rHem: [Pt.w * 1.06 + 0.03 * sp.s, Pt.d * 1.08 + 0.03 * sp.s], zc: Pt.z, rings: 4, folds: 5, foldDepth: 0.004 * sp.s, col: (th, t, p) => jcol(th, 0, p), rough: jr, sway: (t) => t * 0.25, legWeight: 0.3, seg: 22 });
    collar(cloth, sp, { col: jacketHi, h: 0.075, r: 0.068, open: 0.3, rough: 0.3 });
    // hood bunched behind the neck
    const Pn = torsoAt(sp, 0.96);
    blob(cloth, V(0, sp.J.neckBaseY + 0.005, Pn.z - Pn.d - 0.03 * sp.s), V(0.1 * sp.s, 0.045 * sp.s, 0.05 * sp.s), { chest: 0.7, neck: 0.3 }, jacketHi, 0.3, 2);
    arms(cloth, sp, { t0: 0, t1: 0.985, inflate: (t) => (0.017 + 0.006 * t) * sp.s, flare: 1.12, col: (th, t) => wetDark(vary(jacket, V(th, t * 4, 0), 0.1), V(th, t * 3, 1), 0.2), rough: 0.42, seg: 12 });
    // cuffs (slightly darker band)
    // jeans
    buildTorso(cloth, sp, { u0: 0.0, u1: 0.24, inflate: 0.012 * sp.s, col: (th, u, p) => vary(denim, p, 0.1), rough: 0.85, seg: 18 });
    legs(cloth, sp, { t0: 0, t1: 0.97, inflate: (t) => (0.012 + 0.006 * t) * sp.s, col: (th, t) => mulc(vary(denim, V(th, t * 5, 2), 0.1), t > 0.55 ? 0.7 : 1), rough: (th, t) => (t > 0.6 ? 0.55 : 0.85), seg: 12 });
    shoes(c, hex('#1a1512'), hex('#3a3632'));
  }, { sss: [0.8, 0.4, 0.3] });
}

// ---------------------------------------------------------------- the Mourner (and the old Spouse beneath)
export function buildMourner(gender = 'f', o = {}) {
  const f = gender === 'f';
  const fig = { mourner: !o.unveiled, noGait: !!o.noGait, ghost: false, stoop: 0.12, fingerRest: 0.12,
    face: { gaunt: 0.7, socket: 1.25, mouthOpen: o.mouthOpen ?? 0.3, nose: f ? 0.95 : 1.1 },
    basePose: (() => { const p = P(); add(p, 'neck', 0.12); add(p, 'head', -0.05, 0, 0.18); add(p, 'clavL', 0, 0, -0.06); add(p, 'clavR', 0, 0, 0.1); for (const S of ['L', 'R']) { add(p, 'upperArm' + S, 0.06); add(p, 'hand' + S, 0.15); } return p; })() };
  const skinCol = SKIN.mourner;
  const coat = hex('#0f1011');
  return assemble({ H: o.H || 2.06, sex: gender, age: 'old', build: 0.25, armMul: 1.13, handMul: 1.28, fingerMul: 1.72, shoulderMul: 1.08, neckMul: 1.1, fingerThin: 0.6, handWidthMul: 0.84, footMul: 1.08 }, fig, (c) => {
    const { sp, skin, cloth, face, rig } = c;
    const s = sp.s;
    headNeckHands(c, { skin: skinCol, handCol: hex('#5e5a57'), knuckle: 0.6, handThick: 0.72, nail: hex('#4a4540'), head: { eyes: o.eyes || 'milky', socketDark: o.socketDark ?? 0.85, wet: true, lips: hex('#6e5e5e'), stubble: f ? null : mulc(skinCol, 0.6) }, resU: 40, resV: 32 });
    if (!f) { // an old man's thin, drooping grey moustache (reads as a man the moment the veil clears the face)
      const mpts = [];
      for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * 0.7; const d = V(Math.sin(a), -0.34 - Math.abs(a) * 0.42, Math.cos(a)).normalize(); mpts.push(face.at(d).p.addScaledVector(d, 0.003).add(sp.J.headC)); }
      ribbon(cloth, mpts, { across: 3, width: (t) => 0.016 * s * (1 - 0.8 * Math.abs(t - 0.5)), side: () => V(0, 1, 0), normal: () => V(0, 0, 1), bulge: 0.15, w: { head: 1 }, col: (t, a) => mulc(hex('#5d5a55'), 0.8 + 0.4 * a), rough: 0.7 });
    }
    // long, thin, wet grey hair plastered to the skull and hanging past the shoulders (under the veil too, so the
    // reveal shows a person, not a bald mannequin head)
    buildHair(cloth, sp, face, 'long', { col: hex(f ? '#4f4c47' : '#5a5650'), wet: true, seed: 21, len: (f ? 0.46 : 0.3) * s, count: f ? 20 : 12, sideCount: f ? (o.unveiled ? 5 : 6) : (o.unveiled ? 3 : 0), sideSpread: o.unveiled ? true : 'wide', strandW: o.unveiled ? 0.011 : f ? 0.024 : 0.02, thick: 0.006 });
    buildRing(cloth, sp, 'L');
    const ccol = (th, u, p) => { const k = Math.max(0, nz(p, 3, 7)); return mulc(vary(coat, p, 0.25, 5), 1 + k * 0.5); };
    const crough = (th, u, p) => 0.26 + 0.3 * Math.max(0, nz(p, 4, 2.1)); // waxed oilskin: wet sheen in patches, not vinyl
    const ci = 0.044 * s;
    buildTorso(cloth, sp, { u0: 0.3, u1: 1.0, inflate: (u, th) => ci + 0.006 * s * vnoise(th * 4, u * 8, 3), col: ccol, rough: crough, seg: 24 });
    // shoulder cape (under the shroud it would only poke through: unveiled only)
    if (o.unveiled) buildTorso(cloth, sp, { u0: 0.6, u1: 0.985, inflate: (u, th) => ci + (0.012 * s + 0.045 * s * smooth(0.985, 0.6, u)) * (0.3 + 0.7 * (1 - Math.max(0, Math.cos(th)))) + 0.012 * s * vnoise(th * 6, u * 5, 4), col: ccol, rough: crough, sway: (u) => smooth(0.85, 0.6, u) * 0.4, seg: 24 });
    if (o.unveiled) collar(cloth, sp, { col: mulc(coat, 1.2), h: 0.13, r: 0.082, open: 0.55, flare: 0.25, rough: 0.2 });
    const Pt = torsoAt(sp, 0.32);
    const hemY = 0.27 * s;
    buildSkirt(cloth, sp, { yTop: uToY(sp, 0.32), yHem: hemY, rTop: [Pt.w + ci, Pt.d + ci], rHem: [(Pt.w + ci) * 1.55, (Pt.d + ci) * 1.6], zc: (t) => Pt.z - 0.02 * t, rings: 14, folds: 9, foldDepth: 0.02 * s, hemJag: 0.03 * s, col: (th, t, p) => mulc(ccol(th, 0, p), 1 + 0.4 * smooth(0.85, 1, t) * Math.max(0, nz(p, 12))), rough: (th, t, p) => crough(th, 0, p), legWeight: 0.5, sway: (t) => t * t * 1.1, seg: 32, seed: 4 });
    arms(cloth, sp, { t0: 0, t1: 1.02, inflate: (t) => (0.028 + 0.008 * t) * s, flare: 1.4, col: (th, t) => ccol(th, 0, V(th, t * 3, 0.5)), rough: 0.2, seg: 12 });
    legs(cloth, sp, { t0: 0.45, t1: 0.96, inflate: 0.012 * s, col: () => hex('#121212'), rough: 0.5, seg: 10 });
    bareFeet(c, mulc(skinCol, 0.92), { rough: 0.35 });
    if (!o.unveiled) buildVeil(cloth, sp, face, { coatInflate: ci + 0.05 * s, drop: 0.74, flare: 0.06, press: 0.85, split: 1.05, nu: 54, nv: 44, loose: 0.45, hemJag: 0.12, col: [0.0085, 0.0085, 0.009] });
    // drips from the hem and sleeves
    const pts = [];
    for (let i = 0; i < 24; i++) { const th = (i / 24) * TAU; pts.push(V(Math.sin(th) * (Pt.w + ci) * 1.5, hemY - 0.02, Pt.z + Math.cos(th) * (Pt.d + ci) * 1.5)); }
    for (const S of ['L', 'R']) { const w = sp.J['hand' + S]; pts.push(w.clone().add(V(0, -0.02, 0)), w.clone().add(V(0, -0.14 * s, 0.02))); }
    c.drips = { points: pts, count: 20, rate: 0.5, size: 0.011 };
  }, { sss: [0.55, 0.45, 0.45], wrap: 0.6, skinRim: 0.02, sway: 1.2, clothNormal: 0.4, clothSpec: 0.22 });
}

// ---------------------------------------------------------------- Maa (mekhela chador, 1990s)
function chadorTop(th) { const sd = Math.sin(th); return sd > 0 ? 1.0 : lerp(1.0, 0.78, smooth(0.0, 0.9, -sd)); }
function sariSet(c, o) {
  const { sp, cloth } = c; const s = sp.s;
  // mekhela / petticoat
  const Pt = torsoAt(sp, 0.42), Ph = torsoAt(sp, 0.1);
  const base = o.base, border = o.border;
  const mcol = (th, t, p) => {
    let k = vary(base, p, 0.08, 14);
    if (o.check) k = mulc(k, 0.92 + 0.08 * Math.sign(Math.sin(p.y * 90) * Math.sin(th * 30)));
    if (t > o.bandT && t < o.bandT + 0.07) k = mixc(border, o.motif || border, Math.max(0, Math.sin(th * 60) * Math.sin(t * 300)) * 0.6);
    if (t > o.bandT + 0.075 && t < o.bandT + 0.085) k = o.motif || border;
    return wetDark(mulc(k, 1 - 0.3 * smooth(0.7, 1, t)), p, 0.25);
  };
  buildSkirt(cloth, sp, { yTop: uToY(sp, 0.42), yHem: o.hemY ?? 0.035, rTop: [Pt.w + 0.014 * s, Pt.d + 0.014 * s], rHem: [Ph.w * 1.08 + 0.03 * s, Ph.d * 1.15 + 0.035 * s], zc: Pt.z * 0.5, rings: 12, folds: 13, foldDepth: 0.006 * s, flarePow: 0.7, col: mcol, rough: 0.55, legWeight: 0.32, sway: (t) => t * 0.6, seg: 30, seed: 6 });
  // blouse
  buildTorso(cloth, sp, { u0: 0.52, u1: 1.0, inflate: 0.006 * s, col: (th, u, p) => vary(o.blouse, p, 0.1), rough: 0.6, seg: 20 });
  arms(cloth, sp, { t0: 0, t1: 0.23, inflate: 0.008 * s, col: () => o.blouse, rough: 0.6, seg: 12 });
  // chador wrap: over the left shoulder, under the right arm
  buildTorso(cloth, sp, { u0: 0.36, u1: 1.0, inflate: (u, th) => (u > chadorTop(th) - 0.01 ? -0.01 * s : (0.004 * s + 0.016 * s * smooth(chadorTop(th) - 0.01, chadorTop(th) - 0.09, u)) + 0.004 * s * vnoise(th * 5, u * 7, 2)), /* the wrap's edge lies flat (no shelf) */ col: (th, u, p) => {
    let k = vary(o.chador || base, p, 0.08, 12);
    const edge = chadorTop(th) - u;
    if (edge > 0 && edge < 0.035) k = border;
    return wetDark(k, p, 0.2);
  }, rough: 0.55, seg: 26, du: 0.03 });
  // pallu hanging down the back from the left shoulder
  const J = sp.J;
  const shX = J.shW * 0.55;
  const P1 = torsoAt(sp, 0.9);
  const pts = [V(shX, J.shoulderY - 0.06 * s, P1.z + P1.d + 0.03 * s), V(shX, J.shoulderY + 0.035 * s, 0), V(shX * 0.8, J.shoulderY - 0.02 * s, P1.z - P1.d - 0.03 * s)];
  for (let i = 1; i <= 6; i++) { const y = J.shoulderY - 0.02 * s - i * (J.shoulderY - (o.palluEnd ?? J.kneeY + 0.1)) / 6; const u = clamp(yToU(sp, y), 0, 1); const Pu = torsoAt(sp, u); pts.push(V(shX * (0.8 - i * 0.05), y, Math.min(Pu.z - Pu.d - 0.035 * s, -0.05 * s) - (u < 0.35 ? 0.04 * s : 0))); }
  ribbon(cloth, pts, { across: 7, width: (t) => (0.3 + 0.1 * t) * s, side: () => V(1, 0, 0), normal: (t, p) => V(0, 0, p.z > 0 ? 1 : -1), bulge: 0.12, w: (t, p) => (p.y > J.chest.y ? { chest: 1 } : { chest: 0.5, spine: 0.5 }), col: (t, a) => ((a < 0.12 || a > 0.88) ? border : vary(o.chador || base, V(t * 3, a * 4, 0), 0.1)), rough: 0.55, sway: (t) => t * 0.6 });
}

export function buildMaa(o = {}) {
  const fig = { face: { nose: 0.9, jaw: 0.95 }, fingerRest: 0.3, basePose: (() => { const p = P(); add(p, 'head', 0.05, 0, -0.05); return p; })() };
  const skinCol = SKIN.maa;
  return assemble({ H: 1.58, sex: 'f', build: 0.45 }, fig, (c) => {
    const { sp, skin, cloth, face } = c;
    headNeckHands(c, { skin: skinCol, head: { socketDark: 0.92, lips: hex('#5e4444'), eyeOpen: 0.7 } });
    buildHair(cloth, sp, face, 'bun', { col: hex('#0c0a09'), seed: 12, wet: true });
    arms(skin, sp, { t0: 0.2, t1: 1.0, col: () => skinCol, rough: 0.5, seg: 10 });
    sariSet(c, { base: hex('#a39678'), border: hex('#6a1a16'), motif: hex('#9a7a3a'), blouse: hex('#3c1214'), bandT: 0.86 });
    bareFeet(c, skinCol);
  }, { apparition: 0.42, sss: [0.6, 0.45, 0.42] });
}

// ---------------------------------------------------------------- Budhni (sari, tea basket)
export function buildBudhni() {
  const fig = { stoop: 0.3, fingerRest: 0.45, face: { gaunt: 0.4, nose: 1.05 }, basePose: (() => { const p = P(); add(p, 'neck', 0.15); add(p, 'head', -0.2); for (const S of ['L', 'R']) add(p, 'thigh' + S, -0.08), add(p, 'shin' + S, 0.14); return p; })() };
  const skinCol = SKIN.budhni;
  return assemble({ H: 1.5, sex: 'f', age: 'old', build: 0.28 }, fig, (c) => {
    const { sp, skin, cloth, face, rig } = c; const s = sp.s;
    headNeckHands(c, { skin: skinCol, knuckle: 0.2, head: { socketDark: 0.92, eyeOpen: 0.75 } });
    buildHair(skin, sp, face, 'bun', { col: hex('#2a2622'), seed: 31 });
    arms(skin, sp, { t0: 0.2, t1: 1.0, col: () => skinCol, rough: 0.5, seg: 10 });
    const green = hex('#4f5e42'), red = hex('#6a231c');
    sariSet(c, { base: green, border: red, blouse: hex('#5a2620'), bandT: 0.86, hemY: 0.11 * s, check: true, chador: hex('#5d6a4a'), palluEnd: sp.J.hipY });
    // head covering (end of the sari over the head)
    buildVeil(cloth, sp, face, { open: 0.75, col: hex('#56654a'), rough: 0.6, coatInflate: 0.03 * s, drop: 0.12, nu: 22, nv: 18, colFn: (u, v, k) => ((u < 0.06 || u > 0.94) ? red : k) });
    // tea basket on the back
    const J = sp.J;
    const P1 = torsoAt(sp, 0.8);
    const bc = V(0, J.shoulderY - 0.36 * s, P1.z - P1.d - 0.17 * s);
    const rings = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      rings.push({ c: bc.clone().add(V(0, t * 0.56 * s, -t * 0.12 * s)), ax: V(1, 0, 0), az: V(0, 0.2, 1).normalize(), rx: lerp(0.08, 0.27, Math.pow(t, 0.8)) * s, rz: lerp(0.07, 0.2, Math.pow(t, 0.8)) * s, n: 2,
        w: { chest: 1 }, col: (th) => mulc(hex('#6b5638'), 0.8 + 0.25 * Math.sign(Math.sin(th * 24 + t * 30)) * 0.5 + 0.1 * Math.sin(t * 60)), rough: 0.85 });
    }
    loft(cloth, rings, { seg: 20, capStart: true });
    // forehead strap (namlo)
    const top = bc.clone().add(V(0, 0.56 * s, -0.12 * s));
    const hc = J.headC;
    const strapPts = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI; // left rim -> forehead -> right rim
      const k = Math.sin(a);
      const side = Math.cos(a);
      const pRim = top.clone().add(V(side * 0.22 * s, 0, 0));
      const pHead = hc.clone().add(V(side * sp.headR.x * 1.08, sp.headR.y * 0.42, sp.headR.z * 1.02 * k));
      strapPts.push(pRim.lerp(pHead, Math.pow(k, 0.35)));
    }
    ribbon(cloth, strapPts, { across: 2, width: () => 0.035 * s, side: (t, p) => V(0, 1, 0), w: (t, p) => (p.z > -0.02 ? { head: 1 } : { head: 0.4, chest: 0.6 }), col: hex('#3c2e20'), rough: 0.8 });
    bareFeet(c, mulc(skinCol, 0.9));
  }, { apparition: 0.45, sss: [0.55, 0.45, 0.42] });
}

// ---------------------------------------------------------------- Deuta (1994, shirt & trousers)
export function buildDeuta() {
  const fig = { face: { nose: 1.1, jaw: 1.1, brow: 1.1 }, fingerRest: 0.3 };
  const skinCol = SKIN.deuta;
  return assemble({ H: 1.75, sex: 'm', build: 0.62 }, fig, (c) => {
    const { sp, skin, cloth, face } = c; const s = sp.s;
    headNeckHands(c, { skin: skinCol, head: { socketDark: 0.9, eyeOpen: 0.8, stubble: mulc(skinCol, 0.7), moustache: true } });
    buildHair(cloth, sp, face, 'short', { col: hex('#100c0a'), seed: 41 });
    // moustache
    const mpts = [];
    // tapered, parted under the nose, drooping at the ends; brown-black with grey in it (not a painted bar)
    for (let i = 0; i <= 14; i++) { const a = (i / 14 - 0.5) * 0.7; const d = V(Math.sin(a), -0.32 - Math.pow(Math.abs(a), 1.6) * 0.55, Math.cos(a)).normalize(); mpts.push(face.at(d).p.addScaledVector(d, 0.0035 + 0.003 * Math.cos(a * 4)).add(sp.J.headC)); }
    ribbon(cloth, mpts, { across: 3, width: (t) => 0.0125 * s * Math.pow(Math.sin(t * Math.PI), 0.7) * (1 - 0.45 * Math.exp(-Math.pow((t - 0.5) / 0.05, 2))), side: () => V(0, 1, 0), normal: () => V(0, 0, 1), w: { head: 1 }, col: (t, a) => mulc(hex('#3a2e26'), 0.7 + 0.6 * Math.abs(Math.sin(t * 37 + a * 3))), rough: 0.85 });
    arms(skin, sp, { t0: 0.26, t1: 1.0, col: () => skinCol, rough: 0.5, seg: 10 });
    const shirt = hex('#c4b597');
    buildTorso(cloth, sp, { u0: 0.27, u1: 1.0, inflate: (u, th) => 0.013 * s + 0.004 * s * vnoise(th * 5, u * 9, 3), col: (th, u, p) => { let k = vary(shirt, p, 0.08); if (Math.abs(Math.sin(th / 2)) < 0.03) k = mulc(k, 0.8); return k; }, rough: 0.75, seg: 22 });
    collar(cloth, sp, { col: shirt, h: 0.04, r: 0.07, open: 0.45, flare: 0.3, rough: 0.75 });
    arms(cloth, sp, { t0: 0, t1: 0.29, inflate: 0.016 * s, flare: 1.2, col: () => shirt, rough: 0.75, seg: 12 });
    const trouser = hex('#43362a');
    buildTorso(cloth, sp, { u0: 0.0, u1: 0.33, inflate: (u) => (u > 0.28 ? 0.019 : 0.016) * s, col: (th, u, p) => (u > 0.28 ? hex('#1a120c') : vary(trouser, p, 0.08)), rough: 0.7, seg: 18 });
    legs(cloth, sp, { t0: 0, t1: 0.98, inflate: 0.017 * s, flare: 1.15, col: (th, t) => vary(trouser, V(th, t * 4, 0), 0.08), rough: 0.75, seg: 12 });
    shoes(c, hex('#20140e'), hex('#120c08'));
  }, { apparition: 0.45, sss: [0.6, 0.45, 0.42] });
}

// ---------------------------------------------------------------- children
export function buildRintu() {
  const fig = { child: true, fingerRest: 0.35, face: { nose: 0.7 }, basePose: (() => { const p = P(); add(p, 'head', 0.08, 0, 0.06); add(p, 'chest', -0.04); return p; })() };
  const skinCol = SKIN.rintu;
  return assemble({ H: 1.08, sex: 'm', age: 'child', build: 0.35 }, fig, (c) => {
    const { sp, skin, cloth, face } = c; const s = sp.s;
    headNeckHands(c, { skin: skinCol, head: { socketDark: 0.85, eyes: 'dark', lips: hex('#5a5560'), wet: true } });
    buildHair(cloth, sp, face, 'boy', { col: hex('#060505'), wet: true, seed: 51 });
    buildTorso(skin, sp, { u0: 0.78, u1: 1.0, col: () => skinCol, rough: 0.45, seg: 14 });
    arms(skin, sp, { t0: 0, t1: 1, col: () => skinCol, rough: 0.4, seg: 10 });
    legs(skin, sp, { t0: 0.24, t1: 1, col: () => skinCol, rough: 0.4, seg: 10 });
    bareFeet(c, skinCol, { rough: 0.35 });
    const vest = hex('#a8a296');
    buildTorso(cloth, sp, { u0: 0.2, u1: 0.99, inflate: (u, th) => (u > 0.86 && Math.cos(th) > 0.45 ? -0.02 * s : 0.006 * s), col: (th, u, p) => wetDark(vary(vest, p, 0.12), p, 0.45), rough: 0.35, seg: 18 });
    const shorts = hex('#3b3a30');
    buildTorso(cloth, sp, { u0: 0.0, u1: 0.26, inflate: 0.014 * s, col: (th, u, p) => wetDark(vary(shorts, p, 0.1), p, 0.3), rough: 0.5, seg: 16 });
    legs(cloth, sp, { t0: 0, t1: 0.27, inflate: 0.02 * s, flare: 1.2, col: (th, t) => wetDark(shorts, V(th, t * 4, 2), 0.3), rough: 0.5, seg: 12 });
    const J = sp.J;
    c.drips = { points: [V(0, J.top - 0.02, 0.06), V(0.03, J.top - 0.05, 0.08), J['handL'].clone().add(V(0, -0.1 * s, 0)), J['handR'].clone().add(V(0, -0.1 * s, 0)), V(0.06, J.crotchY - 0.06, 0.03), V(-0.06, J.crotchY - 0.06, 0.03)], count: 10, rate: 0.9, size: 0.008 };
  }, { sss: [0.5, 0.45, 0.5], wrap: 0.55, apparition: 0.25 });
}

export function buildChildMoyna(gender = 'f') {
  const f = gender !== 'm';
  const fig = { child: true, fingerRest: 0.3, face: { nose: 0.7 } };
  const skinCol = SKIN.child;
  return assemble({ H: 1.2, sex: f ? 'f' : 'm', age: 'child', build: 0.4 }, fig, (c) => {
    const { sp, skin, cloth, face } = c; const s = sp.s;
    headNeckHands(c, { skin: skinCol, head: { socketDark: 0.65, cheekFlush: hex('#a0574c') } });
    if (f) {
      buildHair(cloth, sp, face, 'plaits', { col: hex('#0a0807'), seed: 61, ribbon: hex('#8a1010') });
      buildTorso(skin, sp, { u0: 0.82, u1: 1.0, col: () => skinCol, rough: 0.5, seg: 14 });
      arms(skin, sp, { t0: 0.14, t1: 1, col: () => skinCol, rough: 0.5, seg: 10 });
      legs(skin, sp, { t0: 0.44, t1: 1, col: () => skinCol, rough: 0.5, seg: 10 });
      const frock = hex('#b9a564');
      const fc = (th, u, p) => { let k = vary(frock, p, 0.08); const d = Math.sin(p.x * 160) * Math.sin(p.y * 160) * Math.sin(p.z * 160); if (d > 0.55) k = hex('#9a3a32'); return k; };
      buildTorso(cloth, sp, { u0: 0.48, u1: 0.99, inflate: (u, th) => (u > 0.9 && Math.cos(th) > 0.5 ? -0.01 * s : 0.008 * s), col: fc, rough: 0.7, seg: 18 });
      const Pt = torsoAt(sp, 0.5);
      buildSkirt(cloth, sp, { yTop: uToY(sp, 0.5), yHem: sp.J.kneeY + 0.03 * s, rTop: [Pt.w + 0.01 * s, Pt.d + 0.01 * s], rHem: [Pt.w * 1.7, Pt.d * 1.9], zc: Pt.z, rings: 8, folds: 10, foldDepth: 0.008 * s, col: (th, t, p) => fc(th, 0, p), rough: 0.7, sway: (t) => t * 0.6, seg: 26 });
      arms(cloth, sp, { t0: 0, t1: 0.15, inflate: (t) => (0.014 + 0.02 * Math.sin(t / 0.15 * Math.PI)) * s, col: () => frock, rough: 0.7, seg: 12 });
    } else {
      buildHair(cloth, sp, face, 'short', { col: hex('#0a0807'), seed: 62 });
      arms(skin, sp, { t0: 0.22, t1: 1, col: () => skinCol, rough: 0.5, seg: 10 });
      legs(skin, sp, { t0: 0.26, t1: 1, col: () => skinCol, rough: 0.5, seg: 10 });
      const shirt = hex('#7f93a3');
      buildTorso(cloth, sp, { u0: 0.2, u1: 1.0, inflate: 0.01 * s, col: (th, u, p) => vary(shirt, p, 0.08), rough: 0.7, seg: 18 });
      collar(cloth, sp, { col: shirt, h: 0.03, r: 0.05, open: 0.5, flare: 0.4 });
      arms(cloth, sp, { t0: 0, t1: 0.23, inflate: 0.014 * s, flare: 1.2, col: () => shirt, rough: 0.7, seg: 12 });
      const shorts = hex('#4a4a46');
      buildTorso(cloth, sp, { u0: 0, u1: 0.25, inflate: 0.015 * s, col: () => shorts, rough: 0.7, seg: 16 });
      legs(cloth, sp, { t0: 0, t1: 0.28, inflate: 0.02 * s, flare: 1.15, col: () => shorts, rough: 0.7, seg: 12 });
    }
    bareFeet(c, skinCol);
  }, { apparition: 0.3 });
}

// ---------------------------------------------------------------- Watchers
const GOWNS = ['#a19d94', '#8f8b82', '#b3ada0', '#9a9488', '#7f7a72'];
function ghostGown(c, o) {
  const { sp, cloth } = c; const s = sp.s;
  const g = hex(o.col);
  const gc = (th, u, p) => { let k = vary(g, p, 0.12, 8); k = mulc(k, 1 - 0.45 * smooth(0.6, 0.0, p.y / sp.H)); return wetDark(k, p, 0.35); };
  buildTorso(cloth, sp, { u0: o.u0 ?? 0.25, u1: 0.995, inflate: (u, th) => (u > 0.9 && Math.cos(th) > 0.4 ? -0.006 * s : 0.008 * s), col: gc, rough: 0.45, seg: 20 });
  if (!o.noSkirt) {
    const Pt = torsoAt(sp, 0.3);
    buildSkirt(cloth, sp, { yTop: uToY(sp, 0.3), yHem: o.hemY ?? 0.05 * s, rTop: [Pt.w + 0.01 * s, Pt.d + 0.01 * s], rHem: [Pt.w * 1.45, Pt.d * 1.6], zc: Pt.z, rings: 12, folds: 11, foldDepth: 0.012 * s, hemJag: 0.03 * s, col: (th, t, p) => gc(th, 0, p), rough: 0.45, legWeight: 0.4, sway: (t) => t * 0.5, seg: 28, seed: o.seed || 3 });
  }
  arms(cloth, sp, { t0: 0, t1: o.sleeve ?? 0.92, inflate: 0.012 * s, flare: 1.2, col: (th, t) => gc(th, 0, V(th, t * 3, 0.3)), rough: 0.45, seg: 12 });
}

const WSPEC = {
  woman: { kind: 'woman', H: 1.74, hair: 'long', pose: 'stand' },
  man: { kind: 'tallman', H: 1.86, pose: 'tilt', gaunt: 0.6 },
  old_woman: { kind: 'woman', H: 1.56, hair: 'bun', hairCol: '#77736c', pose: 'stand', stoop: 0.32, old: true },
  bride: { kind: 'hooded', H: 1.66, pose: 'bowed', veilCol: '#3e0d0c', gownCol: '#5b2a1e', open: 0.68 },
  lantern_man: { kind: 'tallman', H: 1.84, pose: 'lantern', gaunt: 0.5, lantern: true },
  coat: { kind: 'tallman', H: 2.02, pose: 'bowed', coat: true },
  net_woman: { kind: 'woman', H: 1.74, hair: 'over_face', pose: 'stand' },
  roof_child: { kind: 'child', H: 1.12, pose: 'bowed' },
  tea_figure: { kind: 'hooded', H: 1.78, pose: 'stand' },
  doorway_man: { kind: 'tallman', H: 2.25, pose: 'tilt' },
  window_face: { kind: 'woman', H: 1.68, hair: 'long', pose: 'press' },
  well_kneeler: { kind: 'woman', H: 1.66, hair: 'over_face', pose: 'kneel' },
  ceiling: { kind: 'woman', H: 1.7, hair: 'up', pose: 'ceiling' },
  corner: { kind: 'woman', H: 1.76, hair: 'long', pose: 'corner' },
  bed_sitter: { kind: 'woman', H: 1.66, hair: 'long', pose: 'sit' },
  under_water: { kind: 'woman', H: 1.64, hair: 'long', pose: 'float' },
  peek: { kind: 'woman', H: 1.72, hair: 'long', pose: 'peek' },
  tall_woman: { kind: 'woman', H: 2.08, hair: 'long', pose: 'stand' },
  child_stand: { kind: 'child', H: 1.1, pose: 'stand' },
  old_man: { kind: 'oldman', H: 1.7, pose: 'sitlook' },
  under_table: { kind: 'woman', H: 1.62, hair: 'over_face', pose: 'crouch' },
  stair_child: { kind: 'child', H: 1.12, pose: 'hug' },
  behind: { kind: 'woman', H: 1.82, hair: 'over_face', pose: 'bowed' },
};
export const WATCHER_VARIANTS = Object.keys(WSPEC);
// names GAMEPLAY (or anyone) may use → closest variant
export const WATCHER_ALIASES = { tall: 'tall_woman', child: 'child_stand', girl: 'child_stand', boy: 'stair_child', mirror: 'behind', net: 'net_woman', door: 'doorway_man', window: 'window_face', well: 'well_kneeler', roof: 'roof_child', tea: 'tea_figure', water: 'under_water' };
// apparitions that can also be spawned as still watchers
export const WATCHER_PEOPLE = ['maa', 'rintu', 'budhni', 'deuta', 'child_moyna'];

function variantPose(name, sp) {
  const p = P();
  const tilt = (a) => add(p, 'head', 0, 0, a);
  switch (name) {
    case 'bowed': add(p, 'neck', 0.45); add(p, 'head', 0.35, 0, 0.12); for (const S of ['L', 'R']) { add(p, 'upperArm' + S, 0.04); add(p, 'foreArm' + S, 0.1); } break;
    case 'tilt': tilt(0.38); add(p, 'neck', 0.2); add(p, 'chest', 0.05); break;
    case 'stand': tilt(0.1); add(p, 'head', 0.06); break;
    case 'press': {
      for (const S of ['L', 'R']) { const sg = S === 'L' ? 1 : -1; add(p, 'upperArm' + S, -1.0, 0, sg * 0.42); add(p, 'foreArm' + S, -1.35, -sg * 1.57, 0); add(p, 'hand' + S, 0.0, 0, -sg * 0.15); curl(p, S, -0.32, 0.12); }
      add(p, 'neck', 0.18); add(p, 'head', -0.12, 0, 0.08); add(p, 'chest', 0.05); break;
    }
    case 'kneel': {
      for (const S of ['L', 'R']) { add(p, 'thigh' + S, -0.12); add(p, 'shin' + S, 1.62); add(p, 'foot' + S, 0.6); add(p, 'upperArm' + S, -1.05); add(p, 'foreArm' + S, -0.2); curl(p, S, 0.1); }
      add(p, 'spine', 0.35); add(p, 'chest', 0.25); add(p, 'neck', 0.35); add(p, 'head', 0.35); break;
    }
    case 'ceiling': add(p, 'neck', -0.25); add(p, 'head', -0.35, 0.4, 0.2); for (const S of ['L', 'R']) add(p, 'upperArm' + S, 0, 0, (S === 'L' ? 1 : -1) * 0.12); break;
    case 'corner': add(p, 'neck', 0.3); add(p, 'head', 0.2); break;
    case 'peek': add(p, 'spine', 0, 0, 0.22); add(p, 'chest', 0, 0, 0.25); add(p, 'neck', 0, 0, 0.25); add(p, 'head', 0.05, -0.3, 0.55); break;
    case 'float': add(p, 'head', -0.3); for (const S of ['L', 'R']) add(p, 'upperArm' + S, 0, 0, (S === 'L' ? 1 : -1) * 0.7); break;
    case 'hug': add(p, 'neck', 0.5); add(p, 'head', 0.4); break;
    case 'lantern': tilt(0.12); add(p, 'upperArmR', -0.35, 0, 0.05); add(p, 'foreArmR', -1.0); add(p, 'handR', 0.6); curl(p, 'R', 0.9); break;
    default: break;
  }
  return p;
}

export function buildWatcher(variant, seedStr = 'w') {
  const W = WSPEC[variant] || WSPEC.tall_woman;
  const r = rng(seedStr + ':' + variant);
  const fig = { ghost: true, still: true, lod: true, fingerRest: 0.18 + r() * 0.2, face: { gaunt: 0.4 + r() * 0.4, socket: 1.3, mouthOpen: r() < 0.3 ? 0.25 : 0.04 } };
  const gown = GOWNS[Math.floor(r() * GOWNS.length)];
  const sk = mulc(SKIN.ghost, 0.85 + r() * 0.25);
  const H = W.H * (0.98 + r() * 0.05);
  let defaultAnim = 'stand_still';
  if (W.pose === 'sit' || W.pose === 'sitlook') defaultAnim = 'sit';
  if (W.pose === 'crouch') defaultAnim = 'hide';
  if (W.pose === 'hug') defaultAnim = 'hide';
  fig.defaultAnim = defaultAnim;
  fig.basePose = variantPose(W.pose);
  if (W.stoop) fig.stoop = W.stoop;
  const ghostHead = { eyes: r() < 0.6 ? 'hollow' : 'dark', socketDark: 0.97, lips: mulc(sk, 0.7), wet: true };
  let spOpts, build;
  if (W.kind === 'woman' || W.kind === 'hooded') {
    spOpts = { H, sex: 'f', build: 0.2 + r() * 0.2, armMul: 1.04, fingerMul: 1.15, neckMul: 1.12, age: W.old ? 'old' : 'adult' };
    build = (c) => {
      const { sp, skin, cloth, face } = c;
      const lowBody = W.pose === 'float' || W.pose === 'press';
      headNeckHands(c, { skin: sk, knuckle: 0.2, head: ghostHead, resU: 26, resV: 20 });
      if (W.kind === 'hooded') buildVeil(cloth, sp, face, { open: W.open || 0.62, col: hex(W.veilCol || '#2a2824'), rough: 0.6, coatInflate: 0.02 * sp.s, drop: 0.3, nu: 22, nv: 18 });
      else buildHair(cloth, sp, face, W.hair === 'up' ? 'long' : W.hair, { col: hex(W.hairCol || '#060505'), wet: true, seed: Math.floor(r() * 999), len: (0.45 + r() * 0.2) * sp.s, up: W.hair === 'up', count: 20 });
      ghostGown(c, { col: W.gownCol || (W.kind === 'hooded' ? '#3d3a33' : gown), noSkirt: lowBody, u0: lowBody ? 0.55 : 0.25, seed: Math.floor(r() * 99) });
      if (!lowBody) bareFeet(c, mulc(sk, 0.8));
    };
  } else if (W.kind === 'child') {
    spOpts = { H, sex: r() < 0.5 ? 'f' : 'm', age: 'child', build: 0.3 };
    build = (c) => {
      const { sp, skin, cloth, face } = c;
      headNeckHands(c, { skin: sk, head: ghostHead, resU: 24, resV: 18 });
      buildHair(cloth, sp, face, sp.sex === 'f' ? 'over_face' : 'boy', { col: hex('#060505'), wet: true, seed: Math.floor(r() * 999), len: 0.26 * sp.s, count: 14 });
      buildTorso(skin, sp, { u0: 0.8, u1: 1, col: () => sk, rough: 0.45 });
      arms(skin, sp, { t0: 0.1, t1: 1, col: () => sk, rough: 0.45, seg: 10 });
      legs(skin, sp, { t0: 0.4, t1: 1, col: () => sk, rough: 0.45, seg: 10 });
      ghostGown(c, { col: gown, hemY: sp.J.kneeY + 0.02, sleeve: 0.12, seed: 5 });
      bareFeet(c, mulc(sk, 0.8));
    };
  } else if (W.kind === 'tallman') {
    spOpts = { H, sex: 'm', build: 0.0, armMul: 1.2, handMul: 1.25, fingerMul: 1.35, neckMul: 1.3, fingerThin: 0.8 };
    fig.face.gaunt = W.gaunt ?? 1.0;
    build = (c) => {
      const { sp, skin, cloth, face } = c; const s = sp.s;
      headNeckHands(c, { skin: sk, knuckle: 0.35, head: ghostHead, resU: 26, resV: 20 });
      buildHair(skin, sp, face, 'thin_old', { col: hex('#141210'), scalp: sk, seed: 77, len: 0.12 * s, faceStrands: 3 });
      const dark = hex('#24221e');
      buildTorso(cloth, sp, { u0: 0.2, u1: 0.995, inflate: 0.014 * s, col: (th, u, p) => wetDark(vary(dark, p, 0.15), p, 0.3), rough: 0.5, seg: 18, n: 2.2 });
      const Pt = torsoAt(sp, 0.25);
      buildSkirt(cloth, sp, { yTop: uToY(sp, 0.25), yHem: sp.J.kneeY + 0.05 * s, rTop: [Pt.w + 0.014 * s, Pt.d + 0.014 * s], rHem: [Pt.w * 1.3, Pt.d * 1.4], zc: Pt.z, rings: 8, folds: 7, foldDepth: 0.008 * s, col: (th, t, p) => vary(dark, p, 0.15), rough: 0.5, legWeight: 0.45, seg: 22 });
      arms(cloth, sp, { t0: 0, t1: 0.9, inflate: 0.014 * s, col: () => dark, rough: 0.5, seg: 10 });
      if (W.coat) { // long oilskin coat to the shins (one of Deuta's)
        const Pc = torsoAt(sp, 0.4);
        buildSkirt(cloth, sp, { yTop: uToY(sp, 0.4), yHem: sp.J.kneeY * 0.45, rTop: [Pc.w + 0.03 * s, Pc.d + 0.03 * s], rHem: [Pc.w * 1.5, Pc.d * 1.6], zc: Pc.z, rings: 10, folds: 8, foldDepth: 0.014 * s, hemJag: 0.02 * s, col: (th, t, p) => mulc(vary(hex('#0e0f10'), p, 0.25, 5), 1 + 0.5 * Math.max(0, nz(p, 3, 7))), rough: (th, t, p) => 0.14 + 0.25 * Math.max(0, nz(p, 4, 2.1)), legWeight: 0.45, seg: 26, seed: 7 });
      }
      if (W.lantern) c.extras.push({ bone: 'handR', obj: lanternMesh(sp) });
      legs(cloth, sp, { t0: 0.4, t1: 0.95, inflate: 0.012 * s, col: () => mulc(dark, 0.8), rough: 0.6, seg: 10 });
      bareFeet(c, mulc(sk, 0.8));
    };
  } else { // old man in a shawl
    spOpts = { H, sex: 'm', age: 'old', build: 0.2 };
    build = (c) => {
      const { sp, skin, cloth, face } = c; const s = sp.s;
      headNeckHands(c, { skin: sk, knuckle: 0.3, head: Object.assign({}, ghostHead, { stubble: mulc(sk, 0.8) }), resU: 26, resV: 20 });
      buildHair(skin, sp, face, 'thin_old', { col: hex('#8a8782'), scalp: sk, seed: 88, len: 0.08 * s, faceStrands: 0 });
      const shawl = hex('#4d473e'), dhoti = hex('#8d887c');
      buildTorso(cloth, sp, { u0: 0.3, u1: 0.995, inflate: 0.01 * s, col: () => dhoti, rough: 0.6, seg: 16 });
      buildTorso(cloth, sp, { u0: 0.5, u1: 0.99, inflate: (u, th) => 0.025 * s + 0.05 * s * smooth(0.99, 0.5, u), col: (th, u, p) => vary(shawl, p, 0.15, 14), rough: 0.9, sway: (u) => smooth(0.8, 0.5, u) * 0.3, seg: 22 });
      arms(cloth, sp, { t0: 0, t1: 0.6, inflate: 0.03 * s, flare: 1.3, col: () => shawl, rough: 0.9, seg: 10 });
      arms(skin, sp, { t0: 0.55, t1: 1, col: () => sk, rough: 0.5, seg: 10 });
      buildTorso(cloth, sp, { u0: 0, u1: 0.32, inflate: 0.02 * s, col: () => dhoti, rough: 0.7, seg: 16 });
      legs(cloth, sp, { t0: 0, t1: 0.8, inflate: 0.03 * s, flare: 1.3, col: () => dhoti, rough: 0.7, seg: 10 });
      legs(skin, sp, { t0: 0.75, t1: 1, col: () => sk, rough: 0.5, seg: 10 });
      bareFeet(c, mulc(sk, 0.8));
    };
  }
  const built = assemble(spOpts, fig, (c) => {
    build(c);
    const { sp } = c;
    if (W.pose === 'ceiling') c.inner = { pos: V(0, 2.9, 0), rot: new THREE.Euler(0, 0, Math.PI) };
    if (W.pose === 'float') c.inner = { pos: V(0, -0.05, sp.J.headC.y), rot: new THREE.Euler(-Math.PI / 2, 0, 0) };
    if (W.pose === 'press') c.inner = { pos: V(0, 0, -(sp.J.headC.z + sp.headR.z * 0.9)) };
    if (W.pose === 'kneel') c.inner = { pos: V(0, -(sp.J.kneeY - 0.04), 0) };
    if (W.pose === 'peek') c.inner = { rot: new THREE.Euler(0, -Math.PI / 2, 0), pos: V(0.0, 0, 0) };
    if (variant === 'net_woman') c.extras.push({ obj: netPanel(sp.H) });
  }, { sss: [0.45, 0.48, 0.55], wrap: 0.6 });
  built.fig.variant = variant;
  return built;
}

let netMat = null;
// mosquito netting in front of the net woman: a curtain of sheer gauze wrapping round her (a bed-net corner).
// Opacity follows the view angle (a fold seen edge-on is many threads deep), a dense hem band, no texture grid.
function netPanel(H) {
  if (!netMat) {
    netMat = new THREE.MeshStandardMaterial({ color: 0xdedbd0, transparent: true, opacity: 1, side: THREE.DoubleSide, roughness: 1, depthWrite: false });
    netMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <opaque_fragment>', `{
        float ndv = abs(dot(normalize(normal), normalize(vViewPosition)));
        float hem = 1.0 - smoothstep(0.13, 0.15, vH);
        diffuseColor.a = clamp(0.08 + 0.62 * pow(1.0 - ndv, 2.4) + hem * 0.5, 0.0, 0.9);
        outgoingLight *= 0.75 + 0.25 * ndv; }
        #include <opaque_fragment>`);
    };
    netMat.customProgramCacheKey = () => 'wthk-charnet';
  }
  const h = H + 0.5, W = 1.9, R0 = 0.75;
  const geo = new THREE.PlaneGeometry(W, h, 40, 10);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + h / 2, t = 1 - y / h;
    const a = x / R0;                                     // wrap round the figure (arc)
    const f = Math.sin(x * 9.5 + Math.sin(x * 3.1) * 1.4) * 0.05 * (0.4 + t) + Math.sin(x * 23) * 0.012 + Math.pow(t, 4) * 0.08;
    const r = R0 + f;
    p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r - R0 + 0.42);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, netMat);
  m.renderOrder = 3;
  return m;
}

// a hurricane lantern, low and orange (emissive only: no extra light, so no shader recompiles)
function lanternMesh(sp) {
  const g = new THREE.Group();
  const L = sp.J.handLayoutR;
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2520, roughness: 0.5, metalness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x3a2a18, emissive: 0xff8a2a, emissiveIntensity: 2.4, roughness: 0.2, transparent: true, opacity: 0.85 });
  const glob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10).scale(1, 1.25, 1), glass);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.05, 14), metal);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.06, 14), metal);
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.004, 6, 16, Math.PI), metal);
  base.position.y = -0.09; cap.position.y = 0.1; bail.position.y = 0.13;
  g.add(glob, base, cap, bail);
  // hangs below the fist
  g.position.copy(L.down).multiplyScalar(L.palmLen * 0.7 + 0.17);
  g.userData.keepUpright = true;
  return g;
}

// ---------------------------------------------------------------- hands (rising out of water)
export function buildHands(seed = 'h') {
  const r = rng('hands:' + seed);
  const fig = { ghost: true, still: true, fingerRest: 0.05, hands: true,
    basePose: (() => { const p = P(); for (const S of ['L', 'R']) { const sg = S === 'L' ? 1 : -1; add(p, 'upperArm' + S, -0.35, 0, sg * (2.55 + r() * 0.3)); add(p, 'foreArm' + S, -0.35 - r() * 0.3, 0, sg * 0.1); add(p, 'hand' + S, 0.15, 0, 0); } return p; })() };
  const sk = mulc(SKIN.ghost, 0.9 + r() * 0.2);
  return assemble({ H: 1.68 + r() * 0.1, sex: 'f', build: 0.1, armMul: 1.06, fingerMul: 1.32, fingerThin: 0.82, handMul: 1.1 }, fig, (c) => {
    const { sp, skin, cloth } = c; const s = sp.s;
    for (const S of ['L', 'R']) {
      buildHand(skin, sp, S, { col: sk, knuckle: 0.3, nail: hex('#6f6a66'), rough: 0.28 });
      buildLimb(skin, sp, S, 'arm', { t0: 0.42, t1: 1.0, col: (th, t) => mulc(sk, 0.85 + 0.15 * t), rough: 0.28, seg: 10 });
      buildLimb(cloth, sp, S, 'arm', { t0: 0.42, t1: 0.62, inflate: (t) => 0.008 * s + 0.01 * s * smooth(0.55, 0.62, t), flare: 1.25, col: (th, t) => wetDark(hex('#6f6b62'), V(th, t * 4, 1), 0.5), rough: 0.3, seg: 10 });
    }
  }, { sss: [0.45, 0.48, 0.55], wrap: 0.6 });
}
