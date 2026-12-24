// The Watchers: hidden still ghosts. Noticing runs locally on each phone and is reported to the host via
// shared state 'ghosts.<id>.<role>' = 1. Rules: in view (not the hot centre of the torch), within range, at
// the edge of the light (lit a little, not a lot), line of sight, for ≥ 0.6 s. Noticing is silent except a
// soft breath for the noticer. After it has been noticed, it is gone the next time you look.
import { GHOSTS } from './data.js';
import { clamp } from './util.js';

export function createGhosts(S) {
  const { G, H } = S;
  const { V } = H;
  const list = []; // {id, cfg, av, pos, head, t, noticed, hidden, flinchUntil, outT}
  let spawned = false;
  let lightningT = -10;
  const tmp = V(), fwd = V();
  let frustum = null, projM = null;

  // PERF: building a figure costs ~50 ms on a desktop (~200 ms on a phone: procedural skin textures, geometry), so
  // the 32 watchers are not all built in the game's first frame (a multi-second freeze on phones). Only the ghosts
  // of the current chapter are queued, one built per frame; the next chapter's are queued when it starts (behind
  // its title card).
  const queue = [], built = new Set();
  function queueFor(ch) {
    ch = Number(ch) || 0;
    for (const id of Object.keys(GHOSTS)) {
      const [a, b] = GHOSTS[id].ch || [0, 9];
      if (ch >= a && ch <= b && !built.has(id) && !queue.includes(id)) queue.push(id);
    }
  }
  function spawnAll() {
    if (spawned) return;
    spawned = true;
    queueFor(S.chapter());
    if (queue.length) spawnOne(queue.shift());
    refresh();
  }
  function spawnOne(id) {
    if (built.has(id)) return;
    built.add(id);
    const W = G.chars?.watchers;
    {
      const cfg = GHOSTS[id];
      const a = G.world?.anchors?.get?.(id);
      if (!a) { S.warnOnce('ghost:' + id, `ghost anchor ${id} missing`); return; }
      let av = null;
      try { av = W?.spawn?.(id, cfg.variant, id, cfg.to) || null; } catch (e) { console.error('[game] watcher spawn', id, e); }
      if (!av && G.chars?.createAvatar) {
        try { av = G.chars.createAvatar('watcher:' + cfg.variant); av?.setPose?.({ pos: H.toV(a.pos), yaw: Number.isFinite(a.yaw) ? a.yaw : (a.rotY || 0) + Math.PI, pitch: 0, level: a.level }); if (av?.object3d && !av.object3d.parent) G.scene.add(av.object3d); } catch (e) { av = null; }
      }
      const pos = H.toV(a.pos);
      const head = pos.clone(); head.y += /child|rintu/.test(cfg.variant) ? 0.9 : /kneel|bed_sitter|under_table|old_man/.test(cfg.variant) ? 1.0 : cfg.variant === 'under_water' ? 0.1 : 1.55;
      if (av?.object3d) av.object3d.userData.visibleTo = cfg.to;
      list.push({ id, cfg, av, pos, head, t: 0, noticed: false, hidden: false, flinchUntil: 0, outT: 0, visible: null });
    }
  }

  function myNoticed(id) { return !!G.state?.get?.(`ghosts.${id}.${G.local.role}`); }

  // which ghosts should currently be shown on this phone
  function refresh() {
    const ch = S.chapter();
    if (spawned) queueFor(ch);
    const role = G.local.role;
    for (const g of list) {
      const [a, b] = g.cfg.ch;
      const inCh = ch >= a && ch <= b;
      const forMe = g.cfg.to === 'both' || g.cfg.to === role;
      if (myNoticed(g.id) && !g.noticed) { g.noticed = true; g.hidden = true; }
      const vis = inCh && forMe && !g.hidden && !(g.cfg.lightningOnly && S.time() - lightningT > 0.35);
      setVis(g, vis);
    }
  }
  function setVis(g, v) {
    if (g.visible === v) return;
    g.visible = v;
    try { g.av?.setVisible?.(v); } catch (e) { /* */ }
    if (!g.av?.setVisible && g.av?.object3d) g.av.object3d.visible = v;
  }

  function lineOfSight(a, b) {
    const w = G.world;
    if (w?.lineOfSight) { try { return !!w.lineOfSight(a, b); } catch (e) { /* */ } }
    const ra = w?.roomAt?.(a), rb = w?.roomAt?.(b);
    if (ra && rb && ra !== rb) {
      // different rooms: allow if close and roughly same level (doorways / windows)
      return a.distanceTo(b) < 8 && Math.abs(a.y - b.y) < 2.5;
    }
    return true;
  }

  let acc = 0;
  function update(dt) {
    if (!spawned || !G.camera) return;
    if (queue.length) { spawnOne(queue.shift()); refresh(); }
    acc += dt;
    if (acc < 0.1) return; // 10 Hz is plenty
    const step = acc; acc = 0;
    const cam = G.camera;
    const camPos = V(); cam.getWorldPosition(camPos);
    cam.getWorldDirection(fwd);
    if (!frustum) { frustum = new H.THREE.Frustum(); projM = new H.THREE.Matrix4(); }
    projM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projM);
    const flashOn = !!G.local.flashOn;
    const busy = G.local.state === 'taken' || G.local.state === 'pocket' || G.local.state === 'cutscene';
    const lightningNow = S.time() - lightningT < 0.6;
    for (const g of list) {
      if (g.cfg.lightningOnly) {
        const inCh = S.chapter() >= g.cfg.ch[0] && S.chapter() <= g.cfg.ch[1];
        const forMe = g.cfg.to === 'both' || g.cfg.to === G.local.role;
        setVis(g, inCh && forMe && !g.hidden && lightningNow);
      }
      if (!g.visible) continue;
      tmp.copy(g.head).sub(camPos);
      const d = tmp.length();
      const inView = frustum.containsPoint(g.head);
      const ang = inView ? Math.acos(clamp(tmp.dot(fwd) / (d || 1), -1, 1)) : Math.PI;
      // noticed ghosts vanish once they have left the view
      if (g.noticed) {
        if (!inView || ang > 0.8) { g.outT += step; if (g.outT > 0.3) { g.hidden = true; setVis(g, false); } }
        else g.outT = 0;
        continue;
      }
      if (busy || !inView) { g.t = Math.max(0, g.t - step); continue; }
      const range = g.cfg.range || 14;
      if (d > range) { g.t = Math.max(0, g.t - step); continue; }
      // the hot centre of the torch: it is gone
      if (flashOn && ang < 0.13 && d < 11) {
        g.t = 0; g.flinchUntil = S.time() + 12; setVis(g, false); g.hidden = true;
        setTimeout(() => { g.hidden = false; }, 12000);
        continue;
      }
      // light level at the ghost
      let lit = 0;
      try { lit = G.world?.lightAt?.(g.head) ?? 0.25; } catch (e) { lit = 0.25; }
      let beam = 0;
      if (flashOn && d < 16) beam = ang < 0.45 ? clamp(1 - d / 16, 0, 1) * (ang < 0.25 ? 0.9 : 0.55) : 0;
      const vis = Math.max(lit, beam, lightningNow ? 0.5 : 0);
      const penumbra = vis > 0.04 && (lit < 0.85 || ang > 0.25);
      if (penumbra && lineOfSight(camPos, g.head)) {
        g.t += step;
        if (g.t >= 0.6) notice(g);
      } else g.t = Math.max(0, g.t - step * 0.5);
    }
  }

  function notice(g) {
    g.noticed = true; g.outT = 0;
    H.audio.play('breath_notice_' + (1 + Math.floor(Math.random() * 3)), { private: true, volume: 0.55 });
    G.state?.set?.(`ghosts.${g.id}.${G.local.role}`, 1);
    G.bus?.emit?.('game:ghostNoticed', { id: g.id, role: G.local.role });
    if (G.dev) console.debug('[game] noticed', g.id);
  }

  function onLightning() { lightningT = S.time(); }

  // Ledger entries (host or any phone)
  function ledgerEntries() {
    const st = G.state?.get?.('ghosts') || {};
    const out = [];
    for (const id of Object.keys(GHOSTS)) {
      const s = st[id] || {};
      const h = !!s.heir, sp = !!s.spouse;
      const seenBy = h && sp ? 'both' : h ? 'heir' : sp ? 'spouse' : null;
      const meta = G.story?.ghosts?.[id] || {};
      out.push({ id, name: H.text(meta.name || id), desc: H.text(meta.desc || ''), seenBy, visibleTo: GHOSTS[id].to,
        room: meta.room || G.world?.anchors?.get?.(id)?.room || '' });
    }
    return out;
  }

  // dev: force-notice (tests)
  function debugNotice(id, role = G.local.role) { G.state?.set?.(`ghosts.${id}.${role}`, 1); }

  return { spawnAll, refresh, update, onLightning, ledgerEntries, debugNotice, list };
}
