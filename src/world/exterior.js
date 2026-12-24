// Exterior: terrain on the slope, gravel drive with puddles, compound wall + gate pillars + iron gate,
// tea bushes in contour rows (instanced, two LODs), silver-oak shade trees and the big rain tree,
// distant hill silhouettes, the Ambassador car with headlight beams, gate lamp.
import * as THREE from 'three';
import { GATE_Z, CAR, terrainY, DRIVE_BOUNDS } from './layout.js';
import { mulberry } from './architecture.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const driveX = (z) => Math.sin((z - 10) * 0.18) * 0.6 * Math.min(1, Math.max(0, (z - 11) / 4)) * Math.min(1, Math.max(0, (33 - z) / 4));

export function buildExterior(ctx) {
  const { kit, mats, colliders, root, tier } = ctx;
  const col = (x0, z0, x1, z1, low) => colliders.push({ level: 'main', x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), low });
  const rnd = mulberry(1994);
  const inHouse = (x, z) => x > -13.2 && x < 13 && z > -24.6 && z < 9.05;

  // ---------------------------------------------------------------- terrain
  kit.group = 'drive';
  {
    const [X0, Z0, X1, Z1] = DRIVE_BOUNDS;
    const S = 1.0;
    const nx = Math.round((X1 - X0) / S), nz = Math.round((Z1 - Z0) / S);
    const pos = [], uv = [], colr = [], idx = [];
    const c = new THREE.Color(), gravelC = new THREE.Color(0.75, 0.68, 0.6);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = X0 + i * S, z = Z0 + j * S;
      let y = terrainY(x, z);
      if (inHouse(x, z)) y -= 0.25;
      pos.push(x, y, z); uv.push(x / 4, -z / 4);
      const lawn = x > -13 && x < 13 && z > 9 && z < 33.5;
      const n = 0.85 + 0.3 * Math.sin(x * 0.7 + z * 0.3) * Math.sin(z * 0.9 - x * 0.2);
      if (lawn) c.setRGB(0.5 * n, 0.66 * n, 0.4 * n); else c.setRGB(0.42 * n, 0.48 * n, 0.36 * n);
      if (Math.abs(x - driveX(z)) < 2.2 && z > 9 && z < 34) c.lerp(gravelC, 0.6);
      if (z > 34 && Math.abs(x) < 4) c.setRGB(0.72 * n, 0.62 * n, 0.52 * n);
      colr.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, cc = d + 1;
      const x = X0 + (i + 0.5) * S, z = Z0 + (j + 0.5) * S;
      if (x > -9.8 && x < 9.8 && z > -17.8 && z < -8.2) continue; // under the courtyard paving
      idx.push(a, d, cc, a, cc, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    g.setIndex(idx); g.computeVertexNormals();
    kit.geo('ground', g);
  }

  // ---------------------------------------------------------------- the drive (gravel ribbon) + puddles
  {
    const pos = [], uv = [], idx = [];
    let vi = 0;
    for (let z = 10.2; z <= 42.41; z += 0.5) {
      const x = driveX(z), w = z > 34 ? 2.8 : 1.5;
      for (const s of [-1, 1]) { const px = x + s * w; pos.push(px, terrainY(px, z) + 0.025, z); uv.push(px / 3, -z / 3); }
      if (vi) idx.push(vi - 2, vi, vi + 1, vi - 2, vi + 1, vi - 1);
      vi += 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    kit.geo('gravel', g);
    for (let i = 0; i < 10; i++) {
      const z = 12 + rnd() * 29, x = driveX(z) + (rnd() - 0.5) * 2.2, w = 0.6 + rnd() * 1.4, d = 0.4 + rnd() * 0.8;
      const pg = new THREE.CircleGeometry(1, 12); pg.rotateX(-Math.PI / 2); pg.scale(w, 1, d);
      pg.translate(x, terrainY(x, z) + 0.04, z);
      kit.geo('puddle', pg);
    }
  }

  // ---------------------------------------------------------------- compound: gate pillars, iron gate, low wall
  const pillar = (x, z) => {
    const y = terrainY(x, z);
    kit.boxB('plaster', x, y - 0.2, z, 0.55, 2.25, 0.55);
    kit.boxB('plinth', x, y + 2.05, z, 0.68, 0.1, 0.68);
    kit.lathe('plaster', x, y + 2.15, z, [[0, 0], [0.22, 0], [0.18, 0.15], [0.08, 0.3], [0, 0.34]], 10);
    kit.boxB('plinth', x, y - 0.2, z, 0.62, 0.4, 0.62);
    col(x - 0.3, z - 0.3, x + 0.3, z + 0.3);
  };
  pillar(-3.4, GATE_Z); pillar(3.4, GATE_Z);
  kit.plane('atlas', -3.4, terrainY(-3.4, GATE_Z) + 1.35, GATE_Z + 0.285, 0.5, 0.25, { uv: ctx.atlas.uv('sign') });
  const gateLeaf = (hx, ang, L) => {
    kit.push(hx, terrainY(hx, GATE_Z) + 0.05, GATE_Z, ang);
    const sx = Math.sign(-hx);
    kit.box('iron', L / 2 * sx, 0.08, 0, L, 0.05, 0.04);
    kit.box('iron', L / 2 * sx, 1.35, 0, L, 0.05, 0.04);
    kit.box('iron', L / 2 * sx, 0.75, 0, L, 0.04, 0.03);
    for (let i = 0; i <= 12; i++) { const x = i / 12 * L * sx; kit.box('iron', x, 0.78, 0, 0.022, 1.55, 0.022); kit.cyl('iron', x, 1.55, 0, 0, 0.025, 0.08, 4); }
    kit.pop();
  };
  gateLeaf(-3.1, 0.55, 3.0);   // left leaf, ajar inward
  gateLeaf(3.1, -1.35, 3.0);   // right leaf, swung wide
  col(-3.1, GATE_Z - 0.15, -1.0, GATE_Z - 1.6);
  const wallRun = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 2);
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n;
      const ax = x0 + (x1 - x0) * t0, az = z0 + (z1 - z0) * t0, bx = x0 + (x1 - x0) * t1, bz = z0 + (z1 - z0) * t1;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, y = terrainY(mx, mz);
      const l = Math.hypot(bx - ax, bz - az);
      const ry = Math.atan2(-(bz - az), bx - ax);
      kit.push(mx, y, mz, ry); kit.boxB('brick', 0, -0.3, 0, l + 0.02, 0.85, 0.28); kit.boxB('plinth', 0, 0.55, 0, l + 0.04, 0.06, 0.34); kit.pop();
    }
    col(Math.min(x0, x1) - 0.18, Math.min(z0, z1) - 0.18, Math.max(x0, x1) + 0.18, Math.max(z0, z1) + 0.18);
  };
  wallRun(-13.3, 9.2, -13.3, GATE_Z); wallRun(13.3, 9.2, 13.3, GATE_Z);
  wallRun(-13.3, GATE_Z, -3.7, GATE_Z); wallRun(3.7, GATE_Z, 13.3, GATE_Z);
  col(-16.3, 34.2, -16, 42.6); col(16, 34.2, 16.3, 42.6); col(-16.3, 42.5, 16.3, 42.8);
  col(-13.3, 8.9, -12, 9.1); col(12.5, 8.9, 13.3, 9.1);

  // ---------------------------------------------------------------- tea bushes (instanced)
  const near = [], far = [];
  for (let z = 15.2; z < 32.6; z += 1.95) {
    for (const side of [-1, 1]) {
      const dx = driveX(z);
      const xa = side < 0 ? -12.6 : dx + 2.4, xb = side < 0 ? dx - 2.4 : 12.6;
      for (let x = xa; x <= xb; x += 0.95 + rnd() * 0.1) near.push([x + (rnd() - 0.5) * 0.12, z + (rnd() - 0.5) * 0.12, 0.85 + rnd() * 0.3]);
      col(Math.min(xa, xb) - 0.45, z - 0.5, Math.max(xa, xb) + 0.45, z + 0.5, true);
    }
  }
  for (let z = -30; z < 46; z += 1.9) for (let x = -32; x < 34; x += 1.0 + rnd() * 0.15) {
    if (x > -13.8 && x < 13.8 && z > -25 && z < 34.1) continue;
    if (z > 33.9 && z < 42.9 && x > -16.6 && x < 16.6) continue;
    if (rnd() < 0.06) continue;
    far.push([x + (rnd() - 0.5) * 0.2, z + (rnd() - 0.5) * 0.2, 0.8 + rnd() * 0.35]);
  }
  // a smooth, lumpy leaf mass (welded icosphere: per-vertex normals, not faceted rock), flat plucking table on top
  const blob = (r, detail, seed, flatTop = 0, rough = 1) => {
    let g = new THREE.IcosahedronGeometry(r, detail);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + (Math.sin(x * 9 / r * 0.6 + z * 7 / r * 0.6 + seed) * 0.09 + Math.sin(y * 11 / r * 0.6 + x * 5 / r * 0.6 + seed * 2) * 0.07 + Math.sin(x * 29 + z * 23 + y * 17 + seed) * 0.035) * rough;
      x *= k; z *= k * 0.94; y *= k;
      if (flatTop) y = y > 0 ? Math.min(y * 0.9, flatTop) + 0.025 * Math.sin(x * 20 + z * 13) : y * 0.85;
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 1.4 + 0.5; uv[i * 2 + 1] = p.getZ(i) * 1.4 + p.getY(i); }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  };
  const bushGeo = (detail) => { const g = blob(0.6, detail, 1.3, 0.26, 2.0); g.translate(0, 0.5, 0); return g; };
  // PERF: instanced meshes get their own material copy: one material drawn both instanced and merged makes
  // three.js re-derive its shader parameters on every draw (the program flips back and forth each frame)
  const instMat = (mat) => (mat.userData.instCopy ||= Object.assign(mat.clone(), { name: mat.name + ':inst' }));
  const inst = (geo, list, mat, cast) => {
    const m = new THREE.InstancedMesh(geo, instMat(mat), list.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    list.forEach(([x, z, sc], i) => {
      q.setFromAxisAngle(up, (x * 13.7 + z * 3.1) % 6.28);
      s.set(sc * 1.05, sc * (0.85 + Math.abs((x * 7.3) % 0.3)), sc);
      M.compose(p.set(x, terrainY(x, z) - 0.05, z), q, s); m.setMatrixAt(i, M);
    });
    m.castShadow = cast; m.receiveShadow = true;
    m.computeBoundingSphere();
    ctx.addDynamic(m, 'drive');
    return m;
  };
  instMat(mats.foliage).color.setRGB(0.55, 0.62, 0.5);
  inst(bushGeo(tier === 'low' ? 1 : 2), near, mats.foliage, true);
  inst(bushGeo(0), far, mats.foliage_dark, false); // ~1800 distant bushes: 20 tris each, no shadow

  // ---------------------------------------------------------------- shade trees (silver oaks)
  const trees = [];
  for (let i = 0; i < 46; i++) {
    let x, z;
    do { x = -31 + rnd() * 64; z = -30 + rnd() * 75; } while (x > -15 && x < 15 && z > -26 && z < 44);
    trees.push([x, z, 0.8 + rnd() * 0.5]);
  }
  trees.push([-15.5, 12, 1.1], [15.2, 30, 1.0], [-17, 30.5, 1.2], [17.5, 8, 0.9], [-16, -8, 1.1], [16.5, -14, 1.0]);

  // silver oak: a tall bare trunk with ragged, layered clumps of foliage (not a lollipop): a few flattened leaf
  // masses stepping up and out from the trunk on short limbs, thinning to a narrow top
  const crownG = (() => {
    const parts = [], rr = mulberry(77);
    // ~14 small ragged clumps: dense low on the limbs, sparse and narrow toward the top; light shows between them
    for (let i = 0; i < 13; i++) {
      const t = Math.pow(i / 12, 0.85), y = 7.0 + t * 7.2 + (rr() - 0.5) * 1.2;
      const a = rr() * 6.28, off = (1.7 - t * 1.2) * (0.3 + rr() * 0.9), r = (0.9 - t * 0.4) * (0.6 + rr() * 0.7);
      const g = blob(r, 1, i * 3.7, 0, 1.8);
      g.scale(1.0 + rr() * 0.4, 0.7 + rr() * 0.4, 0.9 + rr() * 0.3); g.rotateY(rr() * 3); g.rotateZ((rr() - 0.5) * 0.6);
      g.translate(Math.cos(a) * off, y, Math.sin(a) * off);
      parts.push(g);
    }
    const out = mergeGeometries(parts, false); out.computeBoundingSphere();
    return out;
  })();
  const limbG = (() => {
    const parts = [], rr = mulberry(78);
    for (let i = 0; i < 5; i++) {
      const y = 7.2 + i * 1.3, a = i * 2.4 + rr() * 0.8, L = 1.0 + rr() * 0.4;
      const g = new THREE.CylinderGeometry(0.03, 0.07, L, 4, 1, true); g.translate(0, L / 2, 0); g.rotateZ(-1.0); g.rotateY(-a); g.translate(0, y, 0); parts.push(g);
    }
    return mergeGeometries([new THREE.CylinderGeometry(0.1, 0.2, 14, 6, 1, true).translate(0, 7, 0), ...parts], false);
  })();
  const tm = new THREE.InstancedMesh(limbG, instMat(mats.bark), trees.length);
  const cm = new THREE.InstancedMesh(crownG, instMat(mats.foliage_dark), trees.length);
  {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    trees.forEach(([x, z, sc], i) => {
      const y = terrainY(x, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), (rnd() - 0.5) * 0.08);
      const qr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28).premultiply(q);
      M.compose(p.set(x, y, z), qr, s.set(sc, sc * (0.9 + rnd() * 0.2), sc)); tm.setMatrixAt(i, M); cm.setMatrixAt(i, M);
    });
    for (const m of [tm, cm]) { m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); ctx.addDynamic(m, 'drive'); }
  }
  // the big rain tree east of the drive (ghost_05)
  kit.group = 'drive';
  {
    const x = 14.5, z = 17, y = terrainY(x, z);
    kit.cyl('bark', x, y - 0.3, z, 0.45, 0.75, 4.2, 10);
    const r = mulberry(11);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + r() * 0.5, L = 3.5 + r() * 2.5;
      const ex = x + Math.cos(a) * L, ez = z + Math.sin(a) * L, ey = y + 5.5 + r() * 2.5;
      kit.rod('bark', [x, y + 3.6, z], [ex, ey, ez], 0.18, 6);
      for (let k = 0; k < 3; k++) { const g = blob(1.3 + r() * 0.6, 1, i * 5 + k); g.scale(1.2, 0.55, 1.1); kit.geo('foliage_dark', g, ex + (r() - 0.5) * 1.8, ey + 0.6 + r() * 0.8, ez + (r() - 0.5) * 1.8); }
    }
    for (let k = 0; k < 5; k++) { const a = k * 1.3; const g = blob(2.2 + r(), 1, 40 + k); g.scale(1.25, 0.5, 1.15); kit.geo('foliage_dark', g, x + Math.cos(a) * 1.6, y + 8.0 + r() * 0.8, z + Math.sin(a) * 1.6); }
  }
  // banana clumps near the compound wall
  for (const [bx, bz] of [[-11.8, 11.5], [11.6, 12.4], [-12, 30], [11.8, 26]]) {
    const y = terrainY(bx, bz);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7, x = bx + Math.cos(a) * 0.4, z = bz + Math.sin(a) * 0.4, h = 2.2 + i * 0.3;
      kit.cyl('bark', x, y, z, 0.08, 0.12, h, 6);
      for (let k = 0; k < 4; k++) { kit.push(x, y + h, z, a + k * 1.6); kit.plane('banana', 0, 0.1, 0.7, 0.45, 1.6, { rx: -Math.PI / 2 + 0.7 }); kit.pop(); }
    }
    col(bx - 0.6, bz - 0.6, bx + 0.6, bz + 0.6);
  }

  // ---------------------------------------------------------------- distant hills (silhouettes, unfogged)
  {
    const segs = 96, pos = [], idx = [];
    const R = 95;
    for (let i = 0; i <= segs; i++) {
      const a = i / segs * Math.PI * 2;
      const h = 8 + 4.5 * Math.sin(a * 3 + 1) + 3 * Math.sin(a * 7 + 2) + 1.2 * Math.sin(a * 13) + (Math.cos(a) < -0.3 ? 6 : 0);
      const x = Math.sin(a) * R, z = Math.cos(a) * R;
      pos.push(x, -12, z, x, h, z);
      if (i) { const v = i * 2; idx.push(v - 2, v, v + 1, v - 2, v + 1, v - 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color: 0x030508, fog: false, side: THREE.DoubleSide });
    const hills = new THREE.Mesh(g, mat); hills.renderOrder = -5; hills.userData.noPick = true; hills.frustumCulled = false;
    root.add(hills);
    ctx.onUpdate(() => { const c = ctx.G.camera.position; hills.position.set(c.x, 0, c.z); });
  }

  buildCar(ctx, col);

  // ---------------------------------------------------------------- gate lamp
  const gy = terrainY(3.4, GATE_Z);
  kit.group = 'drive';
  kit.rod('iron', [3.4, gy + 2.3, GATE_Z], [3.4, gy + 2.6, GATE_Z + 0.35], 0.015, 4);
  kit.cyl('shade', 3.4, gy + 2.45, GATE_Z + 0.38, 0.03, 0.16, 0.12, 10, { open: true });
  kit.sphere('bulb', 3.4, gy + 2.42, GATE_Z + 0.38, 0.035);
  ctx.addLamp({ pos: new THREE.Vector3(3.4, gy + 2.3, GATE_Z + 0.38), color: 0xffa050, intensity: 7, distance: 9, room: 'drive', flicker: 0.05 });
}

function buildCar(ctx, col) {
  const { kit } = ctx;
  kit.group = 'drive';
  const y0 = terrainY(CAR.x, CAR.z) + 0.02;
  kit.push(CAR.x, y0, CAR.z, CAR.rotY + Math.PI); // local +z = car front (toward −z world)
  const P = 'car_paint';
  kit.box(P, 0, 0.62, 0, 1.66, 0.5, 4.3);
  kit.box(P, 0, 0.88, -0.2, 1.62, 0.06, 4.0);
  kit.box(P, 0, 0.95, 1.35, 1.5, 0.14, 1.45, { rx: -0.05 });   // bonnet hump
  kit.box(P, 0, 0.95, -1.75, 1.5, 0.12, 0.9, { rx: 0.08 });    // boot
  kit.box(P, 0, 1.33, -0.25, 1.42, 0.06, 1.75);                  // roof
  for (const s of [-1, 1]) {
    kit.box(P, s * 0.68, 1.12, 0.62, 0.06, 0.42, 0.06, { rx: -0.45 });
    kit.box(P, s * 0.69, 1.12, -0.25, 0.05, 0.42, 0.07);
    kit.box(P, s * 0.68, 1.12, -1.08, 0.06, 0.42, 0.08, { rx: 0.5 });
    kit.box('car_glass', s * 0.705, 1.12, -0.25, 0.02, 0.38, 1.6);
    for (const z of [1.38, -1.32]) {
      kit.cyl('rubber', s * 0.72, 0.33, z, 0.33, 0.33, 0.2, 16, { rz: Math.PI / 2 });
      kit.cyl('chrome', s * 0.83, 0.33, z, 0.15, 0.15, 0.02, 12, { rz: Math.PI / 2 });
      kit.cyl(P, s * 0.75, 0.52, z, 0.42, 0.42, 0.14, 12, { rz: Math.PI / 2, t0: -Math.PI / 2, tl: Math.PI, open: true });
    }
    kit.box('chrome', s * 0.84, 0.62, 0, 0.015, 0.02, 3.4);
    kit.box('chrome', s * 0.84, 0.93, 0.25, 0.02, 0.02, 0.1);
  }
  kit.box('car_glass', 0, 1.13, 0.68, 1.34, 0.4, 0.04, { rx: -0.5 });
  kit.box('car_glass', 0, 1.13, -1.12, 1.34, 0.38, 0.04, { rx: 0.55 });
  kit.box('chrome', 0, 0.72, 2.16, 0.9, 0.3, 0.03);
  for (let i = -6; i <= 6; i++) kit.box('iron', i * 0.065, 0.72, 2.175, 0.02, 0.26, 0.02);
  kit.box('chrome', 0, 0.4, 2.22, 1.74, 0.1, 0.08);
  kit.box('chrome', 0, 0.4, -2.2, 1.74, 0.1, 0.08);
  for (const s of [-1, 1]) {
    kit.cyl('chrome', s * 0.62, 0.81, 2.08, 0.13, 0.13, 0.1, 14, { rx: Math.PI / 2 });
    kit.cyl('headlight', s * 0.62, 0.85, 2.13, 0.11, 0.11, 0.02, 14, { rx: Math.PI / 2 });
    kit.box('vc_gloss', s * 0.66, 0.78, -2.16, 0.12, 0.12, 0.04, { color: 0x6a0a06 });
  }
  kit.box('vc', 0, 0.46, 2.27, 0.42, 0.11, 0.01, { color: 0xd8d0b8 });
  kit.box('vc', 0, 0.46, -2.25, 0.42, 0.11, 0.01, { color: 0xd8d0b8 });
  kit.box('leather_brown', 0, 0.85, -0.65, 1.4, 0.5, 0.5);
  kit.box('leather_brown', 0, 0.85, 0.12, 1.4, 0.45, 0.45);
  kit.cyl('rubber', 0.38, 1.02, 0.55, 0.17, 0.17, 0.025, 14, { rx: 1.1 });
  kit.pop();
  col(CAR.x - 0.85, CAR.z - 2.15, CAR.x + 0.85, CAR.z + 2.15);
  // headlight beams (soft volumetric cones in the rain)
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { k: { value: 1 } },
    vertexShader: `varying float vT; varying vec3 vN, vV; void main(){ vT = position.z; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float k; varying float vT; varying vec3 vN, vV; void main(){ float f = pow(abs(dot(normalize(vN), vV)), 1.5); float t = clamp(-vT/14., 0., 1.); float a = f * pow(1. - t, 1.7) * smoothstep(0., 0.05, t) * 0.09 * k; gl_FragColor = vec4(vec3(1.,0.93,0.8)*a, 1.); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  const beams = new THREE.Group();
  for (const s of [-1, 1]) {
    const cg = new THREE.ConeGeometry(1.8, 14, 18, 1, true);
    cg.translate(0, -7, 0);           // tip at origin, opening toward −y
    cg.rotateX(-Math.PI / 2);         // opening toward −z
    cg.rotateX(0.05);                 // aim slightly down
    const m = new THREE.Mesh(cg, beamMat);
    m.position.set(CAR.x + s * 0.62, y0 + 0.85, CAR.z - 2.16);
    m.userData.noPick = true; m.renderOrder = 8;
    beams.add(m);
  }
  ctx.addDynamic(beams, 'drive');
  ctx.carBeams = { group: beams, mat: beamMat };
  ctx.lighting.head.position.set(CAR.x, y0 + 0.85, CAR.z - 2.2);
  ctx.lighting.head.target.position.set(CAR.x, y0 - 1.0, CAR.z - 16);
}
