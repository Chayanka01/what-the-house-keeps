// Room dressing, part 2: verandah, courtyard, covered passage, cookhouse, the lower level (lower hall,
// godown, servants' rooms, generator room, flood room), the attic, the two memory pockets, and the
// mechanisms GAMEPLAY drives through variants / world API: grandfather clock (ctx.clock: hands,
// pendulum), study safe, ceramic fuse, dumbwaiter, generator flywheels, nursery floorboard, the drowned
// pendulum, and the Mourner's scratched warnings (text from G.story, per role).
import * as THREE from 'three';
import { drapeGeo } from './geom.js';

const PI = Math.PI, HP = Math.PI / 2;
const LY = -3.2;          // lower level floor
const FY = -3.55;         // flood room floor
const AY = 3.6;           // attic floor

export function buildProps2(ctx) {
  const { kit, F, P, V, IA, mats, G, atlas } = ctx;
  const R = F.rnd;
  const hook = (fn) => ctx.variantHooks.push(fn);

  // ================================================================ VERANDAH
  F.level('main', 0);
  P('verandah');
  // the brass urli planter by the door (the spare key is under it)
  kit.push(2.15, 0, 7.55, 0);
  kit.lathe('wood_dark', 0, 0, 0, [[0, 0], [0.2, 0], [0.16, 0.06], [0.12, 0.16], [0.18, 0.2], [0, 0.2]], 10);
  kit.lathe('brass', 0, 0.2, 0, [[0, 0], [0.18, 0], [0.32, 0.05], [0.4, 0.12], [0.42, 0.16], [0.39, 0.16], [0.3, 0.08], [0, 0.04]], 20);
  kit.cyl('puddle', 0, 0.3, 0, 0.36, 0.36, 0.01, 18); // rainwater in the bowl
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + R(); kit.box('vc', Math.cos(a) * 0.2, 0.32, Math.sin(a) * 0.2, 0.09, 0.005, 0.05, { ry: a, color: 0x7a2a18 }); } // floating marigold petals
  for (let i = 0; i < 3; i++) { const a = i * 2.1; kit.rod('fabric_green', [Math.cos(a) * 0.05, 0.3, Math.sin(a) * 0.05], [Math.cos(a) * 0.12, 0.55 + R() * 0.15, Math.sin(a) * 0.12], 0.008, 3); }
  kit.pop();
  F.col(2.15, 7.55, 0.8, 0.8, 0, true);
  // cane chairs + low table to the west of the door, the planter's chair to the east
  F.caneChair(-3.4, 7.75, PI + 0.35, { cushion: 'fabric_green' });
  F.caneChair(-5.0, 7.7, PI - 0.3, { cushion: 'fabric_red' });
  F.table(-4.2, 8.15, 0.6, 0.45, 0.45, 0);
  kit.cyl('vc_gloss', -4.05, 0.45, 8.1, 0.045, 0.04, 0.09, 10, { color: 0xd8d0c0 });
  kit.box('vc', -4.35, 0.46, 8.2, 0.24, 0.02, 0.3, { ry: 0.4, color: 0x6a6252 }); // a sodden newspaper
  F.planterChair(6.4, 7.6, PI + 0.4);
  F.caneChair(8.0, 7.75, PI - 0.2);
  // shoe rack, gumboots, an umbrella by the door
  kit.push(-1.25, 0, 6.47, 0);
  kit.box('wood_dark', 0, 0.22, 0, 0.6, 0.04, 0.3); kit.box('wood_dark', 0, 0.02, 0, 0.6, 0.04, 0.3);
  for (const s of [-1, 1]) kit.box('wood_dark', s * 0.28, 0.12, 0, 0.04, 0.24, 0.3);
  for (let i = 0; i < 3; i++) kit.box('rubber', -0.18 + i * 0.16, 0.08, 0.02, 0.1, 0.06, 0.26);
  kit.pop();
  for (const [x, ry] of [[-1.75, 0.2], [-1.62, -0.3]]) { kit.push(x, 0, 6.62, ry); kit.box('rubber', 0, 0.2, 0, 0.11, 0.4, 0.12); kit.box('rubber', 0, 0.04, 0.07, 0.11, 0.08, 0.26); kit.pop(); }
  kit.rod('fabric_dark', [1.2, 0.02, 6.5], [1.32, 0.95, 6.33], 0.035, 6); kit.rod('wood_dark', [1.32, 0.95, 6.33], [1.36, 1.05, 6.3], 0.012, 4);
  // potted plants on the balustrade + floor pots
  for (const x of [-10.5, -7.0, 4.0, 10.2]) {
    kit.lathe('clay', x, 0.78, 8.95, [[0, 0], [0.1, 0], [0.14, 0.2], [0.15, 0.22], [0, 0.22]], 10);
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + R(); kit.rod('foliage_dark', [x, 0.98, 8.95], [x + Math.cos(a) * 0.25, 1.15 + R() * 0.2, 8.95 + Math.sin(a) * 0.25], 0.02, 3); }
  }
  for (const [x, z] of [[-11.4, 6.7], [12.0, 5.6], [12.0, -7.4]]) {
    kit.lathe('clay', x, 0, z, [[0, 0], [0.16, 0], [0.24, 0.45], [0.26, 0.48], [0, 0.48]], 12);
    for (let k = 0; k < 9; k++) { const a = k * 0.7 + R(); kit.rod('foliage_dark', [x, 0.45, z], [x + Math.cos(a) * 0.5, 0.95 + R() * 0.6, z + Math.sin(a) * 0.5], 0.03, 3); }
    F.col(x, z, 0.5, 0.5, 0, true);
  }
  // east verandah: a long bench, a bicycle against the wall, a hurricane lantern on a hook
  F.table(10.55, 0.5, 0.4, 1.8, 0.45, 0, { mat: 'wood_grey', turned: false });
  kit.push(10.45, 0, -3.2, 0); // bicycle (black roadster), leaning on the wall
  for (const z of [-0.52, 0.52]) { kit.cyl('rubber', 0, 0.35, z, 0.34, 0.34, 0.03, 18, { rz: HP, open: true }); kit.cyl('steel', 0, 0.35, z, 0.02, 0.02, 0.06, 6, { rz: HP }); }
  kit.rod('iron', [0, 0.35, -0.52], [0, 0.85, -0.05], 0.018); kit.rod('iron', [0, 0.35, 0.52], [0, 0.8, 0.35], 0.018);
  kit.rod('iron', [0, 0.85, -0.05], [0, 0.82, 0.38], 0.018); kit.rod('iron', [0, 0.4, 0.05], [0, 0.85, -0.05], 0.018); kit.rod('iron', [0, 0.4, 0.05], [0, 0.82, 0.38], 0.018);
  kit.box('leather_brown', 0, 0.9, -0.08, 0.1, 0.04, 0.2); kit.rod('iron', [-0.25, 1.02, 0.45], [0.25, 1.02, 0.45], 0.012);
  kit.pop(); F.col(10.45, -3.2, 0.3, 1.3, 0, true);
  // the door lamp (mains) and a dead bracket lamp on the east side
  F.wallLamp(-1.15, 2.25, 6.27, 0, 'verandah', { intensity: 7, distance: 9 });
  F.wallLamp(10.27, 2.25, -1.0, HP, 'verandah', { intensity: 5, distance: 8 });
  // decay: blown-in leaves, a puddle where the roof leaks, bird droppings, cobwebs
  for (let i = 0; i < 30; i++) kit.box('vc', -11 + R() * 23, 0.006, 6.3 + R() * 2.6, 0.06 + R() * 0.05, 0.004, 0.09, { ry: R() * 3, color: R() < 0.5 ? 0x3a2a14 : 0x4a3a1a });
  for (let i = 0; i < 12; i++) kit.box('vc', 10.3 + R() * 2.1, 0.006, -7.8 + R() * 13.5, 0.06, 0.004, 0.09, { ry: R() * 3, color: 0x3a2a14 });
  F.puddle(-6.5, 8.6, 0.9, 0.35); F.puddle(5.2, 8.55, 1.2, 0.3); F.puddle(12.1, -3.5, 0.3, 1.1);
  F.cobweb(-11.9, 2.95, 6.2, PI * 0.75, 0.7); F.cobweb(12.45, 2.8, -7.9, -PI * 0.25, 0.6);
  // CHAIGURI T.E. sign on the gatepost side of the verandah steps
  F.frame(-2.6, 1.6, 6.28, 0.7, 0.35, 0, 'sign', { frameMat: 'wood_dark', border: 0.03 });

  // ================================================================ COURTYARD
  P('courtyard');
  // the swing tree (ghost_24 stands under it)
  kit.push(-8.3, 0, -15.6, 0);
  kit.lathe('bark', 0, 0, 0, [[0.55, 0], [0.42, 0.3], [0.34, 1.2], [0.3, 2.4], [0.24, 3.4], [0, 3.6]], 12, { span: 2 });
  const branches = [[[0, 2.6, 0], [1.9, 3.9, 2.6], 0.14], [[0, 3.2, 0], [-1.2, 5.2, 0.8], 0.12], [[0, 3.0, 0], [0.9, 5.0, -1.6], 0.11], [[1.9, 3.9, 2.6], [2.8, 4.4, 4.2], 0.08], [[-1.2, 5.2, 0.8], [-2.2, 6.0, 2.0], 0.06]];
  for (const [a, b, r] of branches) kit.rod('bark', a, b, r, 7);
  for (const [x, y, z, s] of [[1.6, 4.6, 2.8, 1.5], [2.8, 4.9, 4.3, 1.2], [-1.4, 5.7, 1.0, 1.6], [0.8, 5.5, -1.6, 1.4], [-2.2, 6.3, 2.1, 1.1], [0.2, 6.0, 0.6, 1.7]]) kit.sphere('foliage_dark', x, y, z, s, { sy: 0.6, ws: 9, hs: 6 });
  // the swing: two ropes and a plank, hanging dead still
  for (const s of [-1, 1]) kit.rod('fabric_dark', [2.2 + s * 0.28, 4.05, 3.0], [2.2 + s * 0.28, 0.55, 3.0], 0.012, 4);
  kit.box('wood_grey', 2.2, 0.55, 3.0, 0.75, 0.04, 0.24);
  kit.pop(); F.col(-8.3, -15.6, 1.1, 1.1);
  // tulsi platform (bhetibari) in the middle of the yard
  kit.push(-1.5, 0, -13.2, 0.0);
  kit.boxB('plaster', 0, 0, 0, 0.7, 0.75, 0.7); kit.boxB('plinth', 0, 0.75, 0, 0.8, 0.06, 0.8);
  kit.lathe('clay', 0, 0.81, 0, [[0, 0], [0.18, 0], [0.22, 0.2], [0, 0.2]], 10);
  for (let k = 0; k < 8; k++) { const a = k * 0.8; kit.rod('foliage_dark', [0, 1.0, 0], [Math.cos(a) * 0.18, 1.3 + R() * 0.15, Math.sin(a) * 0.18], 0.012, 3); }
  kit.lathe('clay', 0.25, 0.81, 0.25, [[0, 0], [0.03, 0], [0.04, 0.02], [0, 0.02]], 8); // a dead diya
  kit.pop(); F.col(-1.5, -13.2, 0.8, 0.8);
  // clothes line with sheets left out in the rain
  for (const x of [-4.6, 2.4]) { kit.rod('wood_grey', [x, 0, -10.6], [x, 2.15, -10.6], 0.04, 6); F.col(x, -10.6, 0.15, 0.15); }
  kit.rod('fabric_dark', [-4.6, 2.05, -10.6], [2.4, 2.05, -10.6], 0.006, 3);
  for (const [x, w, h, col] of [[-3.6, 1.3, 1.55, 0xa49e90], [-1.95, 1.5, 1.7, 0x9a9484], [-0.6, 0.55, 1.0, 0x6a1c14], [0.5, 0.45, 0.85, 0x4a4a58], [1.55, 1.1, 1.45, 0xa09a8c]]) {
    kit.geo('linen', F.clothGeo(w, h, { folds: 2 + w * 2, depth: 0.05, belly: 0.04, sag: 0.02 }), x, 2.04, -10.6, { color: col, ry: (R() - 0.5) * 0.1 });
    kit.geo('linen', F.clothGeo(w, 0.1, { folds: 2, depth: 0.01 }).rotateX(Math.PI), x, 2.04, -10.6, { color: col }); // fold over the line
  }
  // washing stone, brass pots and buckets by the well
  kit.boxB('stone', 6.1, 0, -14.4, 0.8, 0.18, 0.5, { ry: 0.3 }); F.col(6.1, -14.4, 0.8, 0.6, 0.3, true);
  kit.lathe('brass', 6.0, 0.18, -14.3, [[0, 0], [0.08, 0], [0.12, 0.08], [0.06, 0.18], [0.06, 0.22], [0, 0.22]], 12);
  F.bucket(5.6, -13.8, 0, { water: true }); F.bucket(2.6, -16.6, 0, { mat: 'iron' });
  kit.lathe('clay', 2.3, 0, -15.6, [[0, 0], [0.14, 0], [0.22, 0.2], [0.16, 0.38], [0.08, 0.42], [0.09, 0.46], [0, 0.46]], 12);
  // a broken handcart against the back wall, firewood under a tin sheet, potted plants
  kit.push(9.4, 0, -12.0, -HP);
  kit.box('wood_grey', 0, 0.55, 0, 1.5, 0.05, 0.8, { rx: 0.2 }); for (const s of [-1, 1]) kit.cyl('wood_dark', s * 0.45, 0.45, 0, 0.45, 0.45, 0.06, 14, { rz: HP, open: false });
  kit.pop(); F.col(9.4, -12.0, 0.9, 1.5);
  for (let i = 0; i < 14; i++) kit.cyl('bark', -5.2 + R() * 0.2, 0.08 + (i % 4) * 0.13, -17.6, 0.06, 0.06, 1.1, 6, { rz: HP, ry: (R() - 0.5) * 0.2 });
  kit.box('tin', -4.6, 0.75, -17.55, 1.6, 0.02, 0.8, { rx: 0.25 }); F.col(-5.0, -17.55, 1.6, 0.6);
  for (const [x, z] of [[9.5, -9.0], [9.5, -15.0], [-9.4, -9.0]]) { kit.lathe('clay', x, 0, z, [[0, 0], [0.16, 0], [0.24, 0.42], [0.26, 0.45], [0, 0.45]], 10); for (let k = 0; k < 7; k++) { const a = k * 0.9 + R(); kit.rod('foliage_dark', [x, 0.42, z], [x + Math.cos(a) * 0.4, 0.8 + R() * 0.5, z + Math.sin(a) * 0.4], 0.025, 3); } F.col(x, z, 0.5, 0.5, 0, true); }
  // lamps over the back door and the cookhouse yard door
  F.wallLamp(0.6, 2.55, -8.27, PI, 'courtyard', { intensity: 6, distance: 9 });
  F.wallLamp(-8.0, 2.35, -17.73, 0, 'courtyard', { intensity: 4.5, distance: 7 });
  // decay
  for (let i = 0; i < 26; i++) kit.box('vc', -9.5 + R() * 19, 0.006, -17.5 + R() * 9, 0.07, 0.004, 0.1, { ry: R() * 3, color: R() < 0.5 ? 0x2a2210 : 0x3e3418 });

  // ================================================================ PASSAGE (covered, open sides)
  P('passage');
  F.table(-10.32, -6.6, 1.6, 0.38, 0.45, HP, { mat: 'wood_grey', turned: false }); // a bench against the dining wall
  for (const z of [-14.6, -15.1]) kit.lathe('clay', -10.3, 0, z, [[0, 0], [0.12, 0], [0.22, 0.18], [0.2, 0.36], [0.09, 0.44], [0.1, 0.5], [0, 0.5]], 12); // water matkas
  F.col(-10.3, -14.85, 0.5, 1.0, 0, true);
  kit.boxB('wood_dark', -10.3, 0, -14.85, 0.5, 0.02, 1.0);
  F.bucket(-12.0, -9.2, 0, { mat: 'iron', water: true });
  kit.rod('wood_grey', [-12.1, 0.02, -15.6], [-12.2, 1.4, -15.9], 0.02, 5); for (let k = 0; k < 9; k++) kit.rod('bark', [-12.1, 0.3, -15.6], [-12.05 + (R() - 0.5) * 0.3, 0.02, -15.55 + (R() - 0.5) * 0.3], 0.006, 3); // a broom
  // hurricane lantern hanging from the beam (kerosene: still burning when the power dies)
  kit.rod('iron', [-11.2, 2.75, -11.0], [-11.2, 2.15, -11.0], 0.005, 3);
  F.lantern(-11.2, 1.85, -11.0, 'passage', { intensity: 3.0, distance: 7 });
  F.bareBulb(-11.25, 2.45, -5.0, 'passage', { intensity: 3.5, ceil: 2.85 });
  for (let i = 0; i < 18; i++) kit.box('vc', -12.3 + R() * 2.2, 0.006, -17.8 + R() * 14.5, 0.06, 0.004, 0.09, { ry: R() * 3, color: 0x3a2a14 });
  F.puddle(-11.8, -12.8, 0.4, 0.9);

  // ================================================================ KITCHEN (cookhouse)
  P('kitchen');
  // mud-and-brick chulha under the flue, blackened, cold
  kit.push(-11.9, 0, -23.45, 0);
  kit.boxB('brick', 0, 0, 0, 1.5, 0.7, 0.9);
  kit.boxB('plaster_soot', 0, 0.7, 0, 1.55, 0.05, 0.95);
  for (const s of [-1, 1]) { kit.cyl('black', s * 0.38, 0.73, 0.05, 0.16, 0.16, 0.01, 14); kit.cyl('iron', s * 0.38, 0.74, 0.05, 0.2, 0.2, 0.03, 14, { open: true }); }
  kit.box('black', 0, 0.28, 0.452, 0.4, 0.3, 0.01);
  kit.boxB('plaster_soot', 0, 0.75, -0.3, 0.9, 2.3, 0.3); // hood/flue against the wall
  kit.lathe('iron', -0.38, 0.75, 0.05, [[0, 0], [0.14, 0], [0.2, 0.1], [0.22, 0.12], [0, 0.12]], 14); // kadai
  kit.lathe('copper', 0.38, 0.75, 0.05, [[0, 0], [0.12, 0], [0.14, 0.18], [0.13, 0.2], [0, 0.2]], 12);
  kit.pop(); F.col(-11.9, -23.45, 1.6, 1.0);
  for (let i = 0; i < 12; i++) kit.cyl('bark', -10.7, 0.06 + (i % 3) * 0.12, -23.7 + Math.floor(i / 3) * 0.13, 0.055, 0.06, 0.6, 6, { rz: HP, ry: HP + (R() - 0.5) * 0.2 });
  F.col(-10.7, -23.5, 0.65, 0.6, 0, true);
  // work table with a grinding stone, vegetables gone to rot, a sieve
  F.table(-9.0, -21.0, 1.6, 0.8, 0.78, 0, { mat: 'wood_raw', turned: false });
  kit.box('stone', -9.4, 0.81, -21.0, 0.4, 0.06, 0.3); kit.cyl('stone', -9.4, 0.84, -21.0, 0.05, 0.05, 0.3, 8, { rz: HP });
  for (let i = 0; i < 6; i++) kit.sphere('vc', -8.6 + R() * 0.5, 0.82, -21.2 + R() * 0.4, 0.04 + R() * 0.03, { color: R() < 0.5 ? 0x3a2a10 : 0x2a3010 });
  kit.cyl('cane', -8.4, 0.78, -20.8, 0.2, 0.18, 0.06, 14, { open: true });
  // shelves on the west wall: brass and enamel ware, the radio, Budhni's prayer card
  F.shelf(-12.8, 1.3, -22.7, 1.2, HP, 5); F.shelf(-12.8, 1.8, -22.7, 1.2, HP, 4);
  F.shelf(-12.8, 1.0, -19.4, 1.1, HP, 2);
  kit.push(-12.72, 1.015, -19.5, HP); // Murphy-style valve radio
  kit.box('wood_dark', 0, 0.14, 0, 0.42, 0.28, 0.2); kit.box('fabric_dark', -0.07, 0.15, 0.101, 0.22, 0.2, 0.005);
  kit.plane('atlas', 0.13, 0.16, 0.102, 0.1, 0.1, { uv: atlas.uv('dial') }); for (const y of [0.06, 0.24]) kit.cyl('lacquer', 0.13, y - 0.02, 0.11, 0.02, 0.02, 0.03, 8, { rx: HP });
  kit.pop();
  kit.push(-12.86, 1.45, -22.35, HP); kit.plane('atlas', 0, 0, 0.01, 0.09, 0.13, { uv: atlas.uv('photo_budhni'), rz: 0.08 }); kit.pop();
  IA('budhni_card', -12.82, 1.45, -22.35, [0.15, 0.25, 0.25], 'kitchen', { prompt: 'A prayer card' });
  // brass pots hanging on a rail along the south wall, the water drum, sacks
  kit.rod('iron', [-10.6, 2.0, -23.82], [-6.4, 2.0, -23.82], 0.012, 4);
  for (let i = 0; i < 6; i++) { const x = -10.3 + i * 0.7; kit.rod('iron', [x, 2.0, -23.82], [x, 1.86, -23.8], 0.004, 3); kit.lathe(i % 2 ? 'brass' : 'copper', x, 1.55, -23.78, [[0, 0], [0.1, 0], [0.14, 0.15], [0.12, 0.28], [0.08, 0.3], [0, 0.3]], 12); }
  kit.cyl('rust', -6.5, 0, -22.6, 0.3, 0.3, 0.9, 14); kit.cyl('wood_grey', -6.5, 0.9, -22.6, 0.31, 0.31, 0.03, 14); F.col(-6.5, -22.6, 0.65, 0.65);
  for (const [x, z] of [[-6.6, -19.0], [-6.9, -19.6], [-6.5, -20.2]]) kit.lathe('linen', x, 0, z, [[0, 0], [0.22, 0], [0.26, 0.25], [0.22, 0.5], [0.1, 0.58], [0, 0.58]], 8, { sx: 1.1 });
  F.col(-6.7, -19.6, 0.7, 1.5, 0, true);
  // the meat safe / almirah with wire mesh
  F.almirah(-7.0, -23.65, 1.0, 1.7, 0.5, 0, { mat: 'wood_grey' });
  // floor: spilt rice, a fallen low stool (pira), soot stains, rat droppings
  kit.push(-10.2, 0, -20.4, 0.7, 0, 1.9); kit.box('wood_dark', 0, 0.06, 0, 0.38, 0.04, 0.28); for (const s of [-1, 1]) kit.box('wood_dark', s * 0.15, 0.02, 0, 0.04, 0.06, 0.26); kit.pop();
  F.floorDecal(-9.2, -22.4, 1.6, 1.1, 0.3, 'drip', { mat: 'decal' });
  F.decal(-12.9, 2.2, -23.0, 1.4, 1.4, HP, 'drip');
  F.bareBulb(-9.5, 2.55, -21.0, 'kitchen', { intensity: 8, distance: 9, ceil: 3.05, flicker: 0.08 });
  F.lantern(-9.3, 0.78, -20.75, 'kitchen', { intensity: 3 });
  F.cobweb(-12.9, 2.95, -23.9, PI * 0.25, 0.9); F.cobweb(-6.1, 2.95, -18.1, -PI * 0.75, 0.7);

  // ================================================================ GRANDFATHER CLOCK (hall) — ctx.clock
  P('hall');
  kit.push(-1.2, 0, 0.6, HP);
  kit.box('wood_dark', 0, 0.13, 0, 0.56, 0.26, 0.4);
  kit.box('wood_dark', 0, 0.27, 0, 0.6, 0.03, 0.42);
  kit.box('wood_dark', 0, 0.88, -0.055, 0.44, 1.22, 0.27);         // trunk body (front at z 0.08)
  for (const s of [-1, 1]) kit.box('wood_dark', s * 0.2, 0.88, 0.115, 0.04, 1.22, 0.07);
  kit.box('wood_dark', 0, 0.425, 0.115, 0.36, 0.31, 0.07); kit.box('wood_dark', 0, 1.395, 0.115, 0.36, 0.19, 0.07);
  kit.box('black', 0, 0.94, 0.085, 0.36, 0.74, 0.004);              // the dark inside of the case
  for (const [y, h] of [[1.3, 0.04], [0.58, 0.04]]) kit.box('brass', 0, y, 0.152, 0.3, h * 0.5, 0.01);
  kit.box('photo_glass', 0, 0.94, 0.16, 0.3, 0.72, 0.003);          // glass over the pendulum
  kit.box('wood_dark', 0, 1.52, 0, 0.56, 0.05, 0.4);
  kit.box('wood_dark', 0, 1.84, -0.02, 0.52, 0.6, 0.36);
  for (const s of [-1, 1]) kit.lathe('wood_dark', s * 0.24, 1.55, 0.17, [[0, 0], [0.025, 0], [0.02, 0.15], [0.028, 0.3], [0.02, 0.55], [0, 0.56]], 8);
  kit.cyl('brass', 0, 1.84 - 0.19, 0.16, 0.2, 0.2, 0.012, 20, { rx: HP });
  kit.plane('atlas', 0, 1.84, 0.168, 0.36, 0.36, { uv: atlas.uv('clock_face') });
  kit.box('wood_dark', 0, 2.17, -0.02, 0.6, 0.06, 0.4);
  kit.box('wood_dark', 0, 2.25, -0.04, 0.4, 0.1, 0.3, { rz: 0 });
  for (const s of [-1, 0, 1]) kit.lathe('brass', s * 0.22, 2.2, 0.0, [[0, 0], [0.03, 0], [0.035, 0.05], [0.01, 0.12], [0, 0.13]], 8);
  kit.pop();
  F.col(-1.2, 0.6, 0.45, 0.6);
  const clockGrp = new THREE.Group();
  clockGrp.position.set(-1.2 + 0.172, 1.84, 0.6); // dial plane (local z 0.168 → world x -1.03)
  clockGrp.rotation.y = HP;
  const handMat = mats.black;
  const mkHand = (len, w) => { const g = new THREE.BoxGeometry(w, len, 0.004); g.translate(0, len * 0.4, 0); const m = new THREE.Mesh(g, handMat); m.position.z = 0.006; return m; };
  const hourHand = mkHand(0.1, 0.014), minHand = mkHand(0.145, 0.009);
  clockGrp.add(hourHand, minHand);
  ctx.addDynamic(clockGrp, 'hall');
  const pend = new THREE.Group();
  pend.position.set(-1.2 + 0.115, 1.3, 0.6); pend.rotation.y = HP;
  { const rod = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.55, 0.006), mats.brass); rod.position.y = -0.275; pend.add(rod);
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.015, 20), mats.brass); bob.rotation.x = HP; bob.position.y = -0.6; pend.add(bob); }
  ctx.addDynamic(pend, 'hall', ['pendulum', 'clock']);
  const clk = { h: 11, m: 40, running: false, t: 0 };
  ctx.clock = {
    setHands(h, m) { clk.h = +h || 0; clk.m = +m || 0; this.apply(); },
    setRunning(b) { clk.running = !!b; },
    apply() {
      const m = ((clk.m % 60) + 60) % 60, h = (clk.h % 12) + m / 60;
      minHand.rotation.z = -m / 60 * PI * 2; hourHand.rotation.z = -h / 12 * PI * 2;
    },
    update(dt) {
      clk.t += dt;
      const swing = clk.running && pend.parent?.visible !== false;
      pend.rotation.z = swing ? Math.sin(clk.t * PI) * 0.09 : pend.rotation.z * 0.9;
      if (clk.running) { clk.m += dt / 60; if (clk.m >= 60) { clk.m -= 60; clk.h = (clk.h + 1) % 12; } this.apply(); }
    },
    get state() { return { ...clk }; },
  };
  ctx.clock.apply();

  // ================================================================ STUDY SAFE (on a teak stand, north wall)
  P('study');
  kit.push(8.6, 0, 2.1, 0);
  kit.box('wood_dark', 0, 0.5, 0.24, 0.74, 1.0, 0.46);
  for (const s of [-1, 1]) { kit.box('wood_dark', s * 0.18, 0.5, 0.475, 0.32, 0.86, 0.01); kit.box('brass', s * 0.05, 0.62, 0.485, 0.015, 0.08, 0.015); }
  // safe body (open front): back, sides, top, bottom; interior shelf
  kit.box('safe_green', 0, 1.3, 0.03, 0.58, 0.6, 0.04);
  for (const s of [-1, 1]) kit.box('safe_green', s * 0.27, 1.3, 0.2, 0.04, 0.6, 0.36);
  kit.box('safe_green', 0, 1.02, 0.2, 0.58, 0.04, 0.36); kit.box('safe_green', 0, 1.58, 0.2, 0.58, 0.04, 0.36);
  kit.box('iron', 0, 1.3, 0.06, 0.5, 0.52, 0.01);
  kit.box('iron', 0, 1.3, 0.2, 0.5, 0.015, 0.3);
  kit.box('paper', -0.12, 1.32, 0.18, 0.18, 0.02, 0.24, { ry: 0.1 }); kit.box('paper', -0.12, 1.34, 0.18, 0.17, 0.01, 0.23, { ry: -0.05 }); // deeds
  kit.box('brass', 0, 1.62, 0.36, 0.2, 0.03, 0.01); // maker's plate
  kit.pop();
  F.col(8.6, 2.35, 0.75, 0.5);
  const safeDoor = (open) => {
    kit.push(8.6 - 0.29, 0, 2.1 + 0.39, open ? -1.9 : 0); // hinge on the west edge
    kit.box('safe_green', 0.29, 1.3, 0.0, 0.58, 0.6, 0.06);
    kit.cyl('chrome', 0.29, 1.3 + 0.08 - 0.02, 0.03, 0.07, 0.07, 0.04, 20, { rx: HP });
    kit.cyl('lacquer', 0.29, 1.3 + 0.08 - 0.01, 0.055, 0.045, 0.045, 0.02, 16, { rx: HP });
    kit.rod('brass', [0.29, 1.18, 0.04], [0.42, 1.18, 0.07], 0.012); kit.sphere('brass', 0.42, 1.18, 0.07, 0.022);
    kit.box('brass', 0.12, 1.45, 0.033, 0.03, 0.05, 0.005);
    for (const y of [1.08, 1.52]) kit.cyl('steel', 0.0, y - 0.04, 0.0, 0.02, 0.02, 0.08, 8);
    kit.pop();
  };
  V('safe', 'closed', 'study'); safeDoor(false);
  V('safe', 'open', 'study'); safeDoor(true);
  // the ceramic fuse (inside the safe until taken)
  const fuseGeo = (mk) => { // ceramic fuse carrier with brass blades, local origin at its base centre
    kit.box('ceramic', 0, 0.025, 0, 0.12, 0.05, 0.05); kit.box('ceramic', 0, 0.06, 0, 0.07, 0.03, 0.04);
    for (const s of [-1, 1]) kit.box(mk || 'brass', s * 0.045, -0.006, 0, 0.012, 0.016, 0.03);
  };
  V('fuse', 'safe', 'study'); kit.push(8.68, 1.315, 2.32, 0.3); fuseGeo(); kit.pop();
  P('study');

  // ================================================================ DUMBWAITER: dining room top hatch
  P('dining_room');
  const dwCasing = (mkSide, mkFront, x, y0, z, top) => {
    kit.push(x, y0, z, 0);
    for (const s of [-1, 1]) kit.box(mkSide, s * 0.38, top / 2, 0.17, 0.06, top, 0.34);
    kit.box(mkFront, 0, 0.375, 0.32, 0.82, 0.75, 0.04);
    kit.box(mkFront, 0, (1.45 + top) / 2, 0.32, 0.82, top - 1.45, 0.04);
    kit.box('black', 0, 1.1, 0.02, 0.7, 0.7, 0.01);
    for (const s of [-1, 1]) kit.box('black', s * 0.345, 1.1, 0.17, 0.01, 0.7, 0.3);
    kit.box('black', 0, 1.448, 0.17, 0.7, 0.01, 0.3);
    kit.box('wood_dark', 0, 0.74, 0.2, 0.76, 0.03, 0.3); // sill
    for (const s of [-1, 1]) kit.rod('fabric_dark', [s * 0.12, 0.76, 0.1], [s * 0.12, 1.45, 0.1], 0.006, 3);
    kit.pop();
  };
  dwCasing('wood_dark', 'wood_dark', -3.0, 0, -4.9, 3.4);
  kit.box('wood_dark', -3.0, 1.52, -4.56, 0.86, 0.1, 0.06); kit.box('brass', -3.0, 1.62, -4.55, 0.18, 0.05, 0.01);
    F.col(-3.0, -4.75, 0.85, 0.36);
  const dwCar = (x, y0, z) => {
    kit.push(x, y0, z, 0);
    kit.box('wood_raw', 0, 0.78, 0.17, 0.62, 0.025, 0.28); kit.box('wood_raw', 0, 1.42, 0.17, 0.62, 0.025, 0.28);
    for (const s of [-1, 1]) kit.box('wood_raw', s * 0.3, 1.1, 0.17, 0.02, 0.64, 0.28);
    kit.box('wood_raw', 0, 1.1, 0.04, 0.62, 0.64, 0.02); kit.box('wood_raw', 0, 1.1, 0.17, 0.6, 0.02, 0.26);
    kit.pop();
  };
  V('dumbwaiter', 'top', 'dining_room'); dwCar(-3.0, 0, -4.9);
  P('dining_room');

  // ================================================================ LOWER LEVEL
  F.level('lower', LY);
  // ---------------------------------------------------------------- lower hall
  P('lower_hall');
  F.bareBulb(4.4, -0.75 - LY, -9.3, 'lower_hall', { intensity: 8, distance: 9, ceil: -0.3 - LY, cage: true });
  F.bareBulb(0.4, -0.75 - LY, -9.3, 'lower_hall', { intensity: 6, distance: 8, ceil: -0.3 - LY, flicker: 0.12 });
  // photo_code: framed staff photograph on the north wall
  F.frame(5.0, 1.45, -10.39, 0.3, 0.26, 0, 'photo_code', { glass: true, border: 0.035, rz: 0.06 });
  // bench + coat hooks with raincoats, gumboots, an umbrella stand
  F.table(4.6, -8.3, 1.4, 0.35, 0.45, 0, { mat: 'wood_grey', turned: false });
  kit.box('wood_dark', 4.6, LY + 1.75, -8.12, 1.4, 0.08, 0.04);
  for (let i = 0; i < 4; i++) { const x = 4.05 + i * 0.37; kit.rod('brass', [x, LY + 1.75, -8.1], [x, LY + 1.82, -8.22], 0.01, 4); if (i !== 2) kit.lathe('oilskin', x, LY + 0.62, -8.28, [[0, 1.17], [0.1, 1.14], [0.14, 1.0], [0.15, 0.6], [0.18, 0.0]], 8, { sz: 0.5 }); }
  for (const x of [3.7, 3.9]) { kit.box('rubber', x, LY + 0.2, -8.7, 0.11, 0.4, 0.12); kit.box('rubber', x, LY + 0.04, -8.62, 0.11, 0.08, 0.26); }
  kit.cyl('brass', 5.75, LY, -8.35, 0.12, 0.11, 0.55, 12, { open: true }); kit.rod('fabric_dark', [5.75, LY + 0.1, -8.35], [5.7, LY + 0.95, -8.4], 0.03, 5);
  // pipes along the ceiling, a fuse-box conduit
  kit.rod('rust', [-0.9, -0.45, -10.35], [5.9, -0.45, -10.35], 0.04, 6); kit.rod('steel', [-0.9, -0.55, -10.3], [5.9, -0.55, -10.3], 0.015, 4);
  // decay: damp, puddles, a dead rat's nest of paper, fallen plaster
  F.puddle(1.2, -9.6, 0.7, 0.4); F.puddle(4.9, -10.1, 0.4, 0.25);
  F.decal(-0.9, 1.2, -9.7, 1.2, 1.6, HP, 'drip'); F.decal(5.9, 1.4, -10.0, 0.8, 1.4, -HP, 'drip');
  F.rubble(0.0, -10.2, 6, 0.4);
  F.cobweb(5.9, 2.8, -10.4, -PI * 0.25, 0.6); F.cobweb(-0.9, 2.8, -8.1, PI * 0.75, 0.6);

  // ---------------------------------------------------------------- godown
  P('godown');
  F.bareBulb(-2.2, -0.75 - LY, -6.0, 'godown', { intensity: 8, distance: 9, ceil: -0.3 - LY, flicker: 0.06 });
  // tea chests (ghost_26 stands between the stacks at -5.4,-7.5)
  for (const [x, z, n, ry] of [[-5.6, -6.5, 3, 0.05], [-5.6, -5.85, 2, -0.08], [-4.55, -7.65, 3, 0.03], [-3.9, -7.65, 2, -0.1], [-5.55, -4.5, 1, 0.4]]) for (let k = 0; k < n; k++) F.teaChest(x + (R() - 0.5) * 0.04, z, ry + (R() - 0.5) * 0.08, k * 0.6);
  F.teaChest(-4.9, -4.0, 1.2, 0, 1); kit.box('wood_raw', -4.25, LY + 0.04, -4.2, 0.6, 0.02, 0.48, { ry: 0.4, rz: 0.1 }); // one smashed open
  for (let i = 0; i < 40; i++) kit.box('vc', -4.4 + R() * 0.6, LY + 0.005, -4.4 + R() * 0.6, 0.02, 0.004, 0.02, { color: 0x1a1008 }); // spilt tea
  // jute sacks along the south wall
  for (let i = 0; i < 6; i++) kit.lathe('linen', -2.6 + i * 0.5, LY + (i === 2 ? 0.45 : 0), -3.85 - (i % 2) * 0.12, [[0, 0], [0.24, 0], [0.28, 0.2], [0.24, 0.42], [0.08, 0.5], [0, 0.5]], 8, { sx: 1.1, sz: 0.8, color: 0x8a7a5a });
  F.col(-1.35, -3.95, 3.1, 0.6, 0, true);
  // steel rack on the east side: paraffin tins, old lamps, a gramophone horn
  kit.push(1.15, LY, -5.0, -HP);
  for (const y of [0.05, 0.6, 1.15, 1.7]) kit.box('steel', 0, y, 0, 1.6, 0.025, 0.42);
  for (const s of [-1, 1]) for (const z of [-1, 1]) kit.box('steel', s * 0.78, 0.95, z * 0.19, 0.03, 1.9, 0.03);
  for (let i = 0; i < 9; i++) { const sx = -0.6 + (i % 3) * 0.55 + R() * 0.1, y = [0.065, 0.615, 1.165][Math.floor(i / 3)]; if (R() < 0.5) kit.box('rust', sx, y + 0.13, 0, 0.22, 0.26, 0.22); else kit.lathe('rust', sx, y, 0, [[0, 0], [0.07, 0], [0.08, 0.12], [0.05, 0.2], [0.03, 0.26], [0, 0.26]], 8); }
  kit.lathe('brass', 0.3, 1.71, 0, [[0.02, 0], [0.03, 0.15], [0.07, 0.3], [0.16, 0.42], [0.24, 0.47]], 12, { rz: HP });
  kit.pop(); F.col(1.15, -5.0, 0.45, 1.65);
  // dumbwaiter bottom: brick chase with the hatch facing south (+z)
  kit.push(-3.0, LY, -5.3, 0);
  for (const s of [-1, 1]) kit.box('brick', s * 0.42, 1.45, 0, 0.12, 2.9, 0.7);
  kit.box('brick', 0, 1.45, -0.33, 0.96, 2.9, 0.06);
  kit.box('brick', 0, 0.375, 0.33, 0.96, 0.75, 0.06); kit.box('brick', 0, 2.18, 0.33, 0.96, 1.45, 0.06);
  kit.box('black', 0, 1.1, -0.29, 0.72, 0.7, 0.01); for (const s of [-1, 1]) kit.box('black', s * 0.355, 1.1, 0, 0.01, 0.7, 0.6);
  kit.box('black', 0, 1.448, 0, 0.72, 0.01, 0.6);
  kit.box('wood_dark', 0, 0.74, 0.05, 0.76, 0.03, 0.6);
  for (const s of [-1, 1]) kit.rod('fabric_dark', [s * 0.12, 0.76, -0.1], [s * 0.12, 1.45, -0.1], 0.006, 3);
  kit.box('wood_dark', 0, 1.6, 0.37, 0.7, 0.04, 0.05);
  kit.pop(); F.col(-3.0, -5.3, 0.96, 0.72);
  V('dumbwaiter', 'bottom', 'godown'); kit.push(-3.0, LY, -5.3 - 0.17 + 0.03, 0); dwCar(0, 0, 0); kit.pop();
  P('godown');
  // scratch_take decal is dynamic (see the warnings section)
  F.decal(-1.0, 1.4, -7.89, 1.1, 1.6, 0, 'drip'); F.puddle(-1.4, -6.4, 0.6, 0.4);
  F.cobweb(-5.9, 2.8, -7.9, PI * 0.25, 0.8); F.cobweb(1.4, 2.8, -3.6, -PI * 0.75, 0.6);

  // ---------------------------------------------------------------- servants' rooms
  P('servants_rooms');
  F.bareBulb(-4.0, -0.75 - LY, -10.3, 'servants_rooms', { intensity: 6.5, distance: 8, ceil: -0.3 - LY, flicker: 0.1 });
  // a bamboo partition with a cotton curtain between the two rooms
  for (let z = -12.95; z < -11.3; z += 0.09) kit.cyl('cane', -4.0, LY, z, 0.04, 0.045, 2.6, 6);
  kit.box('wood_raw', -4.0, LY + 2.6, -12.1, 0.08, 0.06, 1.8);
  kit.rod('iron', [-4.0, LY + 2.1, -11.3], [-4.0, LY + 2.1, -9.6], 0.008, 3);
  kit.geo('linen', F.clothGeo(0.45, 1.95, { folds: 3, depth: 0.05, taper: 0.3 }), -4.0, LY + 2.1, -11.1, { color: 0x6a1c14, ry: HP });
  F.col(-4.0, -12.15, 0.12, 1.7);
  F.charpoy(-6.35, -12.0, 0); F.charpoy(-2.0, -12.0, 0);
  kit.box('linen', -6.35, LY + 0.42, -12.55, 0.55, 0.08, 0.3); kit.box('fabric_dark', -2.0, LY + 0.41, -11.9, 0.7, 0.02, 1.2, { ry: 0.05 });
  F.trunk(-5.0, -12.7, 0.1, { w: 0.7, h: 0.35, d: 0.4 }); F.trunk(-1.45, -10.4, HP - 0.1, { w: 0.6, h: 0.3, d: 0.38, mat: 'iron' });
  // clothes line with a sari and a gamosa hung to dry, years ago
  kit.rod('fabric_dark', [-6.9, LY + 2.05, -9.3], [-4.1, LY + 2.05, -9.3], 0.005, 3);
  kit.geo('linen', F.clothGeo(1.2, 1.4, { folds: 4, depth: 0.04 }), -5.9, LY + 2.04, -9.3, { color: 0x5a1a12 }); kit.geo('linen', F.clothGeo(0.5, 0.8, { folds: 2 }), -4.8, LY + 2.04, -9.3, { color: 0xb0a890 });
  F.col(-5.9, -9.3, 1.2, 0.12); F.col(-4.8, -9.3, 0.5, 0.12);
  // a small shrine shelf with a print and a clay diya, enamel plates, a water kalsi
  kit.box('wood_dark', -5.6, LY + 1.35, -8.2, 0.5, 0.03, 0.2);
  F.frame(-5.6, 1.6, -8.11, 0.16, 0.22, PI, 'photo_budhni', { frameMat: 'brass', border: 0.015 });
  kit.lathe('clay', -5.76, LY + 1.365, -8.2, [[0, 0], [0.03, 0], [0.04, 0.02], [0, 0.02]], 8);
  for (let i = 0; i < 3; i++) kit.cyl('ceramic', -2.9 + i * 0.05, LY + 0.01 + i * 0.02, -9.0, 0.12, 0.11, 0.02, 14);
  kit.lathe('brass', -1.4, LY, -12.6, [[0, 0], [0.1, 0], [0.16, 0.12], [0.12, 0.24], [0.06, 0.28], [0.07, 0.32], [0, 0.32]], 12);
  F.frame(-1.12, 1.5, -11.0, 0.22, 0.3, -HP, 'calendar', { border: 0.005 });
  F.decal(-6.88, 1.0, -11.5, 1.4, 1.6, HP, 'drip'); F.puddle(-3.0, -12.5, 0.5, 0.35);
  F.cobweb(-6.9, 2.8, -12.9, PI * 0.25, 0.7);

  // ---------------------------------------------------------------- generator room
  P('generator_room');
  F.bareBulb(7.6, -0.8 - LY, -8.6, 'generator_room', { intensity: 7.5, distance: 8, ceil: -0.3 - LY, cage: true, flicker: 0.05 });
  // Lister-style single-cylinder diesel set on a concrete plinth, crank handle on the west end
  kit.push(8.75, LY, -8.6, 0);
  kit.boxB('stone', 0, 0, 0, 1.9, 0.18, 1.1);
  kit.boxB('safe_green', 0, 0.18, 0, 1.2, 0.5, 0.55);
  kit.boxB('safe_green', 0.1, 0.68, 0, 0.6, 0.55, 0.45);
  kit.boxB('safe_green', 0.1, 1.23, 0, 0.5, 0.18, 0.4);
  kit.cyl('safe_green', -0.45, 0.68, 0, 0.2, 0.22, 0.35, 12); // hopper
  kit.boxB('steel', 0.62, 0.18, 0, 0.55, 0.45, 0.45); kit.cyl('copper', 0.62, 0.66, 0, 0.18, 0.18, 0.02, 14); // dynamo
  kit.cyl('steel', -0.62, 0.72, 0, 0.04, 0.04, 0.1, 8, { rz: HP }); // crank boss
  kit.rod('rust', [0.15, 1.41, 0.1], [0.15, 2.4, 0.1], 0.04, 6); kit.rod('rust', [0.15, 2.4, 0.1], [1.2, 2.55, 0.1], 0.04, 6); // exhaust to the wall
  kit.box('brass', -0.2, 0.95, 0.23, 0.15, 0.08, 0.01);
  kit.pop();
  F.col(8.75, -8.6, 1.95, 1.15);
  // crank handle (stays put; GAMEPLAY animates via the hold UI)
  kit.push(7.95, LY + 0.72, -8.6, 0); kit.rod('steel', [0.25, 0, 0], [0.0, 0, 0], 0.018); kit.rod('steel', [0, 0, 0], [0, -0.22, 0], 0.018); kit.rod('wood_dark', [0, -0.22, 0], [-0.14, -0.22, 0], 0.025); kit.pop();
  // flywheels: dynamic, they spin while the power is on
  const fly = [];
  for (const z of [-8.6 - 0.42, -8.6 + 0.42]) {
    const g = new THREE.Group(); g.position.set(8.65, LY + 0.62, z);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.045, 6, 22), mats.iron); g.add(rim);
    for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.03), mats.iron); sp.rotation.z = k * PI / 4; g.add(sp); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10), mats.steel); hub.rotation.x = HP; g.add(hub);
    for (const c of g.children) { c.castShadow = true; c.receiveShadow = true; }
    fly.push(g); ctx.addDynamic(g, 'generator_room');
  }
  let flyW = 0;
  ctx.onUpdate((dt) => { const want = ctx.lighting.power ? 11 : 0; flyW += (want - flyW) * Math.min(1, dt * (want ? 0.6 : 0.35)); if (flyW > 0.01) for (const g of fly) g.rotation.z -= flyW * dt; });
  // fuel drums, a workbench with tools, jerrycans, oil stains
  for (const [x, z, tip] of [[6.45, -10.55, 0], [7.1, -10.6, 0], [6.45, -7.6, 1]]) {
    if (tip) { kit.cyl('rust', x, LY + 0.3 - 0.45, z, 0.29, 0.29, 0.9, 14, { rz: HP }); F.col(x, z, 0.9, 0.6, 0, true); }
    else { kit.cyl('rust', x, LY, z, 0.29, 0.29, 0.9, 14); kit.cyl('iron', x, LY + 0.9, z, 0.3, 0.3, 0.02, 14); F.col(x, z, 0.62, 0.62); }
  }
  F.table(8.4, -6.35, 1.4, 0.55, 0.85, 0, { mat: 'wood_raw', turned: false });
  kit.box('steel', 8.0, LY + 0.88, -6.35, 0.3, 0.05, 0.12); kit.rod('steel', [8.5, LY + 0.86, -6.4], [8.8, LY + 0.86, -6.3], 0.01); kit.box('rust', 8.9, LY + 0.95, -6.4, 0.22, 0.2, 0.15);
  kit.box('steel', 8.4, LY + 1.6, -6.12, 1.0, 0.6, 0.02); for (let i = 0; i < 6; i++) kit.rod('steel', [7.95 + i * 0.18, LY + 1.75, -6.1], [7.95 + i * 0.18, LY + 1.45, -6.12], 0.008, 3); // tool board
  F.floorDecal(8.0, -9.6, 1.2, 0.9, 0.4, 'drip');
  // the fuse board (east wall): six porcelain carriers, one slot empty
  kit.push(9.88, LY + 1.55, -10.2, -HP);
  kit.box('wood_dark', 0, 0, 0.02, 0.55, 0.62, 0.04);
  kit.box('steel', 0, 0, 0.06, 0.5, 0.56, 0.04);
  kit.plane('atlas', 0, 0.2, 0.082, 0.42, 0.14, { uv: atlas.uv('fuse_label') });
  for (let i = 0; i < 6; i++) { const fx = -0.12 + (i % 2) * 0.24, fy = 0.08 - Math.floor(i / 2) * 0.17; kit.box('black', fx, fy, 0.081, 0.15, 0.07, 0.004); if (i !== 4) { kit.push(fx, fy - 0.02, 0.08, 0, HP); fuseGeo(); kit.pop(); } }
  kit.rod('steel', [0, 0.31, 0.06], [0, 1.25, 0.06], 0.03, 6);
  kit.box('steel', 0.34, -0.05, 0.08, 0.08, 0.22, 0.08); kit.box('lacquer', 0.34, 0.02, 0.13, 0.03, 0.1, 0.03, { rx: 0.5 }); // main switch
  kit.pop();
  V('fuse', 'board', 'generator_room'); kit.push(9.88 - 0.08, LY + 1.55 + 0.08 - 0.34 - 0.02, -10.2 - 0.12, -HP, HP); fuseGeo(); kit.pop();
  P('generator_room');
  F.cobweb(9.9, 2.8, -6.1, -PI * 0.75, 0.7); F.decal(6.12, 1.2, -7.0, 1.0, 1.4, HP, 'drip');

  // ---------------------------------------------------------------- flood room (floor -3.55, water -3.05)
  F.level('lower', FY);
  P('flood_room');
  F.bareBulb(3.0, -0.85 - FY, -11.3, 'flood_room', { intensity: 6, distance: 9, ceil: -0.3 - FY, cage: true, flicker: 0.2 });
  // half-drowned storeroom: shelves of jars, a toppled almirah, floating planks, a chair, crates
  kit.push(0.25, FY, -13.0, HP);
  for (const y of [0.3, 0.8, 1.3, 1.8]) kit.box('wood_grey', 0, y, 0, 2.2, 0.03, 0.4);
  for (const s of [-1, 1]) kit.box('wood_grey', s * 1.08, 1.0, 0, 0.04, 2.0, 0.4);
  for (let i = 0; i < 10; i++) { const sx = -0.95 + (i % 5) * 0.45 + R() * 0.1, y = [1.315, 1.815][i % 2]; kit.lathe('vc_gloss', sx, y, 0, [[0, 0], [0.06, 0], [0.065, 0.16], [0.04, 0.2], [0, 0.2]], 8, { color: new THREE.Color().setHSL(0.1 + R() * 0.15, 0.3, 0.12 + R() * 0.1) }); }
  kit.pop(); F.col(0.25, -13.0, 0.42, 2.2);
  kit.push(6.9, FY, -11.4, 0.2, 0, -1.2); kit.box('wood_dark', 0, 0.6, 0, 1.0, 1.9, 0.5); kit.box('mirror', 0.2, 0.6, 0.26, 0.4, 1.3, 0.005); kit.pop(); F.col(6.6, -11.4, 1.5, 0.7, 0.2);
  for (const [x, z, ry] of [[2.0, -12.2, 0.4], [5.4, -12.6, -0.9], [3.2, -13.9, 1.6]]) kit.box('wood_grey', x, FLOAT(), z, 1.2 + R() * 0.4, 0.04, 0.16, { ry, rz: (R() - 0.5) * 0.05 });
  function FLOAT() { return -3.05 + 0.01; }
  kit.push(1.6, FY, -14.3, 0.8, 0.3, 0.2); F.level('lower', 0); F.chair(0, 0, 0, { noCol: true }); F.level('lower', FY); kit.pop(); F.col(1.6, -14.3, 0.6, 0.6, 0.8, true);
  F.teaChest(7.45, -13.55, R() * 0.4, 0, 1);
  F.teaChest(6.2, -10.95, 0.3, 0, 0.9);
  kit.box('wood_raw', 4.7, FLOAT(), -11.7, 0.5, 0.06, 0.4, { ry: 0.7 }); // a floating chest lid
  F.decal(0.1, 1.9, -11.5, 1.2, 1.6, HP, 'drip'); F.decal(7.9, 2.0, -11.0, 1.0, 1.4, -HP, 'drip');
  // tide line on all walls just above the water
  for (const [x, z, w, ry] of [[4, -10.61, 7.8, PI], [0.11, -12.75, 4.3, HP], [7.89, -12.75, 4.3, -HP]]) kit.box('vc', x, -2.99, z, w, 0.05, 0.005, { ry, color: 0x2a2418 });
  // the clock's pendulum lying on the bottom (until it is fished out)
  V('pendulum', 'water', 'flood_room');
  kit.push(6.6, FY + 0.03, -14.3, 0.6, HP, 0);
  kit.box('brass', 0, 0.31, 0, 0.014, 0.62, 0.008); kit.cyl('brass', 0, 0.62 - 0.0075, 0, 0.075, 0.075, 0.015, 20, { rx: HP });
  kit.pop();
  P('flood_room');

  // ================================================================ ATTIC
  F.level('attic', AY);
  P('attic');
  F.bareBulb(0.2, 1.95, -1.2, 'attic', { intensity: 10, ceil: RIDGE_REL(0.2), flicker: 0.15, distance: 9 });
  function RIDGE_REL() { return 6.45 - AY; }
  // dust-sheeted furniture where ghost_31 hides (-3.4,-3.6)
  kit.geo('dustsheet', drapeGeo(0.9, 0.96, 0.85, 1.2, 26), -3.9, AY + 0.48, -2.8, { ry: 0.2 }); F.col(-3.9, -2.8, 0.95, 0.95, 0.2, true);
  kit.geo('dustsheet', drapeGeo(0.5, 1.5, 0.4, 1.2, 33), -2.7, AY + 0.75, -4.6, { ry: -0.3 }); F.col(-2.7, -4.6, 0.5, 0.45, -0.3); // sheeted standing mirror
  kit.geo('dustsheet', drapeGeo(1.0, 0.7, 0.5, 1.2, 40), -3.95, AY + 0.35, -4.8, { ry: 0.1 });
  kit.geo('dustsheet', drapeGeo(0.7, 1.2, 0.6, 1.2, 47), -3.9, AY + 0.6, -5.8, { ry: 0.05 }); F.col(-3.9, -5.3, 1.1, 1.6, 0.05, true);
  // trunks and suitcases on the east side
  F.trunk(3.8, -2.0, -HP, { w: 0.9, h: 0.42, d: 0.48 }); F.trunk(3.85, -1.0, -HP - 0.1, { w: 0.7, h: 0.38, d: 0.42, mat: 'wood_dark' });
  F.trunk(3.82, -1.5, -HP, { w: 0.6, h: 0.3, d: 0.4, y: 0.42, mat: 'leather_brown' });
  kit.box('leather_brown', 3.7, AY + 0.1, 0.5, 0.6, 0.2, 0.42, { ry: 0.3 }); kit.box('leather_brown', 3.75, AY + 0.3, 0.5, 0.55, 0.18, 0.38, { ry: 0.1 });
  F.col(3.75, 0.5, 0.7, 0.6, 0, true);
  // Rintu's rocking horse and cot, a birdcage, a tailor's dummy facing the window
  kit.push(2.6, AY, 2.8, -2.2);
  for (const s of [-1, 1]) kit.cyl('wood_raw', s * 0.16, 0.0, 0, 0.62, 0.62, 0.035, 16, { rz: HP, ry: HP, t0: PI * 0.75, tl: PI * 0.5 });
  kit.box('vc', 0, 0.46, 0, 0.2, 0.22, 0.6, { color: 0xb8a890 }); kit.box('vc', 0, 0.66, 0.29, 0.13, 0.26, 0.17, { rx: -0.5, color: 0xb8a890 }); kit.box('vc', 0, 0.5, -0.33, 0.05, 0.28, 0.08, { rx: 0.5, color: 0x1a1208 });
  for (const s of [-1, 1]) for (const z of [-0.2, 0.2]) kit.rod('wood_raw', [s * 0.07, 0.38, z], [s * 0.16, 0.08, z * 1.5], 0.02, 5);
  kit.pop(); F.col(2.6, 2.8, 0.6, 0.9, -2.2, true);
  kit.push(-2.9, AY, 1.6, 0.4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box('wood', sx * 0.34, 0.4, sz * 0.6, 0.05, 0.8, 0.05);
  for (const sx of [-1, 1]) for (let k = 0; k < 9; k++) kit.box('wood', sx * 0.34, 0.6, -0.52 + k * 0.13, 0.02, 0.4, 0.02);
  for (const sz of [-1, 1]) for (let k = 0; k < 5; k++) kit.box('wood', -0.26 + k * 0.13, 0.6, sz * 0.6, 0.02, 0.4, 0.02);
  kit.box('wood', 0, 0.35, 0, 0.7, 0.03, 1.22); kit.box('linen', 0, 0.4, 0.1, 0.6, 0.06, 0.9);
  kit.pop(); F.col(-2.9, 1.6, 0.8, 1.3, 0.4, true);
  kit.push(-0.9, AY, 4.6, PI + 0.15); // tailor's dummy (Maa's): a torso on a tripod, a half-sewn mekhela over it
  kit.lathe('linen', 0, 0.95, 0, [[0, 0], [0.16, 0.02], [0.2, 0.2], [0.17, 0.4], [0.2, 0.6], [0.14, 0.72], [0.05, 0.78], [0.05, 0.84], [0, 0.85]], 12, { sz: 0.75 });
  kit.rod('wood_dark', [0, 0.95, 0], [0, 0.3, 0], 0.02); for (let k = 0; k < 3; k++) { const a = k * 2.1; kit.rod('wood_dark', [0, 0.3, 0], [Math.cos(a) * 0.3, 0.0, Math.sin(a) * 0.3], 0.015); }
  kit.box('fabric_red', 0.05, 1.25, 0.12, 0.42, 0.55, 0.02, { rx: 0.1 });
  kit.pop(); F.col(-0.9, 4.6, 0.5, 0.5, 0, true);
  kit.push(1.8, AY + 0.0, -5.6, 0.3);
  kit.cyl('brass', 0, 0, 0, 0.18, 0.18, 0.02, 14); for (let k = 0; k < 14; k++) { const a = k / 14 * PI * 2; kit.rod('brass', [Math.cos(a) * 0.18, 0.02, Math.sin(a) * 0.18], [Math.cos(a) * 0.04, 0.5, Math.sin(a) * 0.04], 0.004, 3); }
  kit.pop();
  // boxes of old estate ledgers, a rolled carpet, a broken chandelier
  for (let i = 0; i < 5; i++) kit.boxB('wood_raw', 2.9 + (i % 2) * 0.55, AY + Math.floor(i / 2) * 0.35, -4.3 - (i % 3) * 0.1, 0.5, 0.35, 0.4, { ry: (R() - 0.5) * 0.2 });
  F.col(3.2, -4.4, 1.2, 0.6);
  kit.cyl('rug', -3.6, AY + 0.15, 3.6, 0.15, 0.15, 2.0, 10, { rx: HP, ry: 0.1 }); F.col(-3.6, 3.6, 0.35, 2.0, 0.1, true);
  kit.push(1.0, AY, -2.6, 0.5); kit.cyl('brass', 0, 0.05, 0, 0.3, 0.32, 0.06, 12, { open: true }); for (let k = 0; k < 6; k++) { const a = k * 1.05; kit.rod('brass', [0, 0.25, 0], [Math.cos(a) * 0.32, 0.06, Math.sin(a) * 0.32], 0.008, 3); kit.lathe('lampglass', Math.cos(a) * 0.32, 0.08, Math.sin(a) * 0.32, [[0.02, 0], [0.035, 0.05], [0.02, 0.1]], 6); } kit.pop();
  // dust, droppings, a fallen roof tile's water stain, the wasp nest in the ridge
  for (let i = 0; i < 18; i++) kit.box('vc', -4 + R() * 8, AY + 0.006, -7 + R() * 12.5, 0.04, 0.003, 0.04, { color: 0x1a1612 });
  F.puddle(-1.6, 0.4, 0.6, 0.4);
  F.floorDecal(1.6, 1.8, 1.2, 1.0, 0.2, 'drip');
  kit.sphere('clay', 0.12, 6.25, -3.4, 0.16, { sy: 1.4 });
  F.cobweb(-4.5, 1.5, 5.8, PI * 0.75, 0.9); F.cobweb(4.5, 1.5, -7.8, -PI * 0.25, 0.9);
  for (let z = -7; z < 5.5; z += 2.2) kit.plane('net', 0.0, 5.75, z + 0.3, 1.0, 0.5, { span: 0.3, rx: 0.2 }); // webs between the collar ties

  // ================================================================ MEMORY POCKETS
  F.level('main', 0);
  // ---- pocket_ch2: Maa's sitting room, 1994: warm, tidy, alive, impossibly quiet
  P('pocket_ch2');
  F.rug(-43.5, -2.0, 3.0, 2.2, 0);
  F.sofa(-45.4, -2.0, 1.8, HP, { fabric: 'fabric_red' });
  F.table(-44.3, -2.0, 0.9, 0.5, 0.42, HP);
  kit.lathe('ceramic', -44.3, 0.42, -2.15, [[0, 0], [0.06, 0], [0.08, 0.1], [0.05, 0.16], [0, 0.16]], 10); // teapot
  for (const z of [-1.8, -2.4]) kit.cyl('ceramic', -44.2, 0.42, z, 0.045, 0.04, 0.07, 10);
  F.caneChair(-42.0, -2.8, -HP - 0.4, { cushion: 'fabric_green' });
  F.table(-41.5, -0.5, 0.45, 0.4, 0.62, 0);
  const pl = F.tableLamp(-41.5, 0.62, -0.5, 'pocket_ch2', { intensity: 5, color: 0xffa050 }); if (pl) pl.mains = false;
  F.frame(-43.0, 1.7, -3.88, 0.5, 0.4, 0, 'photo_family', { frameMat: 'brass', border: 0.04 });
  F.frame(-44.6, 1.6, -3.88, 0.22, 0.3, 0, 'calendar', { border: 0.005 });
  F.bookcase(-41.3, -2.5, 0.9, 1.9, 0.32, -HP);
  kit.push(-42.3, 0, -3.55, 0); kit.box('wood_dark', 0, 0.35, 0, 0.4, 0.7, 0.35); kit.cyl('lacquer', 0, 0.71, 0, 0.13, 0.13, 0.01, 18); kit.lathe('brass', 0.05, 0.72, -0.12, [[0.015, 0], [0.025, 0.1], [0.06, 0.22], [0.13, 0.3], [0.2, 0.33]], 12, { rx: -0.9 }); kit.pop();
  kit.box('vc_gloss', -42.6, 0.06, -1.2, 0.2, 0.1, 0.12, { color: 0x8a1a1a }); // a toy car
  const pl2 = F.pendant(-43.5, 2.15, -2.0, 'pocket_ch2', { intensity: 6, ceil: 2.8 }); if (pl2) pl2.mains = false;
  // ---- pocket_ch4: the cookhouse in August 1994, ankle deep in still black water
  P('pocket_ch4');
  for (let x = -45.8; x < -42; x += 0.6) kit.box('joists', x, 3.1, 10, 0.1, 0.16, 4.1);
  kit.geo('tin_under', new THREE.PlaneGeometry(4.2, 4.2).rotateX(HP).translate(-44, 3.2, 10));
  kit.push(-44.9, 0, 11.6, PI); kit.boxB('brick', 0, 0, 0, 1.3, 0.7, 0.8); kit.boxB('plaster_soot', 0, 0.7, 0, 1.35, 0.05, 0.85); kit.cyl('iron', -0.3, 0.75, 0.05, 0.18, 0.18, 0.03, 12, { open: true }); kit.lathe('brass', 0.3, 0.75, 0.05, [[0, 0], [0.11, 0], [0.13, 0.15], [0, 0.15]], 12); kit.pop();
  F.col(-44.9, 11.6, 1.35, 0.85);
  F.shelf(-45.85, 1.5, 9.8, 1.2, HP, 5);
  F.table(-42.7, 10.6, 0.9, 0.6, 0.78, HP, { mat: 'wood_raw', turned: false });
  F.lantern(-42.7, 0.78, 10.4, 'pocket_ch4', { intensity: 6, distance: 7 });
  for (let i = 0; i < 5; i++) kit.box('wood_grey', -45 + R() * 2, 0.235, 9 + R() * 2.5, 0.3 + R() * 0.3, 0.02, 0.1, { ry: R() * 3 }); // floating kindling
  // the calendar (pocket_hint_ch4) on the west wall
  F.frame(-45.88, 1.55, 10.9, 0.3, 0.42, HP, 'calendar', { border: 0.006 });
  IA('pocket_hint_ch4', -45.8, 1.55, 10.9, [0.15, 0.5, 0.4], 'pocket_ch4', { prompt: 'The calendar' });

  // ================================================================ NURSERY FLOORBOARD (variants)
  V('floorboard', 'closed', 'nursery');
  kit.box('planks', 4.3, 0.012, -6.9, 0.16, 0.022, 0.92, { ry: 0.03 });
  for (const s of [-1, 1]) kit.cyl('iron', 4.3, 0.022, -6.9 + s * 0.4, 0.008, 0.008, 0.006, 6);
  V('floorboard', 'open', 'nursery');
  kit.box('black', 4.3, 0.004, -6.9, 0.15, 0.004, 0.9);
  kit.box('planks', 4.55, 0.05, -6.9, 0.16, 0.022, 0.92, { rz: 0.35, ry: 0.1 });
  kit.box('rust', 4.3, 0.0, -6.95, 0.12, 0.06, 0.22); kit.box('vc_gloss', 4.3, 0.032, -6.95, 0.125, 0.004, 0.225, { color: 0x6a2a1a }); // Rintu's tin box in the hole
  P('nursery');

  // ================================================================ PER-VARIANT DYNAMIC FUSE (dumbwaiter car top / bottom)
  const fuseMesh = () => {
    const g = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.05), mats.ceramic); a.position.y = 0.025; g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.04), mats.ceramic); b.position.y = 0.06; g.add(b);
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.03), mats.brass); c.position.set(s * 0.045, -0.006, 0); g.add(c); }
    return g;
  };
  const fuseTop = fuseMesh(); fuseTop.position.set(-3.0, 0.79, -4.72); fuseTop.rotation.y = 0.4; ctx.addDynamic(fuseTop, 'dining_room');
  const fuseBot = fuseMesh(); fuseBot.position.set(-3.0, LY + 0.79, -5.25); fuseBot.rotation.y = -0.3; ctx.addDynamic(fuseBot, 'godown');
  let curFuse = 'safe', curDw = 'top';
  const syncFuse = () => { fuseTop.visible = curFuse === 'dumbwaiter' && curDw === 'top'; fuseBot.visible = curFuse === 'dumbwaiter' && curDw === 'bottom'; };
  hook((set, v) => { if (set === 'fuse') curFuse = v; if (set === 'dumbwaiter') curDw = v; syncFuse(); });
  syncFuse();

  // ================================================================ SCRATCHED WARNINGS + CHALK (text from STORY, per role)
  const scratches = [
    // id, x, y, z, rotY, room, w, h, visibleTo, chapters
    ['scratch_go', 1.3, LY + 1.45, -10.385, 0, 'lower_hall', 1.3, 0.75, 'both', [2, 99]],
    ['scratch_take', -5.885, LY + 1.5, -4.9, HP, 'godown', 1.5, 0.75, 'both', [2, 99]],
    ['scratch_keep', 7.885, -1.85, -13.2, -HP, 'flood_room', 1.6, 0.8, 'both', [4, 99]],
    ['scratch_wait', 1.385, 0.9, 0.3, -HP, 'hall', 0.62, 0.36, 'spouse', [2, 99]],
  ];
  const scr = [];
  for (const [id, x, y, z, ry, room, w, h, vt, chs] of scratches) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.y = ry;
    m.userData.visibleTo = vt; m.userData.chapters = chs;
    ctx.addDynamic(m, room, ['warnings', 'shown']);
    IA(id, x + Math.sin(ry) * 0.06, y, z + Math.cos(ry) * 0.06, [Math.max(0.15, Math.abs(Math.cos(ry)) * w), h, Math.max(0.15, Math.abs(Math.sin(ry)) * w)], room, { prompt: 'Look', visibleTo: vt === 'both' ? undefined : vt });
    scr.push({ id, cv, tex, key: '' });
  }
  function scratchText(id) {
    const S = G.story; const role = G.local?.role || 'heir';
    const loc = G.local || {}, rem = G.remote || {};
    const heirG = role === 'heir' ? loc.gender : rem.gender, spG = role === 'spouse' ? loc.gender : rem.gender;
    const c = { heirName: '', spouseName: '', heirGender: heirG || 'f', spouseGender: spG || (heirG === 'm' ? 'f' : 'm') };
    try { if (S?.noteText) return S.noteText(id, role, c).body; } catch (e) { /* */ }
    const n = S?.notes?.[id];
    let t = (role === 'heir' ? n?.bodyHeir : n?.bodySpouse) || n?.body || { scratch_go: 'GO', scratch_take: 'TAKE THEM AND GO', scratch_keep: "DON'T LET THEM KEEP YOU", scratch_wait: "DON'T WAIT. I WAITED." }[id];
    return String(t).replace(/\{[A-Z_]+\}/g, 'THEM');
  }
  function drawScratch(s) {
    const text = String(scratchText(s.id) || '').toUpperCase();
    const key = text; if (key === s.key) return; s.key = key;
    const g = s.cv.getContext('2d'); g.clearRect(0, 0, 512, 256);
    const words = text.split(/\s+/); const lines = []; let cur = '';
    const size = text.length > 22 ? 44 : text.length > 8 ? 62 : 150;
    g.font = `bold ${size}px Georgia, serif`;
    for (const wd of words) { const n = cur ? cur + ' ' + wd : wd; if (g.measureText(n).width > 470 && cur) { lines.push(cur); cur = wd; } else cur = n; }
    if (cur) lines.push(cur);
    let seed = text.length * 31 + 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'round';
    lines.forEach((ln, i) => {
      const yy = 128 + (i - (lines.length - 1) / 2) * size * 1.08;
      for (let k = 0; k < 6; k++) { // gouged strokes: dark brick showing through pale lime
        g.save(); g.translate(256 + (rnd() - 0.5) * 5, yy + (rnd() - 0.5) * 4); g.rotate((rnd() - 0.5) * 0.05);
        g.strokeStyle = k < 2 ? 'rgba(235,228,210,0.35)' : `rgba(${50 + k * 6},${30 + k * 4},${24 + k * 3},${0.75 - k * 0.07})`;
        g.lineWidth = k < 2 ? 7 : 2 + rnd() * 2.5; g.strokeText(ln, 0, 0); g.restore();
      }
    });
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(40,25,20,${0.2 + rnd() * 0.3})`; g.lineWidth = 1; g.beginPath(); const x0 = rnd() * 512, y0 = 40 + rnd() * 176; g.moveTo(x0, y0); g.lineTo(x0 + (rnd() - 0.5) * 30, y0 + rnd() * 18); g.stroke(); }
    s.tex.needsUpdate = true;
  }
  // chalk arrow in pocket_ch2 pointing at the exit door (pocket_hint_ch2)
  {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const g = cv.getContext('2d');
    g.strokeStyle = 'rgba(255,170,200,0.85)'; g.fillStyle = 'rgba(255,170,200,0.85)'; g.lineWidth = 12; g.lineCap = 'round';
    g.beginPath(); g.moveTo(128, 230); g.lineTo(128, 60); g.stroke();
    g.beginPath(); g.moveTo(70, 110); g.lineTo(128, 40); g.lineTo(186, 110); g.stroke();
    g.font = 'bold 44px "Comic Sans MS", cursive'; g.textAlign = 'center'; g.save(); g.translate(200, 170); g.rotate(-HP); g.fillText('OUT', 0, 0); g.restore();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -HP; m.position.set(-43.5, 0.012, -1.35); // arrow points +z (the door at z 0)
    ctx.addDynamic(m, 'pocket_ch2');
    IA('pocket_hint_ch2', -43.5, 0.05, -1.35, [0.8, 0.1, 0.8], 'pocket_ch2', { prompt: 'Chalk on the floor', radius: 1.6 });
  }
  let scrT = 0;
  const refresh = () => { for (const s of scr) drawScratch(s); };
  refresh();
  ctx.onUpdate((dt) => { scrT -= dt; if (scrT <= 0) { scrT = 2; refresh(); } });
}
