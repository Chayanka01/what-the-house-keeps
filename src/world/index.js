// WORLD module entry: Chaiguri Bungalow. default export async createWorld(G) → world (docs/ARCH.md contract).
// Builds the merged house (architecture + props + exterior), lights, atmosphere, doors, interactables,
// anchors, room variants, room-portal culling and spatial queries. See docs/WORLD.md.
import * as THREE from 'three';
import { ROOMS, DOORS, WINDOWS, ANCHORS, GHOST_SPOTS, INTERACTABLES, VARIANTS, VARIANT_DEFAULTS, LEVELS, FLOOD_WATER, FLOOD_FLOOR, ATTIC_HATCH } from './layout.js';
import { Buckets, Kit } from './geom.js';
import { loadTextures, createAtlas, makeScratchTexture } from './textures.js';
import { makeMaterials, makeEnvMap } from './materials.js';
import { buildArchitecture } from './architecture.js';
import { createSpatial } from './spatial.js';
import { createLighting } from './lighting.js';
import { buildProps } from './props.js';
import { buildExterior } from './exterior.js';
import { createAtmos } from './atmos.js';
import { createDoors } from './doors.js';

const ROOM_BY_ID = new Map(ROOMS.map(r => [r.id, r]));
const EXTERIOR = new Set(['drive', 'verandah', 'courtyard', 'passage']);
// split = what each role sees at once
const SPLIT = {
  nursery: { heir: 'heir1994', spouse: 'spouseEmpty' },
  locked_room: { heir: 'heir', spouse: 'spouse' },
  photos: { heir: 'normal', spouse: 'scratched' },
};

export default async function createWorld(G) {
  const t0 = performance.now();
  const prog = (p) => { try { G.bus?.emit?.('load:progress', { stage: 'world', p }); } catch (e) { /* */ } };
  const tier = G.quality?.tier || 'med';
  const root = new THREE.Group(); root.name = 'world';
  G.scene.add(root);

  // ---------------------------------------------------------------- assets
  const T = await loadTextures(G.renderer, tier, (p) => prog(p * 0.55));
  const atlas = createAtlas({});
  const env = makeEnvMap(G.renderer);
  const mats = makeMaterials(T, atlas, env, tier);
  prog(0.6);

  // ---------------------------------------------------------------- build context
  const buckets = new Buckets(mats);
  const kit = new Kit(buckets, mats);
  const ctx = {
    G, THREE, root, mats, atlas, env, T, tier, kit, buckets,
    colliders: [], glass: [], waterDiscs: [], surfaces: [], updaters: [], ia: [], dyn: new Map(),
    variantObjs: new Map(), moonScale: 1, camRoom: null, lighting: null,
    onUpdate(fn) { ctx.updaters.push(fn); },
    // dynamic (non-merged) objects live in per-room groups so they are culled with the room
    dynGroup(room) {
      let g = ctx.dyn.get(room);
      if (!g) {
        g = new THREE.Group(); g.name = 'dyn:' + room; g.userData.room = room; root.add(g); ctx.dyn.set(room, g);
        // PERF: groups made after the build (runtime addInteractable meshes) must be culled with their room too
        if (ctx.groupInfo && !ctx.groupInfo.has('dyn:' + room)) { ctx.groupInfo.set('dyn:' + room, { group: g, ...info(room) }); ctx.markCullDirty?.(); }
      }
      return g;
    },
    addDynamic(obj, room, variant) {
      const key = variant ? `v:${variant[0]}:${variant[1]}@${room}` : room;
      ctx.dynGroup(key).add(obj);
      return obj;
    },
    addLamp: null,
  };
  ctx.lighting = createLighting(ctx);
  ctx.addLamp = ctx.lighting.addLamp;

  buildArchitecture(ctx);
  prog(0.66);
  buildProps(ctx);
  prog(0.74);
  buildExterior(ctx);
  prog(0.8);

  // ---------------------------------------------------------------- merge into groups
  const groups = buckets.build();
  const groupInfo = new Map(); // key -> {group, room, variant:[set,v]|null, always}
  const info = (key) => {
    let room = key, variant = null;
    if (key.startsWith('p:')) room = key.slice(2);
    if (key.startsWith('v:')) { const [a, r] = key.slice(2).split('@'); room = r; const [set, v] = a.split(':'); variant = [set, v]; }
    return { room, variant };
  };
  for (const [key, grp] of groups) {
    root.add(grp);
    groupInfo.set(key, { group: grp, ...info(key) });
  }
  for (const [key, grp] of ctx.dyn) groupInfo.set('dyn:' + key, { group: grp, ...info(key) });
  ctx.groupInfo = groupInfo;

  // ---------------------------------------------------------------- atmosphere, doors, spatial
  const atmos = createAtmos(ctx);
  prog(0.86);
  const spatial = createSpatial(ctx.colliders, { surfaces: ctx.surfaces });
  ctx.spatial = spatial;
  const doors = createDoors(ctx);
  prog(0.92);
  // dyn groups created after the first pass (doors, atmos)
  for (const [key, grp] of ctx.dyn) if (!groupInfo.has('dyn:' + key)) groupInfo.set('dyn:' + key, { group: grp, ...info(key) });

  // ---------------------------------------------------------------- anchors
  const anchors = new Map();
  const levelOfRoom = (room) => (ROOM_BY_ID.get(room)?.level) || (ROOMS.find(r => r.as === room)?.level) || 'main';
  for (const [id, x, y, z, face, room] of [...ANCHORS, ...GHOST_SPOTS]) {
    const level = levelOfRoom(room);
    const fy = y == null ? spatial.heightAt(x, z, level).y : y;
    const rotY = Array.isArray(face) ? Math.atan2(face[0] - x, face[1] - z) : (face || 0);
    anchors.set(id, { id, pos: new THREE.Vector3(x, fy, z), rotY, level: fy > 3 ? 'attic' : level, room, dir: new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY)), yaw: rotY + Math.PI });
  }

  // ---------------------------------------------------------------- interactables
  const pickables = [];
  const interactables = new Map();
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  function addInteractable(o) {
    const pos = o.pos?.isVector3 ? o.pos.clone() : new THREE.Vector3().fromArray(o.pos || [0, 0, 0]);
    let mesh = o.mesh || null;
    if (!mesh) {
      const s = o.size || [0.4, 0.4, 0.4];
      mesh = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), proxyMat);
      mesh.position.copy(pos);
      if (o.rotY) mesh.rotation.y = o.rotY;
      mesh.userData.proxy = true;
      ctx.addDynamic(mesh, o.room || spatial.roomAt(pos) || 'drive', o.variant);
    }
    mesh.userData.interactId = o.id;
    if (o.visibleTo) mesh.userData.visibleTo = o.visibleTo;
    if (!pickables.includes(mesh)) pickables.push(mesh);
    const rec = interactables.get(o.id) || {};
    Object.assign(rec, { id: o.id, pos, room: o.room || spatial.roomAt(pos), radius: o.radius || 1.3, prompt: o.prompt || '', object3d: mesh, enabled: o.enabled !== false, visibleTo: o.visibleTo || 'both' });
    interactables.set(o.id, rec);
    return rec;
  }
  for (const d of INTERACTABLES) addInteractable({ ...d, pos: [d.x, d.y, d.z], size: d.size });
  for (const d of ctx.ia) addInteractable(d); // extra readables placed by props.js (they override layout entries)
  function setInteractable(id, o = {}) {
    const it = interactables.get(id); if (!it) return;
    if (o.enabled !== undefined) it.enabled = !!o.enabled;
    if (o.prompt !== undefined) it.prompt = o.prompt;
    if (o.visibleTo !== undefined) { it.visibleTo = o.visibleTo || 'both'; it.object3d.userData.visibleTo = it.visibleTo; applyVisibility(it.object3d); }
    if (o.pos) it.pos.copy(o.pos);
  }

  // ---------------------------------------------------------------- variants & per-player visibility
  const variantCur = { ...VARIANT_DEFAULTS };
  let role = G.local?.role || 'heir', chapter = 0;
  function variantShown(set, v) {
    let cur = variantCur[set];
    if (cur === 'split' || (set === 'nursery' && cur === 'open')) cur = SPLIT[set]?.[role] || cur;
    return cur === v;
  }
  function applyVisibility(o) {
    o.traverse((c) => {
      const ud = c.userData;
      if (ud.visibleTo === undefined && !ud.chapters) return;
      const vt = ud.visibleTo;
      c.visible = (!vt || vt === 'both' || vt === role) && (!ud.chapters || (chapter >= ud.chapters[0] && chapter <= ud.chapters[1]));
    });
  }
  function setRoomVariant(set, v) {
    if (!VARIANTS[set]) { console.warn('[world] unknown variant set', set); return; }
    variantCur[set] = v;
    for (const fn of ctx.variantHooks || []) try { fn(set, v, variantShown); } catch (e) { console.warn(e); }
    cullDirty = true;
    lighting.refreshMoonShadow();
  }

  // ---------------------------------------------------------------- culling (room portals)
  const lighting = ctx.lighting;
  const adj = new Map();
  const link = (a, b) => { if (!a || !b) return; (adj.get(a) || adj.set(a, new Set()).get(a)).add(b); (adj.get(b) || adj.set(b, new Set()).get(b)).add(a); };
  const asOf = (id) => ROOM_BY_ID.get(id)?.as || id;
  for (const d of DOORS) link(asOf(d.a), asOf(d.b));
  link('courtyard', 'passage'); link('verandah', 'drive'); link('hall', 'attic'); link('flood_room', 'courtyard');
  let cullDirty = true, lastCamRoom = '?', visibleRooms = new Set(), lightRooms = new Set();
  ctx.markCullDirty = () => { cullDirty = true; };
  // light pool candidates: the camera room + rooms one open portal away (frustum-independent, so lamp
  // light spilling through a doorway does not pop when the doorway leaves the view)
  function computeLightRooms(camRoom) {
    const vis = new Set();
    if (!camRoom) { for (const k of EXTERIOR) vis.add(k); vis.add('drive'); return vis; }
    if (camRoom.startsWith('pocket')) return new Set([camRoom]);
    vis.add(camRoom);
    const doorOpen = (a, b) => DOORS.some(d => ((asOf(d.a) === a && asOf(d.b) === b) || (asOf(d.a) === b && asOf(d.b) === a)) && (d.type === 'arch' || d.type === 'gap' || doors.map.get(d.id)?.state === 'open'));
    for (const n of adj.get(camRoom) || []) if (doorOpen(camRoom, n) || EXTERIOR.has(n)) vis.add(n);
    if (EXTERIOR.has(camRoom) || camRoom === 'drive') { for (const k of EXTERIOR) vis.add(k); vis.add('drive'); }
    return vis;
  }
  // ---- portal visibility: rooms are seen through door openings / windows that are inside the view
  // frustum (BFS, depth ≤ 3). Exterior areas are one node ('OUT'). From outside, the house shell
  // (architecture groups) is always drawn; room contents only when seen through an opening.
  const OUTS = new Set([...EXTERIOR, 'drive']);
  const node = (r) => (OUTS.has(r) ? 'OUT' : r);
  const portals = [];
  const pbox = (x, z, axis, w, y0, y1, t = 0.35) => axis === 'x' ? new THREE.Box3(new THREE.Vector3(x - w / 2, y0, z - t), new THREE.Vector3(x + w / 2, y1, z + t)) : new THREE.Box3(new THREE.Vector3(x - t, y0, z - w / 2), new THREE.Vector3(x + t, y1, z + w / 2));
  // PERF: the two faces of the wall opening (inside the wall: interior walls are ±0.1, exterior ones -0.1..+0.35
  // about the line). What can be seen through an opening is inside BOTH faces' screen rects, so at a grazing angle
  // (a door far down a side wall) the rect shrinks to the true sliver or vanishes; the 0.35 box stays the
  // near/frustum test.
  const faces = (x, z, axis, w, y0, y1) => [-0.09, 0.09].map((o) => axis === 'x' ? pbox(x, z + o, axis, w, y0, y1, 0.001) : pbox(x + o, z, axis, w, y0, y1, 0.001));
  for (const d of DOORS) {
    if (!d.b) continue;
    const a = node(ROOM_BY_ID.get(d.a)?.pocket ? d.a : asOf(d.a)), b = node(asOf(d.b));
    if (a === b) continue;
    const y0 = d.level === 'lower' ? LEVELS.lower.y : 0;
    portals.push({ a, b, box: pbox(d.x, d.z, d.axis, d.w, y0, y0 + d.h + 0.6), faces: faces(d.x, d.z, d.axis, d.w, y0, y0 + d.h + 0.6), door: (d.type === 'door' || d.type === 'double') ? d.id : null });
  }
  for (const w of WINDOWS) {
    if (w.memory) continue;
    const r = ROOM_BY_ID.get(w.room); if (!r) continue;
    portals.push({ a: node(asOf(w.room)), b: 'OUT', box: pbox(w.x, w.z, w.axis, w.w, r.y + w.sill, r.y + w.sill + w.h), faces: faces(w.x, w.z, w.axis, w.w, r.y + w.sill, r.y + w.sill + w.h), window: true, oneWay: r.level === 'lower' || w.boarded, blind: w.sill >= 2 });
  }
  portals.push({ a: 'hall', b: 'attic', box: new THREE.Box3(new THREE.Vector3(ATTIC_HATCH[0], 3.2, ATTIC_HATCH[1]), new THREE.Vector3(ATTIC_HATCH[2], 3.8, ATTIC_HATCH[3])), near: 3.5 });
  for (const [z, y0, y1, w] of [[6.0, LEVELS.attic.y + 0.6, LEVELS.attic.y + 2.0, 1.0], [-8.0, LEVELS.attic.y + 0.8, LEVELS.attic.y + 1.7, 0.8]]) portals.push({ a: 'attic', b: 'OUT', box: pbox(0, z, 'x', w, y0, y1, 0.3), window: true, oneWay: true });
  portals.push({ a: 'flood_room', b: 'OUT', box: new THREE.Box3(new THREE.Vector3(3, -3.5, -16.5), new THREE.Vector3(5, 1, -14.5)), window: true, near: 6, oneWay: true }); // the well shaft
  // each portal gets a normal pointing into its 'a' room, so it is only looked through from the near side
  const roomCenter = (id) => { const r = ROOMS.find(q => (q.pocket ? q.id : (q.as || q.id)) === id && !q.as) || ROOMS.find(q => (q.as || q.id) === id); if (!r) return null; const q = r.rects[0]; return new THREE.Vector3((q[0] + q[2]) / 2, 0, (q[1] + q[3]) / 2); };
  for (const p of portals) {
    p.pos = p.box.getCenter(new THREE.Vector3()); p.pos.y = 0;
    const sz = p.box.getSize(new THREE.Vector3());
    const axisN = sz.x < sz.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    if (p.a === 'attic' && p.b === 'hall') continue;
    const inRoom = p.a !== 'OUT' ? p.a : p.b, c = roomCenter(inRoom);
    if (!c || p.b === 'attic') continue;
    const sgn = Math.sign(c.clone().sub(p.pos).dot(axisN)) || 1;
    p.n = axisN.multiplyScalar(p.a === inRoom ? sgn : -sgn); // into room a
  }
  const nearSide = (p, from) => { if (!p.n) return true; const d = _pc.copy(camPos).sub(p.pos).dot(p.n); return from === p.a ? d > -0.15 : d < 0.15; };
  const portalsOf = new Map();
  for (const p of portals) for (const k of [p.a, p.b]) (portalsOf.get(k) || portalsOf.set(k, []).get(k)).push(p);
  const frustum = new THREE.Frustum(), projM = new THREE.Matrix4();
  const FULL = [-1, -1, 1, 1], EMPTY = [2, 2, 2, 2];
  const BACK_OUT = new Set(['courtyard', 'passage']);
  const backSide = (x, z) => z < -7.6 || (x < -9.9 && z < -2.6);
  // screen rect (NDC) of a portal box; FULL when it straddles the camera plane
  function rectOf(box) {
    const e = projM.elements; let x0 = 2, y0 = 2, x1 = -2, y1 = -2;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? box.max.x : box.min.x, y = i & 2 ? box.max.y : box.min.y, z = i & 4 ? box.max.z : box.min.z;
      const w = e[3] * x + e[7] * y + e[11] * z + e[15];
      if (w < 0.05) return FULL;
      const nx = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w, ny = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
      if (nx < x0) x0 = nx; if (nx > x1) x1 = nx; if (ny < y0) y0 = ny; if (ny > y1) y1 = ny;
    }
    return [x0, y0, x1, y1];
  }
  const clip = (a, b) => { const r = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]; return r[0] < r[2] && r[1] < r[3] ? r : null; };
  function computeVisible(camRoom, camLevel) {
    const vis = new Set();
    if (camRoom && camRoom.startsWith('pocket')) return vis.add(camRoom), vis;
    projM.multiplyMatrices(G.camera.projectionMatrix, G.camera.matrixWorldInverse); frustum.setFromProjectionMatrix(projM);
    const start = !camRoom ? 'OUT' : node(camRoom);
    vis.add(start);
    let front = false, back = false;
    if (start === 'OUT') { if (backSide(camPos.x, camPos.z)) back = true; else front = true; }
    const q = [[start, 0, FULL]];
    while (q.length) {
      const [n, depth, rect] = q.shift();
      for (const p of portalsOf.get(n) || []) {
        const o = p.a === n ? p.b : p.a;
        if (vis.has(o) && o !== 'OUT') continue;
        if (p.door && doors.map.get(p.door)?.state !== 'open') continue;
        if (p.window && depth > 0) continue;            // look through a window only from the room it is in (or from outside)
        if (p.blind || (p.oneWay && n === 'OUT')) continue; // fanlights; attic and basement windows: no peeking in
        if (!nearSide(p, n)) continue;
        const dist = p.box.distanceToPoint(camPos);
        if (dist > (p.near || (n === 'OUT' ? 18 : 30))) continue;
        let r = rect;
        // PERF: a portal behind the camera is skipped even when it is close (was: anything within 0.5 m counted,
        // so standing just inside the front door drew the whole outside behind you)
        if (!frustum.intersectsBox(p.box)) continue;
        if (dist > 0.5) { r = clip(rect, p.faces ? (clip(rectOf(p.faces[0]), rectOf(p.faces[1])) || EMPTY) : rectOf(p.box)); if (!r) continue; }
        if (o === 'OUT') { const c = p.box.getCenter(_pc); if (backSide(c.x, c.z)) back = true; else front = true; }
        if (!vis.has(o)) { vis.add(o); if (!p.window && depth < 2 && o !== 'OUT') q.push([o, depth + 1, r]); }
      }
    }
    if (camLevel !== 'lower') vis.add('ext');   // exterior walls + all main-level windows (sills, frames, glass)
    if (camRoom === 'attic') vis.add('roof');
    if (vis.has('OUT')) { vis.delete('OUT'); for (const k of OUTS) vis.add(k); vis.add('ext'); vis.add('roof'); vis.__out = true; vis.__front = front; vis.__back = back; vis.__outside = start === 'OUT'; }
    return vis;
  }
  // PERF: a door is drawn when one of its rooms is visible, except (a) lower-level doors seen from the main floor
  // (only the stair shows down there) and (b) doors whose only visible side is the outside, on the other side of
  // the house from where the outside is seen (e.g. the cookhouse doors seen from the front hall).
  const DOOR_AT = new Map(DOORS.map((d) => ['door:' + d.id, d]));
  function doorSeen(r, key, camRoom, camLevel) {
    if (!r || !visibleRooms.has(r)) return false;
    const d = DOOR_AT.get(key);
    if (!d) return true;
    if (d.level === 'lower' && camLevel !== 'lower' && camRoom !== 'lower_hall') return false;
    if (OUTS.has(r) && visibleRooms.__out) return backSide(d.x, d.z) ? !!visibleRooms.__back : !!visibleRooms.__front;
    return true;
  }
  const _pc = new THREE.Vector3();
  const SHELL = new Set(['kitchen']); // its roof belongs to the room group
  const camPos = new THREE.Vector3();
  let lastCull = 0, lastYaw = 1e9, lastPitch = 1e9;
  const camQ = new THREE.Vector3();
  function cull(force) {
    G.camera.getWorldPosition(camPos);
    const lv = spatial.levelOf(new THREE.Vector3(camPos.x, camPos.y - 1.5, camPos.z));
    const room = spatial.roomAt(new THREE.Vector3(camPos.x, camPos.y - 1.5, camPos.z), lv) || 'drive';
    ctx.camRoom = room; ctx.camLevel = lv;
    // portal visibility depends on the view direction: recompute when the camera turned or moved a bit
    G.camera.getWorldDirection(camQ);
    const turned = Math.abs(camQ.x - lastYaw) + Math.abs(camQ.y - lastPitch) > 0.04;
    lastCull += 1;
    if (!force && !cullDirty && room === lastCamRoom && !turned && lastCull < 8) return;
    lastCull = 0; lastYaw = camQ.x; lastPitch = camQ.y;
    if (room !== lastCamRoom || cullDirty) { lightRooms = computeLightRooms(room); atmos.setInterior(!EXTERIOR.has(room) && room !== 'drive', room, lv); }
    lastCamRoom = room; cullDirty = false;
    visibleRooms = computeVisible(room, lv);
    const out = !!visibleRooms.__out;
    if (noCull) visibleRooms = new Set([...groupInfo.values()].map(g => g.room).concat(['ext']));
    for (const [key, g] of groupInfo) {
      let v;
      if (g.room.startsWith('door:')) { const rr = ctx.doorRooms?.get(g.room); v = noCull || (!!rr && (doorSeen(rr[0], g.room, room, lv) || doorSeen(rr[1], g.room, room, lv))); }
      else {
        const props = key.startsWith('p:') || key.startsWith('v:') || key.startsWith('dyn:');
        v = visibleRooms.has(g.room);
        if (v && !noCull && out && OUTS.has(g.room) && props) v = BACK_OUT.has(g.room) ? visibleRooms.__back : visibleRooms.__front;
        if (!v && !noCull && visibleRooms.__outside && SHELL.has(g.room) && !props) v = true; // the house seen from outside
        // from the front (drive / front verandah) the house hides everything behind it
        if (v && !noCull && out && visibleRooms.__front && !visibleRooms.__back && (BACK_OUT.has(g.room) || SHELL.has(g.room)) && (camPos.z > 6.2 || !visibleRooms.__outside)) v = false;
      }
      if (g.variant && !variantShown(g.variant[0], g.variant[1])) v = false;
      g.group.visible = v;
      // the torch's shadow pass only needs casters from the room you stand in (and its doors): on phones this
      // halves the draw calls while the torch is on. Other rooms are lit by it only through a doorway anyway.
      if (v) {
        const rr = g.room.startsWith('door:') ? ctx.doorRooms?.get(g.room) : null;
        const cs = noCull || g.room === room || (rr && (rr[0] === room || rr[1] === room)) || (OUTS.has(room) && OUTS.has(g.room));
        if (g.cs !== cs) { g.cs = cs; g.group.traverse((o) => { if (o.isMesh && o.userData.cs0 === undefined) o.userData.cs0 = o.castShadow; if (o.isMesh) o.castShadow = cs && o.userData.cs0; }); }
      }
    }
  }
  let noCull = false;

  // moon shadows need every caster visible for the one frame they render
  let shadowFrame = 2;
  function renderShadowsOnce() {
    for (const g of groupInfo.values()) {
      g.group.visible = !g.variant || variantShown(g.variant[0], g.variant[1]);
      if (g.cs === false) { g.cs = true; g.group.traverse((o) => { if (o.isMesh && o.userData.cs0 !== undefined) o.castShadow = o.userData.cs0; }); }
    }
    lighting.moon.shadow.needsUpdate = true;
    cullDirty = true;
  }

  // ---------------------------------------------------------------- torch exposure
  // The torch is on the camera: a wall or a door 1 m away takes 5-10x the light of the room 3 m away and blows out
  // to flat white. Probe what the beam hits (walls/tall furniture on the 2D grid, floor/ceiling from the pitch) and
  // ease the torch down close up, like an eye/camera adapting. (CHARS does the same per figure.)
  const _f = new THREE.Vector3(), _c = new THREE.Vector3();
  function torchExposure(dt) {
    let k = 1;
    try {
      const cam = G.camera; cam.getWorldPosition(_c); cam.getWorldDirection(_f);
      const lv = ctx.camLevel || 'main', fy = LEVELS[lv]?.y ?? 0, ceil = fy + (lv === 'lower' ? 2.9 : lv === 'attic' ? 2.4 : 3.4);
      const h = Math.hypot(_f.x, _f.z);
      let d = 9;
      if (_f.y < -0.05) d = Math.min(d, (_c.y - fy) / -_f.y);
      if (_f.y > 0.05) d = Math.min(d, (ceil - _c.y) / _f.y);
      if (h > 0.05) for (let t = 0.3; t < Math.min(d, 3.2); t += 0.15) { if (spatial.solidAt(lv, _c.x + _f.x * t, _c.z + _f.z * t, 1)) { d = Math.min(d, t + 0.1); break; } }
      k = Math.max(0.25, Math.min(1, Math.pow(d / 3.0, 1.5)));
    } catch (e) { /* */ }
    ctx.torchK = (ctx.torchK ?? 1) + (k - (ctx.torchK ?? 1)) * Math.min(1, dt * 4);
  }

  // ---------------------------------------------------------------- clock
  const clock = ctx.clock || { setHands() { }, setRunning() { }, update() { } };

  // ---------------------------------------------------------------- the world object
  const world = {
    stub: false, root, ctx, atlas, mats,
    levels: { lower: { y: LEVELS.lower.y }, main: { y: 0 }, attic: { y: LEVELS.attic.y } },
    rooms: new Map(),
    anchors, pickables, interactables, doors: doors.map,
    flashlight: lighting.flashlight,
    update(dt) {
      if (shadowFrame > 0) { shadowFrame--; if (shadowFrame === 0) cullDirty = true; else { renderShadowsOnce(); return; } }
      if (lighting.moon.shadow.needsUpdate) renderShadowsOnce(); else cull();
      torchExposure(dt);
      lighting.update(dt, lightRooms, ctx.camLevel);
      doors.update(dt);
      atmos.update(dt);
      clock.update(dt);
      for (const fn of ctx.updaters) fn(dt);
    },
    collide: (pos, radius = 0.28, level) => spatial.collide(pos, radius, level),
    heightAt: (x, z, level) => spatial.heightAt(x, z, level || 'main'),
    findPath: (a, b, o) => spatial.findPath(a, b, o),
    raycastWalkable: (rc, o) => spatial.raycastWalkable(rc, o),
    roomAt: (p, level) => spatial.roomAt(p, level),
    surfaceAt: (p, level) => spatial.surfaceAt(p, level),
    levelAt: (p) => spatial.levelOf(p),
    lineOfSight: (a, b, o) => spatial.lineOfSight(a, b, o),
    isWalkable: (p, level) => spatial.isWalkable(p, level),
    nearestWalkable: (p, level, r) => spatial.nearestWalkable(p, level, r),
    setInteractable, addInteractable,
    setPower(on) { lighting.setPower(on); atmos.setPower?.(on); },
    lightning(i = 1) { lighting.lightning(i); },
    waterRipple(x, z, amp = 1) { atmos.waterRipple?.(x, z, amp); },
    scratchTexture(text, o) { return makeScratchTexture(text, o); },
    flickerLights(seconds, strength) { lighting.flickerLights(seconds, strength); },
    setRain(v) { atmos.setRain(v); },
    setMist(v) { atmos.setMist(v); },
    setClockHands(h, m) { clock.setHands(h, m); },
    setClockRunning(b) { clock.setRunning(b); },
    setRoomVariant, getRoomVariant: (set) => variantCur[set],
    setLocalRole(r) { role = r || role; applyVisibility(root); cullDirty = true; },
    setChapter(n) { chapter = n | 0; applyVisibility(root); cullDirty = true; },
    lightAt(p) {
      const room = spatial.roomAt(p);
      return lighting.lightAt(p, { room, adj: adj.get(room), exterior: EXTERIOR.has(room) || room === 'drive' });
    },
    setWaterLevel(roomId, h) { atmos.setWaterLevel(roomId, h); spatial.setWater(roomId, h - (roomId === 'flood_room' ? FLOOD_FLOOR : 0)); },
    setHeadlights(on) { lighting.setHeadlights(on); if (ctx.carBeams) ctx.carBeams.group.visible = !!on; },
    // PERF: transient point lights (glows, a door crack) served by the lamp pool, so the scene's light count (part of
    // every shader's program key) never changes. o: {pos, color, intensity, distance, room?, level?, priority?}.
    // Returns a lamp: set lamp.intensity / lamp.pos freely; world.removeLight(lamp) when done.
    addLight(o = {}) {
      const room = o.room || (() => { try { return world.roomAt(o.pos, o.level); } catch { return null; } })() || '*';
      return lighting.addLamp({ mains: false, flicker: 0, ...o, room });
    },
    removeLight(l) { if (!l) return; l.on = false; const i = lighting.lamps.indexOf(l); if (i >= 0) lighting.lamps.splice(i, 1); },
    setSafeCode(code) { atlas.setPhotoCode?.(code); },
    setMelodyColors(cols) { atlas.setMelody?.(cols); },
    debug: { setNoCull(b) { noCull = !!b; cullDirty = true; }, spatial, lighting, atmos, groupInfo, get visibleRooms() { return visibleRooms; } },
  };
  for (const r of ROOMS) {
    const id = r.as || r.id;
    const b = new THREE.Box3();
    for (const q of r.rects) b.union(new THREE.Box3(new THREE.Vector3(q[0], r.y, q[1]), new THREE.Vector3(q[2], r.y + r.h, q[3])));
    const prev = world.rooms.get(id);
    if (prev) { prev.bounds.union(b); if (!r.as) { prev.level = r.level; prev.label = r.label; prev.y = r.y; } } // the room's own record wins over stair parts
    else world.rooms.set(id, { id, level: r.level, bounds: b, label: r.label, y: r.y });
  }
  world.rooms.set('drive', { id: 'drive', level: 'main', bounds: new THREE.Box3(new THREE.Vector3(-32, -4, 9), new THREE.Vector3(34, 8, 46)), label: 'The drive', y: -0.6 });

  // initial state
  for (const [set, v] of Object.entries(VARIANT_DEFAULTS)) setRoomVariant(set, v);
  world.setPower(true);
  world.setLocalRole(role);
  world.setChapter(G.state?.get?.('chapter') ?? 0);
  world.setRain(1); world.setMist(0.6);
  world.setWaterLevel('flood_room', FLOOD_WATER);
  try { G.state?.on?.('code', (c) => { if (c) world.setSafeCode(c); }); const c = G.state?.get?.('code'); if (c) world.setSafeCode(c); } catch (e) { /* */ }
  cull(true);
  prog(1);
  const tris = buckets.tris;
  console.info(`[world] built in ${(performance.now() - t0) | 0} ms: ${groups.size} groups, ${(tris / 1000) | 0}k merged tris, ${ctx.colliders.length} colliders, ${lighting.lamps.length} lamps, ${interactables.size} interactables`);
  return world;
}
