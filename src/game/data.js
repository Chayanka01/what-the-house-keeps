// GAMEPLAY data tables. Text lives in src/story; this is placement, timing, rules.

// Hidden ghosts: variant (CHARS watcher variant), who can see it, chapter range.
export const GHOSTS = {
  ghost_01: { variant: 'tea_figure', to: 'both', ch: [0, 0], lightningOnly: true, range: 40 },
  ghost_02: { variant: 'man', to: 'spouse', ch: [0, 0], range: 30 },
  ghost_03: { variant: 'roof_child', to: 'both', ch: [0, 1], range: 30 },
  ghost_04: { variant: 'couple', to: 'both', ch: [0, 4], range: 22 },
  ghost_05: { variant: 'coat', to: 'both', ch: [0, 2], range: 35 },
  ghost_06: { variant: 'child_moyna', to: 'spouse', ch: [1, 4] },
  ghost_07: { variant: 'peek', to: 'heir', ch: [1, 2] },
  ghost_08: { variant: 'bride', to: 'spouse', ch: [3, 5] },
  ghost_09: { variant: 'woman', to: 'both', ch: [1, 1] },
  ghost_10: { variant: 'old_man', to: 'spouse', ch: [1, 2] },
  ghost_11: { variant: 'deuta', to: 'spouse', ch: [1, 2] },
  ghost_12: { variant: 'man', to: 'heir', ch: [1, 1] },
  ghost_13: { variant: 'old_woman', to: 'spouse', ch: [3, 4] },
  ghost_14: { variant: 'net_woman', to: 'both', ch: [1, 3] },
  ghost_15: { variant: 'maa', to: 'heir', ch: [1, 4] },
  ghost_16: { variant: 'woman', to: 'spouse', ch: [1, 4] },
  ghost_17: { variant: 'rintu', to: 'spouse', ch: [3, 3] },
  ghost_18: { variant: 'rintu', to: 'heir', ch: [3, 3] },
  ghost_19: { variant: 'tall_woman', to: 'both', ch: [5, 5] },
  ghost_20: { variant: 'old_woman', to: 'both', ch: [1, 3] },
  ghost_21: { variant: 'maa', to: 'heir', ch: [1, 2] },
  ghost_22: { variant: 'well_kneeler', to: 'both', ch: [1, 4], range: 25 },
  ghost_23: { variant: 'lantern_man', to: 'both', ch: [4, 4], range: 25 },
  ghost_24: { variant: 'child_stand', to: 'both', ch: [1, 4], range: 22 },
  ghost_25: { variant: 'stair_child', to: 'heir', ch: [2, 2] },
  ghost_26: { variant: 'under_table', to: 'heir', ch: [2, 4] },
  ghost_27: { variant: 'bed_sitter', to: 'heir', ch: [2, 4] },
  ghost_28: { variant: 'man', to: 'heir', ch: [2, 2] },
  ghost_29: { variant: 'woman', to: 'heir', ch: [4, 4] },
  ghost_30: { variant: 'under_water', to: 'both', ch: [4, 4] },
  ghost_31: { variant: 'tall_woman', to: 'both', ch: [3, 4] },
  ghost_32: { variant: 'window_face', to: 'both', ch: [3, 4], range: 30 },
};

// Where each chapter (re)starts. Checkpoint = both players placed here.
export const CHECKPOINTS = {
  0: { heir: 'spawn_drive_heir', spouse: 'spawn_drive_spouse' },
  1: { heir: 'spawn_hall_heir', spouse: 'spawn_hall_spouse' },
  2: { heir: 'split_heir', spouse: 'split_spouse' },
  3: { heir: 'spawn_hall_heir', spouse: 'spawn_hall_spouse' },
  4: { heir: 'spawn_hall_heir', spouse: 'spawn_hall_spouse' },
  5: { heir: 'spawn_hall_heir', spouse: 'spawn_hall_spouse' },
};

// Clock time (h, m) shown at the start of each chapter, and whether the clock runs.
export const CLOCK = { 0: [22, 40, true], 1: [23, 0, true], 2: [23, 47, false], 3: [23, 47, false], 4: [23, 47, false], 5: [3, 33, true] };

// Flags implied as done when jumping straight to chapter n (dev / tests / continue).
export const PREREQ = {
  1: { key: 1, frontDoor: 1 },
  2: { key: 1, frontDoor: 1, letterHeir: 1, letterSpouse: 1, coatSeen: 1 },
  3: { key: 1, frontDoor: 1, letterHeir: 1, letterSpouse: 1, coatSeen: 1, codeSeen: 1, safeOpen: 1, fuseDown: 1, power: 1, splitDone: 1 },
  4: { key: 1, frontDoor: 1, letterHeir: 1, letterSpouse: 1, coatSeen: 1, codeSeen: 1, safeOpen: 1, fuseDown: 1, power: 1, splitDone: 1, melody: 1, boardUp: 1, hasKey: 1 },
  5: { key: 1, frontDoor: 1, letterHeir: 1, letterSpouse: 1, coatSeen: 1, codeSeen: 1, safeOpen: 1, fuseDown: 1, power: 1, splitDone: 1, melody: 1, boardUp: 1, hasKey: 1, pendulum: 1, memory: 1, clockRuns: 1 },
};

// Director: per-chapter tension curve [start, end] over the chapter's nominal minutes, scare budget.
export const PACING = {
  0: { t: [0.06, 0.16], min: 6, budget: 2, loud: 0 },
  1: { t: [0.14, 0.34], min: 10, budget: 3, loud: 1 },
  2: { t: [0.3, 0.55], min: 12, budget: 3, loud: 1 },
  3: { t: [0.26, 0.5], min: 12, budget: 3, loud: 1 },
  4: { t: [0.45, 0.75], min: 12, budget: 3, loud: 2 },
  5: { t: [0.35, 0.3], min: 8, budget: 0, loud: 0 },
};

// Scare catalogue. Runs on the target phone via fx 'scare'. `who` picks a target role, `room` restricts
// to that target being in one of these rooms (null = anywhere), `mourner:false` = only when it is absent.
export const SCARES = [
  { id: 'lightning_tea', ch: [0], who: 'any', rooms: ['drive', 'verandah'], loud: false },
  { id: 'search_calls', ch: [0, 4], who: 'both', rooms: null, loud: false },
  { id: 'piano_lone', ch: [1], who: 'both', rooms: null, loud: false },
  { id: 'footsteps_above', ch: [1, 2], who: 'any', rooms: null, loud: false },
  { id: 'mirror_face', ch: [1, 3], who: 'heir', rooms: ['master_bedroom'], loud: true },
  { id: 'maa_come_eat', ch: [1, 2], who: 'spouse', rooms: null, loud: false },
  { id: 'knock_hatch', ch: [2], who: 'spouse', rooms: ['dining_room'], loud: false },
  { id: 'wet_footprints', ch: [2, 3, 4], who: 'any', rooms: null, loud: false, mourner: false },
  { id: 'whisper_here', ch: [2, 3], who: 'any', rooms: null, loud: false },
  { id: 'door_creak', ch: [1, 2, 3], who: 'any', rooms: null, loud: false },
  { id: 'mimic', ch: [3, 4], who: 'any', rooms: null, loud: true, apart: true, mourner: false },
  { id: 'rintu_shh', ch: [3], who: 'spouse', rooms: ['nursery'], loud: false },
  { id: 'object_fall', ch: [2, 3, 4], who: 'any', rooms: null, loud: false },
  { id: 'lightning_figure', ch: [1, 2, 3, 4], who: 'any', rooms: null, loud: true, mourner: false },
  { id: 'well_sib', ch: [4], who: 'both', rooms: null, loud: false },
  { id: 'budhni_water', ch: [1, 4], who: 'any', rooms: ['courtyard', 'passage', 'kitchen'], loud: false },
  { id: 'glass_tap', ch: [1, 2, 3], who: 'any', rooms: ['drawing_room', 'verandah', 'master_bedroom', 'study'], loud: false },
];

// Mourner tuning
export const MOURNER = {
  walk: 0.85, search: 1.05, pursue: 2.15, // m/s (players walk 1.5, run 2.6)
  fov: Math.cos((115 / 2) * Math.PI / 180),
  sightLit: 17, sightMoving: 7, sightNear: 1.5,
  hearRun: 11, hearDoor: 13, hearCrank: 16,
  takeDist: 0.95, loseAfter: 5.5, searchTime: 9,
};

export const POCKET = { 2: 'pocket_ch2', 3: 'pocket_ch2', 4: 'pocket_ch4', 1: 'pocket_ch2', 5: 'pocket_ch4' };
export const POCKET_HINT = { pocket_ch2: 'pocket_hint_ch2', pocket_ch4: 'pocket_hint_ch4' };

// Fallback melody if AUDIO does not export one (docs/AUDIO.md THE MELODY).
export const MELODY = [6, 8, 7, 3, 6, 5, 4, 3];

// Readable things: interactable id → note id (tap → showNote).
export const READ_MAP = {
  maa_letter: 'maa_letter', family_photos: 'photo_family', photo_family: 'photo_family', photo_wedding: 'photo_wedding',
  photo_funeral: 'photo_funeral', ledger: 'estate_ledger', estate_ledger: 'estate_ledger', deuta_coat: 'deuta_coat',
  photo_code: 'photo_code', scratch_go: 'scratch_go', scratch_take: 'scratch_take', budhni_card: 'budhni_card',
  pocket_hint_ch2: 'pocket_hint_ch2', rintu_drawings: 'rintu_drawings', nursery_drawings: 'drawing_melody',
  drawing_melody: 'drawing_melody', drawing_well: 'drawing_well', scratch_keep: 'scratch_keep', scratch_wait: 'scratch_wait',
  pocket_hint_ch4: 'pocket_hint_ch4', maa_box: 'maa_box', place_card: 'place_card', gramophone: 'gramophone',
  dressing_mirror: 'dressing_mirror', well: 'well', telephone: 'telephone', radio: 'radio', car: 'car', gate: 'gate',
};
export const READABLES = Object.keys(READ_MAP);
