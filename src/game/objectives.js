// Objectives + stuck nudges (every phone, derived from shared state — survives reloads and host changes).
// Each phone works out what ITS player should be doing now (a STORY hint key) and shows it quietly when it
// changes. If nothing has progressed for 90 s it says it again more plainly (`<key>_stuck` if STORY has one)
// and makes the thing to tap glow softly; at 180 s it also suggests talking. Beginner-first: never a dead end.
import { later } from './util.js';

const TARGET = {
  ch0_arrive: 'front_door', ch0_key: 'key_urli', ch0_key_stuck: 'key_urli', ch0_door: 'front_door',
  ch1_letter: 'maa_letter', ch1_explore: 'maa_letter',
  ch2_photo: 'photo_code', ch2_safe: 'study_safe', ch2_safe_wait: 'study_safe', ch2_dumbwaiter_top: 'dumbwaiter_top',
  ch2_dumbwaiter_bottom: 'dumbwaiter_bottom', ch2_code_tell: 'dumbwaiter_bottom', ch2_fuse: 'fuse_board',
  ch3_nursery: 'nursery_drawings', ch3_melody_heir: 'piano', ch3_melody_spouse: 'nursery_drawings',
  ch3_floorboard: 'floorboard', ch3_box: 'rintu_box', ch3_key_door: 'locked_room_door',
  ch4_clock: 'clock', ch4_split: 'generator_crank', ch4_crank_hold: 'generator_crank', ch4_wade: 'pendulum', ch4_return: 'clock',
  ch5_door_key: 'locked_room_door', ch5_box: 'maa_box', ch5_card: 'place_card',
};

export function objectiveFor(st, role, solo, room) {
  const ch = st.chapter ?? 0, f = st.f || {}, it = st.items || {}, me = role;
  if (st.taken?.[me]) return st.taken[me].split ? 'taken_pocket_split' : 'taken_pocket';
  if (f.cutscene || f.counting) return null;
  switch (ch) {
    // on the drive the first job is simply: go up to the house (the key hint once you're on the verandah)
    case 0: return !f.key ? (room === 'drive' ? 'ch0_arrive' : 'ch0_key') : !f.frontDoor ? 'ch0_door' : 'ch0_inside';
    case 1: {
      const read = me === 'heir' ? f.letterHeir : f.letterSpouse;
      if (!read) return 'ch1_letter';
      if (me === 'spouse' && !f.letterHeir && !solo) return 'ch1_letter_spouse';
      return 'ch1_after_letter';
    }
    case 2:
      if (f.fuseIn) return 'ch2_reunite';
      if (me === 'heir') {
        if (!f.codeSeen) return 'ch2_photo';
        if (it.fuse === me) return 'ch2_fuse';
        if (it.fuse === 'dw') return 'ch2_dumbwaiter_bottom';
        return 'ch2_code_tell';
      }
      if (!f.safeOpen) return f.codeSeen ? 'ch2_safe' : 'ch2_safe_wait';
      if (it.fuse === me) return 'ch2_dumbwaiter_top';
      return 'ch2_sent';
    case 3:
      if (!f.melody) {
        if (me === 'spouse') return f.melodyRead ? 'ch3_melody' : 'ch3_melody_spouse';
        return f.musicHeard ? 'ch3_melody_heir' : 'ch3_nursery';
      }
      if (!f.boardUp) return 'ch3_floorboard';
      if (!f.hasKey) return 'ch3_box';
      return 'ch3_key_door';
    case 4:
      if (!f.clockSeen && !f.pendulum) return 'ch4_clock';
      if (!f.pendulum) {
        const c = st.crank || {};
        if (c.d && c.by === me) return 'ch4_crank_hold';
        if (c.d || solo) return 'ch4_wade';
        return 'ch4_split';
      }
      if (!f.pendulumIn) return it.pendulum === me ? 'ch4_return' : 'ch4_follow';
      return null;
    case 5:
      if (st.ending) return null;
      if (st.choice?.open) return st.choice[me] ? 'choiceWaiting' : 'ch5_choose';
      if (!f.lockedOpen) return it.key === me ? 'ch5_door_key' : 'ch5_door';
      if (me === 'heir') return f.boxRead ? 'ch5_together' : 'ch5_box';
      return 'ch5_card';
    default: return null;
  }
}

export function createObjectives(S) {
  const { G, H } = S;
  let cur = null, lastKey = '', lastProgress = 0, nudges = 0, glow = null;
  const text = (k) => {
    const t = G.story?.hints?.[k] ?? G.story?.ui?.[k];
    return t ? H.text(t, { partner: H.nameOf(H.partnerRole(G.local.role)) }) : '';
  };
  function progressKey(st) {
    return JSON.stringify([st.chapter, Object.keys(st.f || {}).length, st.items, st.taken?.[G.local.role] ? 1 : 0, st.choice?.[G.local.role] || 0]);
  }
  function show(k, ms = 12000) { const t = text(k); if (t) G.ui?.setHint?.(t, { ms }); }

  function highlight(id) {
    unglow();
    const p = id && H.iaPos(id);
    const ia = id && H.ia(id);
    if (!p || !H.THREE || ia?.enabled === false) return;
    const vt = ia?.visibleTo; if (vt && vt !== 'both' && vt !== G.local.role) return;
    // PERF: a WORLD pool lamp (adding a PointLight to the scene recompiles every shader in view)
    const lp = H.V(p.x, p.y + 0.25, p.z);
    let light = G.world?.addLight?.({ pos: lp, color: 0xffd7a0, intensity: 0, distance: 2.6, priority: 6 });
    if (!light) { light = new H.THREE.PointLight(0xffd7a0, 0, 2.6, 2); light.position.copy(lp); G.scene?.add(light); }
    glow = { light, t: 0, life: 25 };
    H.audio.play('ring_glint', { pos: p, volume: 0.7 });
  }
  function unglow() { if (glow) { if (glow.light.isLight) { glow.light.removeFromParent(); glow.light.dispose?.(); } else G.world?.removeLight?.(glow.light); glow = null; } }

  function update(dt) {
    const st = G.state?.get?.() || {};
    const T = S.time();
    const pk = progressKey(st);
    if (pk !== lastKey) { lastKey = pk; lastProgress = T; nudges = 0; unglow(); }
    const k = objectiveFor(st, G.local.role, !!G.solo, G.local.room);
    if (k !== cur) {
      cur = k;
      // the chapter scripts also post hints at their beats; ours follow a moment later so neither is lost
      // …and never over the chapter card or the ch0 controls tutorial (S.local.quietUntil)
      if (k) { const go = () => { if (cur !== k) return; const q = (S.local.quietUntil || 0) - S.time(); if (q > 0) later(go, q * 1000); else show(k); }; later(go, 2500); }
    }
    if (glow) {
      glow.t += dt;
      glow.light.intensity = 0.25 + 0.9 * Math.max(0, Math.sin(glow.t * 2.4)) ** 4;
      if (glow.t > glow.life) unglow();
    }
    // stuck: nothing has changed for 90 s (game time; dev ?ts scales it)
    if (!cur || G.local.state === 'cutscene' || G.local.inputLocked) return;
    const idle = T - lastProgress;
    if (idle > 90 * (nudges + 1)) {
      nudges++;
      const plain = G.story?.hints?.[cur + '_stuck'] ? cur + '_stuck' : cur;
      if (/^taken_pocket/.test(cur)) show(G.story?.ui?.pocketExit ? 'pocketExit' : cur, 15000);
      else if (nudges >= 2 && nudges % 2 === 0) { show(plain, 9000); later(() => show('stuck_generic', 7000), 9500); }
      else show(plain, 15000);
      highlight(TARGET[cur] || TARGET[plain]);
      G.bus?.emit?.('game:stuck', { key: cur, nudges, idle });
    }
  }
  // re-show the current objective (rejoin, after a count)
  function reassert() { if (cur) show(cur); }
  return { update, reassert, get current() { return cur; }, get glowing() { return !!glow; }, objectiveFor };
}
