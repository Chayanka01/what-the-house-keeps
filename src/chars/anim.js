// CHARS — procedural animation. Poses are euler offsets (radians) per bone added on top of the bind pose
// (bind = standing, arms hanging, palms in). Sign conventions (model faces +Z, its left is +X):
//  legs/arms x<0 swing forward; shin x>0 bends knee; forearm x<0 bends elbow; spine/chest/neck/head x>0 lean/nod forward;
//  head y>0 turns to its left; head z>0 tilts to its right; arm abduction = sg*z (sg=+1 left, -1 right).
import { clamp, lerp, smooth, vnoise } from './geo.js';

export const sgOf = (S) => (S === 'L' ? 1 : -1);
export function P() { return { _root: [0, 0, 0], _rootRot: [0, 0, 0] }; }
export function add(p, b, x = 0, y = 0, z = 0) { const r = p[b] || (p[b] = [0, 0, 0]); r[0] += x; r[1] += y; r[2] += z; return p; }
export function addPose(p, q, k = 1) { for (const b in q) { const r = q[b]; const t = p[b] || (p[b] = [0, 0, 0]); t[0] += r[0] * k; t[1] += r[1] * k; t[2] += r[2] * k; } return p; }
export function mixPose(a, b, t) {
  const o = P();
  for (const k in a) { const r = a[k]; o[k] = [r[0] * (1 - t), r[1] * (1 - t), r[2] * (1 - t)]; }
  for (const k in b) { const r = b[k]; const q = o[k] || (o[k] = [0, 0, 0]); q[0] += r[0] * t; q[1] += r[1] * t; q[2] += r[2] * t; }
  return o;
}
export function clonePose(a) { const o = {}; for (const k in a) o[k] = a[k].slice(); return o; }

export function curl(p, S, a, spread = 0, thumb = null) {
  const sg = sgOf(S);
  for (let i = 0; i < 4; i++) {
    const k = 1 + (i - 1.5) * 0.08;
    add(p, `f${i}a${S}`, 0, 0, -sg * a * 0.9 * k);
    add(p, `f${i}b${S}`, 0, 0, -sg * a * 1.25 * k);
    if (spread) add(p, `f${i}a${S}`, (i - 1.5) * spread, 0, 0);
  }
  const ta = thumb ?? a * 0.6;
  add(p, 'thumba' + S, ta * 0.35, 0, -sg * ta * 0.5);
  add(p, 'thumbb' + S, 0, 0, -sg * ta * 0.6);
  return p;
}
const abd = (p, S, b, a) => add(p, b + S, 0, 0, sgOf(S) * a);

// natural relaxed standing offsets for everyone
export function restPose(fig) {
  const p = P();
  for (const S of ['L', 'R']) {
    add(p, 'upperArm' + S, -0.04, 0, 0); abd(p, S, 'upperArm', 0.05);
    add(p, 'foreArm' + S, -0.16, 0, 0);
    add(p, 'hand' + S, 0.05, 0, 0);
    curl(p, S, fig.fingerRest ?? 0.32);
  }
  add(p, 'neck', 0.05); add(p, 'head', -0.03);
  if (fig.stoop) { add(p, 'spine', fig.stoop * 0.5); add(p, 'chest', fig.stoop * 0.6); add(p, 'neck', fig.stoop * 0.3); add(p, 'head', -fig.stoop * 0.5); }
  if (fig.basePose) addPose(p, fig.basePose);
  return p;
}

// ---- torch hold (right hand): beam points along the hand bone's -Y axis
export function torchArm(p, pitch = 0, k = 1) {
  add(p, 'upperArmR', (-0.62 - pitch * 0.55) * k, 0.25 * k, 0.18 * k);
  add(p, 'foreArmR', (-1.05 - pitch * 0.35) * k, 0, 0);
  add(p, 'handR', (-0.12 - pitch * 0.2) * k, 0, -0.1 * k);
  curl(p, 'R', 0.9 * k, 0, 0.7 * k);
  return p;
}

function legCycle(p, ph, amp, knee, lift, stiff = 0) {
  for (const [S, o] of [['L', 0], ['R', Math.PI]]) {
    const q = ph + o;
    const s = Math.sin(q), c = Math.cos(q);
    add(p, 'thigh' + S, -0.42 * amp * s);
    add(p, 'shin' + S, (knee * Math.pow(Math.max(0, c), 1.4) + 0.08 + 0.12 * Math.max(0, -s)) * amp * (1 - stiff));
    add(p, 'foot' + S, -0.22 * amp * Math.max(0, s) + 0.32 * amp * Math.max(0, -s) * Math.max(0, -c) - lift * Math.max(0, c));
  }
}

/** Evaluate a named animation into pose p. ctx: {t, ph, speed, fig, pitch, rnd, S} */
export function evalAnim(name, ctx, p = P()) {
  const { t, fig } = ctx;
  const sc = fig.legScale || 1; // leg length in metres-ish (thigh+shin)
  switch (name) {
    case 'stand_still': break;
    case 'idle': {
      if (fig.still) break;
      const b = Math.sin(t * 1.55) * 0.5 + 0.5;
      add(p, 'chest', 0.012 * b); add(p, 'spine', -0.006 * b);
      add(p, 'clavL', 0, 0, 0.012 * b); add(p, 'clavR', 0, 0, -0.012 * b);
      const sway = vnoise(t * 0.18, 1.3, 0.2);
      p._root[0] += 0.012 * sway; add(p, 'hips', 0, 0, -0.02 * sway); add(p, 'spine', 0, 0, 0.015 * sway);
      add(p, 'thighL', 0, 0, 0.02 * sway); add(p, 'thighR', 0, 0, 0.02 * sway);
      add(p, 'head', 0.03 * vnoise(t * 0.25, 2, 1), 0.08 * vnoise(t * 0.2, 5, 3), 0.03 * vnoise(t * 0.22, 7, 2));
      break;
    }
    case 'walk': case 'run': {
      const run = name === 'run';
      const amp = clamp(ctx.speed / (run ? 2.6 : 1.4), 0.25, run ? 1.25 : 1.15);
      const ph = ctx.ph;
      if (fig.mourner) {
        legCycle(p, ph, amp * 0.7, 0.55, 0.05, 0.4);
        p._root[1] += 0.004 * Math.abs(Math.cos(ph));
        add(p, 'spine', 0.04); add(p, 'chest', 0.06);
        for (const S of ['L', 'R']) { add(p, 'upperArm' + S, -0.05); add(p, 'foreArm' + S, -0.05); }
        break;
      }
      legCycle(p, ph, amp * (run ? 1.45 : 1), run ? 1.5 : 0.85, run ? 0.2 : 0.08);
      const bob = (run ? 0.045 : 0.022) * amp * (Math.abs(Math.cos(ph)) - 0.55);
      p._root[1] += bob * sc;
      add(p, 'hips', 0, -0.08 * amp * Math.sin(ph), 0.035 * amp * Math.cos(ph));
      add(p, 'chest', 0, 0.1 * amp * Math.sin(ph), 0);
      add(p, 'spine', (run ? 0.16 : 0.035) * amp, 0, -0.02 * amp * Math.cos(ph));
      add(p, 'head', 0, -0.03 * amp * Math.sin(ph), 0);
      for (const [S, o] of [['L', 0], ['R', Math.PI]]) {
        const s = Math.sin(ph + o);
        if (S === 'R' && fig.torch) continue;
        add(p, 'upperArm' + S, 0.32 * amp * s * (run ? 1.6 : 1), 0, 0);
        add(p, 'foreArm' + S, (run ? -1.25 : -0.18) - 0.2 * amp * Math.max(0, -s), 0, 0);
      }
      break;
    }
    case 'crouch': case 'hide': {
      const hide = name === 'hide';
      const k = smooth(0, 0.45, t);
      const a = (hide ? 1.3 : 1.05) * k;
      for (const S of ['L', 'R']) {
        add(p, 'thigh' + S, -a * 1.05, 0, sgOf(S) * 0.12 * k);
        add(p, 'shin' + S, a * 2.0);
        add(p, 'foot' + S, -a * 0.95);
        if (hide) { add(p, 'upperArm' + S, -0.95 * k, 0, -sgOf(S) * 0.35 * k); add(p, 'foreArm' + S, -1.35 * k, sgOf(S) * 0.4 * k, 0); curl(p, S, 0.3 * k); }
        else { add(p, 'upperArm' + S, -0.55 * k); add(p, 'foreArm' + S, -0.6 * k); }
      }
      p._root[1] -= sc * (1 - Math.cos(a)) * 0.98;
      p._root[2] -= sc * Math.sin(a) * 0.18;
      add(p, 'spine', (hide ? 0.45 : 0.35) * k); add(p, 'chest', (hide ? 0.35 : 0.15) * k);
      add(p, 'neck', (hide ? 0.4 : 0.0) * k); add(p, 'head', (hide ? 0.35 : -0.25) * k);
      break;
    }
    case 'sit': {
      const k = smooth(0, 0.6, t);
      for (const S of ['L', 'R']) {
        add(p, 'thigh' + S, -1.5 * k, 0, sgOf(S) * 0.06 * k);
        add(p, 'shin' + S, 1.45 * k);
        add(p, 'upperArm' + S, -0.38 * k, 0, -sgOf(S) * 0.08 * k); add(p, 'foreArm' + S, -0.85 * k);
      }
      p._root[1] -= (fig.sitDrop || sc * 0.47) * k;
      add(p, 'spine', 0.12 * k); add(p, 'chest', 0.1 * k); add(p, 'head', 0.1 * k);
      break;
    }
    case 'reach': {
      const k = smooth(0, 0.6, t);
      add(p, 'upperArmR', -1.25 * k, 0, 0.1 * k); add(p, 'foreArmR', -0.15 * k); add(p, 'handR', 0.1 * k);
      curl(p, 'R', -0.25 * k, 0.05 * k);
      add(p, 'spine', 0.12 * k); add(p, 'chest', 0.1 * k, -0.15 * k); add(p, 'clavR', 0, 0.12 * k, 0);
      break;
    }
    case 'lunge': {
      const k = smooth(0, 0.22, t);
      const a = fig.mourner ? 1.35 : 1;
      p._root[2] += 0.35 * k * a; p._root[1] -= 0.06 * k;
      add(p, 'spine', 0.25 * k); add(p, 'chest', 0.22 * k); add(p, 'neck', 0.15 * k); add(p, 'head', -0.1 * k, 0, fig.mourner ? 0.45 * k : 0);
      for (const S of ['L', 'R']) {
        add(p, 'upperArm' + S, -1.35 * k * a, 0, -sgOf(S) * 0.18 * k); add(p, 'foreArm' + S, -0.12 * k);
        add(p, 'clav' + S, 0, sgOf(S) * 0.25 * k, 0);
        curl(p, S, -0.35 * k, 0.08 * k);
      }
      add(p, 'thighL', -0.55 * k); add(p, 'shinL', 0.5 * k); add(p, 'thighR', 0.35 * k); add(p, 'shinR', 0.2 * k);
      break;
    }
    case 'turn_head': {
      const k = smooth(0, fig.ghost || fig.mourner ? 2.2 : 1.1, t);
      const amt = fig.ghost || fig.mourner ? 2.35 : 1.15;
      add(p, 'head', 0.05 * k, amt * 0.7 * k, (fig.ghost ? 0.2 : 0.04) * k);
      add(p, 'neck', 0, amt * 0.3 * k, 0);
      if (!fig.ghost && !fig.mourner) add(p, 'chest', 0, 0.25 * k, 0);
      break;
    }
    case 'wave': {
      const k = smooth(0, 0.6, t);
      const f = fig.ghost || fig.slowWave ? 1.6 : 4.5;
      add(p, 'upperArmR', -0.25 * k, 0, -2.15 * k); add(p, 'foreArmR', -0.35 * k, 0, 0);
      add(p, 'foreArmR', 0, 0, 0.32 * k * Math.sin(t * f)); add(p, 'handR', 0, 0, 0.12 * k * Math.sin(t * f - 0.6));
      curl(p, 'R', -0.3 * k, 0.06 * k);
      add(p, 'chest', 0, 0, 0.04 * k);
      break;
    }
    case 'veil_lift': {
      // 0-1.6 s: hands rise to the veil; 1.6-4.2 s: lift it up and back; then hands sink slowly
      // the hands push the cloth up over the crown and stay a moment at the back of the head (not a
      // raised-arms pose), then sink slowly so nothing is in front of the face for "Go."
      const up = smooth(0.0, 1.6, t), lift = smooth(1.5, 4.2, t), down = smooth(4.4, 6.6, t);
      const armUp = up * (1 - down * 0.9);
      for (const S of ['L', 'R']) {
        add(p, 'upperArm' + S, (-1.5 - 0.5 * lift) * armUp, 0, -sgOf(S) * (0.15 - 0.45 * lift) * armUp);
        add(p, 'foreArm' + S, (-1.6 - 0.25 * lift) * armUp, 0, 0);
        add(p, 'hand' + S, 0.25 * armUp, 0, 0);
        add(p, 'clav' + S, 0, 0, sgOf(S) * 0.18 * armUp);
        curl(p, S, (0.6 - 0.2 * lift) * armUp);
      }
      add(p, 'veil', -2.7 * lift);
      add(p, 'head', -0.08 * up + 0.1 * down, 0, 0.12 * down);
      break;
    }
    default: break;
  }
  return p;
}

export const LOCO = new Set(['idle', 'walk', 'run']);
export const ANIMS = ['idle', 'walk', 'run', 'crouch', 'reach', 'lunge', 'turn_head', 'stand_still', 'hide', 'sit', 'wave', 'veil_lift'];
