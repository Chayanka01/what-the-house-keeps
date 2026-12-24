// Local player (ENGINE): movement with collision (keys + the analog stick from input.js), scripted walks via
// world.findPath (G.player.walkTo / walkToInteract — no tap-the-floor-to-walk), interact, head bob + step events,
// flashlight, the "focus" (the usable thing in front of you within reach → USE button + a soft glint on it),
// partner avatar driving.
import * as THREE from 'three';
import { clamp, damp, angleDiff, anchorYaw } from './util.js';

const WALK = 1.5, RUN = 2.6, RADIUS = 0.28, EYE = 1.6, STEP = 0.75;
const PITCH_MAX = 75 * Math.PI / 180;
const REACH_EXTRA = 0.55;          // USE works this far beyond a thing's own radius (the last steps are walked)
const FRONT = 58 * Math.PI / 180;  // "in front of you": within this angle of where you face (horizontally)
const GLINT_RANGE = 4.5;           // things this close (and in view) twinkle faintly; the focused one glows

export function createPlayer(G) {
  const L = G.local;
  const { bus } = G;
  const v3 = () => new THREE.Vector3();
  const vel = v3(), tmp = v3(), tmp2 = v3();
  const ray = new THREE.Raycaster();
  let path = null, pathIdx = 0, target = null, onArrive = null;
  let stuckT = 0, lastDragT = -10;
  let bobPhase = 0, bobAmp = 0, stepCount = 0;
  let lastMovedAt = 0, roomT = 0, focusT = 0;
  let lookTween = null;
  const keys = new Set();
  let twoFinger = false;
  const stick = { x: 0, y: 0, mag: 0, run: false };

  // -------- glints: soft additive twinkles on usable things near you (sprites; never picked or raycast)
  const glints = makeGlints(G);

  // -------- helpers
  const world = () => G.world;
  const free = () => L.state === 'normal' || L.state === 'pocket';   // 'pocket' = taken, walking in a memory pocket
  const canMove = () => G.started && free() && !L.inputLocked && !G.cam.override;
  function visibleInScene(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
  function interactIdOf(o) { while (o) { if (o.userData && o.userData.interactId) return o.userData.interactId; o = o.parent; } return null; }
  function interactable(id) { return world()?.interactables?.get?.(id) || null; }
  function usable(it) {
    if (!it || it.enabled === false) return false;
    const vt = it.visibleTo;
    return !vt || vt === 'both' || vt === L.role;
  }
  const sameFloor = (p) => p.y - L.pos.y > -0.6 && p.y - L.pos.y < 2.3;   // a thing on this floor, not the one below/above
  // a thing on a wall must be used from its own room, not through the wall from the room behind it
  function sameRoom(room) {
    if (!room || !world()?.roomAt) return true;
    let r = null; try { r = world().roomAt(L.pos, L.level); } catch { return true; }
    return !r || r === room;
  }
  function itPos(it) {
    if (it.pos) return it.pos.isVector3 ? it.pos : tmp2.fromArray(it.pos);
    if (it.object3d) return it.object3d.getWorldPosition(tmp2);
    return null;
  }
  function blocked(hitDist, margin = 0.25) {
    // first opaque thing along the ray (walls, furniture) closer than the hit?
    const hits = ray.intersectObjects(G.scene.children, true);
    for (const h of hits) {
      const o = h.object;
      if (!o.isMesh || o.userData.noPick || !visibleInScene(o)) continue;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.visible === false || (m.transparent && m.opacity < 0.6) || m.depthWrite === false) continue;
      if (interactIdOf(o)) return false;
      return h.distance < hitDist - margin;
    }
    return false;
  }

  function pickAt(ndc, maxDist = 14) {
    const w = world();
    if (!w) return null;
    ray.setFromCamera(ndc, G.camera);
    ray.far = maxDist;
    let pick = null;
    if (w.pickables?.length) {
      const hits = ray.intersectObjects(w.pickables, true);
      for (const h of hits) {
        if (!visibleInScene(h.object)) continue;
        const id = interactIdOf(h.object);
        if (!id) continue;
        const it = interactable(id);
        if (it && !usable(it)) continue;
        pick = { id, point: h.point.clone(), distance: h.distance };
        break;
      }
    }
    // the floor/ground in front of the thing hides it (things below a balcony, on the far side of a slope)
    let floor = null;
    try { floor = w.raycastWalkable ? w.raycastWalkable(ray) : null; } catch (e) { console.warn('[player] raycastWalkable', e); }
    if (pick && (!floor || pick.distance <= floor.point.distanceTo(ray.ray.origin) + 0.4)) {
      ray.far = pick.distance + 0.01;
      if (!blocked(pick.distance)) return { kind: 'interact', ...pick };
      ray.far = maxDist;
    }
    // fat-finger help (beginners): a tap that lands NEAR a usable thing on screen uses it
    return nearestOnScreen(ndc, 0.11, Math.min(8, maxDist));
  }
  const _p = new THREE.Vector3(), _c = new THREE.Vector3();
  function nearestOnScreen(ndc, maxNdc = 0.11, maxDist = 8) {
    const w = world(); if (!w?.interactables) return null;
    const asp = G.camera.aspect || 1.6;
    G.camera.getWorldPosition(_c);
    let best = null, bd = Infinity;
    for (const [id, it] of w.interactables) {
      if (!usable(it)) continue;
      const p = itPos(it); if (!p) continue;
      if (it.object3d && !visibleInScene(it.object3d)) continue;
      const dist = _c.distanceTo(p); if (dist > maxDist) continue;
      _p.copy(p).project(G.camera);
      if (_p.z > 1 || _p.z < -1) continue;
      const d = Math.hypot((_p.x - ndc.x) * asp, _p.y - ndc.y);
      // close up, a thing (a clock case, a desk) fills the screen: tolerance ≈ a 0.4 m disc around it
      const tol = Math.max(maxNdc, Math.min(0.36, 0.4 / Math.max(0.3, dist) / Math.tan(((G.camera.fov || 70) * Math.PI) / 360)));
      if (d >= Math.min(bd, tol) || d >= tol) continue;
      // something solid between the eye and the thing? (walls; the thing itself doesn't count)
      ray.set(_c, _p.copy(p).sub(_c).normalize()); ray.far = dist;
      if (blocked(dist)) continue;
      bd = d; best = { kind: 'interact', id, point: p.clone(), distance: dist };
    }
    return best;
  }

  // -------- public API
  const player = {
    focus: null,
    get path() { return path; },
    // a tap/click on the screen: uses the thing under it (walking the last few metres). The floor does nothing.
    tap(ndc) {
      if (!G.started || L.inputLocked || L.state === 'cutscene' || G.cam.override) return null;
      const hit = pickAt(ndc, 8);
      bus.emit('input:tap', { ndc, hit });
      if (hit && hit.kind === 'interact') player.walkToInteract(hit.id);
      return hit;
    },
    // analog stick (input.js, every frame): x = strafe right, y = forward, both -1..1; run = full push + canRun
    setMove(x, y, mag, run) { stick.x = x || 0; stick.y = y || 0; stick.mag = mag || 0; stick.run = !!run; },
    walked: 0,        // metres walked by the player's own input (stick / keys) — the controls guide reads it
    walkTo(pos, opts = {}) {
      if (pos?.isVector3 !== true) pos = new THREE.Vector3().fromArray(pos);
      target = opts.interact || null;
      onArrive = opts.onArrive || null;
      let p = null;
      // GAMEPLAY's findPath (if present) plans through doors that are only closed — they open as you reach them
      const fp = G.game?.findPath || (world()?.findPath && ((a, b) => world().findPath(a, b)));
      try { p = fp ? fp(L.pos.clone(), pos.clone(), { room: opts.interact?.room || null }) : null; } catch (e) { console.warn('[player] findPath threw', e); }
      if (!p || !p.length) p = [pos.clone()];       // straight line, collision still applies
      path = p.map((q) => (q.isVector3 ? q.clone() : new THREE.Vector3().fromArray(q)));
      pathIdx = 0;
      // skip leading points we're already on
      while (pathIdx < path.length - 1 && Math.hypot(path[pathIdx].x - L.pos.x, path[pathIdx].z - L.pos.z) < 0.2) pathIdx++;
      stuckT = 0;
    },
    walkToInteract(id) {
      const it = interactable(id);
      if (it && !usable(it)) return;
      const radius = it?.radius || 1.3;
      const p = it ? itPos(it) : null;
      if (!p) { player.interact(id); return; }
      const d = Math.hypot(p.x - L.pos.x, p.z - L.pos.z);
      const room = it?.room || null;
      if (d <= radius && sameFloor(p) && sameRoom(room)) { player.stop(); player.interact(id); return; }
      player.walkTo(p.clone(), { interact: { id, radius, pos: p.clone(), room } });
    },
    interact(id) {
      const it = interactable(id);
      const p = it ? itPos(it) : null;
      if (p) player.lookAt(p, 350);
      bus.emit('interact', { id, by: L.role, local: true });
      if (G.net && !G.net.isHost()) G.net.intent('interact', { id, by: L.role });
      try { G.audio?.play?.('ui_tap', { volume: 0.25, private: true }); } catch { }
    },
    stop() { path = null; target = null; onArrive = null; },
    teleport(where, opts = {}) {
      let pos = where, yaw = opts.yaw, level = opts.level;
      if (typeof where === 'string') {
        const a = world()?.anchors?.get?.(where);
        if (!a) { console.warn('[player] no anchor', where); return false; }
        pos = a.pos; if (yaw === undefined) yaw = anchorYaw(a); if (!level) level = a.level;
      }
      if (Array.isArray(pos)) pos = new THREE.Vector3().fromArray(pos);
      // a bare position: its storey comes from its height (not the level we are leaving — a memory pocket is 'main')
      if (!level && Number.isFinite(pos?.y)) { try { level = world()?.levelAt?.(pos); } catch { } if (!level) level = 'main'; }
      L.pos.copy(pos);
      if (level) L.level = level;
      try {
        const h = world()?.heightAt?.(L.pos.x, L.pos.z, L.level);
        if (h && Number.isFinite(h.y)) { L.pos.y = h.y; if (h.level) L.level = h.level; }
      } catch { }
      if (yaw !== undefined) L.yaw = yaw;
      if (opts.pitch !== undefined) L.pitch = opts.pitch;
      vel.set(0, 0, 0); player.stop(); roomT = 0;
      positionCamera(0);
      return true;
    },
    // smoothly turn the view toward a point
    lookAt(p, ms = 600) {
      const dx = p.x - L.pos.x, dz = p.z - L.pos.z;
      const yaw = Math.atan2(-dx, -dz);
      const dy = (p.y ?? L.pos.y + EYE) - (L.pos.y + EYE);
      const pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -PITCH_MAX, PITCH_MAX);
      lookTween = { y0: L.yaw, p0: L.pitch, dy: angleDiff(L.yaw, yaw), p1: pitch, t: 0, d: Math.max(0.01, ms / 1000) };
    },
    facePos(p) { const dx = p.x - L.pos.x, dz = p.z - L.pos.z; L.yaw = Math.atan2(-dx, -dz); },
    look(dx, dy) {
      if (L.lookLocked || G.cam.override) return;
      lookTween = null;
      L.yaw -= dx; L.pitch = clamp(L.pitch - dy, -PITCH_MAX, PITCH_MAX);
      lastDragT = G.time;
    },
    setKeys(k) { keys.clear(); for (const x of k) keys.add(x); },
    keyDown(code) { keys.add(code); }, keyUp(code) { keys.delete(code); },
    setTwoFinger(b) { twoFinger = b; if (b) player.stop(); },   // legacy (two-finger walk is gone from input.js)
    // USE button / E / Space / click while the mouse is captured: the thing in front of you within reach;
    // failing that, whatever is under the crosshair up to 4.5 m (walks there)
    useFocused() {
      if (!G.started || L.inputLocked || L.state === 'cutscene') return false;
      let id = player.focus;
      if (!id) { const hit = pickAt(center, 4.5); if (hit && hit.kind === 'interact') id = hit.id; }
      if (!id) return false;
      player.walkToInteract(id);
      return true;
    },
    get focusInfo() { return focusInfo; },
    eyeHeight: EYE,
  };

  // -------- flashlight
  G.flashlight = {
    locked: false,
    get on() { return !!L.flashOn; },
    set(on, opts = {}) {
      on = !!on;
      if (G.flashlight.locked && !opts.force) return;
      L.flashOn = on;
      try { world()?.flashlight?.setOn?.(on); } catch (e) { console.warn(e); }
      if (!opts.silent) { try { G.audio?.play?.('ui_tap', { volume: 0.5, rate: on ? 1.1 : 0.9, private: true }); } catch { } }
      bus.emit('flash', { on });
    },
    toggle() { G.flashlight.set(!L.flashOn); },
  };

  // -------- per-frame
  function positionCamera(dt) {
    if (G.cam.override) return;
    const bobY = Math.abs(Math.sin(bobPhase)) * 0.045 * bobAmp - 0.02 * bobAmp;
    const side = Math.sin(bobPhase) * 0.018 * bobAmp;
    const cy = Math.cos(L.yaw), sy = Math.sin(L.yaw);
    G.camera.position.set(L.pos.x + cy * side, L.pos.y + EYE + bobY, L.pos.z - sy * side);
    G.camera.rotation.set(L.pitch, L.yaw, Math.sin(bobPhase) * 0.004 * bobAmp, 'YXZ');
    if (G.camera.fov !== G.cam.fov) { G.camera.fov = G.cam.fov; G.camera.updateProjectionMatrix(); }
  }

  function update(dt) {
    try { G.input?.update?.(dt); } catch (e) { console.warn('[player] input.update', e); }
    const w = world();
    // look tween
    if (lookTween) {
      lookTween.t += dt;
      const k = Math.min(1, lookTween.t / lookTween.d), e = k * k * (3 - 2 * k);
      L.yaw = lookTween.y0 + lookTween.dy * e; L.pitch = lookTween.p0 + (lookTween.p1 - lookTween.p0) * e;
      if (k >= 1) lookTween = null;
    }
    // desired velocity
    const want = tmp.set(0, 0, 0);
    let running = false, scale = 1, manual = false;
    if (canMove()) {
      let f = (keys.has('KeyW') || keys.has('ArrowUp') || twoFinger ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      let s = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      let analog = false;
      if (!f && !s && stick.mag > 0.001) { f = stick.y; s = stick.x; analog = true; }
      if (f || s) {
        path = null; target = null; manual = true;
        const cy = Math.cos(L.yaw), sy = Math.sin(L.yaw);
        want.set(-sy * f + cy * s, 0, -cy * f - sy * s).normalize();
        if (analog) { running = stick.run && !!L.canRun; scale = running ? 1 : Math.max(0.22, Math.min(1, stick.mag)); }
        else running = L.canRun && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
      } else if (path) {
        // follow path
        let wp = path[pathIdx];
        let dx = wp.x - L.pos.x, dz = wp.z - L.pos.z, d = Math.hypot(dx, dz);
        while (d < (pathIdx < path.length - 1 ? 0.25 : 0.08) && pathIdx < path.length - 1) {
          pathIdx++; wp = path[pathIdx]; dx = wp.x - L.pos.x; dz = wp.z - L.pos.z; d = Math.hypot(dx, dz);
        }
        if (pathIdx >= path.length - 1 && d < 0.08) {
          const t2 = target;
          arrive();
          // path ended as close as the floor allows: use the thing if we're reasonably near
          if (t2 && sameFloor(t2.pos) && Math.hypot(t2.pos.x - L.pos.x, t2.pos.z - L.pos.z) <= t2.radius + 0.9) player.interact(t2.id);
        } else {
          want.set(dx / d, 0, dz / d);
          // slow down for the final approach
          if (pathIdx === path.length - 1 && d < 0.5) want.multiplyScalar(Math.max(0.35, d / 0.5));
          running = !!L.canRun && L.wantRun !== false;   // chased: tap-to-walk runs by itself (one-finger players can't hold Shift)
          // turn the view toward where we walk, unless the user is steering the camera
          if (G.time - lastDragT > 0.8 && !lookTween) {
            const yawTo = Math.atan2(-want.x, -want.z);
            const diff = angleDiff(L.yaw, yawTo);
            if (Math.abs(diff) > 0.05) L.yaw += diff * Math.min(1, dt * 2.2);
          }
        }
        // interact target reached?
        if (target) {
          const td = Math.hypot(target.pos.x - L.pos.x, target.pos.z - L.pos.z);
          if (td <= target.radius && sameFloor(target.pos) && sameRoom(target.room)) { const id = target.id; player.stop(); player.interact(id); }
        }
      }
    } else if (path && (L.inputLocked || !free())) { path = null; target = null; }

    const speed = running ? RUN : WALK * scale;
    want.multiplyScalar(speed);
    vel.x = damp(vel.x, want.x, 12, dt); vel.z = damp(vel.z, want.z, 12, dt);
    if (want.lengthSq() === 0 && vel.lengthSq() < 0.0004) vel.set(0, 0, 0);

    const before = tmp2.copy(L.pos);
    const bx = before.x, bz = before.z;
    if (vel.lengthSq() > 0) {
      const next = new THREE.Vector3(L.pos.x + vel.x * dt, L.pos.y, L.pos.z + vel.z * dt);
      let res = next;
      try { if (w?.collide && !G._noclip) res = w.collide(next, RADIUS, L.level) || next; } catch (e) { console.warn('[player] collide', e); }
      L.pos.x = res.x; L.pos.z = res.z;
    }
    // floor height (stairs may change level)
    try {
      const h = w?.heightAt ? w.heightAt(L.pos.x, L.pos.z, L.level) : null;
      if (h && Number.isFinite(h.y)) {
        const dy = h.y - L.pos.y;
        L.pos.y = Math.abs(dy) > 1.2 ? h.y : damp(L.pos.y, h.y, 18, dt);
        if (h.level && h.level !== L.level) { const prev = L.level; L.level = h.level; bus.emit('player:level', { level: L.level, prev }); }
      }
    } catch (e) { console.warn('[player] heightAt', e); }

    const moved = Math.hypot(L.pos.x - bx, L.pos.z - bz);
    if (manual && moved < 1) player.walked += moved;
    L.speed = dt > 0 ? moved / dt : 0;
    L.moving = L.speed > 0.15;
    // stuck detection while path-walking
    if (path && want.lengthSq() > 0) {
      if (moved < speed * dt * 0.25) stuckT += dt; else stuckT = Math.max(0, stuckT - dt);
      if (stuckT > 0.5 && pathIdx < path.length - 1) { pathIdx++; stuckT = 0.2; }
      else if (stuckT > 1.0) {
        const t2 = target; arrive(true);
        if (t2 && sameFloor(t2.pos)) { const td = Math.hypot(t2.pos.x - L.pos.x, t2.pos.z - L.pos.z); if (td <= t2.radius + 0.9) player.interact(t2.id); }
      }
    }
    // still
    if (moved > 0.01 || Math.abs(L.speed) > 0.05) lastMovedAt = G.time;
    L.still = G.time - lastMovedAt > 1;

    // head bob + steps
    bobAmp = damp(bobAmp, L.moving ? Math.min(1.3, L.speed / WALK) : 0, 6, dt);
    if (moved > 0) {
      const stepLen = running ? 0.95 : STEP;
      bobPhase += (moved / stepLen) * Math.PI;
      const n = Math.floor(bobPhase / Math.PI);
      if (n !== stepCount) { stepCount = n; footstep(running); }
    }
    // room tracking
    roomT -= dt;
    if (roomT <= 0 && w?.roomAt) {
      roomT = 0.25;
      let r = null;
      try { r = w.roomAt(L.pos); } catch { }
      if (r !== L.room) {
        const prev = L.room; L.room = r;
        bus.emit('player:room', { room: r, prev, level: L.level });
        try { if (r) G.audio?.setAmbience?.(r); } catch { }
      }
    }
    // focus prompt
    focusT -= dt;
    if (focusT <= 0) { focusT = 0.1; updateFocus(); }
    glints.update(dt);
    positionCamera(dt);
  }
  function arrive(aborted) {
    const p = L.pos.clone();
    const fn = onArrive;
    path = null; target = null; onArrive = null; stuckT = 0;
    bus.emit('player:arrive', { pos: p, aborted: !!aborted });
    if (fn) { try { fn(p, !!aborted); } catch (e) { console.error(e); } }
  }
  function footstep(run) {
    let surface = 'wood';
    try { surface = G.world?.surfaceAt?.(L.pos) || 'wood'; } catch { }
    const pos = L.pos.clone();
    try { G.audio?.footstep?.(surface, pos, { run, wet: !!L.wet }); } catch { }
    bus.emit('step', { surface, pos, run });
  }
  const center = new THREE.Vector2(0, 0);
  // Focus = the usable thing IN FRONT of you and WITHIN REACH (its radius + REACH_EXTRA, same floor, same room or
  // both open-air, nothing solid in between). It drives the USE button (G.ui.setUse), the old hint prompt
  // (G.ui.setFocusPrompt) and the strong glint. Other usable things in view within GLINT_RANGE twinkle faintly.
  const OPEN_AIR = new Set(['drive', 'verandah', 'passage', 'courtyard', 'lawn']);
  const openAir = (r) => !r || OPEN_AIR.has(r) || !!world()?.rooms?.get?.(r)?.open;
  let focusInfo = null;
  const cands = [];
  function updateFocus() {
    const w = world();
    let best = null;
    const faint = [];
    const ok = G.started && free() && !L.inputLocked && !G.cam.override && L.state !== 'cutscene' && w?.interactables;
    if (ok) {
      G.camera.getWorldPosition(_c);
      let myRoom = null; try { myRoom = w.roomAt ? w.roomAt(L.pos, L.level) : null; } catch { }
      const fx = -Math.sin(L.yaw), fz = -Math.cos(L.yaw);
      cands.length = 0;
      for (const [id, it] of w.interactables) {
        if (!usable(it)) continue;
        if (it.object3d && !visibleInScene(it.object3d)) continue;
        const p = itPos(it); if (!p) continue;
        const dx = p.x - L.pos.x, dz = p.z - L.pos.z, hd = Math.hypot(dx, dz);
        if (hd > GLINT_RANGE || !sameFloor(p)) continue;
        const roomOk = !it.room || !myRoom || it.room === myRoom || (openAir(it.room) && openAir(myRoom));
        if (!roomOk) continue;
        const ang = hd < 0.3 ? 0 : Math.acos(clamp((dx * fx + dz * fz) / hd, -1, 1));
        const reach = (it.radius || 1.3) + REACH_EXTRA;
        if (hd <= reach && ang <= FRONT) cands.push({ id, it, p: p.clone(), hd, score: ang / FRONT * 1.4 + hd / reach });
        else {
          _p.copy(p).project(G.camera);
          if (_p.z < 1 && Math.abs(_p.x) < 0.95 && Math.abs(_p.y) < 0.95) faint.push({ id, p: p.clone(), hd });
        }
      }
      cands.sort((a, b) => a.score - b.score);
      for (const c of cands) {
        const dist = _c.distanceTo(c.p);
        ray.set(_c, _d.copy(c.p).sub(_c).normalize()); ray.far = dist;
        if (blocked(dist, 0.45)) continue;
        best = c; break;
      }
      for (const c of cands) if (c !== best) faint.push(c);
    }
    const id = best ? best.id : null;
    glints.set(best, faint);
    if (id !== player.focus) {
      player.focus = id;
      const it = best?.it || null;
      const label = it?.prompt ? G.text(it.prompt) : null;
      focusInfo = it ? { id, prompt: label, verb: it.verb || null, room: it.room || null } : null;
      G.ui?.setFocusPrompt?.(label);
      G.ui?.setUse?.(focusInfo);
      bus.emit('player:focus', { id });
    }
  }
  const _d = new THREE.Vector3();

  // -------- partner avatar + remote footsteps
  let avatar = null, avatarRole = null, avatarGender = null, remoteStepAcc = 0;
  const lastRemote = new THREE.Vector3();
  G.partner = {
    visible: true,
    get avatar() { return avatar; },
    setVisible(b) { G.partner.visible = !!b; },
  };
  function updatePartner(dt) {
    const r = G.remote;
    if (!r || !r.role || !G.chars?.createAvatar) { if (avatar) avatar.setVisible?.(false); return; }
    if (!avatar || avatarRole !== r.role) {
      try { avatar?.dispose?.(); } catch { }
      try {
        avatar = G.chars.createAvatar(r.role);
        avatarRole = r.role; avatarGender = null;
        if (avatar?.object3d && !avatar.object3d.parent) G.scene.add(avatar.object3d);
        lastRemote.copy(r.pos);
      } catch (e) { console.warn('[player] createAvatar failed', e); avatar = null; return; }
    }
    if (!avatar) return;
    if (avatarGender !== r.gender) { avatarGender = r.gender; try { avatar.setGender?.(r.gender); } catch { } }
    const vis = G.started && r.connected && G.partner.visible && r.state !== 'taken' && r.state !== 'pocket';
    try {
      avatar.setVisible?.(vis);
      avatar.setPose?.({ pos: r.pos, yaw: r.yaw, pitch: r.pitch, level: r.level });
      const anim = r.state === 'hidden' ? 'crouch' : r.moving ? (r.speed > 2 ? 'run' : 'walk') : 'idle';
      if (anim !== avatar.__anim) { avatar.__anim = anim; avatar.play?.(anim, { loop: true }); }
      if (avatar.__flash !== r.flashOn) { avatar.__flash = r.flashOn; avatar.setFlashlight?.(r.flashOn); }
      avatar.update?.(dt);
    } catch (e) { if (!avatar.__warned) { avatar.__warned = true; console.warn('[player] avatar update', e); } }
    // remote footsteps
    const d = Math.hypot(r.pos.x - lastRemote.x, r.pos.z - lastRemote.z);
    lastRemote.copy(r.pos);
    if (vis && d < 1.5) {
      remoteStepAcc += d;
      const len = r.speed > 2 ? 0.95 : STEP;
      if (remoteStepAcc >= len) {
        remoteStepAcc = 0;
        let surface = 'wood';
        try { surface = G.world?.surfaceAt?.(r.pos) || 'wood'; } catch { }
        const pos = r.pos.clone();
        try { G.audio?.footstep?.(surface, pos, { run: r.speed > 2, remote: true }); } catch { }
        bus.emit('step', { surface, pos, run: r.speed > 2, remote: true });
      }
    }
    // remote room (cheap, 4 Hz)
    r._roomT = (r._roomT || 0) - dt;
    if (r._roomT <= 0) { r._roomT = 0.25; try { r.room = G.world?.roomAt?.(r.pos) ?? r.room; } catch { } }
  }

  player.update = (dt) => { update(dt); updatePartner(dt); };
  player.positionCamera = positionCamera;
  return player;
}

// Soft glints on usable things: one warm twinkle (HDR colour, so the bloom turns it into a glow) on the focused
// thing, fainter ones on others in view nearby. Sprites, fog off, depthTest off (the focus is line-of-sight
// checked), never raycast. Built while the player is created, so the precompile pass covers their shader.
function makeGlints(G) {
  const N = 5;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,240,210,.85)');
  g.addColorStop(0.35, 'rgba(255,200,140,.22)'); g.addColorStop(1, 'rgba(255,180,120,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  // four soft rays
  c.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[120, 5], [5, 120]]) {
    const rg = c.createRadialGradient(64, 64, 0, 64, 64, 60);
    rg.addColorStop(0, 'rgba(255,236,200,.9)'); rg.addColorStop(1, 'rgba(255,236,200,0)');
    c.fillStyle = rg; c.beginPath(); c.ellipse(64, 64, w / 2, h / 2, 0, 0, Math.PI * 2); c.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const pool = [];
  for (let i = 0; i < N; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, color: 0xffd9a8, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
    const s = new THREE.Sprite(m);
    s.raycast = () => { };
    s.userData.noPick = true;
    s.renderOrder = 20;
    s.frustumCulled = false;
    s.position.set(0, -500, 0);   // parked; stays "visible" so the precompile pass compiles its program
    G.scene.add(s);
    pool.push({ s, m, id: null, a: 0, target: 0, p: new THREE.Vector3(), phase: Math.random() * 6, strong: false });
  }
  let t = 0;
  return {
    set(best, faint) {
      const want = new Map();
      if (best) want.set(best.id, { p: best.p, strong: true });
      faint.sort((a, b) => a.hd - b.hd);
      for (const f of faint) { if (want.size >= N) break; if (!want.has(f.id)) want.set(f.id, { p: f.p, strong: false }); }
      for (const g of pool) {
        const w = g.id && want.get(g.id);
        if (w) { g.p.copy(w.p); g.strong = w.strong; g.target = 1; want.delete(g.id); } else g.target = 0;
      }
      for (const [id, w] of want) {
        const g = pool.find((x) => x.a < 0.02 && x.target === 0) || null;
        if (!g) break;
        g.id = id; g.p.copy(w.p); g.strong = w.strong; g.target = 1; g.a = 0;
      }
    },
    update(dt) {
      t += dt;
      for (const g of pool) {
        g.a += (g.target - g.a) * Math.min(1, dt * (g.target ? 5 : 7));
        if (g.a < 0.01 && !g.target) { g.id = null; g.m.opacity = 0; g.s.position.set(0, -500, 0); continue; }
        const tw = 0.75 + 0.25 * Math.sin(t * 2.3 + g.phase) * Math.sin(t * 3.7 + g.phase * 1.7);
        const lvl = g.strong ? 1 : 0.38;
        g.m.opacity = Math.min(1, g.a * lvl * tw);
        const k = g.strong ? 1.6 : 1.0;
        g.m.color.setRGB(1.0 * k, 0.86 * k, 0.66 * k);
        const sz = (g.strong ? 0.3 : 0.17) * (0.9 + 0.12 * tw);
        g.s.scale.set(sz, sz, 1);
        g.m.rotation = t * 0.25 + g.phase;
        g.s.position.copy(g.p);
      }
    },
  };
}
