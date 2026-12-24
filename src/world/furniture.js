// Furniture kit: period props for a 1990s Assam tea-estate bungalow, written against geom.Kit (merged by
// room) with colliders. Local frame: +z = the front of the piece (faces dir (sin ry, 0, cos ry)).
import * as THREE from 'three';
import { drapeGeo } from './geom.js';
import { mulberry } from './architecture.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function makeFurniture(ctx) {
  const { kit, colliders, atlas } = ctx;
  const R = mulberry(4242);
  const F = {};
  let level = 'main', baseY = 0;
  F.level = (lv, y) => { level = lv; baseY = y; };
  // collider for a w×d footprint centred at (x,z), rotated ry
  F.col = (x, z, w, d, ry = 0, low = false) => {
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
    colliders.push({ level, x0: x - hw, z0: z - hd, x1: x + hw, z1: z + hd, low });
  };
  const at = (x, z, ry, y = 0) => kit.push(x, baseY + y, z, ry);
  const done = () => kit.pop();
  const leg = (mk, x, z, h, r = 0.025, turned = false) => {
    if (turned) kit.lathe(mk, x, 0, z, [[0, 0], [r * 0.8, 0], [r * 1.2, h * 0.08], [r * 0.7, h * 0.2], [r, h * 0.55], [r * 1.3, h * 0.75], [r * 0.9, h * 0.9], [r, h], [0, h]], 8);
    else kit.box(mk, x, h / 2, z, r * 2, h, r * 2);
  };
  F.rnd = R;
  // hanging cloth: a w×h sheet whose top edge is at y=0, draping down in soft vertical folds (XY plane, faces +z)
  F.clothGeo = (w, h, o = {}) => {
    const nx = o.nx || 10, ny = o.ny || 6, seed = o.seed ?? R() * 10, folds = o.folds ?? 5, depth = o.depth ?? 0.035;
    const g = new THREE.PlaneGeometry(w, h, nx, ny); g.translate(0, -h / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), t = -y / h; // 0 top .. 1 bottom
      const f = Math.sin((x / w + 0.5) * folds * Math.PI * 2 + seed) * depth * (0.35 + t) + Math.sin(x * 23 + y * 7 + seed) * 0.006;
      const sag = (o.sag || 0) * (1 - Math.pow(2 * x / w, 2));
      p.setXYZ(i, x * (1 - (o.taper || 0) * t), y - sag + Math.sin(x * 9 + seed) * 0.02 * t * t, f + (o.belly || 0) * Math.sin(t * Math.PI));
    }
    g.computeVertexNormals();
    return g;
  };
  // mosquito net: four gathered curtains hanging from the canopy, open at the bottom (top at y=0)
  F.netGeo = (w, l, h) => {
    const parts = [];
    for (const [len, ry, ox, oz] of [[w, 0, 0, l / 2], [w, Math.PI, 0, -l / 2], [l, Math.PI / 2, w / 2, 0], [l, -Math.PI / 2, -w / 2, 0]]) {
      const g = F.clothGeo(len, h, { nx: Math.max(10, Math.round(len * 16)), ny: 8, folds: Math.round(len * 3.2), depth: 0.05, belly: 0.025 });
      // irregular fold widths + the skirt flares and pools a little at the floor; UVs in metres (v = height above hem)
      const p = g.attributes.position, uv = g.attributes.uv, sd = R() * 10;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), t = -y / h;
        const z = p.getZ(i) + Math.sin(x * 2.3 + sd) * 0.035 * t + Math.sin(x * 11.0 + sd * 2) * 0.012 + Math.pow(t, 4) * 0.09;
        p.setXYZ(i, x + Math.sin(x * 5 + sd) * 0.02 * t, y, z);
        uv.setXY(i, (x + len / 2) / 1.5, (h + y) / 1.5);
      }
      g.computeVertexNormals();
      g.rotateY(ry); g.translate(ox, 0, oz); parts.push(g);
    }
    const out = mergeGeometries(parts, false); out.computeVertexNormals();
    return out;
  };

  F.table = (x, z, w, d, h = 0.76, ry = 0, o = {}) => {
    const mk = o.mat || 'wood_dark';
    at(x, z, ry);
    kit.box(mk, 0, h - 0.025, 0, w, 0.05, d);
    kit.box(mk, 0, h - 0.11, 0, w - 0.12, 0.12, d - 0.12);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) leg(mk, sx * (w / 2 - 0.07), sz * (d / 2 - 0.07), h - 0.05, 0.03, o.turned !== false);
    if (o.cloth) { kit.box(o.cloth, 0, h + 0.004, 0, w * 0.55, 0.008, d + 0.02); }
    done();
    F.col(x, z, w, d, ry, true);
  };
  F.chair = (x, z, ry = 0, o = {}) => { // dining / desk chair with cane seat
    const mk = o.mat || 'wood_dark';
    at(x, z, ry, 0);
    if (o.fallen) kit.push(0, 0.22, 0, 0, -1.45, 0.2);
    for (const sx of [-1, 1]) { leg(mk, sx * 0.2, 0.2, 0.45); kit.box(mk, sx * 0.2, 0.5, -0.2, 0.04, 1.0, 0.04); }
    for (const sx of [-1, 1]) leg(mk, sx * 0.2, -0.2, 0.45);
    kit.box('cane', 0, 0.46, 0, 0.44, 0.03, 0.44);
    kit.box(mk, 0, 0.47, 0, 0.46, 0.035, 0.46);
    kit.box(mk, 0, 0.92, -0.2, 0.44, 0.07, 0.04);
    kit.box('cane', 0, 0.72, -0.2, 0.36, 0.34, 0.015);
    if (o.fallen) kit.pop();
    done();
    if (!o.noCol) F.col(x, z, 0.5, 0.5, ry, true);
  };
  F.planterChair = (x, z, ry = 0) => { // the tea-planter's long-armed cane easy chair
    at(x, z, ry);
    for (const sx of [-1, 1]) {
      leg('wood', sx * 0.3, 0.38, 0.42); leg('wood', sx * 0.3, -0.42, 0.38);
      kit.box('wood', sx * 0.32, 0.6, 0.15, 0.06, 0.04, 1.35, { rx: 0.02 }); // the long arms
      kit.rod('wood', [sx * 0.29, 0.4, -0.42], [sx * 0.29, 0.98, -0.75], 0.02);
    }
    kit.box('cane', 0, 0.36, 0.05, 0.56, 0.03, 0.75, { rx: 0.18 });
    kit.box('cane', 0, 0.68, -0.58, 0.56, 0.03, 0.72, { rx: -0.95 });
    kit.box('wood', 0, 0.3, 0.42, 0.62, 0.05, 0.04);
    done();
    F.col(x, z, 0.7, 1.2, ry, true);
  };
  F.caneChair = (x, z, ry = 0, o = {}) => { // round-backed cane armchair (verandah / drawing room)
    at(x, z, ry);
    kit.cyl('cane', 0, 0, 0, 0.3, 0.33, 0.42, 12, { open: true });
    kit.cyl('cane', 0, 0.4, 0, 0.32, 0.32, 0.04, 12);
    kit.cyl('cane', 0, 0.42, -0.02, 0.36, 0.36, 0.45, 14, { open: true, t0: Math.PI * 0.6, tl: Math.PI * 0.8 + 0.5 });
    kit.cyl('cane', 0, 0.86, -0.02, 0.37, 0.37, 0.04, 14, { open: true, t0: Math.PI * 0.6, tl: Math.PI * 0.8 + 0.5 });
    if (o.cushion) kit.cyl(o.cushion, 0, 0.44, 0.02, 0.27, 0.28, 0.07, 10);
    done();
    F.col(x, z, 0.7, 0.7, ry, true);
  };
  F.sofa = (x, z, w = 1.9, ry = 0, o = {}) => {
    const fab = o.fabric || 'fabric_red', mk = o.mat || 'wood_dark';
    at(x, z, ry);
    kit.box(mk, 0, 0.2, 0, w, 0.18, 0.78);
    kit.box(fab, 0, 0.36, 0.04, w - 0.16, 0.14, 0.66);
    kit.box(fab, 0, 0.66, -0.3, w - 0.1, 0.5, 0.16, { rx: -0.12 });
    for (const sx of [-1, 1]) { kit.box(mk, sx * (w / 2 - 0.05), 0.42, 0, 0.1, 0.42, 0.78); kit.box(fab, sx * (w / 2 - 0.05), 0.64, 0, 0.13, 0.05, 0.8); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.cyl(mk, sx * (w / 2 - 0.08), 0, sz * 0.3, 0.025, 0.035, 0.12, 6);
    if (o.sheet) kit.geo('dustsheet', drapeGeo(w + 0.1, 0.72, 0.86, 1.2, 29), 0, 0.5, 0, {});
    done();
    F.col(x, z, w, 0.8, ry, true);
  };
  F.almirah = (x, z, w = 1.1, h = 2.0, d = 0.55, ry = 0, o = {}) => { // teak wardrobe with a mirror door
    const mk = o.mat || 'wood_dark';
    at(x, z, ry);
    kit.box(mk, 0, h / 2 + 0.08, 0, w, h, d);
    kit.box(mk, 0, h + 0.13, 0.02, w + 0.08, 0.1, d + 0.06);
    kit.box(mk, 0, 0.05, 0.01, w + 0.04, 0.1, d + 0.02);
    kit.box(mk, 0, h / 2 + 0.08, d / 2 + 0.005, 0.02, h - 0.1, 0.01);
    for (const sx of [-1, 1]) {
      kit.box(mk, sx * w / 4, h / 2 + 0.1, d / 2 + 0.012, w / 2 - 0.12, h - 0.3, 0.012);
      kit.box('brass', sx * 0.06, h / 2 + 0.1, d / 2 + 0.025, 0.015, 0.09, 0.015);
    }
    if (o.mirror) kit.box('mirror', -w / 4, h / 2 + 0.15, d / 2 + 0.02, w / 2 - 0.22, h - 0.6, 0.005);
    done();
    F.col(x, z, w, d, ry);
  };
  F.bookcase = (x, z, w = 1.0, h = 2.1, d = 0.36, ry = 0, o = {}) => {
    const mk = o.mat || 'wood_dark';
    at(x, z, ry);
    kit.box(mk, 0, h / 2, -d / 2 + 0.01, w, h, 0.02);
    for (const sx of [-1, 1]) kit.box(mk, sx * (w / 2 - 0.015), h / 2, 0, 0.03, h, d);
    kit.box(mk, 0, h + 0.03, 0.01, w + 0.06, 0.06, d + 0.04);
    const shelves = Math.round(h / 0.38);
    for (let i = 0; i <= shelves; i++) {
      const y = 0.06 + i * (h - 0.1) / shelves;
      kit.box(mk, 0, y, 0, w - 0.03, 0.025, d - 0.02);
      if (i < shelves && !(o.gaps && R() < 0.3)) {
        const bh = Math.min(0.32, (h - 0.1) / shelves - 0.04);
        const fill = 0.55 + R() * 0.4;
        kit.box('vc', -(w - 0.06) * (1 - fill) / 2, y + 0.0125 + bh / 2, 0.02, (w - 0.06) * fill, bh, d - 0.1, { color: new THREE.Color().setHSL(0.05 + R() * 0.05, 0.3, 0.12 + R() * 0.1) });
        kit.plane('atlas', -(w - 0.06) * (1 - fill) / 2, y + 0.0125 + bh / 2, d / 2 - 0.029, (w - 0.06) * fill, bh, { uv: atlas.uv('book_spines') });
        if (R() < 0.5) kit.box('vc', (w - 0.06) * fill / 2 + 0.05, y + 0.06, 0.02, 0.2, 0.09, 0.26, { ry: 0.2, color: 0x2a1c12 }); // fallen books
      }
    }
    done();
    F.col(x, z, w, d, ry);
  };
  F.frame = (x, y, z, w, h, ry, region, o = {}) => { // picture frame on a wall (front = +z local)
    kit.push(x, baseY + y, z, ry, o.tilt || 0, o.rz || 0);
    const fm = o.frameMat || 'wood_dark', b = o.border ?? 0.05;
    kit.box(fm, 0, h / 2 + b / 2, 0.015, w + 2 * b, b, 0.03); kit.box(fm, 0, -h / 2 - b / 2, 0.015, w + 2 * b, b, 0.03);
    kit.box(fm, -w / 2 - b / 2, 0, 0.015, b, h, 0.03); kit.box(fm, w / 2 + b / 2, 0, 0.015, b, h, 0.03);
    if (o.mount) kit.box('paper', 0, 0, 0.008, w, h, 0.01);
    const iw = o.mount ? w * 0.78 : w, ih = o.mount ? h * 0.78 : h;
    if (region) kit.plane(o.glass ? 'photo_glass' : 'atlas', 0, 0, 0.016, iw, ih, { uv: atlas.uv(region) });
    kit.pop();
  };
  F.decal = (x, y, z, w, h, ry, region, o = {}) => {
    kit.push(x, baseY + y, z, ry, o.rx || 0, o.rz || 0);
    kit.plane(o.mat || 'decal', 0, 0, 0.004, w, h, { uv: region ? atlas.uv(region) : undefined });
    kit.pop();
  };
  F.floorDecal = (x, z, w, d, ry, region, o = {}) => {
    kit.push(x, baseY + (o.y || 0.006), z, ry, -Math.PI / 2, 0);
    kit.plane(o.mat || 'decal', 0, 0, 0, w, d, { uv: region ? atlas.uv(region) : undefined });
    kit.pop();
  };
  F.rug = (x, z, w, d, ry = 0, o = {}) => {
    kit.push(x, baseY + 0.008, z, ry, -Math.PI / 2, 0);
    kit.plane(o.mat || 'rug', 0, 0, 0, w, d, { uv: [0, 0, 1, 1] });
    kit.pop();
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
    ctx.surfaces.push({ level, rect: [x - hw, z - hd, x + hw, z + hd], surface: 'rug' });
  };
  // lamps --------------------------------------------------------------------------------------------
  F.pendant = (x, y, z, room, o = {}) => { // enamel cone shade on a flex (hall, dining)
    const top = o.ceil ?? 3.4;
    kit.rod('fabric_dark', [x, baseY + top, z], [x, baseY + y + 0.2, z], 0.006, 4);
    kit.cyl('brass', x, baseY + top - 0.05, z, 0.05, 0.06, 0.05, 8);
    kit.cyl(o.shadeMat || 'shade', x, baseY + y, z, 0.035, o.r || 0.26, 0.22, 16, { open: true });
    kit.cyl('brass', x, baseY + y + 0.2, z, 0.035, 0.04, 0.05, 8);
    kit.sphere('bulb', x, baseY + y + 0.04, z, 0.045);
    return ctx.addLamp({ pos: new THREE.Vector3(x, baseY + y - 0.05, z), color: o.color ?? 0xffa458, intensity: o.intensity ?? 9, distance: o.distance ?? 8, room, flicker: o.flicker ?? 0.03 });
  };
  F.bareBulb = (x, y, z, room, o = {}) => {
    const top = o.ceil ?? 3.4;
    kit.rod('fabric_dark', [x, baseY + top, z], [x, baseY + y + 0.06, z], 0.005, 4);
    kit.cyl('ceramic', x, baseY + y + 0.04, z, 0.02, 0.025, 0.06, 8);
    kit.sphere('bulb', x, baseY + y, z, 0.035);
    if (o.cage) for (let i = 0; i < 4; i++) kit.rod('iron', [x, baseY + y + 0.07, z], [x + Math.cos(i * 1.57) * 0.07, baseY + y - 0.06, z + Math.sin(i * 1.57) * 0.07], 0.004, 3);
    return ctx.addLamp({ pos: new THREE.Vector3(x, baseY + y - 0.04, z), color: o.color ?? 0xffb46a, intensity: o.intensity ?? 6, distance: o.distance ?? 7, room, flicker: o.flicker ?? 0.04 });
  };
  F.wallLamp = (x, y, z, ry, room, o = {}) => { // bracket lamp with a glass chimney
    kit.push(x, baseY + y, z, ry);
    kit.box('brass', 0, 0, 0.02, 0.08, 0.14, 0.03);
    kit.rod('brass', [0, 0, 0.02], [0, 0.05, 0.18], 0.01);
    kit.lathe('lampglass', 0, 0.05, 0.2, [[0.04, 0], [0.07, 0.06], [0.075, 0.12], [0.05, 0.2], [0.035, 0.22]], 10);
    kit.sphere('bulb', 0, 0.12, 0.2, 0.03);
    kit.pop();
    const d = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    return ctx.addLamp({ pos: new THREE.Vector3(x + d.x * 0.3, baseY + y + 0.1, z + d.z * 0.3), color: o.color ?? 0xffa860, intensity: o.intensity ?? 5, distance: o.distance ?? 7, room, flicker: 0.03 });
  };
  F.tableLamp = (x, y, z, room, o = {}) => { // brass column lamp with a fabric drum shade
    kit.lathe('brass', x, baseY + y, z, [[0, 0], [0.09, 0], [0.09, 0.02], [0.03, 0.05], [0.02, 0.3], [0.035, 0.33], [0.012, 0.36], [0, 0.36]], 10);
    kit.cyl(o.shadeMat || 'shade', x, baseY + y + 0.3, z, 0.1, 0.17, 0.2, 14, { open: true });
    kit.sphere('bulb', x, baseY + y + 0.36, z, 0.03);
    return ctx.addLamp({ pos: new THREE.Vector3(x, baseY + y + 0.32, z), color: o.color ?? 0xff9a50, intensity: o.intensity ?? 4, distance: o.distance ?? 6, room, flicker: 0.02 });
  };
  F.bankerLamp = (x, y, z, ry, room) => {
    kit.push(x, baseY + y, z, ry);
    kit.box('brass', 0, 0.01, 0, 0.2, 0.02, 0.14);
    kit.rod('brass', [0, 0.02, -0.04], [0, 0.32, -0.04], 0.012);
    kit.cyl('vc_gloss', 0, 0.34, 0.03, 0.08, 0.08, 0.3, 14, { rz: Math.PI / 2, t0: 0, tl: Math.PI, open: true, color: 0x0e3a18 });
    kit.sphere('bulb', 0, 0.33, 0.03, 0.025);
    kit.pop();
    return ctx.addLamp({ pos: new THREE.Vector3(x, baseY + y + 0.28, z), color: 0xffc070, intensity: 3.5, distance: 5, room, flicker: 0.02 });
  };
  F.lantern = (x, y, z, room, o = {}) => { // kerosene hurricane lantern
    const lit = o.lit !== false;
    kit.cyl('rust', x, baseY + y, z, 0.07, 0.08, 0.07, 10);
    kit.lathe(lit ? 'lampglass' : 'vc_gloss', x, baseY + y + 0.07, z, [[0.045, 0], [0.07, 0.05], [0.07, 0.1], [0.04, 0.16]], 10);
    kit.cyl('rust', x, baseY + y + 0.23, z, 0.05, 0.045, 0.05, 10);
    for (const s of [-1, 1]) kit.rod('rust', [x + s * 0.075, baseY + y + 0.02, z], [x + s * 0.075, baseY + y + 0.24, z], 0.006, 4);
    kit.cyl('rust', x, baseY + y + 0.3, z, 0.06, 0.06, 0.008, 10, { rz: Math.PI / 2, open: true, t0: 0, tl: Math.PI });
    if (lit) {
      kit.push(x, baseY + y + 0.12, z); kit.plane('flame', 0, 0, 0, 0.05, 0.08, { uv: atlas.uv('flame') }); kit.plane('flame', 0, 0, 0, 0.05, 0.08, { uv: atlas.uv('flame'), ry: Math.PI / 2 }); kit.pop();
      return ctx.addLamp({ pos: new THREE.Vector3(x, baseY + y + 0.15, z), color: 0xff8a3a, intensity: o.intensity ?? 2.6, distance: o.distance ?? 5, room, mains: false, flicker: 0.18 });
    }
    return null;
  };
  F.candle = (x, y, z, room, lit = false) => {
    kit.cyl('ceramic', x, baseY + y, z, 0.012, 0.012, 0.12, 6);
    if (lit) {
      kit.push(x, baseY + y + 0.15, z); kit.plane('flame', 0, 0, 0, 0.025, 0.05, { uv: atlas.uv('flame') }); kit.plane('flame', 0, 0, 0, 0.025, 0.05, { uv: atlas.uv('flame'), ry: Math.PI / 2 }); kit.pop();
      return ctx.addLamp({ pos: new THREE.Vector3(x, baseY + y + 0.16, z), color: 0xff8030, intensity: 0.9, distance: 3.5, room, mains: false, flicker: 0.25 });
    }
  };
  // beds ---------------------------------------------------------------------------------------------
  F.bed = (x, z, ry, w, l, o = {}) => {
    const mk = o.mat || 'wood_dark';
    at(x, z, ry);
    const h = o.h || 0.55;
    kit.box(mk, 0, h - 0.12, 0, w, 0.16, l);
    kit.box('linen', 0, h, 0.02, w - 0.08, 0.16, l - 0.1);
    if (o.cover) kit.box(o.cover, 0, h + 0.09, 0.2, w - 0.02, 0.03, l * 0.68);
    kit.box('linen', 0, h + 0.12, -l / 2 + 0.3, w * 0.75, 0.12, 0.35);
    const ph = o.posts || 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * (w / 2 - 0.04), pz = sz * (l / 2 - 0.04);
      if (ph) kit.lathe(mk, px, 0, pz, [[0, 0], [0.05, 0], [0.05, 0.4], [0.035, 0.6], [0.045, 0.9], [0.03, 1.4], [0.03, ph], [0.045, ph + 0.05], [0, ph + 0.08]], 8);
      else kit.box(mk, px, (sz < 0 ? 1.0 : 0.65) / 2, pz, 0.07, sz < 0 ? 1.0 : 0.65, 0.07);
    }
    kit.box(mk, 0, 0.75, -l / 2 + 0.04, w - 0.08, 0.55, 0.04);
    if (ph) {
      for (const sx of [-1, 1]) kit.box(mk, sx * (w / 2 - 0.04), ph, 0, 0.05, 0.05, l);
      for (const sz of [-1, 1]) kit.box(mk, 0, ph, sz * (l / 2 - 0.04), w, 0.05, 0.05);
      if (o.net) { // mosquito net: soft translucent box hanging from the canopy, gathered
        const g = kit.group; kit.group = o.netGroup || g;
        kit.geo('mosq', F.netGeo(w + 0.08, l + 0.08, ph + 0.01), 0, ph + 0.03, 0);
        kit.box('mosq', 0, ph + 0.03, 0, w + 0.08, 0.01, l + 0.08, { span: 1.5 });
        kit.group = g;
      }
    }
    if (o.sheet) kit.geo('dustsheet', drapeGeo(w + 0.1, 0.28, l + 0.08, 1.2, 36), 0, h + 0.15, 0, {});
    done();
    F.col(x, z, w, l, ry, true);
  };
  F.charpoy = (x, z, ry = 0) => { // string cot
    at(x, z, ry);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.lathe('wood_raw', sx * 0.38, 0, sz * 0.88, [[0, 0], [0.035, 0], [0.045, 0.2], [0.03, 0.4], [0, 0.42]], 6);
    for (const sx of [-1, 1]) kit.box('wood_raw', sx * 0.38, 0.38, 0, 0.05, 0.05, 1.86);
    for (const sz of [-1, 1]) kit.box('wood_raw', 0, 0.38, sz * 0.88, 0.8, 0.05, 0.05);
    kit.box('vc', 0, 0.38, 0, 0.72, 0.01, 1.7, { color: 0x6a5a42 });
    done();
    F.col(x, z, 0.85, 1.9, ry, true);
  };
  // containers ---------------------------------------------------------------------------------------
  F.trunk = (x, z, ry = 0, o = {}) => { // tin trunk
    at(x, z, ry, o.y || 0);
    const w = o.w || 0.8, h = o.h || 0.4, d = o.d || 0.45;
    kit.box(o.mat || 'rust', 0, h / 2, 0, w, h, d);
    kit.box('iron', 0, h + 0.005, 0, w + 0.01, 0.02, d + 0.01);
    for (const sx of [-0.3, 0.3]) kit.box('iron', sx * w, h / 2, 0, 0.03, h + 0.01, d + 0.01);
    kit.box('brass', 0, h - 0.06, d / 2 + 0.006, 0.06, 0.07, 0.01);
    done();
    F.col(x, z, w, d, ry, true);
  };
  F.teaChest = (x, z, ry = 0, y = 0, s = 1) => {
    at(x, z, ry, y);
    kit.box('wood_raw', 0, 0.3 * s, 0, 0.6 * s, 0.6 * s, 0.48 * s);
    kit.plane('atlas', 0, 0.3 * s, 0.24 * s + 0.002, 0.5 * s, 0.5 * s, { uv: atlas.uv('tea_chest') });
    for (const e of [-1, 1]) kit.box('rust', 0, 0.3 * s + e * 0.29 * s, 0, 0.62 * s, 0.025, 0.5 * s);
    done();
    if (y < 0.1) F.col(x, z, 0.6 * s, 0.5 * s, ry);
  };
  F.bucket = (x, z, y = 0, o = {}) => {
    kit.lathe(o.mat || 'rust', x, baseY + y, z, [[0, 0], [0.13, 0], [0.16, 0.3], [0.165, 0.31], [0.15, 0.3], [0.12, 0.02], [0, 0.02]], 12);
    if (o.water) { kit.cyl('puddle', x, baseY + y + 0.18, z, 0.145, 0.145, 0.005, 12); }
  };
  F.shelf = (x, y, z, w, ry, items = 4) => { // wall shelf with jars/tins
    kit.push(x, baseY + y, z, ry);
    kit.box('wood_dark', 0, 0, 0.12, w, 0.03, 0.24);
    for (const s of [-1, 1]) kit.box('iron', s * (w / 2 - 0.1), -0.08, 0.06, 0.02, 0.15, 0.12);
    for (let i = 0; i < items; i++) {
      const px = -w / 2 + 0.12 + (w - 0.24) * (i + R() * 0.4) / items;
      if (R() < 0.5) kit.lathe('vc_gloss', px, 0.015, 0.12, [[0, 0], [0.045, 0], [0.05, 0.12], [0.03, 0.16], [0.03, 0.19], [0, 0.19]], 8, { color: new THREE.Color().setHSL(0.1 + R() * 0.2, 0.3, 0.2 + R() * 0.2) });
      else kit.cyl('rust', px, 0.015, 0.12, 0.05, 0.05, 0.11 + R() * 0.08, 8);
    }
    kit.pop();
  };
  F.cobweb = (x, y, z, ry, s = 0.5) => { // corner web (decal with handprint/drip cell repurposed: a thin grey fan)
    kit.push(x, baseY + y, z, ry);
    kit.plane('net', 0, 0, 0.01, s, s, { span: 0.25, rz: Math.PI / 4 });
    kit.pop();
  };
  F.rubble = (x, z, n = 6, spread = 0.5) => { // fallen plaster chunks
    for (let i = 0; i < n; i++) kit.box('plaster', x + (R() - 0.5) * spread, baseY + 0.015, z + (R() - 0.5) * spread, 0.05 + R() * 0.12, 0.02 + R() * 0.03, 0.04 + R() * 0.1, { ry: R() * 3 });
  };
  F.puddle = (x, z, w, d) => { const g = new THREE.CircleGeometry(1, 12); g.rotateX(-Math.PI / 2); g.scale(w, 1, d); g.translate(x, baseY + 0.01, z); kit.geo('puddle', g); };
  return F;
}
