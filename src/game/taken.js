// Being taken: no deaths. Close-up → black water → memory pocket (always with a hint pointing OUT, and a
// door that lets you out — by the front door). The partner finds the glinting wedding ring where you were
// taken and taps it → you are back beside them. Both taken → both wake in the hall at the checkpoint.
// Also: the mimic (the house wearing your partner).
import { later, sleep } from './util.js';
import { POCKET, POCKET_HINT, CHECKPOINTS } from './data.js';

export function createTaken(S) {
  const { G, H } = S;
  const { V, toV, arr } = H;

  // ── host ──
  let bothT = 0;
  const takenAt = {};
  function take(role, pos) {
    if (!S.isHost() || S.isTaken(role)) return;
    if (G.dev) console.debug('[game] TAKE', role, H.arr(pos), 'mourner', H.arr(S.mourner.m.pos), S.mourner.m.st);
    const ch = S.chapter();
    const pocket = POCKET[ch] || 'pocket_ch2';
    // ch2: the slammed door is between you — the partner can't reach the ring; the pocket gives you back itself
    const split = ch === 2 && !S.flag('splitDone');
    S.set('taken.' + role, { p: arr(pos), pocket, t: Date.now(), ...(split ? { split: 1 } : {}) });
    takenAt[role] = S.time(); S.lastTake = S.time();
    const k = 'stats.taken_' + role;
    S.set(k, (S.st(k) || 0) + 1);
    S.fx('taken', { role, pocket }, role);
    S.fx('partner_taken', { role, p: arr(pos), split: split ? 1 : 0 }, H.partnerRole(role));
    S.mourner.grace(6);
    // no partner at all (alone without a bot): let the pocket door be the only way, plus a timeout
  }

  function rescue(role, by) {
    if (!S.isTaken(role) || by === role) return;
    const rescuer = S.player(by);
    const t = S.st('taken.' + role);
    const ring = t?.p ? toV(t.p) : null;
    // beside the partner who picked up the ring; if they are not at it (the solo bot), where you were taken —
    // never somewhere you can't get back from (ch2: the split door is locked between the floors)
    let p = rescuer?.pos && (!ring || rescuer.pos.distanceTo(ring) < 3) ? rescuer.pos.clone().add(V(0.7, 0, 0.4)) : ring;
    if (p) {
      try {
        const lvl = p.y < -1.5 ? 'lower' : 'main';
        const q = G.world?.nearestWalkable?.(p, lvl, 1.5);
        if (q && Number.isFinite(q.x)) p = V(q.x, p.y, q.z);
      } catch (e) { /* */ }
    }
    S.set('taken.' + role, null);
    clearWay(p);
    S.fx('rescued', { p: arr(p) }, role);
    S.fx('toast', { text: H.text(G.story?.ui?.rescuer || '', { partner: H.nameOf(role) }) }, by);
    S.fx('sound', { name: 'ring_drop', pos: arr(p) }, by);
  }

  // whoever comes back gets a breath: the Mourner can't take them again right where they come back
  function clearWay(pos) {
    S.mourner.grace(10);
    S.lastTake = S.time();
    const m = S.mourner.m;
    if (m?.on && pos && m.pos.distanceTo(pos) < 10 && m.st !== 'leaving') S.mourner.leave();
  }
  function selfExit(role) {
    if (!S.isTaken(role)) return;
    S.set('taken.' + role, null);
    // the pocket door always lets you out by the way OUT: the hall by the front door (during the split, your
    // own side of the slammed door, or you could never reach your half of the puzzle again)
    const split = S.chapter() === 2 && !S.flag('splitDone');
    const anchor = split ? CHECKPOINTS[2][role] : 'spawn_hall_' + role;
    clearWay(H.anchorPos(anchor));
    S.fx('rescued', { anchor, out: true }, role);
  }

  function hostUpdate(dt) {
    const h = S.isTaken('heir'), s = S.isTaken('spouse');
    for (const role of ['heir', 'spouse']) {
      const t = S.st('taken.' + role);
      if (!t?.split) continue;
      takenAt[role] ??= S.time();
      if (S.time() - takenAt[role] > 25 || S.flag('splitDone')) { takenAt[role] = null; selfExit(role); }
    }
    const solo = !S.partnerPresent() || G.solo;
    if ((h && s) || (solo && (h || s))) {
      bothT += dt;
      const wait = solo ? 22 : 4;
      if (bothT > wait) {
        bothT = 0;
        S.set('taken', {});
        const cp = CHECKPOINTS[S.chapter()] || CHECKPOINTS[1];
        const hall = S.chapter() === 2 ? CHECKPOINTS[2] : { heir: 'spawn_hall_heir', spouse: 'spawn_hall_spouse' };
        S.fx('wake', { anchor: (hall || cp).heir }, 'heir');
        S.fx('wake', { anchor: (hall || cp).spouse }, 'spouse');
        S.mourner.despawn();
        S.mourner.grace(25);
      }
    } else bothT = 0;
  }

  // ── every phone: presentation ──
  let wasTaken = false;
  async function onTaken({ pocket }) {
    const L = G.local;
    L.state = 'cutscene'; L.inputLocked = true;
    G.ui?.setHint?.(null);
    H.audio.stinger('sting_taken');
    G.ui?.vibrate?.([200, 60, 300]);
    S.say('vo_mourner_go', { private: true, noSub: false });
    await new Promise((res) => {
      let done = false;
      const fin = () => { if (!done) { done = true; res(); } };
      if (G.chars?.scare?.takenCloseup) { try { G.chars.scare.takenCloseup(fin); } catch (e) { fin(); } }
      animPost('taken', 0, 1, 1200);
      later(fin, 3500);
    });
    H.audio.play('taken_plunge');
    H.audio.muffle(1, 400);
    await G.ui?.fade?.(true, 500);
    G.player?.teleport?.(pocket);
    ensurePocketExit(pocket);
    await wait(1200);
    H.audio.muffle(0, 1500);
    animPost('taken', 1, 0, 1500);
    H.audio.play('surface_gasp');
    G.ui?.fade?.(false, 1500);
    L.state = 'pocket'; L.inputLocked = false;   // free to walk in the memory pocket (ENGINE player treats it like normal)
    G.ui?.showCard?.('', H.text(G.story?.ui?.takenSub || ''), 3000);
    const split = !!G.state?.get?.('taken.' + L.role)?.split, hs = G.story?.hints || {};
    G.ui?.setHint?.(H.text((split && hs.taken_pocket_split) || hs.taken_pocket || '', { partner: H.nameOf(H.partnerRole(L.role)) }));
    G.audio?.setAmbience?.('memory');
  }

  async function onRescued({ p, anchor, out }) {
    const L = G.local;
    L.state = 'cutscene'; L.inputLocked = true;
    await G.ui?.fade?.(true, 600);
    if (anchor) G.player?.teleport?.(anchor);
    else if (p) { const q = toV(p); G.player?.teleport?.(q, { level: q.y < -1.5 ? 'lower' : q.y > 2.5 ? 'attic' : 'main' }); }
    await wait(500);
    L.state = 'normal'; L.inputLocked = false;
    G.ui?.fade?.(false, 900);
    G.ui?.setHint?.(null);
    if (!out) G.ui?.toast?.(H.text(G.story?.ui?.rescued || ''));
    G.audio?.setAmbience?.(G.world?.roomAt?.(G.local.pos) || 'hall');
  }

  async function onWake({ anchor }) {
    const L = G.local;
    L.state = 'cutscene'; L.inputLocked = true;
    await G.ui?.fade?.(true, 600);
    G.player?.teleport?.(anchor);
    await wait(900);
    L.state = 'normal'; L.inputLocked = false;
    H.audio.play('surface_gasp');
    G.ui?.fade?.(false, 1400);
    G.ui?.toast?.(H.text(G.story?.hints?.both_taken || ''));
    G.ui?.setHint?.(null);
  }

  let rescueHint = null;
  function onPartnerTaken({ role, p, split }) {
    G.ui?.subtitle?.(H.text(G.story?.subtitles?.['partner_taken_' + role] || ''), { ms: 3500 });
    G.ui?.vibrate?.([80, 60, 80]);
    later(() => {
      H.audio.play('ring_drop', { pos: toV(p) });
      const hs = G.story?.hints || {};
      if (!G.state?.get?.('taken.' + role)) return;   // already back
      rescueHint = H.text((split && hs.rescue_split) || hs.rescue_find || '', { partner: H.nameOf(role) });
      G.ui?.setHint?.(rescueHint);
    }, 1600);
  }

  // ring meshes + interactables (state-driven, every phone)
  const rings = {};
  function ringMesh() {
    const THREE = H.THREE;
    const g = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: 1, roughness: 0.25, emissive: 0x5a4210, emissiveIntensity: 0.6 }));
    torus.rotation.x = Math.PI / 2 - 0.25; torus.position.y = 0.012;
    g.add(torus);
    // PERF: the glint is a WORLD pool lamp when available (a scene PointLight changes every shader's program key)
    let glint = null;
    if (!G.world?.addLight) { glint = new THREE.PointLight(0xffd890, 0.6, 2.2, 2); glint.position.y = 0.12; g.add(glint); }
    // a bigger invisible pick target so a tap finds it
    const pick = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    pick.position.y = 0.2; g.add(pick);
    g.userData.glint = glint; g.userData.pick = pick;
    return g;
  }
  function sync(st) {
    const tk = st.taken || {};
    // the partner is back: drop the "find the ring" hint (if it is still up) and say what to do now
    if (rescueHint && !tk[H.partnerRole(G.local.role)]) {
      const cur = G.ui?.hintText;
      if (cur === undefined || cur === rescueHint || cur === G.text?.(rescueHint)) { G.ui?.setHint?.(null); later(() => S.objectives?.reassert?.(), 1500); }
      rescueHint = null;
    }
    for (const role of ['heir', 'spouse']) {
      const t = tk[role];
      const id = 'ring_' + role;
      if (t && t.p && !rings[role]) {
        const mesh = ringMesh();
        const p = toV(t.p);
        let y = p.y;
        try { const h = G.world?.heightAt?.(p.x, p.z); if (h && Number.isFinite(h.y) && Math.abs(h.y - p.y) < 1.5) y = h.y; } catch (e) { /* */ }
        mesh.position.set(p.x, y, p.z);
        mesh.userData.visibleTo = H.partnerRole(role);
        mesh.userData.pick.userData.interactId = id;
        mesh.userData.pick.userData.visibleTo = H.partnerRole(role);
        G.scene?.add(mesh);
        mesh.visible = G.local.role !== role;
        if (!mesh.userData.glint && G.world?.addLight) mesh.userData.glint = G.world.addLight({ pos: mesh.position.clone().setY(y + 0.12), color: 0xffd890, intensity: 0, distance: 2.2, priority: 6 });
        rings[role] = mesh;
        try {
          if (G.world?.addInteractable && !G.world.interactables?.has?.(id)) G.world.addInteractable({ id, pos: mesh.position.clone(), room: G.world.roomAt?.(mesh.position), radius: 1.4, prompt: H.text(G.story?.ui?.p_ring || 'Pick it up'), mesh: mesh.userData.pick });
          G.world?.setInteractable?.(id, { enabled: true, visibleTo: H.partnerRole(role), prompt: H.text(G.story?.ui?.p_ring || 'Pick it up') });
        } catch (e) { console.error('[game] ring interactable', e); }
        if (!G.world?.pickables?.includes?.(mesh.userData.pick)) G.world?.pickables?.push?.(mesh.userData.pick);
      } else if (!t && rings[role]) {
        const mesh = rings[role];
        mesh.removeFromParent();
        if (mesh.userData.glint && !mesh.userData.glint.isLight) G.world?.removeLight?.(mesh.userData.glint);
        try { G.world?.setInteractable?.(id, { enabled: false }); } catch (e) { /* */ }
        const pk = G.world?.pickables; if (pk) { const i = pk.indexOf(mesh.userData.pick); if (i >= 0) pk.splice(i, 1); }
        delete rings[role];
      }
    }
    const meTaken = !!tk[G.local.role];
    if (wasTaken && !meTaken && (G.local.state === 'taken' || G.local.state === 'pocket')) G.local.state = 'normal';
    wasTaken = meTaken;
  }

  let glintT = 0;
  function clientUpdate(dt) {
    glintT += dt;
    for (const r of Object.values(rings)) {
      if (r.userData.glint) r.userData.glint.intensity = r.visible ? 0.35 + 0.5 * Math.max(0, Math.sin(glintT * 2.3)) ** 6 : 0;
    }
    if (glintT > 4) {
      glintT = 0;
      for (const [role, r] of Object.entries(rings)) if (role !== G.local.role && G.local.pos && G.local.pos.distanceTo(r.position) < 14) H.audio.play('ring_glint', { pos: r.position.clone(), volume: 0.6 });
    }
  }

  // pocket door: an exit in every memory pocket
  const pocketDoors = {};
  function ensurePocketExit(pocket) {
    if (pocketDoors[pocket]) return;
    if (G.world?.interactables?.has?.(pocket + '_exit')) { pocketDoors[pocket] = true; return; } // WORLD placed it
    const a = G.world?.anchors?.get?.(pocket); if (!a) return;
    const id = 'pocket_exit';
    if (G.world?.interactables?.has?.(id) && G.world.interactables.get(id)._pocket === pocket) return;
    const THREE = H.THREE;
    const p = toV(a.pos);
    // camera/avatar yaw (0 looks to -Z): WORLD's a.yaw, else rotY + PI (docs/CONTRACT_CHANGES.md)
    const yaw = Number.isFinite(a.yaw) ? a.yaw : (a.rotY || 0) + Math.PI;
    const fwd = V(-Math.sin(yaw), 0, -Math.cos(yaw)); // the way you look as you wake
    const doorPos = p.clone().addScaledVector(fwd, -2.2); // behind you as you wake
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.05, 0.08), new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.8 }));
    door.position.copy(doorPos).setY(p.y + 1.03); door.rotation.y = yaw + Math.PI;
    door.userData.interactId = id;
    G.scene?.add(door);
    // PERF: WORLD pool lamp when available (see the ring glint)
    if (G.world?.addLight) G.world.addLight({ pos: doorPos.clone().setY(p.y + 0.1), color: 0xbfd0ff, intensity: 0.5, distance: 3, room: a.room, level: a.level });
    else { const crack = new THREE.PointLight(0xbfd0ff, 0.5, 3, 2); crack.position.copy(doorPos).setY(p.y + 0.1); G.scene?.add(crack); }
    try {
      if (G.world?.addInteractable && !G.world.interactables?.has?.(id)) G.world.addInteractable({ id, pos: doorPos.clone(), room: a.room, radius: 1.6, prompt: H.text(G.story?.ui?.pocketExitPrompt || 'Go out'), mesh: door });
      G.world?.setInteractable?.(id, { enabled: true, prompt: H.text(G.story?.ui?.pocketExitPrompt || 'Go out') });
      const rec = G.world?.interactables?.get?.(id); if (rec) { rec._pocket = pocket; rec.pos = doorPos.clone(); rec.object3d = door; }
    } catch (e) { /* */ }
    if (!G.world?.pickables?.includes?.(door)) G.world?.pickables?.push?.(door);
    pocketDoors[pocket] = door;
    // the hint note (if WORLD did not place one)
    const hintId = POCKET_HINT[pocket];
    if (hintId && !G.world?.interactables?.has?.(hintId)) {
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), new THREE.MeshStandardMaterial({ color: 0xd9cfb4, roughness: 0.9, emissive: 0x221d14 }));
      paper.rotation.x = -Math.PI / 2; paper.position.copy(p).addScaledVector(fwd, 1.0).setY(p.y + 0.01);
      paper.userData.interactId = hintId; G.scene?.add(paper);
      try { G.world?.addInteractable?.({ id: hintId, pos: paper.position.clone(), room: a.room, radius: 1.5, prompt: H.text(G.story?.ui?.p_read || 'Read'), mesh: paper }); } catch (e) { /* */ }
      if (!G.world?.pickables?.includes?.(paper)) G.world?.pickables?.push?.(paper);
    }
  }

  function animPost(key, from, to, ms) {
    if (!G.post) return;
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      G.post[key] = from + (to - from) * k;
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }
  const wait = sleep;

  // ── the mimic: the house wearing your partner (local, target phone) ──
  let mimicBusy = false;
  async function mimic() {
    if (mimicBusy || !G.chars?.createAvatar) return;
    const partner = H.partnerRole(G.local.role);
    const me = G.local.pos; if (!me) return;
    // find an anchor ahead, 6–14 m, roughly in view, same level, not where the partner really is
    const f = V(); G.camera.getWorldDirection(f); f.y = 0; f.normalize();
    let best = null, bs = -1;
    for (const [id, a] of G.world?.anchors || []) {
      if (!/^(mourner_main|mourner_lower|ghost_|spawn_hall)/.test(id)) continue;
      const p = toV(a.pos); const d = p.distanceTo(me);
      if (d < 6 || d > 14 || Math.abs(p.y - me.y) > 1.5) continue;
      const dir = p.clone().sub(me).setY(0).normalize();
      const sc = dir.dot(f);
      const rp = G.remote?.pos ? toV(G.remote.pos) : null;
      if (rp && rp.distanceTo(p) < 5) continue;
      if (sc > 0.55 && sc > bs) { bs = sc; best = { p, a }; }
    }
    if (!best) return;
    mimicBusy = true;
    let av = null;
    try { av = G.chars.createAvatar('mimic:' + partner); if (av?.object3d && !av.object3d.parent) G.scene.add(av.object3d); } catch (e) { av = null; }
    if (!av) { mimicBusy = false; return; }
    const yaw = Math.atan2(best.p.x - me.x, best.p.z - me.z); // face the player (CHARS yaw: 0 looks to -Z)
    av.setGender?.(G.remote?.gender || (partner === 'heir' ? G.genders?.heir : G.genders?.spouse));
    av.setPose?.({ pos: best.p, yaw, pitch: 0 });
    av.setFlashlight?.(false);
    av.play?.('stand_still', { loop: true });
    av.setVisible?.(true);
    H.audio.play('sting_mimic');
    const t0 = performance.now();
    await new Promise((res) => {
      const tick = () => {
        const d = G.local.pos.distanceTo(best.p);
        const el = performance.now() - t0;
        if (d < 4.5 || el > 9000) return res();
        requestAnimationFrame(tick);
      };
      tick();
    });
    // it turns away and walks into the dark
    av.play?.('walk', { loop: true });
    const away = best.p.clone().sub(G.local.pos).setY(0).normalize();
    const t1 = performance.now();
    await new Promise((res) => {
      const tick = () => {
        const el = (performance.now() - t1) / 1000;
        const p = best.p.clone().addScaledVector(away, el * 1.2);
        av.setPose?.({ pos: p, yaw: Math.atan2(-away.x, -away.z), pitch: 0 });
        if (el > 2.6) return res();
        requestAnimationFrame(tick);
      };
      tick();
    });
    try { av.setVisible?.(false); av.dispose?.(); av.object3d?.removeFromParent?.(); } catch (e) { /* */ }
    mimicBusy = false;
  }

  return { take, rescue, selfExit, hostUpdate, sync, clientUpdate, onTaken, onRescued, onWake, onPartnerTaken, mimic };
}
