// The Mourner. Host simulates (position in shared state 'mourner'); every phone renders it locally.
// States: absent → walking → searching → pursuing → taking → (leaving) → absent.
// Secret (twist 1): it is the old Spouse. Patrols bias toward the route deeper in (to block it), and after
// taking someone it walks to the nearest way OUT. It never says anything but "Moyna" and "Go".
import { MOURNER as K } from './data.js';
import { clamp } from './util.js';

export function createMourner(S) {
  const { G, H } = S;
  const { V, toV, arr } = H;

  // ───────────── host simulation ─────────────
  const m = {
    on: false, st: 'absent', pos: V(), yaw: 0, level: 'main',
    path: null, pi: 0, goal: null, pause: 0, timer: 0,
    target: null, lastSeen: null, lostT: 0, repath: 0,
    patrol: [], bias: null, recent: [], tutorial: null,
    sense: 0, callT: 20, sendT: 0, life: 0, leaveT: 0, graceUntil: 0, stuckT: 0, lastPos: V(),
  };

  function levelOf(pos) {
    const lv = G.world?.levels;
    if (!lv) return 'main';
    if (pos.y < (lv.lower?.y ?? -3.2) + 1.4) return 'lower';
    if (pos.y > (lv.attic?.y ?? 3.6) - 0.8) return 'attic';
    return 'main';
  }

  function los(a, b) {
    const w = G.world;
    if (w?.lineOfSight) { try { return !!w.lineOfSight(a, b); } catch (e) { /* fall through */ } }
    // fallback: rooms — same room, or adjacent-ish and close
    const ra = w?.roomAt?.(a), rb = w?.roomAt?.(b);
    if (ra && rb) return ra === rb || a.distanceTo(b) < 4.5;
    return Math.abs(a.y - b.y) < 2 && a.distanceTo(b) < 9;
  }

  function findPath(from, to) {
    let p = null;
    try { p = (S.doors?.findPath || G.world?.findPath)?.(from, to) || null; } catch (e) { p = null; }
    if (p && p.length) return p.map(toV);
    return [to.clone()];
  }

  function goTo(pos) {
    m.goal = pos.clone();
    m.path = findPath(m.pos, pos);
    m.pi = 0;
  }

  function spawn({ anchor, pos, mode = 'walk', target = null, patrol, bias, tutorial = null } = {}) {
    const p = pos ? toV(pos) : (anchor ? H.anchorPos(anchor) : null);
    if (!p) { H.call(null, 'noop'); console.warn('[game] mourner: no spawn position'); return false; }
    m.on = true; m.pos.copy(p); m.level = levelOf(p); m.lastPos.copy(p);
    if (patrol) m.patrol = patrol.slice();
    if (bias !== undefined) m.bias = bias ? toV(bias) : null;
    m.tutorial = tutorial; m.life = 0; m.lostT = 0; m.target = null; m.pause = 1.5; m.path = null;
    m.recent = anchor ? [anchor] : [];
    if (mode === 'search' && target) { m.st = 'searching'; goTo(toV(target)); m.timer = K.searchTime; }
    else if (tutorial) { m.st = 'walking'; m.tutorial = { route: tutorial.slice(), i: 0 }; }
    else m.st = 'walking';
    publish(true);
    return true;
  }

  function despawn() {
    m.on = false; m.st = 'absent'; m.path = null; m.target = null; m.tutorial = null;
    publish(true);
  }

  function leave() {
    if (!m.on) return;
    m.st = 'leaving'; m.target = null; goTo(exitPos()); m.leaveT = 14; publish(true);
  }

  function setPatrol(ids, bias) { m.patrol = ids.slice(); m.bias = bias ? toV(bias) : null; }

  function nextPatrolPoint() {
    if (m.tutorial) {
      const r = m.tutorial.route;
      if (m.tutorial.i >= r.length) return null;
      return { id: r[m.tutorial.i++], pos: H.anchorPos(r[m.tutorial.i - 1]) };
    }
    const cands = m.patrol.map((id) => ({ id, pos: H.anchorPos(id) })).filter((c) => c.pos && !m.recent.includes(c.id));
    if (!cands.length) return m.patrol.length ? { id: m.patrol[0], pos: H.anchorPos(m.patrol[0]) } : null;
    // weight: prefer points near the bias (the way deeper in) — it stands in your way, not behind you.
    let tot = 0;
    for (const c of cands) {
      const dBias = m.bias ? c.pos.distanceTo(m.bias) : 6;
      c.w = 1 / (0.6 + dBias / 5) + 0.15;
      tot += c.w;
    }
    let r = S.rand() * tot;
    for (const c of cands) { r -= c.w; if (r <= 0) return c; }
    return cands[cands.length - 1];
  }

  function exitPos() {
    // the way out: front door; on the lower level, the foot of the stairs up
    if (m.level === 'lower') return H.anchorPos('mourner_lower_a') || H.placePos('front_door');
    return H.placePos('front_door') || H.anchorPos('spawn_hall_heir');
  }

  function noise(pos, radius = K.hearRun) {
    if (!m.on || m.st === 'pursuing' || m.st === 'taking' || m.st === 'leaving') return;
    const p = toV(pos); if (!p) return;
    if (p.distanceTo(m.pos) > radius) return;
    if (Math.abs(p.y - m.pos.y) > 2.4) return; // other floor: muffled
    m.st = 'searching'; m.timer = K.searchTime; goTo(p);
    publish(true);
  }

  // can it see this player?
  function sees(pl) {
    if (!pl.pos || pl.state === 'taken' || pl.state === 'pocket' || pl.state === 'cutscene' || S.isTaken(pl.role)) return false;
    const eye = m.pos.clone(); eye.y += 1.7;
    const tp = pl.pos.clone(); tp.y += 1.1;
    const d = eye.distanceTo(tp);
    if (Math.abs(pl.pos.y - m.pos.y) > 2.2) return false;
    const dark = !pl.flashOn;
    // the first walk is the hiding lesson: doing it right must always work, even if it brushes past you
    if (m.tutorial && pl.still && dark) return false;
    if (pl.still && dark && d >= 0.7) return false;   // hidden: it brushes past you; only walking INTO you finds you
    if (d < K.sightNear) return los(eye, tp);
    if (pl.still && dark) return false; // the rule: still and dark = invisible beyond 1.5 m
    // view cone
    const fwd = V(Math.sin(m.yaw), 0, Math.cos(m.yaw));
    const to = tp.clone().sub(eye); to.y = 0; const len = to.length() || 1; to.divideScalar(len);
    const inCone = fwd.dot(to) > K.fov || d < 3;
    if (!inCone) return false;
    let range;
    if (!dark) range = K.sightLit;
    else {
      let lit = 0.2; try { lit = G.world?.lightAt?.(pl.pos) ?? 0.2; } catch (e) { /* */ }
      range = K.sightMoving * (0.45 + clamp(lit, 0, 1) * 0.9);
    }
    if (m.tutorial) range *= 0.45;
    if (d > range) return false;
    return los(eye, tp);
  }

  function hostUpdate(dt) {
    if (!m.on) return;
    m.life += dt;
    const players = S.players().filter((p) => !p.bot);

    // senses at 5 Hz
    m.sense -= dt;
    if (m.sense <= 0 && m.st !== 'taking' && m.st !== 'leaving' && S.time() > m.graceUntil) {
      m.sense = 0.2;
      let best = null, bd = 1e9;
      for (const pl of players) {
        if (sees(pl)) { const d = pl.pos.distanceTo(m.pos); if (d < bd) { bd = d; best = pl; } }
      }
      if (best) {
        if (m.st !== 'pursuing') {
          m.st = 'pursuing'; m.repath = 0;
          S.fx('mourner_spotted', { role: best.role }, best.role);
          if (m.tutorial) S.fx('mourner_seen_tutorial', { role: best.role }, best.role);
          if (bd < 7) S.fx('say', { id: 'vo_mourner_moina_near', pos: arr(m.pos) }, 'both');
        }
        m.target = best.role; m.lastSeen = best.pos.clone(); m.lostT = 0;
      } else if (m.st === 'pursuing') {
        m.lostT += 0.2;
        // the first walk teaches: once you go still and dark it lets you go almost at once
        if (m.lostT > (m.tutorial ? 0.6 : K.loseAfter)) {
          m.st = 'searching'; m.timer = K.searchTime;
          // it lost you because you went still and dark: it searches near you, not ON you (it walks past — the
          // scariest few seconds of the game, and hiding must be worth it)
          const pl = players.find((p) => p.role === m.target);
          let to = m.lastSeen;
          if (pl && pl.still && !pl.flashOn && to) {
            const away = to.clone().sub(m.pos).setY(0); if (away.lengthSq() < 1e-4) away.set(1, 0, 0); away.normalize();
            const side = V(-away.z, 0, away.x).multiplyScalar(S.rand() < 0.5 ? 1 : -1);
            const c = to.clone().addScaledVector(side, 2.2).addScaledVector(away, 1.2);
            try { const q = G.world?.nearestWalkable?.(c, m.level, 1.5); if (q && q.distanceTo(to) > 1.6) to = q; else to = c; } catch (e) { to = c; }
          }
          if (to) goTo(to);
          m.target = null;
        }
      }
    }

    // a walk never lasts forever (a held crank keeps calling it back): after a while it goes, unless chasing
    if (m.life > (K.maxLife || 110) && (m.st === 'walking' || m.st === 'searching')) leave();

    let speed = K.walk;
    if (m.st === 'walking') {
      if (!m.path || m.pi >= m.path.length) {
        if (m.pause > 0) { m.pause -= dt; }
        else {
          const nx = nextPatrolPoint();
          if (!nx || !nx.pos) {
            if (m.tutorial) { m.st = 'leaving'; goTo(exitPos()); m.leaveT = 14; }
            else m.pause = 2;
          } else {
            m.recent.push(nx.id); if (m.recent.length > 2) m.recent.shift();
            goTo(nx.pos); m.pause = 1.5 + S.rand() * 3;
          }
        }
      }
      m.callT -= dt;
      if (m.callT <= 0) { m.callT = 28 + S.rand() * 30; S.fx('say', { id: 'vo_mourner_moina_far', pos: arr(m.pos) }, 'both'); }
    } else if (m.st === 'searching') {
      speed = K.search;
      if (!m.path || m.pi >= m.path.length) {
        m.timer -= dt;
        m.yaw += Math.sin(m.life * 0.9) * dt * 1.1; // looking around
        if (m.timer <= 0) { m.st = 'walking'; m.path = null; m.pause = 1; }
      }
    } else if (m.st === 'pursuing') {
      speed = m.tutorial ? K.walk * 1.3 : K.pursue;
      const pl = players.find((p) => p.role === m.target);
      if (pl) {
        m.repath -= dt;
        if (m.repath <= 0) { m.repath = 0.5; goTo(pl.pos); }
        const d = pl.pos.distanceTo(m.pos);
        const lesson = m.tutorial && pl.still && !pl.flashOn;   // never take someone who did it right on the first walk
        if (d < K.takeDist && Math.abs(pl.pos.y - m.pos.y) < 1.6 && !lesson) {
          m.st = 'taking'; m.timer = 2.2; m.path = null;
          if (G.dev) console.info(`[game] mourner takes ${pl.role}: d ${d.toFixed(2)} still ${!!pl.still} light ${!!pl.flashOn} tutorial ${!!m.tutorial} lostT ${m.lostT.toFixed(1)}`);
          S.onTake(pl.role, pl.pos.clone());
        }
      }
    } else if (m.st === 'taking') {
      m.timer -= dt;
      if (m.timer <= 0) { m.st = 'leaving'; goTo(exitPos()); m.leaveT = 16; }
    } else if (m.st === 'leaving') {
      m.leaveT -= dt;
      if (!m.path || m.pi >= m.path.length || m.leaveT <= 0) { despawn(); S.onMournerGone?.(); return; }
    }

    // move along path
    if (m.path && m.pi < m.path.length && m.st !== 'taking') {
      const tgt = m.path[m.pi];
      const d = V(tgt.x - m.pos.x, 0, tgt.z - m.pos.z);
      const dist = d.length();
      const dy = tgt.y - m.pos.y;
      if (dist < 0.25 && Math.abs(dy) < 1.2) { m.pi++; }
      else {
        const step = Math.min(dist, speed * dt);
        if (dist > 1e-4) {
          d.divideScalar(dist);
          m.pos.x += d.x * step; m.pos.z += d.z * step;
          const want = Math.atan2(d.x, d.z);
          let da = want - m.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
          m.yaw += da * Math.min(1, dt * 5);
        }
        // follow terrain/stairs if WORLD gives heights; else interpolate toward waypoint y
        let hy = null;
        try { hy = G.world?.heightAt?.(m.pos.x, m.pos.z, m.level); } catch (e) { hy = null; }
        if (hy && Number.isFinite(hy.y) && Math.abs(hy.y - m.pos.y) < 1.2) { m.pos.y = hy.y; if (hy.level) m.level = hy.level; }
        else m.pos.y += clamp(dy, -speed * dt, speed * dt);
        m.level = levelOf(m.pos);
      }
      // stuck guard
      m.stuckT += dt;
      if (m.stuckT > 1.5) {
        if (m.pos.distanceTo(m.lastPos) < 0.15) { m.pi++; }
        m.lastPos.copy(m.pos); m.stuckT = 0;
      }
    }

    m.sendT -= dt;
    if (m.sendT <= 0) publish(false);
  }

  let lastSent = '';
  function publish(force) {
    m.sendT = m.st === 'pursuing' ? 0.12 : 0.2;
    const v = m.on ? { on: 1, st: m.st, p: arr(m.pos), y: +m.yaw.toFixed(2), lv: m.level } : { on: 0, st: 'absent' };
    const key = JSON.stringify(v);
    if (!force && key === lastSent) return;
    lastSent = key;
    G.state?.set?.('mourner', v);
  }

  // ───────────── every phone: presentation ─────────────
  let av = null, avVisible = false, avFailT = 0;
  const shown = { pos: V(), yaw: 0, tgt: V(), tyaw: 0, init: false, stepAcc: 0, anim: '', prevSt: 'absent', fpAcc: 0, fpFrom: V() };
  let breath = null, near = null;

  function ensureAvatar() {
    if (av || !G.chars?.createAvatar) return av;
    if (avFailT && S.time() - avFailT < 10) return null;   // a broken CHARS build: don't rebuild every frame
    try { avFailT = 0; av = G.chars.createAvatar('mourner'); if (av?.object3d && !av.object3d.parent) G.scene.add(av.object3d); } catch (e) { console.error('[game] mourner avatar', e); av = null; avFailT = S.time() || 0.001; }
    if (av) av.setVisible?.(false);
    return av;
  }

  function clientUpdate(dt) {
    const s = G.state?.get?.('mourner');
    const on = !!(s && s.on);
    const a = ensureAvatar();
    if (!on) {
      if (avVisible) { a?.setVisible?.(false); avVisible = false; }
      if (breath) { breath.stop?.(800); breath = null; }
      if (near) { near.stop?.(500); near = null; }
      shown.init = false; shown.prevSt = 'absent';
      S.local.mournerDist = Infinity;
      return;
    }
    const tp = toV(s.p);
    if (!shown.init) { shown.pos.copy(tp); shown.yaw = s.y || 0; shown.init = true; shown.fpFrom.copy(tp); }
    shown.tgt.copy(tp); shown.tyaw = s.y || 0;
    const prev = shown.pos.clone();
    const gap = shown.pos.distanceTo(shown.tgt);
    if (gap > 6) shown.pos.copy(shown.tgt); else shown.pos.lerp(shown.tgt, Math.min(1, dt * 6));
    let da = shown.tyaw - shown.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); shown.yaw += da * Math.min(1, dt * 6);
    const moved = prev.distanceTo(shown.pos);
    const speed = moved / Math.max(dt, 1e-3);
    if (a) {
      if (!avVisible) { a.setVisible?.(true); avVisible = true; }
      a.setPose?.({ pos: shown.pos, yaw: shown.yaw + Math.PI, pitch: 0, level: s.lv }); // heading → CHARS yaw (0 looks to -Z)
      let anim = speed > 1.6 ? 'run' : speed > 0.15 ? 'walk' : (s.st === 'searching' ? 'turn_head' : 'stand_still');
      if (s.st === 'taking') anim = 'lunge';
      if (anim !== shown.anim) { a.play?.(anim, { loop: anim !== 'lunge' }); shown.anim = anim; }
    }
    // sounds
    shown.stepAcc += moved;
    if (shown.stepAcc > 0.85) {
      shown.stepAcc = 0;
      H.audio.play('mourner_step_' + (1 + Math.floor(Math.random() * 4)), { pos: shown.pos.clone() });
      if (Math.random() < 0.35) H.audio.play('mourner_drag_' + (1 + Math.floor(Math.random() * 3)), { pos: shown.pos.clone(), volume: 0.7 });
    }
    shown.fpAcc += moved;
    if (shown.fpAcc > 2.4) {
      shown.fpAcc = 0;
      try { G.chars?.scare?.wetFootprints?.(shown.fpFrom.clone(), shown.pos.clone()); } catch (e) { /* */ }
      shown.fpFrom.copy(shown.pos);
    }
    if (!breath) breath = H.audio.loop('mourner_breath', { pos: shown.pos.clone(), volume: 0.8 });
    breath?.setPos?.(shown.pos);
    const me = G.local.pos;
    const d = me ? me.distanceTo(shown.pos) : 99;
    S.local.mournerDist = Math.abs((me?.y ?? 0) - shown.pos.y) > 2.4 ? d * 2.5 : d;
    if (d < 7) {
      if (!near) near = H.audio.loop('mourner_near', { volume: 0 });
      near?.setVolume?.(clamp(1 - d / 7, 0, 1), 150);
    } else if (near) { near.stop?.(600); near = null; }
    if (s.st !== shown.prevSt) {
      if (s.st === 'pursuing') { H.audio.play('mourner_lunge', { pos: shown.pos.clone(), volume: 0.6 }); }
      shown.prevSt = s.st;
    }
  }

  function dispose() { try { av?.dispose?.(); } catch (e) { /* */ } breath?.stop?.(0); near?.stop?.(0); }

  return {
    m, spawn, despawn, leave, setPatrol, noise, hostUpdate, clientUpdate, dispose,
    get active() { return m.on; }, get state() { return m.st; },
    grace(sec) { m.graceUntil = S.time() + sec; },
    get avatar() { return av; },
  };
}
