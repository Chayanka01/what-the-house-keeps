// Doors that are merely CLOSED (not locked by the story) open when someone walks into them: the local player,
// the solo bot, or the Mourner (a door creaking open by itself is a good thing in this house). WORLD's
// findPath treats closed doors as walls, so paths are planned with `ignoreDoors` and rejected only when they
// cross a LOCKED door. G.game.findPath / G.game.passable are used by ENGINE's tap-to-walk and the bot.
export function createDoorKeeper(S) {
  const { G, H } = S;
  const doors = () => G.world?.doors || new Map();

  function info(d) {
    const def = d.def || d;
    if (!Number.isFinite(def.x) || !Number.isFinite(def.z)) return null;
    return { x: def.x, z: def.z, lower: def.level === 'lower', w: def.w || 1 };
  }
  function segDist(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
  }
  // doors a path passes through (any state)
  function crossed(path, from) {
    const out = [];
    if (!path || !path.length) return out;
    const pts = from ? [from, ...path] : path;
    for (const d of doors().values()) {
      const i = info(d); if (!i) continue;
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1];
        const lower = (a.y + b.y) / 2 < -1.5;
        if (lower !== i.lower) continue;
        if (segDist(i.x, i.z, a.x, a.z, b.x, b.z) < Math.max(0.45, i.w * 0.45)) { out.push(d); break; }
      }
    }
    return out;
  }
  const passable = (path, from) => crossed(path, from).every((d) => d.state !== 'locked');

  // the floor a thing stands above: things on walls/shelves (a photo at y -1.75 on the lower level) can be
  // nearer the floor ABOVE them, which makes WORLD's levelOf pick the wrong level → no path.
  function floorBelow(p) {
    const lv = G.world?.levels || {};
    const ys = [['attic', lv.attic?.y ?? 3.6], ['main', lv.main?.y ?? 0], ['lower', lv.lower?.y ?? -3.2]];
    for (const [name, y] of ys) if (p.y >= y - 0.45) return name;
    return 'lower';
  }
  function direct(from, to) {
    const w = G.world; if (!w?.findPath) return null;
    // the floor under each point first: WORLD's levelOf puts a wall clock or a shelf on the level above
    const tries = [{ toLevel: floorBelow(to), fromLevel: floorBelow(from) }, {}];
    for (const o of tries) {
      let p = null;
      try { p = w.findPath(from, to, o); } catch (e) { p = null; }
      if (p && p.length) return p;
      try { p = w.findPath(from, to, { ...o, ignoreDoors: true }); } catch (e) { p = null; }
      if (p && p.length && passable(p, from)) return p;
    }
    return null;
  }
  // "Tight" doorways: the opening is wide enough for a body (collision passes) but too narrow for WORLD's
  // navigation clearance, so findPath can never route through it (seen: split_door, hall ↔ stairs down).
  // Found once at start; a failed path is retried through each tight doorway: path → A, A → B, B → path.
  let portals = null;
  function findPortals() {
    const w = G.world; const out = [];
    if (!w?.collide || !w?.findPath) return out;
    for (const d of doors().values()) {
      const def = d.def; if (!def || !Number.isFinite(def.x)) continue;
      if (d.state !== 'open') continue;   // geometry is probed with the leaf open (split_door starts open)
      const y = def.level === 'lower' ? -3.2 : 0;
      const u = def.axis === 'x' ? H.V(1, 0, 0) : H.V(0, 0, 1), n = def.axis === 'x' ? H.V(0, 0, 1) : H.V(1, 0, 0);
      const c = H.V(def.x, y, def.z);
      const okAt = (t) => { const p = c.clone().addScaledVector(u, t); let r = null; try { r = w.collide(p.clone(), 0.28, def.level); } catch (e) { /* */ } return r && Math.hypot(r.x - p.x, r.z - p.z) < 0.01; };
      const pass = []; for (let t = -def.w / 2; t <= def.w / 2 + 1e-6; t += 0.03) if (okAt(t)) pass.push(t);
      if (!pass.length) continue;
      const mid = (pass[0] + pass[pass.length - 1]) / 2;
      const g = c.clone().addScaledVector(u, mid);
      const A = g.clone().addScaledVector(n, -0.55), B = g.clone().addScaledVector(n, 0.55);
      let p = null; try { p = w.findPath(A, B, { ignoreDoors: true, fromLevel: def.level, toLevel: def.level }); } catch (e) { p = null; }
      const len = p ? p.reduce((s, q, i) => s + q.distanceTo(i ? p[i - 1] : A), 0) : Infinity;
      if (len < 2.5) continue;          // navigation already goes through it
      out.push({ d, A, B, level: def.level });
      console.info('[game] tight doorway (routed by GAMEPLAY):', d.id);
    }
    return out;
  }
  function via(from, to) {
    portals ??= findPortals();
    let best = null, bestLen = Infinity;
    for (const pt of portals) {
      if (pt.d.state === 'locked') continue;
      for (const [A, B] of [[pt.A, pt.B], [pt.B, pt.A]]) {
        const p1 = direct(from, A); if (!p1) continue;
        if (A === pt.A && !direct(B, to)) break;   // `to` is not beyond this doorway
        const p2 = direct(B, to); if (!p2) continue;
        const path = [...p1, A.clone(), B.clone(), ...p2];
        let len = 0, prev = from; for (const q of path) { len += q.distanceTo(prev); prev = q; }
        if (len < bestLen) { bestLen = len; best = path; }
      }
    }
    return best;
  }
  // things on walls (the dumbwaiter hatch) can snap to a floor cell on the far side of the wall: then aim at
  // walkable floor around the thing, nearest to where we come from
  function approach(from, to) {
    const w = G.world; if (!w?.isWalkable) return null;
    const lvl = floorBelow(to), y = lvl === 'lower' ? -3.2 : lvl === 'attic' ? (G.world?.levels?.attic?.y ?? 3.6) : 0;
    const c = [];
    for (const r of [0.7, 1.0]) for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, q = H.V(to.x + Math.cos(a) * r, y, to.z + Math.sin(a) * r);
      let ok = false; try { ok = w.isWalkable(q, lvl); } catch (e) { ok = false; }
      if (ok && w.roomAt?.(q, lvl) === w.roomAt?.(H.V(to.x, y, to.z).addScaledVector(H.V(q.x - to.x, 0, q.z - to.z).normalize(), 0.3), lvl)) c.push(q);
    }
    c.sort((a, b) => a.distanceTo(from) - b.distanceTo(from));
    for (const q of c.slice(0, 3)) { const p = direct(from, q) || via(from, q); if (p) return p; }
    return null;
  }
  // a walk to a thing on a wall must end in the thing's own room: WORLD snaps `to` to the nearest walkable
  // cell, which can be behind the wall (the study safe from the master bedroom, a photo from the flood room)
  function endRoom(path) {
    const e = path?.[path.length - 1]; if (!e || !G.world?.roomAt) return null;
    try { return G.world.roomAt(e, e.y < -1.5 ? 'lower' : e.y > 2.5 ? 'attic' : 'main'); } catch (err) { return null; }
  }
  function inRoom(from, to, room) {
    const w = G.world; if (!w?.isWalkable || !w?.roomAt) return null;
    const lvl = floorBelow(to), y = lvl === 'lower' ? -3.2 : lvl === 'attic' ? (w.levels?.attic?.y ?? 3.6) : 0;
    const c = [];
    for (const r of [0.55, 0.8, 1.1]) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, q = H.V(to.x + Math.cos(a) * r, y, to.z + Math.sin(a) * r);
      let ok = false; try { ok = w.isWalkable(q, lvl) && w.roomAt(q, lvl) === room; } catch (e) { ok = false; }
      if (ok) c.push(q);
    }
    c.sort((a, b) => a.distanceTo(H.V(to.x, y, to.z)) - b.distanceTo(H.V(to.x, y, to.z)));
    for (const q of c.slice(0, 4)) { const p = direct(from, q) || via(from, q); if (p && endRoom(p) === room) return p; }
    return null;
  }
  function findPath(from, to, opts = {}) {
    if (!from || !to) return null;
    const p = direct(from, to) || via(from, to) || approach(from, to);
    if (opts?.room && G.world?.rooms?.has?.(opts.room) && endRoom(p) !== opts.room) return inRoom(from, to, opts.room) || p;
    return p;
  }

  function open(d, { creak = false } = {}) {
    if (!d || d.state !== 'closed') return;
    try { d.set('open', { animate: true }); } catch (e) { /* */ }
    G.state?.set?.('doors.' + d.id, 'open');
    if (creak) { const i = info(d); if (i) H.audio.play('door_creak_slow', { pos: H.V(i.x, (i.lower ? -3.2 : 0) + 1.2, i.z), volume: 0.8 }); }
  }
  // closed doors within r of pos (same level)
  function nearClosed(pos, r) {
    const out = [];
    if (!pos) return out;
    const lower = pos.y < -1.5;
    for (const d of doors().values()) {
      if (d.state !== 'closed') continue;
      const i = info(d); if (!i || i.lower !== lower) continue;
      if (Math.hypot(pos.x - i.x, pos.z - i.z) < r) out.push(d);
    }
    return out;
  }

  let acc = 0;
  function update(dt) {
    acc += dt; if (acc < 0.1) return; acc = 0;
    const L = G.local;
    // the local player: walking (tap-walk path or keys) into a closed door opens it
    if (L?.pos && (L.moving || G.player?.path)) for (const d of nearClosed(L.pos, 1.15)) open(d);
    if (!S.isHost()) return;
    // the solo bot
    if (G.solo && G.remote?.pos && G.remote.moving) for (const d of nearClosed(G.remote.pos, 1.15)) open(d);
    // the Mourner opens doors in its way — slowly, with a creak
    const m = S.mourner?.m;
    if (m?.on && m.path && m.pi < m.path.length) for (const d of nearClosed(m.pos, 1.5)) open(d, { creak: true });
  }

  return { findPath, passable, crossed, open, nearClosed, update, portals: () => (portals ??= findPortals()) };
}
