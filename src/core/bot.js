// Bot partner for "Try alone" / ?solo=1 (ENGINE, dev aid). Lives in G.remote with bot:true.
import * as THREE from 'three';
import { anchorYaw } from './util.js';

export function createBot(G, role) {
  const r = {
    id: 'bot', role, name: role === 'heir' ? (G.names.heir || 'Moyna') : (G.names.spouse || 'Partner'),
    gender: G.genders[role] || 'm', pos: G.local.pos.clone().add(new THREE.Vector3(0.8, 0, 1.2)),
    yaw: G.local.yaw, pitch: 0, level: G.local.level, room: null, flashOn: false, moving: false,
    state: 'normal', connected: true, anim: 'idle', speed: 0, bot: true,
  };
  G.remote = r;
  let path = null, idx = 0, repathT = 0, onDone = null, follow = true;
  const tmp = new THREE.Vector3();

  function setPath(to) {
    let p = null;
    try { p = (G.game?.findPath || G.world?.findPath)?.(r.pos.clone(), to.clone()); } catch { }
    path = p && p.length ? p.map((q) => q.clone()) : [to.clone()];
    idx = 0;
  }
  const bot = {
    get remote() { return r; },
    get follow() { return follow; }, set follow(b) { follow = !!b; },
    goTo(where, done) {
      follow = false;
      let p = where;
      if (typeof where === 'string') { const a = G.world?.anchors?.get?.(where); if (!a) return false; p = a.pos; }
      setPath(p.isVector3 ? p : new THREE.Vector3().fromArray(p));
      onDone = done || null;
      return true;
    },
    teleport(where) {
      let p = where, yaw;
      if (typeof where === 'string') { const a = G.world?.anchors?.get?.(where); if (!a) return; p = a.pos; yaw = anchorYaw(a); r.level = a.level || r.level; }
      r.pos.copy(p); if (yaw !== undefined) r.yaw = yaw; path = null;
    },
    interact(id) { G.bus.emit('interact', { id, by: role, remote: true, bot: true }); },
    setState(s) { r.state = s; },
    update(dt) {
      if (!G.started) return;
      r.flashOn = G.local.flashOn;
      if (follow) {
        repathT -= dt;
        const d = r.pos.distanceTo(G.local.pos);
        if (repathT <= 0) {
          repathT = 0.8;
          if (d > 3.2) {
            // a point ~1.6 m from the player, on our side
            tmp.subVectors(r.pos, G.local.pos).setY(0);
            if (tmp.lengthSq() < 1e-4) tmp.set(1, 0, 0);
            tmp.setLength(1.6).add(G.local.pos);
            setPath(tmp.clone());
          } else if (d > 12) { bot.teleport(G.local.pos.clone().add(new THREE.Vector3(1, 0, 1))); }
        }
      }
      let speed = 0;
      if (path && r.state === 'normal') {
        const wp = path[idx];
        const dx = wp.x - r.pos.x, dz = wp.z - r.pos.z, dist = Math.hypot(dx, dz);
        if (dist < 0.2) {
          if (idx < path.length - 1) idx++;
          else { path = null; const f = onDone; onDone = null; if (f) f(); }
        } else {
          const step = Math.min(dist, 1.45 * dt);
          let nx = r.pos.x + (dx / dist) * step, nz = r.pos.z + (dz / dist) * step;
          let res = new THREE.Vector3(nx, r.pos.y, nz);
          try { res = G.world?.collide?.(res, 0.28, r.level) || res; } catch { }
          speed = Math.hypot(res.x - r.pos.x, res.z - r.pos.z) / Math.max(dt, 1e-3);
          r.pos.x = res.x; r.pos.z = res.z;
          const yawTo = Math.atan2(-dx, -dz);
          let dy = yawTo - r.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
          r.yaw += dy * Math.min(1, dt * 6);
        }
      } else if (follow) {
        // idle: face the player loosely
        const yawTo = Math.atan2(-(G.local.pos.x - r.pos.x), -(G.local.pos.z - r.pos.z));
        let dy = yawTo - r.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
        r.yaw += dy * Math.min(1, dt * 1.5);
      }
      try {
        const h = G.world?.heightAt?.(r.pos.x, r.pos.z, r.level);
        if (h && Number.isFinite(h.y)) { r.pos.y = h.y; if (h.level) r.level = h.level; }
      } catch { }
      r.speed = speed; r.moving = speed > 0.2;
    },
  };
  return bot;
}
