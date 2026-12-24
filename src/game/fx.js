// Presentation cues (fx) — run on the targeted phone(s). The host sends them with S.fx(name, data, to).
import { later, sleep } from './util.js';
import { GHOSTS } from './data.js';

export function registerFx(S) {
  const { G, H } = S;
  const { V, toV } = H;
  const on = (name, fn, onlyIfMissing = false) => {
    if (onlyIfMissing && G.fxHandlers && G.fxHandlers[name]) return;
    if (G.onFx) G.onFx(name, fn);
    else G.bus?.on?.('fx:' + name, (e) => fn(e?.data ?? e, e?.meta));
  };
  const wait = sleep;
  const yawFacing = (d) => Math.atan2(-d.x, -d.z); // CHARS/camera convention: yaw 0 looks to -Z
  const story = () => G.story || {};
  const sub = (key, ms = 3500, extra) => { const t = story().subtitles?.[key]; if (t) G.ui?.subtitle?.(H.text(t, extra), { ms }); };

  // ── basics (fallbacks if ENGINE has none) ──
  on('hint', (d) => G.ui?.setHint?.(d?.text ? H.text(d.text) : null), true);
  on('toast', (d) => d?.text && G.ui?.toast?.(H.text(d.text)), true);
  on('subtitle', (d) => G.ui?.subtitle?.(d?.text ? H.text(d.text) : '', { ms: d?.ms || 3200, who: d?.who }), true);
  on('fade', (d) => G.ui?.fade?.(!!d?.black, d?.ms ?? 800), true);
  on('vibrate', (d) => G.ui?.vibrate?.(d?.pattern || [80]), true);
  on('say', (d) => S.say(d.id, { pos: d.pos, private: d.private }), true);

  // sound: optional dur (loop then stop) — overrides ENGINE's simple one
  on('sound', (d) => {
    if (!d?.name) return;
    const pos = d.pos ? toV(d.pos) : undefined;
    if (d.dur) { const h = H.audio.loop(d.name, { pos, volume: d.volume ?? 1 }); later(() => h?.stop?.(1500), d.dur * 1000); return; }
    if (d.name.startsWith('sting_')) { H.audio.stinger(d.name); return; }
    H.audio.play(d.name, { pos, volume: d.volume ?? 1 });
  });
  on('note', (d) => S.showNote(d.id));
  on('lightning', (d) => {
    S.lightningLocal(d?.intensity ?? 1, !!d?.near);
    if (G.local.room === 'drive' || G.local.room === 'verandah') G.ui?.vibrate?.([20]);
  });
  on('teleport', (d) => {
    if (d.anchor) G.player?.teleport?.(d.anchor, d.yaw != null ? { yaw: d.yaw } : undefined);
    else if (d.p) G.player?.teleport?.(toV(d.p));
  });
  on('piano_close', () => S.closePiano?.());

  // ── chapter title card + clock chimes ──
  on('chapter', async (d) => {
    const ch = story().chapters?.find((c) => c.n === d.n);
    if (d.chime) H.audio.chime(d.chime, H.placePos('clock'));
    if (!ch) return;
    S.local.chapterStart = S.time();
    S.local.quietUntil = S.time() + 10;   // objectives wait: the card, then the chapter's own opening hint first
    G.ui?.setHint?.(null);
    G.ui?.showCard?.(H.text(ch.title), H.text(`${ch.time} — ${ch.sub || ''}`), 5000);
  });

  // ── tutorial (chapter 0), timed locally ──
  on('tutorial', async () => {
    const h = story().hints || {};
    // solo: there is no partner to talk to, so the last card is skipped
    const seq = G.solo ? [['tut_look', 0], ['tut_walk', 6500], ['tut_light', 13000], ['tut_use', 19500], [null, 26500]]
      : [['tut_look', 0], ['tut_walk', 6500], ['tut_light', 13000], ['tut_use', 19500], ['tut_talk', 26000], [null, 33000]];
    S.local.quietUntil = S.time() + (G.solo ? 27 : 33.5);   // objectives wait until the controls have been shown
    for (const [k, t] of seq) later(() => { if (S.chapter() === 0) G.ui?.setHint?.(k ? H.text(h[k]) : null); }, t);
  });

  // ── Rintu counts: hide by ten ──
  on('count', async (d) => {
    const step = (d?.step || 1.05) * 1000;
    const U = story().ui || {};
    const hidden = () => G.local.still && !G.local.flashOn;
    S.local.counting = true;
    G.ui?.setHint?.(null);
    // a tap-to-walk in progress would carry a beginner on through the count: stop it (tap again to move on)
    try { if (G.player?.path) G.player.stop(); } catch (e) { /* */ }
    G.ui?.vibrate?.([30]);
    // the cue says exactly what is still wrong, every 150 ms, until "ten"
    let n = 0, done = false;
    const cue = () => {
      if (!G.ui?.hideCue) return;
      const light = !!G.local.flashOn, still = !!G.local.still;
      const msg = hidden() ? (n >= 10 ? U.cueComing : U.cueOk) : light && !still ? U.cueBoth : light ? U.cueLight : U.cueStill;
      G.ui.hideCue({ head: U.cueHead || 'Rintu is counting', msg: H.text(msg || 'Stand still. Light off.'), n, of: 10, mood: hidden() ? 'ok' : n >= 6 ? 'warn' : '', light });
    };
    const tick = setInterval(() => { if (!done) cue(); }, 150);
    if (!G.ui?.hideCue) G.ui?.setHint?.(H.text(story().hints?.hide_now || 'Hide.'));
    const fromAbove = () => { const p = G.local.pos ? G.local.pos.clone() : V(); return p.add(V(Math.random() * 6 - 3, 0.4, Math.random() * 6 - 3)); };
    const pos = fromAbove();
    try {
      for (let i = 1; i <= 10; i++) {
        n = i; cue();
        const id = 'vo_rintu_count_' + String(i).padStart(2, '0');
        S.say(id, { pos, noSub: false });
        await wait(i === 10 ? step * 1.4 : step);
      }
    } finally {
      clearInterval(tick);
      done = true;
      S.local.counting = false;
      const ok = hidden();
      if (G.ui?.hideCue) {
        G.ui.hideCue({ head: '', msg: H.text((ok ? U.cueComing : U.cueBoth) || ''), mood: ok ? 'ok' : 'warn', light: !!G.local.flashOn });
        later(() => { if (!S.local.counting) G.ui.hideCue(null); }, 2600);
      }
      // the first walk: keep telling a beginner what is happening
      if (d?.first) later(() => { if (!S.local.counting && G.state?.get?.('mourner.on')) G.ui?.setHint?.(H.text(story().hints?.hide_wait || ''), { ms: 9000 }); }, 2800);
      else later(() => G.ui?.setHint?.(null), 2500);
    }
  });
  // the first walk: it saw you → tell the player, plainly, how to make it lose you (mourner.js lets it go at once)
  on('mourner_seen_tutorial', () => {
    const U = story().ui || {};
    G.ui?.hideCue?.({ msg: H.text(U.cueSeen || 'Stand still. Light off.'), mood: 'warn', light: !!G.local.flashOn });
    later(() => { if (!S.local.counting) G.ui?.hideCue?.(null); }, 4500);
  });

  // ── scares ──
  on('scare', (d) => S.director.runScare(d));
  on('hush', (d) => { try { G.audio?.hush?.(d?.ms ?? 1000, d?.depth, d?.release); } catch (e) { /* */ } });
  on('scare_hands', () => {
    const p = G.local.pos ? G.local.pos.clone() : V();
    try { G.chars?.scare?.handsInWater?.(p); } catch (e) { /* */ }
    H.audio.play('hands_water', { pos: p });
    sub('snd_water_move');
    G.ui?.vibrate?.([90, 40, 90]);
    later(() => S.say('vo_rintu_count_01', { pos: p.clone().add(V(1, 0.3, -1)) }), 1600);
  });
  on('mourner_spotted', () => {
    G.ui?.vibrate?.([60, 50, 60]);
    G.local.canRun = true;
    later(() => { if (G.state?.get?.('mourner.st') !== 'pursuing') G.local.canRun = false; }, 12000);
  });
  G.state?.on?.('mourner', (v) => { if (!v?.on || v.st !== 'pursuing') { /* keep run a little */ later(() => { if (G.state?.get?.('mourner.st') !== 'pursuing') G.local.canRun = false; }, 3000); } });

  // ── taken ──
  on('taken', (d) => S.taken.onTaken(d));
  on('partner_taken', (d) => S.taken.onPartnerTaken(d));
  on('rescued', (d) => S.taken.onRescued(d));
  on('wake', (d) => S.taken.onWake(d));

  // ── chapter 4: the memory (both see it, in the courtyard, as the past) ──
  on('memory', async () => {
    const L = G.local;
    const back = L.role === 'heir' ? 'spawn_hall_heir' : 'spawn_hall_spouse';
    L.state = 'cutscene'; L.inputLocked = true;
    G.ui?.setHint?.(null);
    H.audio.stinger('sting_memory');
    await G.ui?.fade?.(true, 1200);
    const well = H.placePos('well_top') || H.placePos('well') || H.roomCenter('courtyard');
    const spawned = [];
    const post0 = G.post ? { saturation: G.post.saturation, tint: G.post.tint, exposure: G.post.exposure } : null;
    if (well) {
      // stand a few metres from the well, looking at it
      const towardHouse = (H.placePos('passage') || H.placePos('kitchen') || well.clone().add(V(0, 0, 6))).clone().sub(well).setY(0).normalize();
      const side = V(-towardHouse.z, 0, towardHouse.x);
      const me = well.clone().addScaledVector(towardHouse, 5).addScaledVector(side, L.role === 'heir' ? -1.1 : 1.1);
      G.player?.teleport?.(me, { yaw: yawFacing(well.clone().sub(me)) });
      G.player?.lookAt?.(well.clone().setY(well.y + 0.8), 600);
      const mk = (kind, pos, yaw, anim) => {
        try {
          const a = G.chars?.createAvatar?.(kind); if (!a) return null;
          if (a.object3d && !a.object3d.parent) G.scene.add(a.object3d);
          a.setPose?.({ pos, yaw, pitch: 0 }); a.play?.(anim || 'idle', { loop: true }); a.setVisible?.(true);
          spawned.push(a); return a;
        } catch (e) { return null; }
      };
      const awayFromHouse = towardHouse.clone().negate();
      mk('rintu', well.clone().addScaledVector(side, 0.9).addScaledVector(towardHouse, 0.6), yawFacing(towardHouse), 'hide');
      const child = mk('child_moyna', well.clone().addScaledVector(towardHouse, 2.2).addScaledVector(side, -0.6), yawFacing(awayFromHouse), 'idle');
      if (child?.setGender) child.setGender(G.genders?.heir || 'f');
      mk('budhni', well.clone().addScaledVector(towardHouse, 7).addScaledVector(side, 3), yawFacing(awayFromHouse), 'stand_still');
      G.world?.setRain?.(0.35);
      if (G.post) { G.post.saturation = 0.35; G.post.tint = [1.08, 0.98, 0.86]; }
      G.audio?.setAmbience?.('memory');
      await wait(600);
      G.ui?.fade?.(false, 2200);
      sub('memory_intro', 4000);
      await wait(4200);
      const childPos = child?.object3d?.position?.clone?.() || well;
      await wait(S.say('vo_child_heir_come_out', { pos: childPos }) * 1000 + 900);
      G.ui?.subtitle?.(H.text(story().subtitles?.memory_whisper || ''), { ms: 4200, who: 'heir_child' });
      H.audio.play('breath_notice_1', { pos: childPos, volume: 0.5 });
      await wait(4600);
      // the child goes in; dusk falls
      child?.play?.('walk', { loop: true });
      const t0 = performance.now();
      while (performance.now() - t0 < 3000 && child) {
        const k = (performance.now() - t0) / 3000;
        child.setPose?.({ pos: childPos.clone().addScaledVector(towardHouse, k * 4), yaw: yawFacing(towardHouse), pitch: 0 });
        await wait(30);
      }
      child?.setVisible?.(false);
      await wait(S.say('vo_maa_come_eat', { pos: well.clone().addScaledVector(towardHouse, 12) }) * 1000 + 600);
      await wait(S.say('vo_budhni_water', { pos: spawned[2]?.object3d?.position?.clone?.() || well }) * 1000 + 900);
      if (G.post) G.post.exposure = (post0?.exposure ?? 1) * 0.6;
      G.world?.setRain?.(1);
      await wait(S.say('vo_well_rintu', { pos: well.clone().addScaledVector(towardHouse, 9) }) * 1000 + 1400);
      // Rintu, closer than he should be
      await wait(S.say('vo_rintu_at_well', { pos: L.pos.clone().add(V(0.3, 0.2, 0.3)) }) * 1000 + 800);
      sub('memory_after', 4500);
      await wait(4800);
    } else {
      await wait(1000);
    }
    await G.ui?.fade?.(true, 1500);
    for (const a of spawned) { try { a.setVisible?.(false); a.dispose?.(); a.object3d?.removeFromParent?.(); } catch (e) { /* */ } }
    if (G.post && post0) { G.post.saturation = post0.saturation ?? 1; G.post.tint = post0.tint ?? [1, 1, 1]; G.post.exposure = post0.exposure ?? 1; }
    G.player?.teleport?.(back);
    await wait(700);
    L.state = 'normal'; L.inputLocked = false;
    G.ui?.fade?.(false, 1600);
  });

  // ── chapter 5 ──
  const figures = [];
  function lockedFrame() {
    const center = H.anchorPos('locked_room_center') || H.roomCenter('locked_room');
    const door = H.placePos('locked_room_door');
    if (!center) return null;
    const dir = door ? center.clone().sub(door).setY(0) : V(0, 0, 1);
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
    dir.normalize();
    const side = V(-dir.z, 0, dir.x);
    const faceDoor = yawFacing(dir.clone().negate());
    return { center, dir, side, faceDoor };
  }
  function figure(kind, pos, yaw, anim) {
    try {
      const a = G.chars?.createAvatar?.(kind); if (!a) return null;
      if (a.object3d && !a.object3d.parent) G.scene.add(a.object3d);
      a.setPose?.({ pos, yaw, pitch: 0 }); a.play?.(anim, { loop: true }); a.setVisible?.(true);
      figures.push(a); return a;
    } catch (e) { return null; }
  }
  let maaFig = null, rintuFig = null;
  on('locked_heir', async () => {
    const f = lockedFrame(); if (!f) return;
    sub('heir_room_enter', 4500);
    maaFig = figure('maa', f.center.clone().addScaledVector(f.dir, 1.3).addScaledVector(f.side, -0.5), f.faceDoor, 'sit');
    rintuFig = figure('rintu', f.center.clone().addScaledVector(f.dir, 1.5).addScaledVector(f.side, 0.7), f.faceDoor, 'hide');
    const look = (maaFig?.object3d?.position?.clone?.() || f.center.clone()); look.y += 0.9;
    G.player?.lookAt?.(look, 1400);
    await wait(5000);
    S.say('vo_maa_moina', { pos: maaFig?.object3d?.position?.clone?.() || f.center });
    await wait(2500);
    G.ui?.setHint?.(H.text(story().hints?.ch5_box || story().ui?.p_open || ''));
  });
  on('locked_heir2', async () => {
    const f = lockedFrame(); if (!f) return;
    const rp = rintuFig?.object3d?.position?.clone?.() || f.center;
    const mp = maaFig?.object3d?.position?.clone?.() || f.center;
    sub('heir_reveal', 4500);
    await wait(4800);
    rintuFig?.play?.('idle', { loop: true });
    await wait(S.say('vo_rintu_found_you', { pos: rp }) * 1000 + 900);
    await wait(S.say('vo_rintu_took_long', { pos: rp }) * 1000 + 1200);
    await wait(S.say('vo_maa_stay', { pos: mp }) * 1000 + 900);
    S.say('vo_maa_waiting', { pos: mp });
  });
  on('locked_spouse', async () => {
    const f = lockedFrame(); if (!f) return;
    sub('spouse_room_enter', 4500);
    const m = figure('mourner', f.center.clone().addScaledVector(f.dir, 1.6), f.faceDoor, 'stand_still');
    if (m?.object3d) { const lk = m.object3d.position.clone(); lk.y += 1.7; G.player?.lookAt?.(lk, 1600); }
    await wait(9000);
    G.ui?.setHint?.(H.text(story().hints?.ch5_close || ''));
    // wait until the Spouse is close enough, or a while
    const t0 = performance.now();
    while (m && G.local.pos && G.local.pos.distanceTo(m.object3d.position) > 2.6 && performance.now() - t0 < 14000) await wait(200);
    H.audio.stinger('sting_reveal');
    await new Promise((res) => {
      let done = false; const fin = () => { if (!done) { done = true; res(); } };
      if (G.chars?.scare?.mourneReveal) { try { G.chars.scare.mourneReveal(fin); } catch (e) { fin(); } } else { m?.play?.('veil_lift', { loop: false }); later(fin, 3500); }
      later(fin, 9000);
    });
    G.ui?.setHint?.(null);
    sub('mourner_reveal', 5000);
    await wait(2500);
    S.say('vo_mourner_go', { pos: m?.object3d?.position?.clone?.() });
    await wait(4000);
    G.ui?.setHint?.(H.text(story().hints?.ch5_card || ''));
  });

  // ── the private choice ──
  on('choice', async () => {
    const ui = story().ui || {};
    const role = G.local.role;
    // once per phone (the fx, a resend, a host take-over and the state safety net may all ask)
    if (S.local.choiceUI || G.state?.get?.('choice.' + role) || G.state?.get?.('ending')) return;
    S.local.choiceUI = true;
    G.ui?.setHint?.(null);
    const options = role === 'heir'
      ? [{ id: 'stay', label: H.text(ui.choiceStayHeir || 'Stay') }, { id: 'go', label: H.text(ui.choiceGoHeir || 'Go') }]
      : [{ id: 'stay', label: H.text(ui.choiceStaySpouse || 'Stay') }, { id: 'go', label: H.text(ui.choiceGoSpouse || 'Go') }];
    let id = null;
    try { id = await G.ui?.choice?.({ title: H.text(ui.choiceTitle || 'Stay, or go?'), sub: H.text(ui.choiceSub || ''), options, private: true }); } catch (e) { id = null; }
    if (id !== 'stay' && id !== 'go') id = 'go';
    S.local.choiceUI = false;
    G.state?.set?.('choice.' + role, id);
    G.ui?.setHint?.(H.text(ui.choiceWaiting || '', { partner: H.nameOf(H.partnerRole(role)) }));
    G.bus?.emit?.('game:choice', { role, id });
  });

  // ── the ending + the Ledger ──
  on('final', async (d) => {
    if (S.local.finalRun) return;
    S.local.finalRun = true;
    const id = d?.id || 'go_go';
    const L = G.local;
    L.state = 'cutscene'; L.inputLocked = true;
    G.ui?.setHint?.(null);
    try { G.ui?.closeChoice?.(); } catch (e) { /* */ }
    for (const a of figures) { try { a.setVisible?.(false); } catch (e) { /* */ } }
    await G.ui?.fade?.(true, 1500);
    if (id === 'go_go' || id === 'go_stay') await endingShot(id);
    try { await G.ui?.showEnding?.(id); } catch (e) { console.error(e); }
    const entries = S.ghosts.ledgerEntries();
    try { await G.ui?.showLedger?.(entries); } catch (e) { console.error(e); }
    // afterword: what it was doing all night
    const led = story().ledger || {};
    const st = G.state?.get?.('stats') || {};
    const lines = [];
    for (const r of ['heir', 'spouse']) {
      const n = st['taken_' + r] || 0;
      if (n) lines.push(H.text(led.takenCount || '', { name: H.nameOf(r), n }));
    }
    if (!lines.length && led.takenNone) lines.push(H.text(led.takenNone));
    for (const l of lines.concat((led.afterword || []).map((s) => H.text(s)))) { await G.ui?.showCard?.('', l, 4200, { cls: 'over' }); }
    if (led.replay) await G.ui?.showCard?.('', H.text(led.replay), 6000, { cls: 'over' });
    G.bus?.emit?.('game:ended', { id, entries });
    try { await G.ui?.endScreen?.(); } catch (e) { /* */ }
  });

  async function endingShot(id) {
    const seat = H.anchorPos('car_seat');
    const win = H.anchorPos('ending_window');
    if (!seat || !win) return;
    if (id === 'go_go') { G.world?.setRain?.(0); G.world?.setMist?.(0.5); G.world?.setPower?.(false); G.audio?.setWeather?.({ rain: 0, wind: 0.1 }); H.audio.loop('dawn_birds', { volume: 0.8 }); if (G.post) { G.post.exposure = 1.6; G.post.tint = [1.05, 1.0, 1.08]; } }
    G.player?.teleport?.(seat);
    G.partner?.setVisible?.(false);
    G.player?.lookAt?.(win.clone().setY(win.y + 1.2), 10);
    const toSeat = seat.clone().sub(win).setY(0).normalize();
    const yaw = yawFacing(toSeat);
    const side = V(-toSeat.z, 0, toSeat.x);
    const figs = [];
    const mk = (kind, pos, anim) => { const a = figure(kind, pos, yaw, anim); if (a) figs.push(a); return a; };
    if (id === 'go_go') { mk('maa', win.clone().addScaledVector(side, -0.4), 'wave'); mk('rintu', win.clone().addScaledVector(side, 0.35), 'wave'); }
    else { mk('rintu', win.clone().addScaledVector(side, 0.35), 'stand_still'); const sp = mk('spouse', win.clone().addScaledVector(side, -0.4), 'stand_still'); sp?.setGender?.(G.genders?.spouse); }
    await G.ui?.fade?.(false, 3000);
    await wait(id === 'go_go' ? 9000 : 7000);
    await G.ui?.fade?.(true, 2000);
  }

  // dev: G.debug ghosts table for the ledger test
  S.GHOSTS = GHOSTS;
}
