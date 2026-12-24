// Door leaves: panelled teak leaves on hinge pivots, animated open/close/slam, blocking collision + nav
// through spatial.setDoorBlocking. world.doors = Map<id, {id, state, set(state, {animate, slam, silent})}>.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DOORS, ROOMS } from './layout.js';
import { boxGeo } from './geom.js';

const byId = Object.fromEntries(ROOMS.map(r => [r.id, r]));

function leafGeo(w, h, t, glazed) {
  const parts = [];
  const add = (x, y, z, sx, sy, sz) => { const g = boxGeo(sx, sy, sz, 1); g.translate(x, y, z); parts.push(g); };
  const st = 0.11, rail = 0.12;
  // stiles + rails (full thickness)
  add(st / 2, h / 2, 0, st, h, t);
  add(w - st / 2, h / 2, 0, st, h, t);
  add(w / 2, h - rail / 2, 0, w - 2 * st, rail, t);
  add(w / 2, rail * 0.9, 0, w - 2 * st, rail * 1.8, t);
  add(w / 2, h * 0.48, 0, w - 2 * st, rail, t);
  // recessed panels (thinner), with raised fields
  const pw = w - 2 * st;
  const panels = [[rail * 1.8, h * 0.48 - rail / 2], [h * 0.48 + rail / 2, h - rail]];
  panels.forEach(([y0, y1], i) => {
    if (glazed && i === 1) return;
    add(w / 2, (y0 + y1) / 2, 0, pw, y1 - y0, t * 0.45);
    add(w / 2, (y0 + y1) / 2, 0, pw - 0.09, y1 - y0 - 0.09, t * 0.7);
  });
  if (glazed) { // glazing bars in the upper half
    const y0 = h * 0.48 + rail / 2, y1 = h - rail;
    add(w / 2, (y0 + y1) / 2, 0, 0.03, y1 - y0, t * 0.6);
    for (let k = 1; k < 3; k++) add(w / 2, y0 + (y1 - y0) * k / 3, 0, pw, 0.03, t * 0.6);
  }
  const g = mergeGeometries(parts, false);
  g.computeBoundingSphere();
  return g;
}

export function createDoors(ctx) {
  const { G, mats, spatial } = ctx;
  const map = new Map();
  const knobGeo = new THREE.SphereGeometry(0.032, 10, 8);
  const plateGeo = new THREE.BoxGeometry(0.05, 0.16, 0.012);
  const anims = [];

  for (const d of DOORS) {
    if (d.type === 'arch' || d.type === 'gap') continue;
    const ra = byId[d.a];
    const room = ra.pocket ? ra.id : (ra.as || ra.id);
    const y0 = d.level === 'lower' ? -3.2 : 0;
    const h = d.h - 0.02, t = d.id === 'front_door' ? 0.06 : 0.045;
    const leaves = [];
    const hinges = d.type === 'double' ? [-1, 1] : [d.hinge || -1];
    const lw = d.type === 'double' ? d.w / 2 : d.w;
    const glazed = d.type === 'double' && d.id !== 'front_door';
    const geo = leafGeo(lw - 0.006, h, t, glazed);
    const n = d.axis === 'x' ? new THREE.Vector3(0, 0, d.swing || 1) : new THREE.Vector3(d.swing || 1, 0, 0);
    for (const hs of hinges) {
      const along = d.axis === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      const hinge = new THREE.Vector3(d.x, y0 + 0.004, d.z).addScaledVector(along, hs * d.w / 2);
      const dir = along.clone().multiplyScalar(-hs); // from hinge toward the opening's middle
      const base = Math.atan2(-dir.z, dir.x);
      // which way round opens toward the swing side?
      const tipAt = (a) => new THREE.Vector3(Math.cos(base + a), 0, -Math.sin(base + a));
      const openA = tipAt(1.6).dot(n) > 0 ? 1.72 : -1.72;
      const pivot = new THREE.Group();
      pivot.position.copy(hinge);
      pivot.rotation.y = base;
      const leaf = new THREE.Mesh(geo, d.glow ? mats.wood_grey : mats.wood_dark);
      leaf.position.set(0.003, 0, 0);
      leaf.castShadow = true; leaf.receiveShadow = true;
      pivot.add(leaf);
      if (glazed) {
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(lw - 0.24, h * 0.5 - 0.2), ctx.glassMat || mats.mirror);
        gl.position.set(lw / 2, h * 0.74 - 0.04, 0); gl.userData.noPick = true;
        pivot.add(gl);
      }
      { // knobs, escutcheons (and the lock box) merged into one brass mesh per leaf
        const parts = [];
        for (const s of [-1, 1]) {
          parts.push(knobGeo.clone().translate(lw - 0.075, 1.0, s * (t / 2 + 0.035)));
          parts.push(plateGeo.clone().translate(lw - 0.075, 1.02, s * (t / 2 + 0.006)));
        }
        if (d.id === 'locked_room_door' || d.id === 'front_door') parts.push(new THREE.BoxGeometry(0.16, 0.12, 0.03).translate(lw - 0.12, 1.12, -(t / 2 + 0.016) * (d.swing || 1)));
        const merged = mergeGeometries(parts, false);
        const k = new THREE.Mesh(merged, mats.brass); k.castShadow = true; pivot.add(k);
      }
      ctx.dynGroup('door:' + d.id).add(pivot);
      (ctx.doorRooms || (ctx.doorRooms = new Map())).set('door:' + d.id, [room, d.b ? (byId[d.b].pocket ? d.b : (byId[d.b].as || d.b)) : room]);
      leaves.push({ pivot, base, openA, cur: 0, target: 0 });
    }
    if (d.glow) { // light leaking round the edges of a pocket's exit door
      const rr = ra.rects[0], rc = d.axis === 'x' ? (rr[1] + rr[3]) / 2 : (rr[0] + rr[2]) / 2;
      const out = Math.sign((d.axis === 'x' ? d.z : d.x) - rc) || 1; // the far side of the door from the pocket
      const gp = new THREE.Mesh(new THREE.PlaneGeometry(d.w + 0.1, d.h + 0.05), mats.doorglow);
      gp.position.set(d.x + (d.axis === 'z' ? out * 0.16 : 0), y0 + d.h / 2, d.z + (d.axis === 'x' ? out * 0.16 : 0));
      if (d.axis === 'z') gp.rotation.y = Math.PI / 2;
      gp.userData.noPick = true;
      ctx.dynGroup('door:' + d.id).add(gp);
      ctx.addLamp({ pos: new THREE.Vector3(d.x - (d.axis === 'z' ? out * 0.6 : 0), y0 + 0.3, d.z - (d.axis === 'x' ? out * 0.6 : 0)), color: 0xffb36a, intensity: 1.2, distance: 3.5, room, mains: false, flicker: 0.05 });
    }
    const rec = {
      id: d.id, def: d, leaves, room,
      state: d.state || 'open',
      set(state, o = {}) {
        if (!['open', 'closed', 'locked'].includes(state)) return;
        const prev = rec.state;
        rec.state = state;
        spatial.setDoorBlocking(d.id, state);
        const target = state === 'open' ? 1 : 0;
        for (const L of leaves) {
          L.target = target;
          L.slam = !!o.slam; L.speed = o.slam ? 9 : (o.speed || 1.1);
          if (!o.animate && !o.slam) { L.cur = target; L.pivot.rotation.y = L.base + L.openA * ease(L.cur); }
        }
        if ((o.animate || o.slam) && !anims.includes(rec)) anims.push(rec);
        if ((o.animate || o.slam) && !o.silent && (prev === 'open') !== (state === 'open')) {
          const pos = new THREE.Vector3(d.x, y0 + 1.2, d.z);
          try { G.audio?.play?.(o.slam ? 'door_slam' : state === 'open' ? 'door_open' : 'door_close', { pos, volume: o.slam ? 1 : 0.8 }); } catch (e) { /* */ }
        }
        G.bus?.emit?.('world:door', { id: d.id, state, prev, slam: !!o.slam });
      },
    };
    rec.set(rec.state, {});
    map.set(d.id, rec);
  }
  function ease(x) { return x * x * (3 - 2 * x); }
  function update(dt) {
    for (let i = anims.length - 1; i >= 0; i--) {
      const rec = anims[i];
      let done = true;
      for (const L of rec.leaves) {
        if (L.cur !== L.target) {
          const step = dt * L.speed * (L.slam ? 1 : 0.9);
          L.cur = L.target > L.cur ? Math.min(L.target, L.cur + step) : Math.max(L.target, L.cur - step);
          done = false;
        }
        let a = L.openA * ease(L.cur);
        if (L.slam && L.cur === L.target && L.target === 0) { // shudder after a slam
          L.bounce = (L.bounce ?? 0.35) - dt;
          if (L.bounce > 0) { a += Math.sin(L.bounce * 60) * 0.025 * L.bounce * Math.sign(L.openA); done = false; } else L.bounce = undefined;
        }
        L.pivot.rotation.y = L.base + a;
      }
      if (done) { anims.splice(i, 1); ctx.lighting?.refreshMoonShadow(); }
    }
  }
  return { map, update };
}
