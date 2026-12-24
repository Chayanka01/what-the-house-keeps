// WORLD stub (ENGINE-owned fallback): a small box bungalow with rooms, doors, anchors, interactables,
// a grid navmesh with A*, collision and spatial queries. Used only when src/world/index.js is missing or fails.
import * as THREE from 'three';

const REQUIRED_ANCHORS = ['spawn_drive_heir', 'spawn_drive_spouse', 'spawn_hall_heir', 'spawn_hall_spouse', 'split_heir', 'split_spouse',
  'mourner_lower_a', 'mourner_lower_b', 'mourner_lower_c', 'mourner_lower_d', 'mourner_main_a', 'mourner_main_b', 'mourner_main_c',
  'mourner_main_d', 'mourner_main_e', 'mourner_main_f', 'mourner_flood_a', 'mourner_flood_b', 'mourner_flood_c', 'well_top',
  'pocket_ch2', 'pocket_ch4', 'locked_room_center', 'car_seat', 'ending_window'];

export default async function createWorld(G) {
  const { scene } = G;
  const root = new THREE.Group();
  root.name = 'world-stub';
  scene.add(root);
  scene.fog = new THREE.FogExp2(0x05070a, 0.06);
  scene.background = new THREE.Color(0x05070a);

  // ------------------------------------------------ layout (main level only)
  const H = 3.2, T = 0.18;
  const rooms = new Map();
  const R = (id, x0, z0, x1, z1, label, surface = 'wood') => rooms.set(id, { id, level: 'main', label, surface, bounds: new THREE.Box3(new THREE.Vector3(x0, -0.5, z0), new THREE.Vector3(x1, H, z1)) });
  R('drive', -12, 6, 12, 20, 'The drive', 'gravel');
  R('verandah', -8, 4, 8, 6, 'Verandah', 'stone');
  R('hall', -2, -8, 2, 4, 'Hall', 'tile');
  R('drawing_room', -8, -2, -2, 4, 'Drawing room', 'rug');
  R('dining_room', -8, -8, -2, -2, 'Dining room');
  R('study', 2, -2, 8, 4, 'Study');
  R('nursery', 2, -8, 8, -2, 'Nursery');

  const mat = (c, r = 0.85, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const wallM = mat(0x8d8574, 0.95), floorM = mat(0x3b2a1c, 0.7), ceilM = mat(0x5a5348, 1), grassM = mat(0x1d2618, 1), gravelM = mat(0x3a3934, 1), stoneM = mat(0x4b4740, 0.9);
  const colliders = [];   // Box3 in xz (y ignored)
  const floors = [];

  function box(w, h, d, m, x, y, z, collide = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    root.add(mesh);
    if (collide) colliders.push(new THREE.Box3().setFromObject(mesh));
    return mesh;
  }
  // floors
  const fl = (x0, z0, x1, z1, m) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m);
    f.rotation.x = -Math.PI / 2; f.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    f.receiveShadow = true; f.userData.walkable = true; root.add(f); floors.push(f);
  };
  fl(-12, 6, 12, 20, gravelM); fl(-8, 4, 8, 6, stoneM); fl(-8, -8, 8, 4, floorM);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), ceilM);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -1); root.add(ceil);
  const vroof = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.2), ceilM);
  vroof.rotation.x = Math.PI / 2; vroof.position.set(0, H, 5); root.add(vroof);
  // walls: [x0,z0,x1,z1] segments with door gaps
  const wall = (x0, z0, x1, z1) => {
    const w = Math.max(T, Math.abs(x1 - x0)), d = Math.max(T, Math.abs(z1 - z0));
    box(w, H, d, wallM, (x0 + x1) / 2, H / 2, (z0 + z1) / 2);
  };
  // outer
  wall(-8, -8, 8, -8); wall(-8, -8, -8, 4); wall(8, -8, 8, 4);
  wall(-8, 4, -1, 4); wall(1, 4, 8, 4);                      // front wall, door gap x -1..1
  // hall side walls with door gaps
  wall(-2, -8, -2, -6); wall(-2, -4.6, -2, 0); wall(-2, 1.4, -2, 4);     // gaps: dining z -6..-4.6, drawing z 0..1.4
  wall(2, -8, 2, -6); wall(2, -4.6, 2, 0); wall(2, 1.4, 2, 4);           // nursery, study
  wall(-8, -2, -2, -2); wall(2, -2, 8, -2);
  // verandah posts
  for (const x of [-7.6, -4, 4, 7.6]) box(0.2, H, 0.2, mat(0x6b5a44), x, H / 2, 5.9);
  // a few props
  box(1.6, 0.8, 0.8, mat(0x2a1a10, 0.6), 6, 0.4, 2.8);                  // study desk
  box(1.5, 1.3, 0.6, mat(0x1a1410, 0.5), -7.4, 0.65, -0.5);              // piano
  box(0.5, 2.1, 0.35, mat(0x2a1a10, 0.5), 1.6, 1.05, -3);                // clock
  box(3.2, 0.78, 1.1, mat(0x2a1a10, 0.6), -5, 0.39, -5);                 // dining table
  box(0.7, 0.5, 0.7, mat(0x8a6a2a, 0.35, 0.8), 3, 0.25, 5);              // brass urli
  box(1.9, 0.5, 4.2, mat(0x101418, 0.4, 0.3), -5, 0.55, 12);             // the car
  // tea bushes
  const bushG = new THREE.SphereGeometry(0.6, 8, 6), bushM = mat(0x16200f, 1);
  for (let i = 0; i < 40; i++) {
    const b = new THREE.Mesh(bushG, bushM);
    const x = (i % 10) * 2.4 - 11, z = 15 + Math.floor(i / 10) * 1.3;
    b.position.set(x + Math.sin(i) * 0.3, 0.35, z); b.scale.y = 0.7; b.castShadow = true; root.add(b);
  }
  // ------------------------------------------------ lights
  const moon = new THREE.DirectionalLight(0x8aa4c8, 0.35);
  moon.position.set(-10, 14, 18); root.add(moon);
  const hemi = new THREE.HemisphereLight(0x1a2230, 0x0a0806, 0.25); root.add(hemi);
  const lamps = [];
  const lamp = (x, y, z, c = 0xffb066, i = 4) => {
    const l = new THREE.PointLight(c, i, 7, 2); l.position.set(x, y, z); root.add(l); lamps.push(l);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    bulb.position.copy(l.position); bulb.userData.noPick = true; root.add(bulb);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 16, 1, true), mat(0xb07a2a, 0.6, 0.3));
    shade.position.set(x, y + 0.08, z); shade.material.side = THREE.DoubleSide; root.add(shade);
    return l;
  };
  lamp(0, 2.7, -1); lamp(0, 2.7, -6, 0xffa050, 2.5); lamp(-5, 2.6, 1, 0xffb070, 3); lamp(5, 2.6, 1, 0xffc080, 3); lamp(0, 2.9, 5, 0xffa860, 2);

  // flashlight (local player's)
  const flash = new THREE.SpotLight(0xffe6c8, 0, 20, 0.48, 0.55, 1.6);
  flash.position.set(0.12, -0.12, 0.05);
  flash.target.position.set(0, -0.08, -1);
  flash.castShadow = G.quality.shadows;
  flash.shadow.mapSize.set(G.quality.shadowSize, G.quality.shadowSize);
  flash.shadow.camera.near = 0.1; flash.shadow.bias = -0.0008;
  G.camera.add(flash, flash.target);
  let flashOn = false, flickerT = 0, flickerS = 0;
  const flashlight = {
    object3d: flash, intensity: 26,
    setOn(b) { flashOn = !!b; },
    flicker(seconds = 1, strength = 1) { flickerT = seconds; flickerS = strength; },
  };

  // ------------------------------------------------ rain (cheap streaks around the camera)
  const rainN = 1400;
  const rainGeo = new THREE.BufferGeometry();
  const rp = new Float32Array(rainN * 6);
  for (let i = 0; i < rainN; i++) {
    const x = (Math.random() - 0.5) * 24, y = Math.random() * 8, z = (Math.random() - 0.5) * 24;
    rp.set([x, y, z, x + 0.02, y - 0.35, z], i * 6);
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9fb0c4, transparent: true, opacity: 0.22, depthWrite: false }));
  rain.frustumCulled = false; rain.userData.noPick = true;
  root.add(rain);
  let rainAmt = 1;

  // ------------------------------------------------ interactables & doors
  const pickables = [];
  const interactables = new Map();
  function addInteractable({ id, pos, room, radius = 1.3, prompt = '', mesh = null, visibleTo = 'both' }) {
    const p = pos.isVector3 ? pos.clone() : new THREE.Vector3().fromArray(pos);
    if (!mesh) {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 0.6, emissive: 0x2a1c08 }));
      mesh.position.copy(p); root.add(mesh);
    }
    mesh.userData.interactId = id;
    mesh.userData.visibleTo = visibleTo;
    pickables.push(mesh);
    const it = { id, pos: p, room: room || null, radius, prompt, object3d: mesh, enabled: true, visibleTo };
    interactables.set(id, it);
    return it;
  }
  addInteractable({ id: 'key_urli', pos: [3, 0.6, 5], room: 'verandah', prompt: 'Lift the planter' });
  addInteractable({ id: 'maa_letter', pos: [6, 0.88, 2.8], room: 'study', prompt: "Read Maa's letter" });
  addInteractable({ id: 'clock', pos: [1.6, 1.4, -3], room: 'hall', prompt: 'The clock' });
  addInteractable({ id: 'piano', pos: [-7.4, 1.4, -0.5], room: 'drawing_room', prompt: 'The piano', radius: 1.6 });
  addInteractable({ id: 'photo_family', pos: [-1.85, 1.6, -1], room: 'hall', prompt: 'A family photo' });

  const doors = new Map();
  const doorDefs = [['front_door', 0, 4, 'x'], ['dining_room', -2, -5.3, 'z'], ['drawing_room', -2, 0.7, 'z'], ['nursery', 2, -5.3, 'z'], ['study', 2, 0.7, 'z']];
  for (const [id, x, z, axis] of doorDefs) {
    const w = axis === 'x' ? 2 : 1.4;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(axis === 'x' ? w : 0.08, 2.4, axis === 'x' ? 0.08 : w), mat(0x3a2414, 0.6));
    const hinge = new THREE.Group();
    hinge.position.set(axis === 'x' ? x - w / 2 : x, 0, axis === 'x' ? z : z - w / 2);
    mesh.position.set(axis === 'x' ? w / 2 : 0, 1.2, axis === 'x' ? 0 : w / 2);
    hinge.add(mesh); root.add(hinge);
    const col = new THREE.Box3(new THREE.Vector3(x - (axis === 'x' ? w / 2 : 0.1), 0, z - (axis === 'x' ? 0.1 : w / 2)), new THREE.Vector3(x + (axis === 'x' ? w / 2 : 0.1), 2.4, z + (axis === 'x' ? 0.1 : w / 2)));
    const d = {
      id, state: 'open', mesh, hinge, col, target: -1.6, cur: -1.6,
      set(state, opts = {}) { d.state = state; d.target = state === 'open' ? -1.6 : 0; if (!opts.animate) d.cur = d.target; navDirty = true; },
    };
    hinge.rotation.y = d.cur;
    doors.set(id, d);
  }

  // ------------------------------------------------ anchors
  const anchors = new Map();
  // the 4th argument is the CAMERA yaw (0 looks to -z); rotY follows the WORLD contract (model front +z)
  const A = (id, x, z, yaw = 0, room) => anchors.set(id, { id, pos: new THREE.Vector3(x, 0, z), rotY: yaw - Math.PI, yaw, level: 'main', room: room || roomAtXZ(x, z) });
  A('spawn_drive_heir', -1, 12, 0); A('spawn_drive_spouse', 1, 12.4, 0);
  A('spawn_hall_heir', -0.6, 2.5, 0); A('spawn_hall_spouse', 0.6, 2.5, 0);
  A('split_heir', 0, -6.5, Math.PI); A('split_spouse', -5, -3, 0);
  const spots = [[0, -3], [-5, 2], [5, 2], [-5, -6], [5, -6], [0, 5], [-3, 10], [3, 10]];
  REQUIRED_ANCHORS.forEach((id, i) => { if (!anchors.has(id)) { const s = spots[i % spots.length]; A(id, s[0], s[1], (i * 1.3) % 6.28); } });
  for (let i = 1; i <= 32; i++) { const s = spots[i % spots.length]; A('ghost_' + String(i).padStart(2, '0'), s[0] + 0.5, s[1] - 0.5, Math.PI); }

  // ------------------------------------------------ spatial queries
  function roomAtXZ(x, z) {
    for (const r of rooms.values()) { const b = r.bounds; if (x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z && r.id !== 'drive') return r.id; }
    const d = rooms.get('drive').bounds;
    return x >= d.min.x && x <= d.max.x && z >= d.min.z && z <= d.max.z ? 'drive' : null;
  }
  const solid = () => { const out = colliders.slice(); for (const d of doors.values()) if (d.state !== 'open') out.push(d.col); return out; };
  function collide(pos, radius = 0.28) {
    const p = pos.clone();
    const bounds = new THREE.Box3(new THREE.Vector3(-11.7, -1, -7.7), new THREE.Vector3(11.7, 5, 19.7));
    for (let it = 0; it < 3; it++) {
      for (const b of solid()) {
        const cx = Math.max(b.min.x, Math.min(p.x, b.max.x)), cz = Math.max(b.min.z, Math.min(p.z, b.max.z));
        const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (radius - d) / d; p.x += dx * k; p.z += dz * k; }
          else { // centre inside the box: push out along the shallowest axis
            const pen = [[p.x - b.min.x + radius, -1, 0], [b.max.x - p.x + radius, 1, 0], [p.z - b.min.z + radius, 0, -1], [b.max.z - p.z + radius, 0, 1]].sort((a, c) => a[0] - c[0])[0];
            p.x += pen[1] * pen[0]; p.z += pen[2] * pen[0];
          }
        }
      }
    }
    p.x = Math.max(bounds.min.x, Math.min(bounds.max.x, p.x)); p.z = Math.max(bounds.min.z, Math.min(bounds.max.z, p.z));
    return p;
  }
  // nav grid
  const CELL = 0.25, GX0 = -12, GZ0 = -8, GW = Math.round(24 / CELL), GH = Math.round(28 / CELL);
  let grid = null, navDirty = true;
  function buildGrid() {
    grid = new Uint8Array(GW * GH);
    const s = solid(), r = 0.3;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const x = GX0 + (i + 0.5) * CELL, z = GZ0 + (j + 0.5) * CELL;
      let ok = 1;
      for (const b of s) if (x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) { ok = 0; break; }
      grid[j * GW + i] = ok;
    }
    navDirty = false;
  }
  const cellOf = (p) => [Math.floor((p.x - GX0) / CELL), Math.floor((p.z - GZ0) / CELL)];
  const walk = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && grid[j * GW + i] === 1;
  function nearestWalk(i, j) {
    if (walk(i, j)) return [i, j];
    for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if ((Math.abs(di) === r || Math.abs(dj) === r) && walk(i + di, j + dj)) return [i + di, j + dj];
    return null;
  }
  function los(a, b) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2);
    for (let k = 0; k <= n; k++) { const t = k / Math.max(1, n); if (!walk(Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t))) return false; }
    return true;
  }
  function findPath(from, to) {
    if (navDirty) buildGrid();
    const s = nearestWalk(...cellOf(from)), e = nearestWalk(...cellOf(to));
    if (!s || !e) return null;
    const key = (i, j) => j * GW + i;
    const g = new Map([[key(...s), 0]]), came = new Map();
    const open = [[0, s[0], s[1]]];
    const hh = (i, j) => Math.hypot(i - e[0], j - e[1]);
    let found = false, iter = 0;
    while (open.length && iter++ < 40000) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, ci, cj] = open.splice(bi, 1)[0];
      if (ci === e[0] && cj === e[1]) { found = true; break; }
      const cg = g.get(key(ci, cj));
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (!walk(ni, nj) || (di && dj && (!walk(ci + di, cj) || !walk(ci, cj + dj)))) continue;
        const ng = cg + (di && dj ? 1.414 : 1), k = key(ni, nj);
        if (ng < (g.get(k) ?? Infinity)) { g.set(k, ng); came.set(k, [ci, cj]); open.push([ng + hh(ni, nj), ni, nj]); }
      }
    }
    if (!found) return null;
    const cells = [e]; let c = e;
    while (c[0] !== s[0] || c[1] !== s[1]) { c = came.get(key(...c)); cells.push(c); }
    cells.reverse();
    // string-pull
    const out = [cells[0]]; let a = 0;
    for (let k = 2; k < cells.length; k++) if (!los(cells[a], cells[k])) { out.push(cells[k - 1]); a = k - 1; }
    out.push(cells[cells.length - 1]);
    const pts = out.map(([i, j]) => new THREE.Vector3(GX0 + (i + 0.5) * CELL, 0, GZ0 + (j + 0.5) * CELL));
    pts[pts.length - 1].set(to.x, 0, to.z);
    const last = pts[pts.length - 1]; const ec = cellOf(last);
    if (!walk(ec[0], ec[1])) last.set(GX0 + (e[0] + 0.5) * CELL, 0, GZ0 + (e[1] + 0.5) * CELL);
    return pts.slice(1).length ? pts.slice(1) : [last];
  }

  let powerOn = true, lightningT = 0;
  const visibilityPass = () => {
    const role = G.local.role, ch = G.state?.get?.('chapter') ?? 0;
    root.traverse((o) => {
      const v = o.userData.visibleTo, c = o.userData.chapters;
      if (v === undefined && !c) return;
      o.visible = (!v || v === 'both' || v === role) && (!c || (ch >= c[0] && ch <= c[1]));
    });
  };

  const world = {
    stub: true, root,
    levels: { lower: { y: -3.2 }, main: { y: 0 }, attic: { y: 3.6 } },
    rooms, doors, anchors, pickables, interactables, flashlight,
    update(dt) {
      // flashlight
      let fi = flashOn ? flashlight.intensity : 0;
      if (flickerT > 0) { flickerT -= dt; if (Math.random() < 0.35 * flickerS) fi *= Math.random() * 0.3; }
      flash.intensity = fi;
      // doors
      for (const d of doors.values()) { d.cur += (d.target - d.cur) * Math.min(1, dt * 6); d.hinge.rotation.y = d.cur; }
      // rain follows the camera
      rain.position.set(G.camera.position.x, 0, G.camera.position.z);
      const a = rain.geometry.attributes.position;
      for (let i = 0; i < rainN; i++) {
        let y = a.array[i * 6 + 1] - dt * 9;
        if (y < 0) y += 8;
        a.array[i * 6 + 1] = y; a.array[i * 6 + 4] = y - 0.35;
      }
      a.needsUpdate = true;
      rain.visible = rainAmt > 0.01;
      // lightning
      if (lightningT > 0) { lightningT -= dt; moon.intensity = 0.35 + Math.max(0, lightningT) * 18 * (Math.random() > 0.3 ? 1 : 0.2); }
      else moon.intensity = 0.35;
    },
    collide,
    heightAt: () => ({ y: 0, level: 'main' }),
    findPath,
    raycastWalkable(raycaster) {
      const hits = raycaster.intersectObjects(floors, false);
      if (!hits.length) return null;
      // a wall in front?
      const wallHits = raycaster.intersectObjects(root.children.filter((o) => o.isMesh && !o.userData.walkable && !o.userData.noPick), false);
      if (wallHits.length && wallHits[0].distance < hits[0].distance - 0.05) {
        // tapped a wall: walk to its foot
        const p = wallHits[0].point.clone(); p.y = 0;
        const back = raycaster.ray.direction.clone().setY(0).normalize().multiplyScalar(-0.45);
        return { point: p.add(back), level: 'main' };
      }
      return { point: hits[0].point.clone(), level: 'main' };
    },
    roomAt: (p) => roomAtXZ(p.x, p.z),
    surfaceAt: (p) => rooms.get(roomAtXZ(p.x, p.z))?.surface || 'wood',
    setInteractable(id, o = {}) { const it = interactables.get(id); if (it) Object.assign(it, o); },
    addInteractable,
    setPower(on) { powerOn = !!on; lamps.forEach((l) => (l.visible = powerOn)); },
    lightning(i = 1) { lightningT = 0.25 * i; },
    setRain(v) { rainAmt = v; },
    setMist(v) { scene.fog.density = 0.03 + v * 0.06; },
    setClockHands() { }, setClockRunning() { },
    setRoomVariant() { },
    setLocalRole() { visibilityPass(); },
    setChapter() { visibilityPass(); },
    lightAt(p) { let l = 0; if (powerOn) for (const lp of lamps) l += Math.max(0, 1 - lp.position.distanceTo(p) / 6); return Math.min(1, l); },
    setWaterLevel() { },
    lineOfSight(a, b) { const r = new THREE.Raycaster(a, b.clone().sub(a).normalize(), 0, a.distanceTo(b)); return !r.intersectObjects(root.children.filter((o) => o.isMesh && !o.userData.walkable), false).length; },
  };
  return world;
}
