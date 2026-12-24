// WORLD layout data — Chaiguri Bungalow (1994 tea-estate manager's bungalow, Assam).
// Coordinates in metres. +x = east, +z = south (towards the drive / front), y up.
// The house front faces +z (the drive). Rooms are unions of axis-aligned rects [x0, z0, x1, z1].
// Facing convention for anchors: rotY is Object3D.rotation.y for a model whose front is +z,
// i.e. it faces dir = (sin rotY, 0, cos rotY). A camera looking the same way uses yaw = rotY + PI.

export const LEVELS = { lower: { y: -3.2 }, main: { y: 0 }, attic: { y: 3.6 } };
export const MAIN_H = 3.4;   // main-level ceiling height
export const LOWER_H = 2.9;  // lower-level ceiling (main floor slab above)
export const ATTIC_Y = 3.6;
export const RIDGE_Y = 6.6;  // roof ridge (runs along z at x = 0)
export const EAVE_X = 10.6;  // roof eaves half-width
export const FLOOD_FLOOR = -3.55;
export const FLOOD_WATER = -3.05; // knee-deep water surface

// floor: texture key; surface: footstep surface; wall/dado/ceil: material keys
// open: true = no own walls/ceiling (verandah, courtyard...), ext: exterior (rain, moon)
export const ROOMS = [
  // ---------------- MAIN LEVEL ----------------
  { id: 'hall', label: 'Hall', level: 'main', y: 0, h: MAIN_H, rects: [[-1.5, -8, 1.5, 6]],
    floor: 'tiles', surface: 'tile', wall: 'plaster', dado: 'dado', ceil: 'ceiling' },
  { id: 'drawing_room', label: 'Drawing room', level: 'main', y: 0, h: MAIN_H, rects: [[-10, 0, -1.5, 6]],
    floor: 'planks', surface: 'wood', wall: 'plaster_warm', dado: 'dado_red', ceil: 'ceiling' },
  { id: 'dining_room', label: 'Dining room', level: 'main', y: 0, h: MAIN_H, rects: [[-10, -5, -1.5, 0]],
    floor: 'planks', surface: 'wood', wall: 'plaster_warm', dado: 'dado_red', ceil: 'ceiling' },
  { id: 'pantry', label: 'Pantry', level: 'main', y: 0, h: MAIN_H, rects: [[-10, -8, -6, -5]],
    floor: 'redoxide', surface: 'stone', wall: 'plaster', dado: 'dado', ceil: 'ceiling' },
  { id: 'locked_room', label: '', level: 'main', y: 0, h: MAIN_H, rects: [[-6, -8, -1.5, -5]],
    floor: 'planks', surface: 'wood', wall: 'plaster_blue', dado: 'dado', ceil: 'ceiling' },
  { id: 'study', label: 'Study', level: 'main', y: 0, h: MAIN_H, rects: [[1.5, 2, 10, 6]],
    floor: 'planks', surface: 'wood', wall: 'plaster_green', dado: 'dado', ceil: 'ceiling' },
  { id: 'master_bedroom', label: 'Bedroom', level: 'main', y: 0, h: MAIN_H, rects: [[1.5, -3, 10, 2]],
    floor: 'planks', surface: 'wood', wall: 'plaster', dado: 'dado', ceil: 'ceiling' },
  { id: 'nursery', label: "Rintu's room", level: 'main', y: 0, h: MAIN_H, rects: [[3.3, -8, 7.5, -3]],
    floor: 'planks', surface: 'wood', wall: 'plaster_blue', dado: 'dado_blue', ceil: 'ceiling' },
  { id: 'bathroom', label: 'Bathroom', level: 'main', y: 0, h: MAIN_H, rects: [[7.5, -8, 10, -3]],
    floor: 'bathtiles', surface: 'tile', wall: 'plaster', dado: 'dado_tile', ceil: 'ceiling' },
  // stairwell: hall -> lower level (split_door). Reported by roomAt as 'lower_hall'.
  { id: 'stair_hi', as: 'lower_hall', label: 'Stair', level: 'main', y: 0, h: MAIN_H, rects: [[1.5, -8, 3.3, -3]],
    floor: null, surface: 'wood', wall: 'plaster', dado: 'dado', ceil: 'ceiling', stairHole: true },
  { id: 'stair_lo', as: 'lower_hall', label: 'Stair', level: 'lower', y: -3.2, h: 3.2, rects: [[1.5, -8, 3.3, -3]],
    floor: null, surface: 'wood', wall: 'plaster_damp', dado: null, ceil: null },
  { id: 'verandah', label: 'Verandah', level: 'main', y: 0, h: 3.0, rects: [[-12, 6, 12.5, 9], [10, -8, 12.5, 6]],
    floor: 'redoxide', surface: 'stone', open: true, ext: true },
  { id: 'passage', label: 'Passage', level: 'main', y: 0, h: 2.9, rects: [[-12.5, -18, -10, -3]],
    floor: 'redoxide', surface: 'stone', open: true, ext: true },
  { id: 'kitchen', label: 'Cookhouse', level: 'main', y: 0, h: 3.1, rects: [[-13, -24, -6, -18]],
    floor: 'stone', surface: 'stone', wall: 'plaster_soot', dado: null, ceil: 'rafters' },
  { id: 'courtyard', label: 'Courtyard', level: 'main', y: 0, h: 9, rects: [[-10, -18, 10, -8]],
    floor: 'stone', surface: 'stone', open: true, ext: true },
  // ---------------- LOWER LEVEL (y=-3.2) ----------------
  { id: 'lower_hall', label: 'Lower hall', level: 'lower', y: -3.2, h: LOWER_H, rects: [[-1, -10.5, 6, -8]],
    floor: 'stone', surface: 'stone', wall: 'plaster_damp', dado: 'dado_damp', ceil: 'joists' },
  { id: 'godown', label: 'Godown', level: 'lower', y: -3.2, h: LOWER_H, rects: [[-6, -8, 1.5, -3.5]],
    floor: 'stone', surface: 'stone', wall: 'plaster_damp', dado: null, ceil: 'joists' },
  { id: 'servants_rooms', label: "Servants' rooms", level: 'lower', y: -3.2, h: LOWER_H, rects: [[-7, -13, -1, -8]],
    floor: 'redoxide', surface: 'stone', wall: 'plaster_damp', dado: 'dado_damp', ceil: 'joists' },
  { id: 'generator_room', label: 'Generator room', level: 'lower', y: -3.2, h: LOWER_H, rects: [[6, -11, 10, -6]],
    floor: 'stone', surface: 'stone', wall: 'plaster_damp', dado: null, ceil: 'joists' },
  { id: 'flood_room', label: 'Flooded room', level: 'lower', y: FLOOD_FLOOR, h: LOWER_H + 0.35, rects: [[0, -15, 8, -10.5]],
    floor: 'stone', surface: 'water', wall: 'plaster_damp', dado: 'dado_damp', ceil: 'joists' },
  // ---------------- ATTIC (y=3.6) ----------------
  { id: 'attic', label: 'Attic', level: 'attic', y: ATTIC_Y, h: 3.0, rects: [[-4.6, -7.85, 4.6, 5.85]],
    floor: 'planks', surface: 'wood', attic: true },
  // ---------------- MEMORY POCKETS (out of the map, main level) ----------------
  { id: 'pocket_ch2', label: '', level: 'main', y: 0, h: 2.8, rects: [[-46, -4, -41, 0]], pocket: true,
    floor: 'planks', surface: 'wood', wall: 'plaster_warm', dado: 'dado_red', ceil: 'ceiling' },
  { id: 'pocket_ch4', label: '', level: 'main', y: 0, h: 3.2, rects: [[-46, 8, -42, 12]], pocket: true,
    floor: 'stone', surface: 'water', wall: 'brickwall', dado: null, ceil: null },
];

// Exterior pseudo-room: anything on the main level outside the rooms above, inside these bounds.
export const DRIVE_BOUNDS = [-32, -34, 34, 46];
// Walkable exterior zones (main level): front lawn + drive + road beyond the gate.
export const EXT_WALK = [[-13, 9, 13, 33.3], [-3.2, 33.3, 3.2, 34.2], [-16, 34.2, 16, 42.5]];
export const GATE_Z = 33.75;

// Doors: x,z = centre of the opening on the wall line. axis 'x' = wall runs along x, 'z' = along z.
// a/b = room ids on either side; type: door | double | arch | gap; state: initial.
// hinge: which end of the opening (−1 = min coord, +1 = max coord); swing: side it opens into (−1/+1 along wall normal).
export const DOORS = [
  { id: 'front_door', x: 0, z: 6, axis: 'x', w: 1.5, h: 2.6, a: 'hall', b: 'verandah', type: 'double', state: 'locked', swing: -1, level: 'main' },
  { id: 'study', x: 1.5, z: 3.6, axis: 'z', w: 0.95, h: 2.4, a: 'hall', b: 'study', type: 'door', hinge: 1, swing: 1, state: 'open', level: 'main' },
  { id: 'master_bedroom', x: 1.5, z: -1.2, axis: 'z', w: 0.95, h: 2.4, a: 'hall', b: 'master_bedroom', type: 'door', hinge: -1, swing: 1, state: 'closed', level: 'main' },
  { id: 'split_door', x: 1.5, z: -3.5, axis: 'z', w: 0.9, h: 2.4, a: 'hall', b: 'stair_hi', type: 'door', hinge: 1, swing: 1, state: 'open', level: 'main' },
  { id: 'drawing_room', x: -1.5, z: 3.0, axis: 'z', w: 1.5, h: 2.6, a: 'hall', b: 'drawing_room', type: 'double', swing: -1, state: 'open', level: 'main' },
  { id: 'dining_room', x: -1.5, z: -2.4, axis: 'z', w: 1.3, h: 2.6, a: 'hall', b: 'dining_room', type: 'double', swing: -1, state: 'open', level: 'main' },
  { id: 'locked_room_door', x: -1.5, z: -6.5, axis: 'z', w: 0.9, h: 2.3, a: 'hall', b: 'locked_room', type: 'door', hinge: -1, swing: -1, state: 'locked', level: 'main' },
  { id: 'back_door', x: 0.6, z: -8, axis: 'x', w: 0.95, h: 2.4, a: 'hall', b: 'courtyard', type: 'door', hinge: 1, swing: -1, state: 'closed', level: 'main' },
  { id: 'nursery', x: 5.4, z: -3, axis: 'x', w: 0.9, h: 2.3, a: 'master_bedroom', b: 'nursery', type: 'door', hinge: -1, swing: -1, state: 'closed', level: 'main' },
  { id: 'bathroom', x: 8.75, z: -3, axis: 'x', w: 0.85, h: 2.3, a: 'master_bedroom', b: 'bathroom', type: 'door', hinge: 1, swing: -1, state: 'closed', level: 'main' },
  { id: 'pantry', x: -8, z: -5, axis: 'x', w: 0.85, h: 2.3, a: 'dining_room', b: 'pantry', type: 'door', hinge: -1, swing: -1, state: 'open', level: 'main' },
  { id: 'drawing_arch', x: -5.75, z: 0, axis: 'x', w: 2.4, h: 2.7, a: 'drawing_room', b: 'dining_room', type: 'arch', level: 'main' },
  { id: 'passage', x: -10, z: -4, axis: 'z', w: 0.95, h: 2.4, a: 'dining_room', b: 'passage', type: 'door', hinge: -1, swing: -1, state: 'closed', level: 'main' },
  { id: 'kitchen', x: -11.25, z: -18, axis: 'x', w: 0.95, h: 2.3, a: 'passage', b: 'kitchen', type: 'door', hinge: -1, swing: -1, state: 'open', level: 'main' },
  { id: 'kitchen_yard', x: -8, z: -18, axis: 'x', w: 0.9, h: 2.2, a: 'courtyard', b: 'kitchen', type: 'door', hinge: 1, swing: -1, state: 'closed', level: 'main' },
  // lower level
  { id: 'stair_gap', x: 2.4, z: -8, axis: 'x', w: 1.8, h: 2.9, a: 'stair_lo', b: 'lower_hall', type: 'gap', level: 'lower' },
  { id: 'godown', x: 0.3, z: -8, axis: 'x', w: 0.95, h: 2.2, a: 'lower_hall', b: 'godown', type: 'door', hinge: -1, swing: 1, state: 'open', level: 'lower' },
  { id: 'servants_rooms', x: -1, z: -9.25, axis: 'z', w: 0.85, h: 2.1, a: 'lower_hall', b: 'servants_rooms', type: 'door', hinge: 1, swing: -1, state: 'open', level: 'lower' },
  { id: 'generator_room', x: 6, z: -9.25, axis: 'z', w: 0.95, h: 2.2, a: 'lower_hall', b: 'generator_room', type: 'door', hinge: -1, swing: 1, state: 'closed', level: 'lower' },
  { id: 'flood_room', x: 3, z: -10.5, axis: 'x', w: 0.95, h: 2.2, a: 'lower_hall', b: 'flood_room', type: 'door', hinge: -1, swing: -1, state: 'closed', level: 'lower' },
  // memory pockets: exit doors are visual hints (light under/around them)
  { id: 'pocket_ch2_exit', x: -43.5, z: 0, axis: 'x', w: 0.9, h: 2.2, a: 'pocket_ch2', b: null, type: 'door', hinge: 1, swing: 1, state: 'locked', level: 'main', glow: true },
  { id: 'pocket_ch4_exit', x: -44, z: 8, axis: 'x', w: 0.9, h: 2.2, a: 'pocket_ch4', b: null, type: 'door', hinge: 1, swing: -1, state: 'locked', level: 'main', glow: true },
];

// Windows on exterior walls. sill/h relative to the room floor. out = +1/−1 direction of the outside along the wall normal.
export const WINDOWS = [
  { room: 'drawing_room', x: -8, z: 6, axis: 'x', w: 1.15, sill: 0.45, h: 2.35, out: 1, shutters: true },
  { room: 'drawing_room', x: -4.2, z: 6, axis: 'x', w: 1.15, sill: 0.45, h: 2.35, out: 1, shutters: true },
  { room: 'drawing_room', x: -10, z: 1.3, axis: 'z', w: 1.1, sill: 0.45, h: 2.35, out: -1, shutters: true },
  { room: 'drawing_room', x: -10, z: 4.8, axis: 'z', w: 1.1, sill: 0.45, h: 2.35, out: -1, shutters: true },
  { room: 'dining_room', x: -10, z: -1.6, axis: 'z', w: 1.1, sill: 0.6, h: 2.1, out: -1, shutters: true },
  { room: 'pantry', x: -10, z: -6.5, axis: 'z', w: 0.7, sill: 1.2, h: 0.9, out: -1 },
  { room: 'study', x: 4.2, z: 6, axis: 'x', w: 1.15, sill: 0.6, h: 2.1, out: 1, shutters: true },
  { room: 'study', x: 7.8, z: 6, axis: 'x', w: 1.15, sill: 0.6, h: 2.1, out: 1, shutters: true },
  { room: 'study', x: 10, z: 4.0, axis: 'z', w: 1.1, sill: 0.6, h: 2.1, out: 1, shutters: true },
  { room: 'master_bedroom', x: 10, z: -1.6, axis: 'z', w: 1.1, sill: 0.55, h: 2.2, out: 1, shutters: true },
  { room: 'master_bedroom', x: 10, z: 0.9, axis: 'z', w: 1.1, sill: 0.55, h: 2.2, out: 1, shutters: true },
  { room: 'bathroom', x: 10, z: -5.5, axis: 'z', w: 0.8, sill: 1.35, h: 0.95, out: 1 },
  { room: 'nursery', x: 5.4, z: -8, axis: 'x', w: 1.05, sill: 0.7, h: 1.9, out: -1, shutters: true },
  { room: 'locked_room', x: -3.75, z: -8, axis: 'x', w: 0.95, sill: 0.8, h: 1.6, out: -1, boarded: true },
  { room: 'hall', x: 0, z: 6, axis: 'x', w: 1.5, sill: 2.7, h: 0.6, out: 1, fanlight: true },
  { room: 'kitchen', x: -13, z: -21, axis: 'z', w: 0.9, sill: 1.0, h: 1.2, out: -1 },
  { room: 'kitchen', x: -9.5, z: -24, axis: 'x', w: 0.9, sill: 1.0, h: 1.2, out: -1 },
  { room: 'generator_room', x: 10, z: -8.5, axis: 'z', w: 0.8, sill: 1.5, h: 0.8, out: 1 },
  { room: 'servants_rooms', x: -4, z: -13, axis: 'x', w: 0.8, sill: 2.1, h: 0.5, out: -1, grate: true },
  { room: 'pocket_ch2', x: -46, z: -2, axis: 'z', w: 0.9, sill: 0.8, h: 1.4, out: -1, memory: true },
];

// Stairs / ramps for heightAt + navigation. Linear between (z0,y0) and (z1,y1) along `along` axis inside rect.
export const STAIRS = [
  { id: 'main_stair', rect: [1.55, -8.0, 3.25, -3.9], along: 'z', a: { at: -3.9, y: 0, level: 'main' }, b: { at: -8.0, y: -3.2, level: 'lower' }, steps: 14 },
  // ship's ladder against the hall's back wall, rising westward through the hatch; you step off it west onto the
  // attic boards above the locked room. Hatch (ceiling/floor hole) = ATTIC_HATCH.
  { id: 'attic_ladder', rect: [-1.45, -7.9, -0.05, -7.05], along: 'x', a: { at: -0.1, y: 0, level: 'main' }, b: { at: -1.45, y: ATTIC_Y, level: 'attic' }, ladder: true,
    rails: [{ level: 'main', rect: [-1.5, -7.05, -0.55, -6.95] }, { level: 'attic', rect: [-1.05, -7.05, 0.1, -6.95] }, { level: 'attic', rect: [-0.05, -7.95, 0.1, -6.95] }] },
  { id: 'front_steps', rect: [-1.7, 9.0, 1.7, 10.3], along: 'z', a: { at: 9.0, y: 0, level: 'main' }, b: { at: 10.3, y: -0.6, level: 'main' }, steps: 4 },
  { id: 'flood_step', rect: [2.45, -11.2, 3.55, -10.5], along: 'z', a: { at: -10.5, y: -3.2, level: 'lower' }, b: { at: -11.2, y: FLOOD_FLOOR, level: 'lower' }, steps: 2 },
];

export const ATTIC_HATCH = [-1.5, -7.9, 0.0, -7.05]; // x0,z0,x1,z1 of the hole in the hall ceiling / attic floor
export const WELL = { x: 4, z: -15.7, rIn: 0.72, rOut: 1.05, top: 0.8, water: FLOOD_WATER };
export const CAR = { x: -0.2, z: 38.4, rotY: 0 }; // faces −z (towards the gate and the house)

// Terrain height for the exterior (main level, outside rooms).
export function terrainY(x, z) {
  // house platform + courtyard at 0 is handled by rooms; this is the ground outside
  let y;
  if (z >= 9) {
    y = -0.6 - Math.max(0, Math.min(z, 36) - 12) * 0.06;
  } else {
    y = -0.6;
  }
  // hills: rising to the west, falling to the east (the downhill side)
  const ax = Math.abs(x);
  const side = Math.max(0, ax - 5);
  if (x < 0) y += side * 0.09 + Math.max(0, ax - 18) * 0.25;
  else y -= side * 0.05 + Math.max(0, ax - 18) * 0.15;
  // back slope behind the kitchen/courtyard rises
  if (z < -19) y += (-19 - z) * 0.18;
  // gentle undulation
  y += 0.25 * Math.sin(x * 0.21 + z * 0.13) * Math.min(1, side / 6) + 0.18 * Math.sin(z * 0.37 - x * 0.11) * Math.min(1, side / 6);
  return y;
}

// Anchors: [id, x, y(or null = floor/terrain), z, facing target [x,z] | rotY number, room]
// y null => floor height of the room / terrain.
export const ANCHORS = [
  ['spawn_drive_heir', -1.45, null, 36.9, [-1.0, 20], 'drive'],
  ['spawn_drive_spouse', 1.1, null, 36.9, [0.8, 20], 'drive'],
  ['spawn_hall_heir', -0.45, 0, 4.9, [-0.45, -4], 'hall'],
  ['spawn_hall_spouse', 0.45, 0, 4.9, [0.45, -4], 'hall'],
  ['split_heir', 2.4, -3.2, -9.3, [0, -9.3], 'lower_hall'],
  ['split_spouse', -2.9, 0, -1.0, [-1.5, -2.4], 'dining_room'],
  ['mourner_lower_a', -0.4, -3.2, -9.3, [5, -9.3], 'lower_hall'],
  ['mourner_lower_b', -3.2, -3.2, -6.6, [0.3, -8], 'godown'],
  ['mourner_lower_c', 7.0, -3.2, -6.9, [6, -9.25], 'generator_room'],
  ['mourner_lower_d', -4.2, -3.2, -10.6, [-1, -9.25], 'servants_rooms'],
  ['mourner_main_a', 0, 0, -6.4, [0, 4], 'hall'],
  ['mourner_main_b', 0, 0, 3.8, [0, -6], 'hall'],
  ['mourner_main_c', -6.4, 0, 3.4, [-1.5, 3], 'drawing_room'],
  ['mourner_main_d', -5.0, 0, -3.8, [-1.5, -2.4], 'dining_room'],
  ['mourner_main_e', 4.0, 0, -1.0, [1.5, -1.2], 'master_bedroom'],
  ['mourner_main_f', 3.6, 0, 3.0, [1.5, 3.6], 'study'],
  ['mourner_flood_a', 1.2, null, -12.0, [6, -14], 'flood_room'],
  ['mourner_flood_b', 4.0, null, -13.6, [3, -10.5], 'flood_room'],
  ['mourner_flood_c', 7.0, null, -12.2, [1, -13], 'flood_room'],
  ['well_top', 4.0, 0, -14.25, [4, -15.7], 'courtyard'],
  ['locked_room_center', -3.75, 0, -6.5, [-1.5, -6.5], 'locked_room'],
  ['car_seat', -0.62, null, 38.55, [-0.62, 20], 'drive'],
  ['ending_window', 0, ATTIC_Y, 5.45, [0, 30], 'attic'],
  ['pocket_ch2', -43.5, 0, -2.6, [-43.5, 0], 'pocket_ch2'],
  ['pocket_ch4', -44, 0, 10.6, [-44, 8], 'pocket_ch4'],
  // extra useful spots
  ['front_door_out', 0, 0, 7.6, [0, 6], 'verandah'],
  ['front_door_in', 0, 0, 4.9, [0, 0], 'hall'],
  ['gate', 0, null, 33.0, [0, 20], 'drive'],
  ['courtyard_door', 0.6, 0, -9.0, [4, -15.7], 'courtyard'],
  ['flood_well_breach', 4.0, null, -14.4, [4, -16], 'flood_room'],
  ['clock_front', -0.6, 0, 0.6, [-1.5, 0.6], 'hall'],
  ['locked_door_front', -0.7, 0, -6.5, [-1.5, -6.5], 'hall'],
  ['dumbwaiter_top_front', -3.0, 0, -4.4, [-3, -5], 'dining_room'],
  ['dumbwaiter_bottom_front', -3.0, -3.2, -4.6, [-3, -5.3], 'godown'],
  ['crank_front', 7.2, -3.2, -8.6, [8.2, -8.6], 'generator_room'],
  ['piano_front', -3.0, 0, 1.3, [-3, 0], 'drawing_room'],
  ['nursery_center', 5.4, 0, -5.4, [5.4, -8], 'nursery'],
  ['attic_hatch', -1.0, ATTIC_Y, -6.0, [0, 0], 'attic'],
  ['far_hill_ghost', -16, null, 25, [0, 25], 'drive'],
];

// 32 hidden-ghost spots: [id, x, y|null, z, facing target, room, note]
export const GHOST_SPOTS = [
  ['ghost_01', -8.5, null, 23.0, [0, 24], 'drive', 'a woman in the tea bushes (west), best in lightning'],
  ['ghost_02', 6.8, null, 31.5, [0, 37], 'drive', 'by the gate post, watching the car'],
  ['ghost_03', 4.8, 2.95, 8.95, [4.8, 20], 'verandah', 'child standing on the verandah roof edge'],
  ['ghost_04', 11.6, 0, -6.8, [11.6, 6], 'verandah', 'far end of the east verandah'],
  ['ghost_05', 14.5, null, 17.0, [2, 20], 'drive', 'under the shade tree east of the drive'],
  ['ghost_06', 0.55, 0, -7.45, [0, 6], 'hall', 'at the back door, end of the hall'],
  ['ghost_07', -2.3, 0, 3.0, [1.5, 3.0], 'drawing_room', 'just inside the drawing-room doorway'],
  ['ghost_08', -8.0, 0, 5.45, [-6, 2], 'drawing_room', 'by the front window, behind the curtain'],
  ['ghost_09', -1.95, 0, 0.45, [-5, 3], 'drawing_room', 'in the corner beside the piano'],
  ['ghost_10', -7.65, 0, -2.5, [-1.5, -2.5], 'dining_room', 'at the head of the dining table'],
  ['ghost_11', -8.0, 0, -5.45, [-8, 0], 'pantry', 'in the pantry doorway'],
  ['ghost_12', 9.45, 0, 5.45, [4, 3], 'study', 'study corner by the window'],
  ['ghost_13', 4.1, 0, 2.45, [4.1, 6], 'study', 'between the bookcases'],
  ['ghost_14', 3.6, 0, 1.6, [3.6, -3], 'master_bedroom', 'beside the bed, inside the net shadow'],
  ['ghost_15', 7.1, 0, -0.9, [7.1, -3], 'master_bedroom', 'behind you at the dressing mirror'],
  ['ghost_16', 9.55, 0, -7.55, [8, -4], 'bathroom', 'behind the tub'],
  ['ghost_17', 7.1, 0, -7.6, [4, -4], 'nursery', 'nursery corner'],
  ['ghost_18', 5.4, 0, -7.55, [5.4, -14], 'nursery', 'facing out of the nursery window toward the well'],
  ['ghost_19', -5.6, 0, -7.6, [-1.5, -6.5], 'locked_room', 'in the locked room facing the door'],
  ['ghost_20', -11.25, 0, -17.2, [-11.25, -4], 'passage', 'far end of the covered passage'],
  ['ghost_21', -11.8, 0, -23.3, [-8, -20], 'kitchen', 'by the cold stove'],
  ['ghost_22', 5.3, 0, -14.9, [0.6, -9], 'courtyard', 'Budhni at the well'],
  ['ghost_23', 9.3, 0, -17.3, [0, -9], 'courtyard', 'courtyard far corner by the wall'],
  ['ghost_24', -6.2, 0, -12.6, [3, -12], 'courtyard', 'under the swing tree'],
  ['ghost_25', 2.4, -3.2, -10.2, [2.4, -3], 'lower_hall', 'at the stair foot, looking up'],
  ['ghost_26', -5.4, -3.2, -7.5, [0.3, -6], 'godown', 'between the tea chests'],
  ['ghost_27', -6.4, -3.2, -12.4, [-1, -10], 'servants_rooms', 'sitting on the charpoy'],
  ['ghost_28', 9.4, -3.2, -6.6, [6, -9], 'generator_room', 'behind the generator'],
  ['ghost_29', 7.4, null, -14.4, [1, -11], 'flood_room', 'standing in the water, far corner'],
  ['ghost_30', 4.0, null, -14.8, [4, -10.5], 'flood_room', 'in the breach to the well shaft'],
  ['ghost_31', -3.4, ATTIC_Y, -3.6, [2, -2], 'attic', 'among the dust sheets'],
  ['ghost_32', 0.7, ATTIC_Y, 5.3, [0, -7], 'attic', 'at the attic window'],
];

// Interactables: id → {x,y,z, room, radius, prompt, visibleTo}
// y = height of the object (for raycast proxies and walk-to); radius = use distance from the walkable spot.
export const INTERACTABLES = [
  { id: 'key_urli', x: 2.15, y: 0.25, z: 7.55, room: 'verandah', radius: 1.3, prompt: 'Look under the urli' },
  { id: 'front_door', x: 0, y: 1.2, z: 6.15, room: 'verandah', radius: 1.4, prompt: 'Open the door' },
  { id: 'maa_letter', x: 6.0, y: 0.82, z: 4.25, room: 'study', radius: 1.3, prompt: 'Read the letter' },
  { id: 'study_safe', x: 8.6, y: 1.3, z: 2.12, room: 'study', radius: 1.3, prompt: 'The safe' },
  { id: 'fuse_board', x: 9.84, y: -1.65, z: -10.2, room: 'generator_room', radius: 1.3, prompt: 'Fuse board' },
  { id: 'dumbwaiter_top', x: -3.0, y: 1.0, z: -4.9, room: 'dining_room', radius: 1.3, prompt: 'Dumbwaiter' },
  { id: 'dumbwaiter_bottom', x: -3.0, y: -2.2, z: -4.9, room: 'godown', radius: 1.3, prompt: 'Dumbwaiter' },
  { id: 'photo_code', x: 5.0, y: -1.75, z: -10.42, room: 'lower_hall', radius: 1.3, prompt: 'Photograph' },
  { id: 'music_box', x: 6.9, y: 0.78, z: -3.55, room: 'nursery', radius: 1.2, prompt: 'Music box', visibleTo: 'heir' },
  { id: 'piano', x: -3.0, y: 0.95, z: 0.55, room: 'drawing_room', radius: 1.4, prompt: 'Piano' },
  { id: 'floorboard', x: 4.3, y: 0.03, z: -6.9, room: 'nursery', radius: 1.2, prompt: 'Loose floorboard' },
  { id: 'rintu_box', x: 4.3, y: -0.05, z: -6.9, room: 'nursery', radius: 1.2, prompt: "Rintu's tin box", enabled: false },
  { id: 'clock', x: -1.22, y: 1.5, z: 0.6, room: 'hall', radius: 1.3, prompt: 'Grandfather clock' },
  { id: 'pendulum', x: 6.6, y: -3.45, z: -14.3, room: 'flood_room', radius: 1.1, prompt: 'Something under the water' },
  { id: 'generator_crank', x: 7.95, y: -2.5, z: -8.6, room: 'generator_room', radius: 1.3, prompt: 'Crank the generator' },
  { id: 'locked_room_door', x: -1.5, y: 1.1, z: -6.5, room: 'hall', radius: 1.3, prompt: 'The locked door' },
  { id: 'deuta_coat', x: 1.25, y: 1.4, z: 0.9, room: 'hall', radius: 1.3, prompt: "Deuta's coat" },
  { id: 'gramophone', x: -2.3, y: 1.0, z: 5.35, room: 'drawing_room', radius: 1.3, prompt: 'Gramophone' },
  { id: 'dressing_mirror', x: 7.1, y: 1.4, z: -2.8, room: 'master_bedroom', radius: 1.3, prompt: 'Mirror' },
  { id: 'well', x: 4.0, y: 0.8, z: -14.7, room: 'courtyard', radius: 1.4, prompt: 'The well' },
  // extras
  { id: 'car', x: -1.0, y: 1.0, z: 38.0, room: 'drive', radius: 1.6, prompt: 'The car' },
  { id: 'gate', x: 0, y: 1.0, z: 33.75, room: 'drive', radius: 1.8, prompt: 'Gate' },
  { id: 'back_door', x: 0.6, y: 1.1, z: -7.85, room: 'hall', radius: 1.3, prompt: 'Back door' },
  { id: 'attic_hatch', x: -0.55, y: 1.4, z: -7.45, room: 'hall', radius: 1.4, prompt: 'Ladder to the attic' },
  { id: 'telephone', x: 1.2, y: 0.95, z: -5.2, room: 'hall', radius: 1.2, prompt: 'Telephone' },
  { id: 'ledger', x: 3.2, y: 0.9, z: 2.35, room: 'study', radius: 1.2, prompt: 'Estate ledgers' },
  { id: 'family_photos', x: -1.42, y: 1.6, z: -4.5, room: 'hall', radius: 1.3, prompt: 'Family photographs' },
  { id: 'radio', x: -12.7, y: 1.2, z: -19.5, room: 'kitchen', radius: 1.2, prompt: 'Radio' },
  { id: 'nursery_drawings', x: 3.35, y: 1.2, z: -5.5, room: 'nursery', radius: 1.4, prompt: 'Drawings', visibleTo: 'spouse' },
  { id: 'fuse_slot_safe', x: 8.6, y: 1.3, z: 2.2, room: 'study', radius: 1.3, prompt: 'Ceramic fuse', enabled: false },
  { id: 'pocket_ch2_exit', x: -43.5, y: 1.1, z: 0.0, room: 'pocket_ch2', radius: 1.2, prompt: 'Go out' },
  { id: 'pocket_ch4_exit', x: -44, y: 1.1, z: 8.0, room: 'pocket_ch4', radius: 1.2, prompt: 'Go out' },
];

// Room variants (setRoomVariant(roomId, variantId)); 'split' = per-role versions at once.
export const VARIANTS = {
  nursery: ['default', 'heir1994', 'spouseEmpty', 'split', 'open'],
  locked_room: ['closed', 'heir', 'spouse', 'split'],
  photos: ['normal', 'scratched', 'split'],
  hall_coat: ['present', 'gone'],
  floorboard: ['closed', 'open'],
  safe: ['closed', 'open'],
  fuse: ['safe', 'carried', 'dumbwaiter', 'board'],
  dumbwaiter: ['top', 'bottom'],
  pendulum: ['water', 'carried', 'clock'],
  warnings: ['hidden', 'shown'], // the Mourner's scratched words ("GO") in plain sight
};
export const VARIANT_DEFAULTS = { nursery: 'default', locked_room: 'closed', photos: 'split', hall_coat: 'present',
  floorboard: 'closed', safe: 'closed', fuse: 'safe', dumbwaiter: 'top', pendulum: 'water', warnings: 'shown' };
