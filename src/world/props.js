// Room dressing, main level: hall, drawing room, dining room, pantry, study, master bedroom, nursery
// (variants), bathroom, locked room (variants). Everything merges per room ('p:<room>') or per variant
// ('v:<set>:<variant>@<room>'). The rest (verandah, service wing, lower level, attic, pockets,
// mechanisms) is in props2.js.
import * as THREE from 'three';
import { drapeGeo } from './geom.js';
import { makeFurniture } from './furniture.js';
import { buildProps2 } from './props2.js';

const PI = Math.PI, HP = Math.PI / 2;

export function buildProps(ctx) {
  const { kit } = ctx;
  const F = makeFurniture(ctx);
  ctx.F = F;
  ctx.variantHooks = ctx.variantHooks || [];
  const P = (room) => { kit.group = 'p:' + room; };
  const V = (set, v, room) => { kit.group = `v:${set}:${v}@${room}`; };
  ctx.P = P; ctx.V = V;
  // a lamp that is only lit while a variant is shown
  ctx.lampVariant = (lamp, set, v) => { if (!lamp) return; lamp.on = false; ctx.variantHooks.push((s, val, shown) => { if (s === set) lamp.on = shown(set, v); }); };
  // readable / extra interactables (pos, proxy size) — ids from docs/CONTRACT_CHANGES.md
  const IA = (id, x, y, z, size, room, o = {}) => ctx.ia.push({ id, pos: [x, y, z], size, room, radius: o.radius || 1.3, prompt: o.prompt || 'Look', visibleTo: o.visibleTo, enabled: o.enabled, variant: o.variant });
  ctx.IA = IA;
  F.level('main', 0);

  // ================================================================ HALL
  P('hall');
  F.rug(0, -0.6, 0.95, 11.4, 0, { mat: 'runner' });
  F.pendant(0, 2.65, 3.3, 'hall');
  F.pendant(0, 2.65, -4.6, 'hall', { intensity: 7 });
  // console table by the front door, lantern + brass vase
  F.table(-1.22, 4.7, 1.0, 0.38, 0.82, HP, { turned: true });
  F.lantern(-1.25, 0.82, 4.35, 'hall', { intensity: 2.2 });
  kit.lathe('brass', -1.22, 0.82, 5.0, [[0, 0], [0.06, 0], [0.09, 0.08], [0.05, 0.2], [0.04, 0.26], [0.06, 0.3], [0, 0.3]], 10);
  F.frame(-1.42, 1.75, 4.7, 0.62, 0.85, HP, null, { frameMat: 'brass', border: 0.04 });
  kit.box('mirror', -1.4, 1.75, 4.7, 0.01, 0.82, 0.6);
  // photo_family (single framed print) + the family photos cluster (variants: normal / scratched)
  F.frame(-1.42, 1.6, 1.9, 0.36, 0.28, HP, null, { glass: true });
  V('photos', 'normal', 'hall'); F.frame(-1.4, 1.6, 1.9, 0.36, 0.28, HP, 'photo_family', { glass: true, border: 0.0001 });
  V('photos', 'scratched', 'hall'); F.frame(-1.4, 1.6, 1.9, 0.36, 0.28, HP, 'photo_family_x', { glass: true, border: 0.0001 });
  IA('photo_family', -1.36, 1.6, 1.9, [0.12, 0.4, 0.5], 'hall', { prompt: 'Photograph' });
  const cluster = [[-4.0, 1.85, 0.3, 0.4, 'photo_rintu'], [-4.5, 1.55, 0.42, 0.3, 'photo_tea'], [-5.0, 1.85, 0.3, 0.36, 'photo_couple'], [-4.45, 2.15, 0.28, 0.22, 'photo_budhni'], [-5.05, 1.4, 0.24, 0.3, 'photo_rintu']];
  for (const [z, y, w, h, reg] of cluster) {
    P('hall'); F.frame(-1.42, y, z, w, h, HP, reg === 'photo_rintu' ? null : reg, { border: 0.035, tilt: 0, rz: (F.rnd() - 0.5) * 0.08 });
    if (reg === 'photo_rintu') { V('photos', 'normal', 'hall'); F.frame(-1.4, y, z, w, h, HP, 'photo_rintu', { border: 0.0001 }); V('photos', 'scratched', 'hall'); F.frame(-1.4, y, z, w, h, HP, 'photo_rintu_x', { border: 0.0001 }); }
  }
  P('hall');
  F.trunk(-1.18, -4.5, HP, { mat: 'wood_dark', w: 0.95, h: 0.45, d: 0.42 });
  // dinner gong on its stand
  kit.push(-1.15, 0, -0.75, HP);
  for (const s of [-1, 1]) kit.box('wood_dark', s * 0.3, 0.55, 0, 0.04, 1.1, 0.04);
  kit.box('wood_dark', 0, 1.1, 0, 0.66, 0.05, 0.05);
  kit.cyl('brass', 0, 0.72, 0, 0.24, 0.24, 0.025, 20, { rx: HP });
  kit.cyl('brass', 0, 0.72, 0.012, 0.06, 0.06, 0.03, 10, { rx: HP });
  kit.pop(); F.col(-1.15, -0.75, 0.25, 0.7, 0, true);
  // hall stand (Deuta's coat is a variant: present / gone)
  kit.push(1.27, 0, 0.9, -HP);
  kit.box('wood_dark', 0, 1.0, -0.05, 0.9, 2.0, 0.04);
  kit.box('wood_dark', 0, 2.05, -0.03, 1.0, 0.1, 0.08);
  kit.box('mirror', 0, 1.45, -0.025, 0.5, 0.55, 0.01);
  kit.box('wood_dark', 0, 0.55, 0.1, 0.9, 0.04, 0.3);
  for (const s of [-0.35, -0.12, 0.12, 0.35]) kit.rod('brass', [s, 1.85, -0.02], [s, 1.92, 0.12], 0.012, 5);
  kit.lathe('wood_dark', -0.32, 0, 0.12, [[0.11, 0], [0.12, 0.6], [0.1, 0.62], [0.1, 0.02]], 10);
  for (let i = 0; i < 3; i++) kit.rod(i ? 'fabric_dark' : 'fabric_green', [-0.32 + i * 0.05, 0.05, 0.12 + i * 0.03], [-0.36 + i * 0.07, 0.95, 0.12], 0.025, 6);
  kit.pop();
  F.col(1.27, 0.9, 0.95, 0.35, -HP);
  V('hall_coat', 'present', 'hall');
  kit.push(1.17, 0, 0.75, -HP);
  // Deuta's long oilskin estate coat on the hook: shoulders, long skirt, sleeves
  kit.lathe('oilskin', 0, 0.35, 0.02, [[0.0, 1.55], [0.18, 1.52], [0.24, 1.42], [0.25, 1.1], [0.27, 0.7], [0.3, 0.25], [0.32, 0.0]], 12, { sz: 0.55 });
  for (const s of [-1, 1]) kit.rod('oilskin', [s * 0.22, 1.82, 0.04], [s * 0.26, 1.0, 0.08], 0.055, 6);
  kit.cyl('oilskin', 0, 1.86, 0.0, 0.1, 0.12, 0.1, 8);
  kit.pop();
  P('hall');
  // telephone table
  F.table(1.2, -5.2, 0.5, 0.4, 0.78, -HP);
  kit.push(1.2, 0.78, -5.2, -HP);
  kit.box('lacquer', 0, 0.04, 0, 0.2, 0.08, 0.22);
  kit.box('lacquer', 0, 0.105, 0.0, 0.2, 0.04, 0.05);
  for (const s of [-1, 1]) kit.sphere('lacquer', s * 0.085, 0.11, 0, 0.035);
  kit.cyl('chrome', 0, 0.08, 0.1, 0.06, 0.06, 0.01, 12, { rx: 1.2 });
  kit.box('paper', 0.0, 0.01, -0.2, 0.16, 0.03, 0.22, { ry: 0.2 });
  kit.pop();
  // calendar, barometer, horns over the front door
  F.frame(1.43, 1.55, -2.35, 0.22, 0.3, -HP, 'calendar', { border: 0.005 });
  kit.push(1.43, 1.6, 2.4, -HP); kit.cyl('wood_dark', 0, 0, 0, 0.12, 0.12, 0.04, 16, { rx: HP }); kit.plane('atlas', 0, 0, 0.022, 0.18, 0.18, { uv: ctx.atlas.uv('dial') }); kit.pop();
  kit.push(0, 3.05, 5.88, PI);
  kit.box('wood_dark', 0, 0, 0, 0.32, 0.26, 0.04);
  for (const s of [-1, 1]) { kit.rod('ceramic', [s * 0.06, 0.05, 0.05], [s * 0.4, 0.2, 0.12], 0.025, 6); kit.rod('ceramic', [s * 0.4, 0.2, 0.12], [s * 0.48, 0.42, 0.1], 0.018, 6); }
  kit.pop();
  // decay: leak + bucket near the back, leaves blown in at the front door, stains
  F.bucket(0.85, -7.3, 0, { water: true });
  F.puddle(0.45, -6.9, 0.5, 0.35);
  F.rubble(-0.9, 5.6, 7, 0.5);
  for (let i = 0; i < 9; i++) kit.box('vc', (F.rnd() - 0.5) * 1.6, 0.006, 5.3 + F.rnd() * 0.6, 0.06, 0.004, 0.09, { ry: F.rnd() * 3, color: 0x3a2a14 });
  F.decal(1.44, 2.6, -6.3, 0.9, 1.4, -HP, 'drip');
  F.decal(-1.44, 2.7, -2.0, 0.7, 1.2, HP, 'drip');
  F.cobweb(-1.4, 3.3, 5.9, PI * 0.75, 0.6); F.cobweb(1.4, 3.3, -7.9, -PI * 0.25, 0.5);

  // ================================================================ DRAWING ROOM
  P('drawing_room');
  F.rug(-6.2, 3.0, 4.2, 3.2, 0);
  // fireplace on the west wall (z 3.05)
  kit.push(-9.9, 0, 3.05, HP);
  kit.box('plaster', 0, 0.62, 0.1, 1.7, 1.24, 0.2);
  kit.box('black', 0, 0.42, 0.205, 0.8, 0.8, 0.02);
  kit.box('wood_dark', 0, 1.27, 0.16, 1.9, 0.07, 0.34);
  kit.box('wood_dark', -0.88, 0.62, 0.2, 0.12, 1.24, 0.08); kit.box('wood_dark', 0.88, 0.62, 0.2, 0.12, 1.24, 0.08);
  kit.box('stone', 0, 0.02, 0.45, 1.8, 0.04, 0.5);
  kit.box('iron', 0, 0.08, 0.15, 0.55, 0.12, 0.25);
  for (let i = 0; i < 5; i++) kit.cyl('bark', -0.2 + i * 0.1, 0.16, 0.15, 0.035, 0.04, 0.5, 6, { rz: HP, ry: 0.3 * i });
  kit.box('iron', 0, 0.5, 0.5, 0.7, 0.5, 0.015);
  kit.pop();
  F.col(-9.75, 3.05, 0.6, 1.9);
  // mantel: wedding photo, candlesticks, a carriage clock; portrait above
  F.frame(-9.72, 1.48, 2.7, 0.22, 0.28, HP, 'photo_wedding', { frameMat: 'brass', border: 0.02, tilt: -0.12 });
  IA('photo_wedding', -9.68, 1.45, 2.7, [0.25, 0.35, 0.35], 'drawing_room', { prompt: 'Wedding photograph' });
  kit.lathe('brass', -9.75, 1.305, 3.6, [[0, 0], [0.05, 0], [0.02, 0.03], [0.015, 0.2], [0.03, 0.22], [0, 0.22]], 8); F.candle(-9.75, 1.52, 3.6, 'drawing_room');
  kit.lathe('brass', -9.75, 1.305, 2.35, [[0, 0], [0.05, 0], [0.02, 0.03], [0.015, 0.2], [0.03, 0.22], [0, 0.22]], 8); F.candle(-9.75, 1.52, 2.35, 'drawing_room');
  kit.box('wood_dark', -9.78, 1.38, 3.15, 0.1, 0.15, 0.16);
  F.frame(-9.88, 2.35, 3.05, 0.75, 0.95, HP, 'portrait_grandfather', { frameMat: 'brass', border: 0.07 });
  // seating round the fire
  F.sofa(-6.9, 3.05, 2.0, -HP, { fabric: 'fabric_red' });
  F.table(-8.15, 3.05, 1.1, 0.6, 0.42, 0, { turned: false });
  F.caneChair(-8.4, 1.45, 0.25, { cushion: 'fabric_green' });
  F.caneChair(-8.4, 4.65, PI - 0.25, { cushion: 'fabric_green' });
  kit.box('vc', -8.0, 0.43, 3.1, 0.2, 0.03, 0.28, { color: 0x3a2a1a, ry: 0.3 }); // a book left open
  kit.cyl('vc_gloss', -8.35, 0.42, 2.95, 0.045, 0.04, 0.09, 10, { color: 0xd8d0c0 }); // teacup
  // side table + lamp
  F.table(-6.75, 4.75, 0.45, 0.45, 0.62, 0);
  F.tableLamp(-6.75, 0.62, 4.75, 'drawing_room', { intensity: 4.5 });
  // piano on the north wall (x -3)
  kit.push(-3.0, 0, 0.32, 0);
  kit.box('lacquer', 0, 0.68, 0, 1.5, 1.36, 0.42);
  kit.box('lacquer', 0, 0.37, 0.28, 1.5, 0.74, 0.16);
  kit.box('lacquer', 0, 0.8, 0.27, 1.42, 0.05, 0.2);
  kit.plane('atlas', 0, 0.83, 0.27, 1.3, 0.16, { rx: -HP, uv: ctx.atlas.uv('piano_keys') });
  kit.box('lacquer', 0, 0.96, 0.18, 1.42, 0.24, 0.04, { rx: -0.25 });
  kit.box('lacquer', 0, 1.37, -0.02, 1.56, 0.04, 0.46);
  for (const s of [-1, 1]) { kit.box('lacquer', s * 0.72, 0.4, 0.34, 0.07, 0.8, 0.07); kit.box('brass', s * 0.4, 1.03, 0.28, 0.06, 0.06, 0.06); }
  kit.box('paper', -0.15, 1.13, 0.2, 0.3, 0.22, 0.01, { rx: -0.2 });
  F.candle(0.5, 1.39, 0.0, 'drawing_room');
  kit.pop();
  F.chair(-3.0, 1.15, PI, { noCol: true });
  F.col(-3.0, 0.45, 1.55, 0.75);
  F.frame(-3.0, 2.35, 0.12, 0.62, 0.78, 0, 'portrait_maa', { frameMat: 'brass', border: 0.06 });
  F.frame(-8.6, 2.2, 0.12, 0.55, 0.7, 0, 'portrait_lady', { frameMat: 'wood_dark', border: 0.06 });
  // gramophone in the SE corner
  kit.push(-2.3, 0, 5.35, -PI * 0.78);
  kit.box('wood_dark', 0, 0.4, 0, 0.5, 0.8, 0.5);
  kit.box('wood_dark', 0, 0.86, 0, 0.42, 0.12, 0.42);
  kit.cyl('lacquer', 0, 0.92, 0, 0.16, 0.16, 0.01, 20);
  kit.rod('brass', [0.12, 0.94, -0.12], [0.04, 0.96, 0.02], 0.008);
  kit.lathe('brass', 0.02, 0.92, -0.18, [[0.02, 0], [0.03, 0.15], [0.07, 0.3], [0.16, 0.42], [0.25, 0.48]], 14, { rx: -0.9 });
  kit.pop();
  F.col(-2.3, 5.35, 0.6, 0.6, 0.8);
  // display cabinet on the east wall
  kit.push(-1.78, 0, 1.0, -HP);
  kit.box('wood_dark', 0, 0.95, 0, 1.0, 1.9, 0.42);
  kit.box('photo_glass', 0, 1.25, 0.215, 0.84, 1.1, 0.01);
  for (let i = 0; i < 6; i++) kit.cyl('ceramic', -0.3 + (i % 3) * 0.3, 0.75 + Math.floor(i / 3) * 0.45, 0.05, 0.1, 0.1, 0.012, 12, { rx: HP - 0.3 });
  kit.pop(); F.col(-1.78, 1.0, 1.0, 0.42, -HP);
  // curtains at the windows (front z 6: x -8 and -4.2; west x -10: z 1.3 and 4.8)
  const curtain = (x, z, ry, w, h = 2.6) => {
    kit.push(x, 0, z, ry);
    kit.box('brass', 0, h + 0.18, 0.12, w + 0.7, 0.025, 0.025);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) kit.box('fabric_red', s * (w / 2 + 0.12 + k * 0.09), (h + 0.16) / 2, 0.1 + (k % 2) * 0.03, 0.1, h + 0.16, 0.035, { rz: (k - 1) * 0.01 });
    kit.pop();
  };
  curtain(-8, 5.85, PI, 1.15); curtain(-4.2, 5.85, PI, 1.15); curtain(-9.85, 1.3, HP, 1.1); curtain(-9.85, 4.8, HP, 1.1);
  kit.cyl('clay', -9.6, 0, 5.6, 0.18, 0.13, 0.36, 10); for (let i = 0; i < 5; i++) kit.rod('bark', [-9.6, 0.34, 5.6], [-9.6 + (F.rnd() - 0.5) * 0.5, 0.75 + F.rnd() * 0.3, 5.6 + (F.rnd() - 0.5) * 0.5], 0.008, 3);
  F.decal(-9.88, 2.9, 0.6, 1.0, 1.3, HP, 'drip'); F.decal(-6, 3.38, 5.9, 1.4, 0.8, PI, 'drip');
  F.cobweb(-9.9, 3.3, 0.1, PI * 0.25, 0.7);

  // ================================================================ DINING ROOM
  P('dining_room');
  F.rug(-5.6, -2.5, 4.6, 2.6, 0, { mat: 'rug' });
  F.table(-5.6, -2.5, 3.4, 1.1, 0.78, 0, { turned: true });
  for (const x of [-6.9, -5.6, -4.3]) { F.chair(x, -3.35, 0); if (x !== -4.3) F.chair(x, -1.65, PI); }
  F.chair(-4.45, -1.2, PI + 0.4, { fallen: true });
  F.chair(-7.65, -2.5, HP); F.chair(-3.55, -2.5, -HP);
  // five places laid (one too many)
  for (const [x, z] of [[-6.9, -2.85], [-5.6, -2.85], [-4.3, -2.85], [-6.9, -2.15], [-5.6, -2.15]]) {
    kit.cyl('ceramic', x, 0.785, z, 0.13, 0.12, 0.015, 14);
    kit.box('chrome', x + 0.17, 0.79, z, 0.015, 0.005, 0.18); kit.box('chrome', x - 0.17, 0.79, z, 0.015, 0.005, 0.18);
    kit.lathe('photo_glass', x + 0.15, 0.785, z + (z > -2.5 ? -0.17 : 0.17), [[0, 0], [0.03, 0], [0.035, 0.1], [0, 0.1]], 8);
  }
  kit.lathe('brass', -5.6, 0.785, -2.5, [[0, 0], [0.09, 0], [0.05, 0.03], [0.02, 0.3], [0.05, 0.33], [0, 0.33]], 10);
  for (const s of [-1, 0, 1]) { kit.rod('brass', [-5.6, 1.05, -2.5], [-5.6 + s * 0.16, 1.15, -2.5], 0.01, 4); F.candle(-5.6 + s * 0.16, 1.15, -2.5, 'dining_room'); }
  F.pendant(-5.6, 2.55, -2.5, 'dining_room', { r: 0.34, intensity: 8 });
  // sideboard + portrait
  kit.push(-5.6, 0, -4.68, 0);
  kit.box('wood_dark', 0, 0.48, 0, 1.9, 0.86, 0.5);
  kit.box('wood_dark', 0, 0.93, 0.02, 2.0, 0.05, 0.56);
  for (let i = 0; i < 3; i++) { kit.box('wood_dark', -0.62 + i * 0.62, 0.48, 0.255, 0.56, 0.7, 0.02); kit.sphere('brass', -0.62 + i * 0.62 + 0.2, 0.62, 0.27, 0.015); }
  kit.box('wood_dark', 0, 1.45, -0.22, 1.9, 0.9, 0.04);
  kit.lathe('brass', -0.6, 0.955, 0, [[0, 0], [0.07, 0], [0.09, 0.12], [0.05, 0.22], [0.06, 0.3], [0, 0.3]], 10);
  kit.lathe('ceramic', 0.55, 0.955, 0, [[0, 0], [0.1, 0], [0.12, 0.06], [0.08, 0.1], [0, 0.1]], 12);
  kit.pop(); F.col(-5.6, -4.68, 2.0, 0.56);
  F.frame(-5.6, 2.45, -4.88, 0.6, 0.75, 0, 'portrait_deuta', { frameMat: 'brass', border: 0.06 });
  F.lantern(-5.2, 0.955, -4.62, 'dining_room', { lit: false });
  // china cabinet (east wall)
  kit.push(-1.8, 0, -4.1, -HP);
  kit.box('wood_dark', 0, 1.0, 0, 0.9, 2.0, 0.4); kit.box('photo_glass', 0, 1.3, 0.205, 0.76, 1.2, 0.01);
  for (let i = 0; i < 4; i++) kit.cyl('ceramic', -0.25 + (i % 2) * 0.5, 0.85 + Math.floor(i / 2) * 0.42, 0.05, 0.11, 0.11, 0.012, 12, { rx: HP - 0.25 });
  kit.pop(); F.col(-1.8, -4.1, 0.9, 0.4, -HP);
  F.decal(-9.88, 2.4, -3.0, 1.1, 1.6, HP, 'drip'); F.decal(-1.6, 2.9, -0.6, 0.8, 1.1, -HP, 'drip');
  F.rubble(-8.6, -0.6, 6, 0.4);

  // ================================================================ PANTRY
  P('pantry');
  for (const y of [0.45, 0.95, 1.45, 1.95]) { kit.box('wood_raw', -8.0, y, -7.75, 3.8, 0.03, 0.42); }
  for (const x of [-9.85, -6.15]) kit.box('wood_raw', x, 1.0, -7.75, 0.04, 2.0, 0.42);
  for (let i = 0; i < 18; i++) { const x = -9.6 + (i % 9) * 0.45 + F.rnd() * 0.1, y = [0.47, 0.97, 1.47, 1.97][Math.min(3, Math.floor(i / 9) * 2 + (i % 2))]; if (F.rnd() < 0.7) kit.lathe('vc_gloss', x, y, -7.72, [[0, 0], [0.06, 0], [0.065, 0.16], [0.04, 0.2], [0.04, 0.23], [0, 0.23]], 8, { color: new THREE.Color().setHSL(0.08 + F.rnd() * 0.1, 0.4, 0.15 + F.rnd() * 0.15) }); else kit.cyl('rust', x, y, -7.72, 0.07, 0.07, 0.18, 8); }
  F.col(-8.0, -7.75, 3.9, 0.45);
  kit.push(-6.45, 0, -6.3, -HP); kit.box('wood_dark', 0, 0.85, 0, 0.8, 1.7, 0.45); kit.box('iron', 0, 1.0, 0.23, 0.66, 1.1, 0.01); kit.pop(); F.col(-6.45, -6.3, 0.8, 0.45, -HP);
  for (let i = 0; i < 3; i++) { kit.lathe('linen', -9.6 + i * 0.44, 0, -5.65 - (i % 2) * 0.3, [[0, 0], [0.2, 0], [0.24, 0.25], [0.2, 0.5], [0.08, 0.6], [0, 0.6]], 8); }
  F.col(-9.12, -5.82, 1.3, 0.7, 0, true);
  F.bareBulb(-8.0, 2.6, -6.5, 'pantry', { intensity: 3 });
  F.cobweb(-9.9, 3.3, -7.9, PI * 0.25, 0.8);

  // ================================================================ STUDY
  P('study');
  F.rug(5.8, 4.0, 3.2, 2.2, 0);
  // desk with drawers, chair, banker's lamp, the letter + ledger
  kit.push(6.0, 0, 4.55, PI);
  kit.box('wood_dark', 0, 0.77, 0, 1.6, 0.05, 0.85);
  for (const s of [-1, 1]) { kit.box('wood_dark', s * 0.55, 0.38, 0, 0.45, 0.74, 0.8); for (let k = 0; k < 3; k++) { kit.box('wood_dark', s * 0.55, 0.15 + k * 0.22, 0.405, 0.4, 0.18, 0.01); kit.box('brass', s * 0.55, 0.17 + k * 0.22, 0.415, 0.08, 0.015, 0.015); } }
  kit.box('leather', 0, 0.797, 0.0, 1.0, 0.005, 0.55);
  kit.pop();
  F.col(6.0, 4.55, 1.6, 0.85, 0, true);
  F.chair(6.0, 3.75, PI + 0.2, { noCol: true });
  F.bankerLamp(6.6, 0.795, 4.75, PI, 'study');
  kit.box('paper', 6.0, 0.805, 4.25, 0.22, 0.004, 0.16, { ry: 0.25 });          // Maa's letter
  kit.box('vc', 5.35, 0.81, 4.45, 0.34, 0.03, 0.26, { ry: -0.15, color: 0x3a1a12 }); // estate ledger
  kit.box('paper', 5.35, 0.827, 4.45, 0.3, 0.004, 0.22, { ry: -0.15 });
  IA('estate_ledger', 5.35, 0.84, 4.45, [0.4, 0.2, 0.35], 'study', { prompt: 'Estate ledger' });
  kit.cyl('vc_gloss', 6.45, 0.8, 4.3, 0.04, 0.035, 0.08, 8, { color: 0x1a1a1a }); // inkwell
  // bookcases + ledgers on the north wall, estate map
  F.bookcase(3.2, 2.2, 1.0, 2.2, 0.36, 0);
  F.bookcase(5.0, 2.2, 1.0, 2.2, 0.36, 0, { gaps: true });
  F.frame(6.85, 1.65, 2.12, 0.8, 0.8, 0, 'estate_map', { border: 0.04 });
  // planter's chair by the east window, a side table with a decanter
  F.planterChair(8.9, 3.0, -2.3);
  F.table(9.5, 4.95, 0.45, 0.45, 0.6, 0);
  kit.lathe('photo_glass', 9.5, 0.6, 4.95, [[0, 0], [0.07, 0], [0.08, 0.12], [0.03, 0.2], [0.02, 0.28], [0, 0.28]], 10);
  // typewriter on a side table by the door, filing cabinet
  F.table(2.2, 5.4, 0.7, 0.5, 0.72, PI);
  kit.push(2.2, 0.72, 5.4, PI); kit.box('lacquer', 0, 0.07, 0, 0.38, 0.12, 0.32); kit.box('lacquer', 0, 0.16, -0.09, 0.42, 0.08, 0.1); kit.box('paper', 0, 0.24, -0.08, 0.22, 0.14, 0.005, { rx: -0.3 }); kit.pop();
  kit.push(9.7, 0, 2.6, -HP); kit.box('steel', 0, 0.68, 0, 0.5, 1.36, 0.6); for (let k = 0; k < 4; k++) kit.box('brass', 0, 0.2 + k * 0.32, 0.305, 0.12, 0.02, 0.02); kit.pop(); F.col(9.7, 2.6, 0.5, 0.6, -HP);
  F.pendant(5.8, 2.75, 3.9, 'study', { intensity: 6, shadeMat: 'shade' });
  F.decal(9.9, 2.6, 5.3, 0.7, 1.2, -HP, 'drip'); F.cobweb(9.9, 3.3, 5.9, -PI * 0.75, 0.6);
  for (let i = 0; i < 6; i++) kit.box('paper', 3.5 + F.rnd() * 1.6, 0.006, 2.8 + F.rnd() * 0.8, 0.21, 0.003, 0.29, { ry: F.rnd() * 3 }); // scattered papers

  // ================================================================ MASTER BEDROOM
  P('master_bedroom');
  F.rug(4.3, -0.6, 2.6, 1.8, 0);
  F.bed(4.2, 0.85, PI, 1.6, 2.1, { posts: 2.2, net: true, cover: 'fabric_red' });
  F.table(2.95, 1.7, 0.45, 0.4, 0.6, PI); F.tableLamp(2.95, 0.6, 1.7, 'master_bedroom', { intensity: 3.5 });
  F.table(5.45, 1.7, 0.45, 0.4, 0.6, PI); kit.lathe('ceramic', 5.45, 0.6, 1.7, [[0, 0], [0.04, 0], [0.045, 0.12], [0, 0.12]], 8);
  F.trunk(4.2, -0.5, PI, { mat: 'wood_dark', w: 1.1, h: 0.42, d: 0.45 });
  F.almirah(8.2, 1.65, 1.15, 2.05, 0.6, PI, { mirror: true });
  F.almirah(1.85, 0.8, 1.0, 1.9, 0.55, HP);
  // dressing table + mirror (north wall z -3, at x 7.1), stool, funeral photo
  kit.push(7.1, 0, -2.75, 0);
  kit.box('wood_dark', 0, 0.38, 0, 1.15, 0.76, 0.45);
  kit.box('wood_dark', 0, 0.78, 0.01, 1.2, 0.04, 0.5);
  for (const s of [-1, 1]) kit.box('wood_dark', s * 0.38, 0.4, 0.23, 0.34, 0.5, 0.01);
  kit.box('wood_dark', 0, 1.45, -0.19, 0.7, 1.15, 0.05);
  kit.box('mirror', 0, 1.45, -0.16, 0.6, 1.02, 0.01);
  for (const s of [-1, 1]) { kit.box('wood_dark', s * 0.52, 1.25, -0.12, 0.32, 0.8, 0.03, { ry: s * 0.5 }); kit.box('mirror', s * 0.52, 1.25, -0.1, 0.27, 0.7, 0.005, { ry: s * 0.5 }); }
  for (let i = 0; i < 5; i++) kit.lathe('vc_gloss', -0.4 + i * 0.12, 0.8, 0.05 + (i % 2) * 0.08, [[0, 0], [0.025, 0], [0.03, 0.06], [0.01, 0.09], [0.012, 0.11], [0, 0.11]], 8, { color: new THREE.Color().setHSL(i * 0.15, 0.3, 0.3) });
  kit.box('vc', 0.15, 0.81, 0.1, 0.22, 0.02, 0.06, { color: 0x2a1a10 }); // comb
  kit.pop();
  F.col(7.1, -2.75, 1.2, 0.5);
  F.frame(7.55, 0.95, -2.7, 0.14, 0.18, -0.35, 'photo_couple', { frameMat: 'lacquer', border: 0.02, tilt: -0.15 });
  IA('photo_funeral', 7.55, 0.9, -2.66, [0.22, 0.25, 0.22], 'master_bedroom', { prompt: 'Photograph' });
  kit.cyl('fabric_red', 7.1, 0, -2.1, 0.2, 0.2, 0.45, 12);
  // prayer shelf (brass sorai, diya), rocking chair, a mekhela over the chair
  kit.push(9.85, 1.3, 1.85, -HP);
  kit.box('wood_dark', 0, 0, 0.1, 0.5, 0.03, 0.22);
  kit.lathe('brass', -0.12, 0.015, 0.1, [[0, 0], [0.05, 0], [0.06, 0.04], [0.03, 0.08], [0.06, 0.12], [0, 0.12]], 10);
  kit.lathe('clay', 0.1, 0.015, 0.1, [[0, 0], [0.03, 0], [0.04, 0.02], [0, 0.02]], 8);
  kit.pop();
  kit.push(9.0, 0, -0.4, -2.3);
  for (const s of [-1, 1]) { kit.cyl('wood_dark', s * 0.25, 0.04, 0, 0.42, 0.42, 0.03, 16, { rz: HP, t0: PI * 0.9, tl: PI * 0.45 }); kit.box('wood_dark', s * 0.25, 0.5, -0.15, 0.04, 0.95, 0.04, { rx: -0.15 }); kit.box('wood_dark', s * 0.25, 0.42, 0.15, 0.04, 0.42, 0.04); }
  kit.box('cane', 0, 0.44, 0, 0.5, 0.03, 0.45); kit.box('cane', 0, 0.75, -0.22, 0.48, 0.6, 0.02, { rx: -0.2 });
  kit.box('fabric_green', 0.05, 0.8, -0.18, 0.5, 0.75, 0.03, { rx: -0.2, rz: 0.1 });
  kit.pop(); F.col(9.0, -0.4, 0.6, 0.8, -2.3, true);
  const bedCurtain = (z) => { kit.push(9.85, 0, z, -HP); for (const s of [-1, 1]) for (let k = 0; k < 2; k++) kit.box('fabric_dark', s * (0.68 + k * 0.08), 1.3, 0.1 + k * 0.02, 0.09, 2.6, 0.03); kit.box('brass', 0, 2.65, 0.11, 1.8, 0.02, 0.02); kit.pop(); };
  bedCurtain(-1.6); bedCurtain(0.9);
  F.decal(4.2, 3.39, 0.2, 1.8, 1.6, 0, 'drip', { rx: HP }); F.decal(1.6, 2.7, 1.0, 1.0, 1.3, HP, 'drip');
  F.cobweb(9.9, 3.3, -2.9, -PI * 0.25, 0.7);

  // ================================================================ NURSERY (variants)
  P('nursery');
  kit.push(6.9, 0, -3.35, PI);
  kit.box('wood', 0, 0.38, 0, 0.95, 0.76, 0.45); for (let k = 0; k < 3; k++) kit.box('wood', 0, 0.14 + k * 0.22, 0.23, 0.88, 0.19, 0.01);
  kit.pop(); F.col(6.9, -3.35, 0.95, 0.45);
  F.cobweb(3.4, 3.3, -7.9, PI * 0.25, 0.5);
  // ---- default: sheeted, closed up
  V('nursery', 'default', 'nursery');
  F.bed(4.0, -5.3, HP, 0.9, 1.7, { h: 0.42, sheet: true });
  kit.geo('dustsheet', drapeGeo(0.8, 0.9, 0.7, 1.2, 25), 6.8, 0.45, -7.4, {});
  F.trunk(6.6, -5.2, -HP, { w: 0.7, h: 0.38, d: 0.4 });
  // ---- Heir: 1994, warm, alive
  V('nursery', 'heir1994', 'nursery');
  F.bed(4.0, -5.3, HP, 0.9, 1.7, { h: 0.42, cover: 'fabric_green', posts: 1.6, net: true });
  F.bed(6.9, -6.6, -HP, 0.85, 1.5, { h: 0.42, cover: 'fabric_red' });
  F.rug(5.4, -5.8, 1.8, 1.2, 0);
  kit.push(5.9, 0, -4.6, 0.6);
  for (const s of [-1, 1]) kit.cyl('wood_raw', s * 0.18, 0.0, 0, 0.75, 0.75, 0.04, 16, { rz: HP, ry: HP, t0: PI * 0.75, tl: PI * 0.5 });
  kit.box('vc', 0, 0.52, 0, 0.22, 0.24, 0.62, { color: 0xd8cbb0 }); kit.box('vc', 0, 0.72, 0.3, 0.14, 0.28, 0.18, { rx: -0.5, color: 0xd8cbb0 }); kit.box('vc', 0, 0.54, -0.33, 0.06, 0.3, 0.08, { rx: 0.5, color: 0x2a1a10 });
  for (const s of [-1, 1]) for (const z of [-0.22, 0.22]) kit.rod('wood_raw', [s * 0.08, 0.42, z], [s * 0.18, 0.1, z * 1.6], 0.02, 5);
  kit.pop();
  kit.box('vc_gloss', 4.9, 0.06, -6.2, 0.2, 0.1, 0.12, { color: 0x8a1a1a }); kit.box('vc_gloss', 5.12, 0.06, -6.2, 0.2, 0.1, 0.12, { color: 0x1a3a8a });
  kit.sphere('vc_gloss', 6.2, 0.08, -5.4, 0.08, { color: 0xc8a020 });
  kit.box('wood_raw', 3.45, 0.45, -7.6, 0.08, 0.9, 0.12, { rz: 0.15 });
  F.decal(7.48, 1.35, -5.7, 0.42, 0.42, -HP, 'draw_family', { mat: 'atlas' });
  F.decal(7.48, 1.3, -6.3, 0.38, 0.38, -HP, 'draw_house', { mat: 'atlas', rz: 0.05 });
  F.decal(7.48, 1.75, -6.0, 0.32, 0.32, -HP, 'draw_frog', { mat: 'atlas', rz: -0.08 });
  IA('rintu_drawings', 7.42, 1.45, -6.0, [0.12, 0.8, 1.0], 'nursery', { prompt: "Rintu's drawings", visibleTo: 'heir' });
  kit.push(6.9, 0.77, -3.5, PI); kit.box('wood', 0, 0.05, 0, 0.2, 0.1, 0.14); kit.box('vc_gloss', 0, 0.105, 0, 0.21, 0.015, 0.15, { color: 0x6a1a2a }); kit.cyl('brass', 0.12, 0.05, 0, 0.008, 0.008, 0.04, 6, { rz: HP }); kit.pop();
  const nl = F.tableLamp(6.6, 0.77, -3.4, 'nursery', { intensity: 4.5, color: 0xffb070 });
  ctx.lampVariant(nl, 'nursery', 'heir1994'); nl.mains = false;
  // ---- Spouse: empty, water-stained, small wet hands on the walls
  V('nursery', 'spouseEmpty', 'nursery');
  F.puddle(5.2, -6.0, 1.3, 0.9); F.puddle(4.1, -4.4, 0.5, 0.4); F.puddle(6.6, -7.3, 0.6, 0.4);
  for (let i = 0; i < 9; i++) F.decal(3.32, 0.4 + F.rnd() * 1.1, -4.2 - F.rnd() * 3.4, 0.14, 0.14, HP, 'handprint', { rz: (F.rnd() - 0.5) * 0.8 });
  for (let i = 0; i < 6; i++) F.decal(4.0 + F.rnd() * 3, 0.5 + F.rnd() * 0.9, -7.88, 0.14, 0.14, 0, 'handprint', { rz: (F.rnd() - 0.5) * 0.8 });
  F.decal(3.33, 2.3, -5.5, 2.0, 2.0, HP, 'drip'); F.decal(5.4, 2.4, -7.88, 2.4, 1.8, 0, 'drip');
  kit.push(7.15, 0, -7.65, 2.4); F.chair(0, 0, 0, { noCol: true }); kit.pop();
  F.decal(3.34, 1.25, -4.75, 0.36, 0.36, HP, 'draw_melody', { mat: 'atlas', rz: 0.04 });
  F.decal(3.34, 1.2, -5.5, 0.34, 0.34, HP, 'draw_house', { mat: 'atlas', rz: -0.05 });
  F.decal(3.34, 1.22, -6.45, 0.36, 0.36, HP, 'draw_well', { mat: 'atlas', rz: 0.06 });
  IA('drawing_melody', 3.4, 1.25, -4.75, [0.12, 0.45, 0.45], 'nursery', { prompt: 'A drawing', visibleTo: 'spouse' });
  IA('drawing_well', 3.4, 1.22, -6.45, [0.12, 0.45, 0.45], 'nursery', { prompt: 'A drawing', visibleTo: 'spouse' });
  P('nursery');

  // ================================================================ BATHROOM
  P('bathroom');
  kit.push(8.45, 0, -6.9, 0);
  kit.lathe('ceramic', 0, 0.12, 0, [[0.0, 0], [0.3, 0], [0.36, 0.25], [0.38, 0.48], [0.4, 0.5], [0.34, 0.5], [0.32, 0.12], [0, 0.12]], 18, { sz: 2.1 });
  for (const s of [-1, 1]) for (const z of [-0.55, 0.55]) kit.lathe('brass', s * 0.26, 0, z, [[0.04, 0], [0.05, 0.04], [0.03, 0.1], [0.04, 0.14], [0, 0.14]], 6);
  kit.lathe('puddle', 0, 0.2, 0, [[0, 0], [0.3, 0], [0, 0]], 14, { sz: 2.0 });
  kit.rod('brass', [0, 0.62, -0.8], [0, 0.78, -0.86], 0.015); kit.rod('brass', [0, 0.78, -0.86], [0, 0.72, -0.7], 0.012);
  kit.pop(); F.col(8.45, -6.9, 0.8, 1.65);
  kit.lathe('ceramic', 7.85, 0, -4.4, [[0, 0], [0.12, 0], [0.08, 0.1], [0.07, 0.65], [0.25, 0.78], [0.28, 0.85], [0.2, 0.85], [0, 0.7]], 14);
  F.frame(7.52, 1.5, -4.4, 0.45, 0.55, HP, null, { frameMat: 'wood_dark', border: 0.03 }); kit.box('mirror', 7.54, 1.5, -4.4, 0.01, 0.52, 0.42);
  F.col(7.85, -4.4, 0.55, 0.5, 0, true);
  kit.push(9.7, 0, -4.0, -HP);
  kit.lathe('ceramic', 0, 0, 0, [[0, 0], [0.16, 0], [0.12, 0.2], [0.2, 0.38], [0.22, 0.42], [0, 0.42]], 12, { sz: 1.3 });
  kit.box('wood_dark', 0, 0.43, 0.02, 0.42, 0.03, 0.5);
  kit.box('iron', 0, 2.2, -0.15, 0.45, 0.3, 0.2); kit.rod('iron', [0, 2.05, -0.12], [0, 0.45, -0.18], 0.02); kit.rod('steel', [0.18, 2.05, -0.05], [0.2, 1.4, -0.02], 0.004, 3);
  kit.pop(); F.col(9.7, -4.0, 0.5, 0.6, -HP, true);
  kit.cyl('copper', 9.75, 1.6, -5.9, 0.18, 0.18, 0.6, 12); kit.rod('copper', [9.75, 1.6, -5.9], [9.75, 1.0, -6.3], 0.02);
  F.bucket(9.5, -5.2, 0, { mat: 'brass', water: true });
  kit.lathe('brass', 9.2, 0, -5.05, [[0, 0], [0.05, 0], [0.06, 0.08], [0.04, 0.12], [0, 0.12]], 8);
  F.bareBulb(8.75, 2.75, -5.4, 'bathroom', { intensity: 4 });
  F.decal(9.92, 1.4, -7.0, 1.4, 1.8, -HP, 'drip'); F.decal(8.75, 0.9, -7.92, 1.6, 1.2, 0, 'drip');
  F.puddle(8.9, -5.6, 0.6, 0.45);

  // ================================================================ LOCKED ROOM (variants)
  P('locked_room');
  F.cobweb(-5.9, 3.3, -7.9, PI * 0.25, 0.9); F.cobweb(-1.6, 3.3, -7.9, -PI * 0.25, 0.7);
  V('locked_room', 'closed', 'locked_room');
  F.bed(-4.6, -7.0, HP, 1.0, 1.9, { h: 0.45, sheet: true });
  kit.geo('dustsheet', drapeGeo(0.9, 1.2, 0.5, 1.2, 32), -2.3, 0.6, -7.55, {});
  kit.geo('dustsheet', drapeGeo(0.8, 0.9, 0.6, 1.2, 39), -5.4, 0.45, -5.6, {});
  // ---- heir: Moyna's childhood room, Maa's box on the bed, a warm lamp
  V('locked_room', 'heir', 'locked_room');
  F.bed(-4.7, -6.9, HP, 1.0, 1.9, { h: 0.45, cover: 'fabric_green', posts: 1.7, net: true });
  F.rug(-3.6, -6.4, 1.6, 1.1, 0);
  kit.push(-4.55, 0.62, -6.6, 0.2); kit.box('wood', 0, 0.07, 0, 0.36, 0.14, 0.26); kit.box('brass', 0, 0.145, 0, 0.37, 0.012, 0.27); kit.box('brass', 0, 0.07, 0.132, 0.05, 0.05, 0.01); kit.pop();
  IA('maa_box', -4.55, 0.75, -6.6, [0.45, 0.3, 0.4], 'locked_room', { prompt: 'The box', visibleTo: 'heir' });
  F.table(-5.6, -5.5, 0.5, 0.45, 0.62, 0);
  const hl = F.tableLamp(-5.6, 0.62, -5.5, 'locked_room', { intensity: 3.2 }); ctx.lampVariant(hl, 'locked_room', 'heir'); hl.mains = false;
  F.decal(-1.6, 1.3, -7.3, 0.38, 0.38, -HP, 'draw_family', { mat: 'atlas' });
  kit.box('vc_gloss', -2.4, 0.06, -6.0, 0.2, 0.1, 0.12, { color: 0x8a1a1a });
  // ---- spouse: wedding chairs all facing the door, a coat on a hook
  V('locked_room', 'spouse', 'locked_room');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) F.chair(-5.3 + r * 0.95, -7.5 + c * 0.75, HP + (F.rnd() - 0.5) * 0.06, { noCol: true, mat: 'wood_grey' });
  kit.box('linen', -3.4, 0.5, -5.25, 0.3, 0.006, 0.2, { ry: 0.3 });
  IA('place_card', -3.4, 0.52, -5.35, [0.35, 0.2, 0.35], 'locked_room', { prompt: 'A place card', visibleTo: 'spouse' });
  kit.push(-5.9, 0, -5.5, HP); kit.rod('brass', [0, 2.0, 0], [0, 2.0, 0.12], 0.012);
  kit.lathe('oilskin', 0, 0.3, 0.14, [[0.0, 1.62], [0.18, 1.58], [0.24, 1.48], [0.25, 1.1], [0.27, 0.7], [0.3, 0.25], [0.32, 0.0]], 12, { sz: 0.55 });
  kit.pop();
  F.decal(-3.75, 1.6, -7.88, 1.3, 1.5, 0, 'drip');

  buildProps2(ctx);
}
