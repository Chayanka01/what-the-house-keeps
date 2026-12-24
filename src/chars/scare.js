// CHARS — scare FX (local presentation only). See docs/CHARS.md.
// Principles: restraint and timing. Long stillness, one wrong frame, small shakes, hard cuts.
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { buildHands } from './figures.js';
import { clamp, lerp, smooth, vnoise, rng } from './geo.js';
import { add, curl } from './anim.js';
import { setSelfLight } from './materials.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();
const _keyUp = new THREE.Vector3(0.1, 0.35, 1), _keyHi = new THREE.Vector3(-0.45, 0.55, 0.7), _keyLow = new THREE.Vector3(0.05, -0.85, 0.5);
const easeIO = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
let FLOOD_WATER = -3.05, WELL = null;
import('../world/layout.js').then((m) => { if (m.FLOOD_WATER != null) FLOOD_WATER = m.FLOOD_WATER; if (m.WELL) WELL = m.WELL; }).catch(() => { });

export function createScare(chars) {
  const G = chars.G;
  const jobs = new Set(); // { update(dt) -> false to finish, kill() }
  const scare = {};
  const cam = () => G.camera;
  const scene = () => G.scene;
  const camYaw = () => { const c = cam(); if (!c) return 0; c.getWorldDirection(_v); return Math.atan2(-_v.x, -_v.z); };
  const facingCamYaw = (pos) => { const c = cam(); if (!c) return 0; c.getWorldPosition(_v); return Math.atan2(-(_v.x - pos.x), -(_v.z - pos.z)); }; // avatar yaw that faces the camera

  // ------------------------------------------------------------ cached actors (avoid hitches at the scare)
  const cache = {};
  function actor(kind, opts = {}) {
    const key = kind + (opts.key || '');
    let a = cache[key];
    if (a && a.disposed) a = null;
    if (a && opts.gender && a.gender !== opts.gender) a.setGender(opts.gender);
    if (!a) { a = chars.createAvatar(kind, Object.assign({ add: false, light: false, seed: key }, opts)); a.setVisible(false); cache[key] = a; }
    return a;
  }
  scare.prewarm = () => { try { actor('mourner', { key: ':close' }); actor('old_spouse', { key: ':wrong', mouthOpen: 1.0, eyes: 'hollow', socketDark: 1 }); } catch (e) { console.warn('[chars] prewarm', e); } };

  // ------------------------------------------------------------ camera micro-shake (applied only for rendering)
  const shakes = [];
  let shakeOff = null;
  scare.shake = (strength = 1, ms = 300, o = {}) => { shakes.push({ s: strength, d: ms / 1000, t: 0, f: o.freq || 23, seed: Math.random() * 100 }); };
  function shakeSample() {
    let x = 0, y = 0, z = 0;
    for (let i = shakes.length - 1; i >= 0; i--) {
      const s = shakes[i];
      const k = s.t / s.d;
      if (k >= 1) { shakes.splice(i, 1); continue; }
      const env = s.s * (1 - k) * (1 - k) * smooth(0, 0.04, s.t);
      const ft = s.t * s.f;
      x += env * vnoise(ft, s.seed, 1.7) * 0.014;
      y += env * vnoise(ft, s.seed + 9, 3.1) * 0.014;
      z += env * vnoise(ft * 0.7, s.seed + 21, 5.3) * 0.02;
    }
    return x || y || z ? [x, y, z] : null;
  }
  function hookScene() {
    const sc = scene(); if (!sc || sc.userData._charsShake) return;
    sc.userData._charsShake = true;
    const pb = sc.onBeforeRender, pa = sc.onAfterRender;
    sc.onBeforeRender = function (r, s, c, rt) {
      pb && pb.call(this, r, s, c, rt);
      if (shakeOff && c === G.camera) { c.rotateX(shakeOff[0]); c.rotateY(shakeOff[1]); c.rotateZ(shakeOff[2]); c.updateMatrixWorld(); c.userData._shook = shakeOff; }
    };
    sc.onAfterRender = function (r, s, c) {
      const o = c.userData._shook;
      if (o) { c.rotateZ(-o[2]); c.rotateY(-o[1]); c.rotateX(-o[0]); c.updateMatrixWorld(); c.userData._shook = null; }
      pa && pa.call(this, r, s, c);
    };
  }

  // ------------------------------------------------------------ DOM overlay (black water)
  let ov = null;
  function overlay() {
    if (ov) return ov;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 320; c.height = 180;
    Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '60', opacity: '0', display: 'none', imageRendering: 'auto', filter: 'blur(0.6px)' });
    document.body.appendChild(c);
    ov = { c, g: c.getContext('2d'), bubbles: [], a: 0 };
    return ov;
  }
  function drawWater(o, t, k, black) {
    const { g, c } = o; const W = c.width, H = c.height;
    // depth gradient: faint grey-green light far above, nothing below
    const gr = g.createLinearGradient(0, 0, 0, H);
    const top = 0.09 * (1 - black);
    gr.addColorStop(0, `rgba(${(40 * top / 0.09) | 0},${(58 * top / 0.09) | 0},${(56 * top / 0.09) | 0},1)`);
    gr.addColorStop(0.45, `rgba(${(8 * (1 - black)) | 0},${(14 * (1 - black)) | 0},${(14 * (1 - black)) | 0},1)`);
    gr.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // light shafts swaying, fading as we sink
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = W * (0.2 + i * 0.2) + Math.sin(t * 0.7 + i * 1.9) * 18;
      const a = (0.05 + 0.03 * Math.sin(t * 1.3 + i)) * (1 - black) * (1 - k * 0.6);
      const sg = g.createLinearGradient(0, 0, 0, H * 0.8);
      sg.addColorStop(0, `rgba(120,150,140,${a})`); sg.addColorStop(1, 'rgba(120,150,140,0)');
      g.fillStyle = sg;
      g.beginPath(); g.moveTo(x - 6, 0); g.lineTo(x + 6, 0); g.lineTo(x + 30 + i * 4, H * 0.8); g.lineTo(x - 30 - i * 4, H * 0.8); g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    // bubbles (your breath), rising and wobbling
    for (const b of o.bubbles) {
      const age = t - b.t0; if (age < 0) continue;
      const y = b.y - age * b.v; if (y < -10) continue;
      const x = b.x + Math.sin(age * b.w + b.ph) * b.amp;
      const al = (0.35 + 0.35 * (1 - k)) * (1 - black);
      g.strokeStyle = `rgba(170,200,195,${al})`; g.lineWidth = 0.7;
      g.beginPath(); g.ellipse(x, y, b.r, b.r * (0.85 + 0.15 * Math.sin(age * 9 + b.ph)), 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = `rgba(220,235,230,${al * 0.8})`; g.fillRect(x - b.r * 0.4, y - b.r * 0.5, 1, 1);
    }
    // vignette and murk
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${0.75 + 0.25 * k})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    if (black > 0) { g.fillStyle = `rgba(0,0,0,${black})`; g.fillRect(0, 0, W, H); }
  }

  // ------------------------------------------------------------ helpers
  function job(j) { jobs.add(j); return j; }
  function framePose(a, fn) { a.extraPose = fn; }
  function placeInView(a, d, x, y, yawOff = 0) {
    // put avatar a so that its HEAD centre sits at camera-space (x, y, -d), facing the camera
    const c = cam(); if (!c) return;
    c.updateMatrixWorld();
    const hb = a.rig.bones.head;
    const want = _v2.set(x, y, -d).applyMatrix4(c.matrixWorld);
    const yaw = camYaw() - Math.PI + yawOff;
    a.setPose({ pos: a._ip || want, yaw, pitch: 0 }, { snap: true });
    a.object3d.updateMatrixWorld(true);
    // head bone world position -> correct root (head centre is a little above/in front of the head bone)
    const hc = _v.copy(a.sp.J.headC).sub(a.sp.J.head);
    hb.localToWorld(hc);
    const fix = want.clone().sub(hc);
    a._ip = (a._ip || a.object3d.position.clone()).add(fix);
    a.setPose({ pos: a._ip, yaw }, { snap: true });
  }

  // ------------------------------------------------------------ 2-bone IK (bones have identity bind orientation)
  const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion();
  function ikArm(a, S, T, pole) {
    const B = a.rig.bones, ua = B['upperArm' + S], fa = B['foreArm' + S], hd = B['hand' + S];
    a.object3d.updateMatrixWorld(true);
    const sc = a.object3d.getWorldScale(new THREE.Vector3()).x;
    const Sp = ua.getWorldPosition(new THREE.Vector3());
    const l1 = fa.position.length() * sc, l2 = hd.position.length() * sc;
    const D = T.clone().sub(Sp); let dl = D.length();
    dl = clamp(dl, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
    D.normalize();
    const cosA = clamp((l1 * l1 + dl * dl - l2 * l2) / (2 * l1 * dl), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    const P = pole.clone().addScaledVector(D, -pole.dot(D)).normalize();
    const E = Sp.clone().addScaledVector(D, cosA * l1).addScaledVector(P, sinA * l1);
    const Tc = Sp.clone().addScaledVector(D, dl);
    // upper arm
    ua.parent.getWorldQuaternion(_qa);
    const bind1 = fa.position.clone().normalize().applyQuaternion(_qa);
    _qb.setFromUnitVectors(bind1, E.clone().sub(Sp).normalize()).multiply(_qa); // desired world quat
    ua.quaternion.copy(_qa.clone().invert().multiply(_qb));
    // forearm
    const bind2 = hd.position.clone().normalize().applyQuaternion(_qb);
    _qc.setFromUnitVectors(bind2, Tc.sub(E).normalize()).multiply(_qb);
    fa.quaternion.copy(_qb.clone().invert().multiply(_qc));
    ua.updateMatrixWorld(true);
  }

  // ------------------------------------------------------------ takenCloseup
  /** The Mourner's veiled face fills the view, long fingers at the frame edges, a 2-frame cut to the face
   * beneath, then black water. onDone at full black (~3.4 s). */
  scare.takenCloseup = (onDone, o = {}) => {
    const c = cam();
    if (!c || !scene()) { setTimeout(() => onDone && onDone(), 1500); return; }
    hookScene();
    const m = actor('mourner', { key: ':close' });
    const w = actor('old_spouse', { key: ':wrong', mouthOpen: 1.0, eyes: 'hollow', socketDark: 1, gender: chars.genderOf('spouse') });
    if (m.gender !== chars.genderOf('spouse')) m.setGender(chars.genderOf('spouse'));
    scene().add(m.object3d); scene().add(w.object3d);
    m.play('stand_still', { restart: true }); w.play('stand_still', { restart: true });
    m._ip = null; w._ip = null;
    // a cold light just off-camera so the wet cloth reads (the torch is pointing at it anyway)
    // key light as a per-material view-space fill (adding real lights here would recompile every shader in the house)
    const key = { intensity: 0 };
    const R = rng(Math.random() * 1e6);
    const tilt0 = (R() < 0.5 ? -1 : 1);
    let t = 0, wrongFrames = -1, done = false, finished = false;
    const hold = o.hold ?? 700;
    const ovl = overlay();
    if (ovl) { ovl.bubbles = []; for (let i = 0; i < 46; i++) ovl.bubbles.push({ t0: 2.55 + R() * 0.5 * (i < 30 ? 0.4 : 1.6), x: 160 + (R() - 0.5) * (i < 30 ? 60 : 220), y: 150 + R() * 40, v: 40 + R() * 60, r: 0.8 + R() * (i < 30 ? 3.2 : 1.6), w: 3 + R() * 5, amp: 1 + R() * 3, ph: R() * 6 }); }
    G.world?.flashlight?.flicker?.(3.2, 1);
    // the torch is centimetres from wet cloth: at full power it would blow the close-up out to white
    const fl = G.world?.flashlight, fl0 = fl && typeof fl.intensity === 'number' ? fl.intensity : null;
    const torchK = (k) => { if (fl0 != null) fl.intensity = fl0 * k; };
    torchK(0.1);
    try { scare.shake(1.6, 380); } catch (e) { /* */ }
    const post = G.post;
    const ca0 = post?.ca;
    framePose(m, (p) => {
      // head: slow tilt that keeps going a little too far, one snap the other way at 1.55 s
      const roll = tilt0 * lerp(0.34 * smooth(0.0, 1.4, t), -0.2, smooth(1.55, 1.6, t));
      // face square to the lens, chin lifted (it is much taller), the head's roll creeping a little too far, then one snap
      add(p, 'head', -0.3 + 0.03 * Math.sin(t * 1.7), 0, roll - 0.18);
      add(p, 'neck', -0.14, 0, roll * 0.35);
      // breathing under the wet cloth (the veil panel pulls in and out over the mouth)
      const br = Math.sin(t * 5.2) * 0.5 + 0.5;
      add(p, 'veil', -0.03 * br + 0.02);
      // fingers: spread wide as the hands come up, then close on the camera (arms themselves are IK-placed below)
      const up = smooth(2.1, 2.36, t), grab = smooth(2.34, 2.62, t);
      for (const S of ['L', 'R']) {
        const sg = S === 'L' ? 1 : -1;
        add(p, 'hand' + S, 0.25 * up, 0, 0);
        curl(p, S, 0.22 * up + 0.85 * grab + 0.1 * Math.sin(t * 7 + sg), 0.2 * up * (1 - grab));
      }
    });
    const handTarget = (S) => {
      // camera space: from below the frame, up beside the face, then in at the edges of the frame
      const sg = S === 'L' ? 1 : -1; // it faces us: its left hand is on the camera's right
      const up = easeIO(smooth(2.1, 2.36, t)), grab = easeIO(smooth(2.34, 2.6, t));
      const x = (S === 'L' ? 1 : -1) * lerp(lerp(0.42, 0.36, up), 0.27, grab);
      const y = lerp(-0.62, -0.1 + 0.03 * Math.sin(t * 3 + sg), up) + 0.03 * grab;
      const z = -lerp(0.42, 0.27, grab); // not into the lens: long thin fingers at the frame edges, not two pale mitts
      return new THREE.Vector3(x, y, z).applyMatrix4(cam().matrixWorld);
    };
    job({
      update(dt) {
        if (finished) return false;
        t += dt;
        // distance: appears at arm's length, creeps in, holds (restraint), then is suddenly too close
        const d = t < 1.4 ? lerp(0.62, 0.42, easeIO(smooth(0, 1.4, t))) : t < 2.3 ? lerp(0.42, 0.36, smooth(1.4, 2.3, t)) : lerp(0.36, 0.17, smooth(2.3, 2.6, t)); // never into the near plane (it would cut the veil open)
        const jx = (t < 0.2 ? (R() - 0.5) * 0.02 : 0) + 0.012 * vnoise(t * 0.8, 1, 3);
        const jy = -0.03 + 0.01 * vnoise(t * 0.7, 4, 1) - (t > 1.55 && t < 1.7 ? 0.012 : 0);
        m.setVisible(true);
        placeInView(m, d, jx, jy, 0.05 * Math.sin(t * 0.6));
        if (t > 2.0 && t < 2.7) for (const S of ['L', 'R']) ikArm(m, S, handTarget(S), new THREE.Vector3(S === 'L' ? 1 : -1, -0.6, -0.4).applyQuaternion(cam().quaternion));
        // the frame of something wrong: exactly two rendered frames at 2.34 s
        if (wrongFrames < 0 && t >= 2.34) { wrongFrames = 2; try { scare.shake(2.2, 260); } catch (e) { /* */ } chars.lightning(0.9); }
        if (wrongFrames > 0) {
          w.setVisible(true); m.setVisible(false);
          placeInView(w, 0.3, 0.0, -0.025, 0);
          w.extraPose = (p) => { add(p, 'head', -0.25, 0, -tilt0 * 0.5); add(p, 'neck', -0.1); };
          wrongFrames--;
        } else w.setVisible(false);
        const flick = t < 0.15 || (t > 1.0 && t < 1.08) || (t > 1.55 && t < 1.6) ? 0.15 : 1;
        key.intensity = (wrongFrames >= 0 && w.object3d.visible ? 0.8 : 0.32) * flick * (1 - smooth(2.4, 2.7, t));
        if (w.object3d.visible) setSelfLight(w, key.intensity * 1.6, _keyLow); // from below, for the wrong face
        setSelfLight(m, key.intensity * 0.5, _keyHi, 6); // wet sheen on the cloth folds; the hands stay grey
        if (post) { post.ca = (ca0 ?? 0.35) + 0.5 * smooth(1.6, 2.6, t); }
        // black water
        if (ovl && t > 2.5) {
          ovl.c.style.display = 'block';
          const k = smooth(2.5, 3.4, t);
          ovl.c.style.opacity = String(smooth(2.5, 2.62, t));
          drawWater(ovl, t, k, smooth(3.0, 3.4, t));
          if (t > 2.62) m.setVisible(false);
        }
        if (!done && t >= 3.4) {
          done = true;
          try { onDone && onDone(); } catch (e) { console.error(e); }
        }
        if (done && t >= 3.4 + hold / 1000) {
          const f = smooth(3.4 + hold / 1000, 3.4 + hold / 1000 + 0.6, t);
          if (ovl) { drawWater(ovl, t, 1, 1); ovl.c.style.opacity = String(1 - f); }
          if (f >= 1) { this.kill(); return false; }
        }
        return true;
      },
      kill() {
        finished = true;
        m.setVisible(false); w.setVisible(false); m.extraPose = null; w.extraPose = null;
        m.object3d.removeFromParent(); w.object3d.removeFromParent();
        setSelfLight(m, 0); setSelfLight(w, 0);
        if (post && ca0 != null) post.ca = ca0;
        torchK(1);
        if (ovl) { ovl.c.style.display = 'none'; ovl.c.style.opacity = '0'; }
        if (!done) { done = true; try { onDone && onDone(); } catch (e) { /* */ } }
      },
    });
  };

  // ------------------------------------------------------------ hands in water
  function waterY(pos) {
    if (pos.userData?.surface != null) return pos.userData.surface;
    let y = pos.y;
    try { const r = G.world?.roomAt?.(pos); if (r === 'flood_room' || (WELL && Math.hypot(pos.x - WELL.x, pos.z - WELL.z) < 2.5 && pos.y < -2)) y = FLOOD_WATER; } catch (e) { /* */ }
    return y;
  }
  let ringMat = null;
  function ripple(p, delay = 0, size = 0.5) {
    if (!ringMat) ringMat = new THREE.MeshBasicMaterial({ color: 0x9fb0b4, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const mtl = ringMat.clone();
    const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 40), mtl);
    r.rotation.x = -Math.PI / 2; r.position.copy(p); r.position.y += 0.004; r.scale.setScalar(0.01);
    scene().add(r);
    let t = -delay;
    job({ update(dt) { t += dt; if (t < 0) return true; const k = t / 1.6; r.scale.setScalar(0.05 + size * k); mtl.opacity = 0.35 * (1 - k) * smooth(0, 0.1, t); if (k >= 1) { this.kill(); return false; } return true; }, kill() { r.removeFromParent(); r.geometry.dispose(); mtl.dispose(); } });
  }
  /** Pale hands rise out of the water around pos (pos.y = water surface; in the flood room it is found automatically). */
  scare.handsInWater = (pos, o = {}) => {
    if (!scene() || !pos) return;
    const y0 = waterY(pos);
    const count = Math.max(1, Math.round((o.count ?? 5) / 2));
    const dur = o.duration ?? 6;
    const R = rng(Math.random() * 1e6);
    const base = R() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const ang = base + (i / count) * Math.PI * 2 + (R() - 0.5) * 0.6;
      const dist = (o.radius ?? 1.1) * (0.75 + R() * 0.6);
      const p = new THREE.Vector3(pos.x + Math.sin(ang) * dist, y0, pos.z + Math.cos(ang) * dist);
      let a;
      try { a = new Avatar(chars, 'hands', buildHands(String(R())), { seed: 'h' + i, light: false }); } catch (e) { console.warn('[chars] hands', e); return; }
      scene().add(a.object3d);
      a.object3d.userData.visibleTo = 'both';
      const yaw = Math.atan2(-(pos.x - p.x), -(pos.z - p.z)) + Math.PI + (R() - 0.5) * 0.8; // palms toward the victim
      a.play('stand_still');
      a.update(0.016);
      a.object3d.updateMatrixWorld(true);
      const hy = a.rig.bones.handL.getWorldPosition(new THREE.Vector3()).y - a.object3d.position.y;
      const delay = i * (0.35 + R() * 0.5) + (i === 0 ? 0 : 0.4);
      const rise = 0.42 + R() * 0.18;
      let t = -delay, rippled = false;
      const ph = R() * 10;
      a.extraPose = (pp) => {
        const k = smooth(0, 1.3, t);
        for (const S of ['L', 'R']) {
          const sg = S === 'L' ? 1 : -1;
          add(pp, 'foreArm' + S, 0.06 * Math.sin(t * 0.9 + ph + sg), 0, sg * 0.05 * Math.sin(t * 0.7 + ph));
          add(pp, 'hand' + S, -0.2 * k + 0.1 * Math.sin(t * 1.1 + sg * 2), 0, 0);
          // fingers: open, reaching, then slowly closing on nothing
          curl(pp, S, -0.3 * k + 0.9 * smooth(dur * 0.45, dur * 0.8, t) + 0.15 * Math.max(0, Math.sin(t * 2.3 + ph + sg)), 0.12 * k);
        }
      };
      job({
        update(dt) {
          t += dt;
          if (t < 0) { a.setVisible(false); return true; }
          a.setVisible(true);
          if (!rippled) { rippled = true; ripple(p, 0, 0.6); ripple(p, 0.5, 0.9); try { G.world?.waterRipple?.(p.x, p.z, 1.8); } catch (e) { /* */ } }
          const up = easeIO(smooth(0, 1.6, t)) * rise - (t > dur ? (t - dur) * 1.4 : 0);
          const sway = 0.03 * Math.sin(t * 0.8 + ph);
          a.setPose({ pos: _v.set(p.x + sway, y0 - hy - 0.25 + up, p.z), yaw }, { snap: true });
          if (t > dur + 0.6) { this.kill(); return false; }
          return true;
        },
        kill() { a.dispose(); },
      });
    }
  };

  // ------------------------------------------------------------ wet footprints
  let fpTex = {};
  function footTex(child) {
    const key = child ? 'c' : 'a';
    if (fpTex[key]) return fpTex[key];
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    const blot = (x, y, rx, ry, a = 1) => { const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry)); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.7, `rgba(255,255,255,${a * 0.75})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.translate(x, y); g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); g.translate(-x, -y); g.fillStyle = gr; g.beginPath(); g.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2); g.fill(); g.restore(); };
    // left bare foot, toes up (towards -v)
    blot(30, 100, 15, 19);           // heel
    blot(28, 76, 9, 16, 0.55);       // outer arch (thin)
    blot(32, 48, 19, 18);            // ball
    const toes = [[22, 20, 7.5, 8.5], [33, 17, 5, 6], [41, 20, 4.5, 5], [47, 25, 4, 4.5], [52, 31, 3.5, 4]];
    for (const [x, y, rx, ry] of toes) blot(x, y, rx, ry);
    blot(96, 32, 24, 24); // a drop (right half, top)
    // break up with noise (wet patches)
    const id = g.getImageData(0, 0, 64, 128);
    // punchier core (a soaked sole leaves a full print), ragged wet edges
    for (let i = 0; i < id.data.length; i += 4) { const a0 = id.data[i] / 255; const n = 0.85 + 0.15 * Math.random(); const a = Math.min(1, Math.pow(a0, 0.6) * 1.25) * n; id.data[i] = id.data[i + 1] = id.data[i + 2] = a * 255; }
    g.putImageData(id, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace;
    return (fpTex[key] = t);
  }
  let envCache;
  function findEnv() {
    if (envCache !== undefined) return envCache;
    envCache = null;
    scene()?.traverse((n) => { if (!envCache && n.material && !Array.isArray(n.material) && n.material.envMap) envCache = n.material.envMap; });
    return envCache || scene()?.environment || null;
  }
  /** Wet bare footprints appear one by one from fromPos to toPos. → { stop() } */
  scare.wetFootprints = (fromPos, toPos, o = {}) => {
    if (!scene() || !fromPos || !toPos) return { stop() { } };
    const child = !!o.child;
    const stride = child ? 0.42 : 0.8, footL = child ? 0.19 : 0.31, gap = child ? 0.07 : 0.12;
    const from = fromPos.clone(), to = toPos.clone();
    const dir = to.clone().sub(from).setY(0); const len = dir.length();
    if (len < 0.05) return { stop() { } };
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const yaw = Math.atan2(dir.x, dir.z);
    const n = Math.min(80, Math.floor(len / (stride / 2)) + 1);
    const interval = o.interval ?? (child ? 0.38 : 0.62);
    const life = o.life ?? 14;
    // dark, wet, glossy: ONE mesh for the whole trail (each print has its birth time as an attribute). They read
    // by their sheen: a smooth water film reflects the room at grazing angles (a pale skin on any floor pattern,
    // even the hall's busy tiles), the torch makes a hot highlight, and drips fall between the prints.
    const pos = [], uv = [], born = [], idx = [];
    const hw = footL * 0.24, hl = footL * 0.5;
    const quad = (p, yaw, mirror, at, sx, sz, u0, u1, v0, v1) => {
      const c = Math.cos(yaw), s = Math.sin(yaw), vi = pos.length / 3;
      for (const [x, lz, u, v] of [[-sx, -sz, u0, v0], [sx, -sz, u1, v0], [sx, sz, u1, v1], [-sx, sz, u0, v1]]) {
        pos.push(p.x + x * c + lz * s, p.y, p.z - x * s + lz * c); uv.push(mirror ? u0 + u1 - u : u, v); born.push(at);
      }
      idx.push(vi, vi + 2, vi + 1, vi, vi + 3, vi + 2);
    };
    let last = 0, prevP = null;
    for (let i = 0; i < n; i++) {
      const L = i % 2 === 0;
      const p = from.clone().addScaledVector(dir, i * stride / 2).addScaledVector(side, (L ? 1 : -1) * gap * 0.5);
      try { const h = G.world?.heightAt?.(p.x, p.z); if (h && Number.isFinite(h.y) && Math.abs(h.y - p.y) < 0.6) p.y = h.y; } catch (e) { /* */ }
      if (o.surface) { try { if (G.world?.surfaceAt?.(p) === 'water') continue; } catch (e) { /* */ } }
      p.y += 0.012;
      const at = i * interval; last = at;
      // the print (left half of the texture) — toes point along dir
      quad(p, yaw + (L ? 0.06 : -0.06) + (Math.random() - 0.5) * 0.06, L, at, hw, hl, 0, 0.5, 0, 1);
      // drips between this print and the last (right half of the texture: a round drop)
      if (prevP && !child) for (let k = 0; k < 2; k++) { if (Math.random() < 0.35) continue; const q = prevP.clone().lerp(p, 0.3 + Math.random() * 0.4).addScaledVector(side, (Math.random() - 0.5) * 0.25); const r = 0.012 + Math.random() * 0.02; quad(q, Math.random() * 6, false, at - interval * 0.5, r, r, 0.5, 1, 0.5, 1); }
      prevP = p;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aBorn', new THREE.Float32BufferAttribute(born, 1));
    geo.setIndex(idx); geo.computeBoundingSphere();
    const U = { uT: { value: 0 }, uLife: { value: life }, uStop: { value: 1e9 } };
    const mat = new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 0.05, metalness: 0, envMap: findEnv(), envMapIntensity: 0.9, transparent: true, alphaMap: footTex(child), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBorn; uniform float uT, uStop; varying float vAge;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAge = aBorn > uStop ? -1.0 : uT - aBorn;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLife; varying float vAge;')
        .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
          float fk = vAge < 0.0 ? 0.0 : (vAge < 0.15 ? vAge / 0.15 : 1.0 - smoothstep(uLife * 0.6, uLife, vAge));
          diffuseColor.a *= 0.94 * fk;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.14, 0.35, clamp(vAge / uLife, 0.0, 1.0));')
        .replace('#include <opaque_fragment>', `{
          float ndv = abs(dot(normalize(normal), normalize(vViewPosition)));
          float wet = 1.0 - clamp(vAge / uLife, 0.0, 1.0) * 0.7;
          outgoingLight += vec3(0.11, 0.105, 0.1) * (0.18 + 1.4 * pow(1.0 - ndv, 2.0)) * wet;   // the film catches the room
        }
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'wthk-prints';
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2; mesh.receiveShadow = true; mesh.userData.noPick = true; mesh.frustumCulled = false;
    scene().add(mesh);
    let t = 0, stopped = false;
    const j = job({
      update(dt) {
        t += dt; U.uT.value = t;
        if (t > last + life + 0.2) { this.kill(); return false; }
        return true;
      },
      kill() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); },
    });
    return { stop() { if (!stopped) { stopped = true; U.uStop.value = t; } }, kill() { j.kill(); jobs.delete(j); } };
  };

  // ------------------------------------------------------------ face in the mirror
  /** Someone stands right behind you, visible only in the mirror (the world's mirror is env-mapped, so the
   * reflection is faked: a figure at the mirror-image position is shrunk towards the camera so that it sits just
   * in front of the glass, and clipped to the mirror's outline). */
  scare.faceInMirror = (mirrorObj, ms = 900, o = {}) => {
    const c = cam(); if (!c || !scene()) return;
    const kind = o.kind || 'watcher:behind';
    const a = actor(kind, { key: ':mirror' });
    scene().add(a.object3d);
    a.play('stand_still'); a.setVisible(true);
    const R = G.renderer; if (R) R.localClippingEnabled = true;
    // mirror plane
    let center = new THREE.Vector3(), normal = new THREE.Vector3(), halfU = 0.4, halfV = 0.6, U = new THREE.Vector3(), Vv = new THREE.Vector3(0, 1, 0);
    let mirrorMesh = null;
    mirrorObj?.traverse?.((n) => { if (!mirrorMesh && n.isMesh && n.material && n.material.visible !== false && (n.material.metalness > 0.8 || /mirror|glass/i.test(n.name + (n.material.name || '')))) mirrorMesh = n; });
    const proxy = mirrorObj && !mirrorMesh && (mirrorObj.userData?.proxy || mirrorObj.material?.visible === false || o.center);
    if (proxy || o.center) {
      // an interactable pick proxy (an invisible box), not the glass: the glass hangs on the wall the camera faces
      (o.center ? center.copy(o.center) : mirrorObj.getWorldPosition(center));
      c.getWorldPosition(_v);
      const tc = _v.clone().sub(center).setY(0);
      if (o.normal) normal.copy(o.normal).normalize();
      else if (Math.abs(tc.x) > Math.abs(tc.z)) normal.set(Math.sign(tc.x) || 1, 0, 0); else normal.set(0, 0, Math.sign(tc.z) || 1);
      U.set(-normal.z, 0, normal.x).normalize(); Vv.set(0, 1, 0);
      halfU = o.halfW ?? 0.28; halfV = o.halfH ?? 0.48;
    } else if (mirrorObj) {
      mirrorObj.updateMatrixWorld(true);
      const box = new THREE.Box3();
      let mesh = null;
      mirrorObj.traverse((n) => { if (!mesh && n.isMesh && n.material && (n.material.metalness > 0.8 || /mirror|glass/i.test(n.name + (n.material.name || '')))) mesh = n; });
      const src = mesh || mirrorObj;
      // local bbox of the source geometry (or world box fallback)
      if (src.geometry) { src.geometry.computeBoundingBox(); box.copy(src.geometry.boundingBox); }
      else box.setFromObject(src);
      const size = box.getSize(new THREE.Vector3());
      const ctr = box.getCenter(new THREE.Vector3());
      const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
      const dims = [size.x, size.y, size.z];
      let ni = dims.indexOf(Math.min(...dims));
      const mw = src.geometry ? src.matrixWorld : new THREE.Matrix4();
      center.copy(ctr).applyMatrix4(mw);
      const nq = new THREE.Matrix3().getNormalMatrix(mw);
      normal.copy(axes[ni]).applyMatrix3(nq).normalize();
      const others = [0, 1, 2].filter((i) => i !== ni);
      const sc = new THREE.Vector3().setFromMatrixScale(mw);
      const sv = [sc.x, sc.y, sc.z];
      const A = axes[others[0]].clone().applyMatrix3(nq).normalize(), B = axes[others[1]].clone().applyMatrix3(nq).normalize();
      const hA = dims[others[0]] * sv[others[0]] / 2, hB = dims[others[1]] * sv[others[1]] / 2;
      if (Math.abs(A.y) > Math.abs(B.y)) { Vv.copy(A); halfV = hA; U.copy(B); halfU = hB; } else { Vv.copy(B); halfV = hB; U.copy(A); halfU = hA; }
      halfU *= 0.94; halfV *= 0.94;
    } else {
      c.getWorldPosition(center); c.getWorldDirection(normal); center.addScaledVector(normal, 1.2); normal.negate(); U.set(-normal.z, 0, normal.x).normalize();
    }
    c.getWorldPosition(_v);
    if (normal.dot(_v.clone().sub(center)) < 0) normal.negate();
    const planes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
    // the image is drawn ~1.5 m from the torch but the person it shows stands in the dark behind you: dim it
    for (const m of a.mats) { m.clippingPlanes = planes; m.clipShadows = false; m.needsUpdate = true; m.userData._c0 = m.color.getHex(); m.color.setScalar(o.dim ?? 0.4); }
    const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let t = 0;
    const dur = ms / 1000;
    const side = o.side ?? (Math.random() < 0.5 ? -1 : 1);
    const oldCast = a.meshes.map((x) => x.castShadow);
    a.meshes.forEach((x) => (x.castShadow = false));
    a.extraPose = (p) => { add(p, 'head', -0.1 * smooth(dur * 0.55, dur * 0.8, t), 0, 0); };
    job({
      update(dt) {
        t += dt;
        const cc = cam(); cc.getWorldPosition(_v);
        // the real person would stand ~0.55 m behind the camera (away from the mirror), a little to one side
        const toM = center.clone().sub(_v).setY(0).normalize();
        const real = _v.clone().addScaledVector(toM, -(o.behind ?? 0.38)).addScaledVector(new THREE.Vector3(-toM.z, 0, toM.x), side * 0.24); // right at your shoulder
        const floorY = G.local?.pos?.y ?? (_v.y - 1.6);
        real.y = floorY;
        // reflect across the mirror plane
        const dist = normal.dot(real.clone().sub(center));
        const img = real.clone().addScaledVector(normal, -2 * dist);
        const yaw = Math.atan2(toM.x, toM.z); // the image faces back out of the glass, towards the camera
        // shrink the image towards the camera so its farthest point is just in front of the glass
        const dC = normal.dot(_v.clone().sub(center)); // camera distance to the plane
        const dI = Math.abs(normal.dot(img.clone().sub(_v))) + 0.35;
        const k = clamp((dC - 0.05) / dI, 0.05, 1);
        a.setPose({ pos: img, yaw }, { snap: true });
        a.object3d.position.copy(_v).addScaledVector(img.clone().sub(_v), k);
        a.object3d.scale.setScalar(k);
        a.object3d.visible = t < dur && cc.getWorldDirection(_v2).dot(toM) > 0.2;
        // clip to the pyramid camera -> mirror outline
        corners[0].copy(center).addScaledVector(U, -halfU).addScaledVector(Vv, -halfV);
        corners[1].copy(center).addScaledVector(U, halfU).addScaledVector(Vv, -halfV);
        corners[2].copy(center).addScaledVector(U, halfU).addScaledVector(Vv, halfV);
        corners[3].copy(center).addScaledVector(U, -halfU).addScaledVector(Vv, halfV);
        const mid = center;
        for (let i = 0; i < 4; i++) {
          planes[i].setFromCoplanarPoints(_v, corners[i], corners[(i + 1) % 4]);
          if (planes[i].distanceToPoint(mid) < 0) planes[i].negate();
        }
        if (t >= dur) { this.kill(); return false; }
        return true;
      },
      kill() {
        a.setVisible(false); a.extraPose = null; a.object3d.scale.setScalar(1);
        for (const m of a.mats) { m.clippingPlanes = null; m.needsUpdate = true; if (m.userData._c0 != null) m.color.setHex(m.userData._c0); }
        a.meshes.forEach((x, i) => (x.castShadow = oldCast[i]));
        a.object3d.removeFromParent();
      },
    });
  };

  // ------------------------------------------------------------ flash figure
  /** A figure is there for ms (default 240) — usually under lightning — then is not. Hard cut both ways. */
  scare.flashFigure = (kind = 'watcher:tall_woman', pos, ms = 240, o = {}) => {
    if (!scene() || !pos) return;
    const a = actor(kind, { key: ':flash' });
    scene().add(a.object3d);
    a.setPose({ pos, yaw: o.yaw ?? facingCamYaw(pos) }, { snap: true });
    a.play(o.anim || 'stand_still');
    a.setVisible(true);
    a.update(0.016);
    if (o.lightning !== false) chars.lightning(o.intensity ?? 1.6);
    let t = 0;
    job({
      update(dt) { t += dt; if (t * 1000 >= ms) { this.kill(); return false; } return true; },
      kill() { a.setVisible(false); a.object3d.removeFromParent(); },
    });
    return a;
  };

  // ------------------------------------------------------------ the veil lift
  /** Ch5: the Mourner lifts the veil. Uses opts.mourner or the nearest live Mourner, else one stands 1.7 m ahead.
   * The face beneath is the Spouse, decades older (gender of the Spouse player). onDone after ~7 s. */
  scare.mourneReveal = (onDone, o = {}) => {
    let m = o.mourner || null;
    const c = cam();
    if (!m) {
      let best = 1e9;
      for (const a of chars.list()) if (a.kind === 'mourner' && a.object3d.visible && a.object3d.parent && c) { const d = a.object3d.position.distanceTo(c.position); if (d < best) { best = d; m = a; } }
    }
    let own = false;
    if (!m && c && scene()) {
      own = true;
      m = chars.createAvatar('mourner', { add: true, gender: chars.genderOf('spouse') });
      c.getWorldPosition(_v); c.getWorldDirection(_v2); _v2.y = 0; _v2.normalize();
      const p = _v.clone().addScaledVector(_v2, 1.7); p.y = G.local?.pos?.y ?? (_v.y - 1.6);
      m.setPose({ pos: p, yaw: facingCamYaw(p) }, { snap: true });
    }
    if (!m) { setTimeout(() => onDone && onDone(), 3000); return; }
    const g = chars.genderOf('spouse');
    if (m.gender !== g && m.setGender) m.setGender(g);
    hookScene();
    m.play('veil_lift', { restart: true });
    // face light: the figure's own camera-facing fill (material uniform: adding a real light here would
    // recompile every shader in the house at the climax), so the reveal reads even with the torch off
    const selfK = (k) => setSelfLight(mm, k, _keyUp);
    const fl = { removeFromParent() { selfK(0); } };
    let t = 0, done = false, flashed = false;
    const mm = m;
    job({
      update(dt) {
        t += dt;
        selfK(0.14 * smooth(2.2, 4.0, t) * (1 - smooth(9, 11, t)));
        // the moment the cloth clears the face: stillness, then one small breath of a shake
        // the lifted cloth bunches up on the crown instead of standing off the head like a rigid shell
        const lift = smooth(1.5, 4.2, t);
        mm.rig.bones.veil.scale.setScalar(1 - 0.5 * lift);
        if (!flashed && t > 3.3) { flashed = true; try { scare.shake(0.5, 500); } catch (e) { /* */ } }
        if (!done && t > 7.0) { done = true; try { onDone && onDone(); } catch (e) { console.error(e); } }
        if (t > 11) { this.kill(); return false; }
        return true;
      },
      kill() { fl.removeFromParent(); fl.dispose?.(); if (!done) { done = true; try { onDone && onDone(); } catch (e) { /* */ } } },
    });
    return m;
  };

  // ------------------------------------------------------------ frame update
  // scares run on wall-clock time (the main loop caps dt at 0.1 s; on a slow phone the close-up must still
  // take ~3.4 s so it stays in step with GAMEPLAY's timers and the audio stinger)
  let lastNow = 0;
  scare.update = (dt) => {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    if (lastNow && !chars.fixedStep) dt = clamp(now - lastNow, 0, 0.25);
    lastNow = now;
    for (const s of shakes) s.t += dt;
    shakeOff = shakeSample();
    for (const j of [...jobs]) {
      let keep = true;
      try { keep = j.update(dt) !== false; } catch (e) { console.error('[chars] scare job', e); keep = false; try { j.kill(); } catch (e2) { /* */ } }
      if (!keep) jobs.delete(j);
    }
  };
  scare.busy = () => jobs.size > 0;
  scare.dispose = () => { for (const j of jobs) { try { j.kill(); } catch (e) { /* */ } } jobs.clear(); ov?.c.remove(); ov = null; };
  return scare;
}
