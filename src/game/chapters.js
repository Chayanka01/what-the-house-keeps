// The six chapter scripts. Each runs on the HOST as async(S, c, {fresh}). They must be resumable: every
// step checks the shared flags first, so a host take-over or Continue re-enters at the right beat.
// c.wait(sec), c.until(pred, timeoutSec) → true if pred met. Presentation goes out via S.fx.
import { CHECKPOINTS } from './data.js';

const INSIDE_NOT = ['drive', 'verandah', null, undefined];

function humans(S) { return S.players().filter((p) => !p.bot); }
function allIn(S, rooms) { const h = humans(S); return h.length > 0 && h.every((p) => rooms.includes(p.room)); }
function anyIn(S, rooms) { return humans(S).some((p) => rooms.includes(p.room)); }
function hint(S, key, to = 'both', extra) { const t = S.G.story?.hints?.[key]; if (t) S.fx('hint', { text: S.H.text(t, extra) }, to); }
function sub(S, key, to = 'both', ms = 3200) { const t = S.G.story?.subtitles?.[key]; if (t) S.fx('subtitle', { text: S.H.text(t), ms }, to); }
function sound(S, name, place, to = 'both', extra = {}) { const p = place ? S.H.placePos(place) : null; S.fx('sound', { name, pos: S.H.arr(p), ...extra }, to); }
function markScare(S, id) { const u = S.st('dir.used') || []; if (!u.includes(id)) { u.push(id); S.set('dir.used', u); } }

// Rintu counts to ten: everyone must be still with the torch off by "doh".
async function count(S, c, o = {}) {
  S.set('f.counting', 1);
  S.fx('count', { step: 1.05, first: !!o.first }, 'both');
  await c.wait(11.2);
  S.set('f.counting', null);
}
function hidden(p) { return p.still && !p.flashOn; }

// spawn the Mourner after a count: if someone was not hidden, it already knows roughly where.
function spawnAfterCount(S, { patrol, bias, level }) {
  const ps = humans(S).filter((p) => !S.isTaken(p.role) && (!level || p.level === level || level === 'any'));
  const exposed = ps.find((p) => !hidden(p));
  const anchors = patrol.map((id) => ({ id, pos: S.H.anchorPos(id) })).filter((a) => a.pos);
  if (!anchors.length) return false;
  const ref = (exposed || ps[0])?.pos;
  // start out of sight but not absurdly far: the farthest anchor within 22 m, else the farthest
  let start = anchors[0];
  if (ref) {
    const sorted = anchors.slice().sort((a, b) => b.pos.distanceTo(ref) - a.pos.distanceTo(ref));
    start = sorted.find((a) => a.pos.distanceTo(ref) < 22) || sorted[0];
  }
  if (exposed) return S.mourner.spawn({ anchor: start.id, mode: 'search', target: exposed.pos, patrol, bias });
  return S.mourner.spawn({ anchor: start.id, patrol, bias });
}

const LOWER = ['mourner_lower_a', 'mourner_lower_b', 'mourner_lower_c', 'mourner_lower_d'];
const MAIN = ['mourner_main_a', 'mourner_main_b', 'mourner_main_c', 'mourner_main_d', 'mourner_main_e', 'mourner_main_f'];
const FLOOD = ['mourner_flood_a', 'mourner_flood_b', 'mourner_flood_c'];

export const CHAPTERS = {
  // ───────────────────────── 0 · Arrival · 10:40 pm ─────────────────────────
  0: async (S, c, { fresh }) => {
    S.set('weather', [1, 0.85]); S.set('power', 1);
    if (fresh && !S.flag('arrived')) {
      S.fx('fade', { black: true, ms: 0 }, 'both');
      await c.wait(0.6);
      S.fx('chapter', { n: 0 }, 'both');
      await c.wait(4.5);
      S.fx('fade', { black: false, ms: 3000 }, 'both');
      S.fx('tutorial', {}, 'both');
      S.setFlag('arrived');
      await c.wait(9);
      markScare(S, 'search_calls');
      S.fx('scare', { id: 'search_calls' }, 'both');
    }
    if (!S.flag('frontDoor')) {
      // objectives.js shows the goal after the controls tutorial and nudges (with a glow) if nothing happens
      await c.until(() => S.flag('frontDoor'));
    }
    await c.until(() => humans(S).every((p) => !INSIDE_NOT.includes(p.room)), 50);
    S.next(1);
  },

  // ───────────────────────── 1 · The Hall · 11:00 pm ─────────────────────────
  1: async (S, c, { fresh }) => {
    const { G } = S;
    S.set('weather', [1, 0.6]); S.set('power', 1); S.set('doors.front_door', 'open');
    if (fresh) {
      S.fx('chapter', { n: 1, chime: 11 }, 'both');
      await c.wait(6);
      hint(S, 'ch1_explore');
    }
    const t0 = S.time();
    // quiet beats while they explore: the piano by itself; Deuta's echo when the SPOUSE is at his coat
    const heirRead = () => S.flag('letterHeir') || (G.solo && S.flag('letterSpouse'));
    while (!heirRead()) {
      await c.until(() => heirRead() || (!S.flag('pianoLone') && anyIn(S, ['drawing_room'])) || (!S.flag('coatEcho') && spouseAtCoat(S)), 600);
      if (!S.flag('pianoLone') && anyIn(S, ['drawing_room']) && !heirRead()) {
        S.setFlag('pianoLone'); markScare(S, 'piano_lone');
        await c.wait(1.5);
        S.fx('hush', { ms: 1000 }, 'both');
        await c.wait(1);
        sound(S, 'piano_lone', 'piano'); sub(S, 'snd_piano_note');
      }
      if (!S.flag('coatEcho') && spouseAtCoat(S)) {
        S.setFlag('coatEcho');
        await c.wait(1.2);
        const p = S.H.placePos('deuta_coat');
        S.fx('say', { id: 'vo_deuta_coat', pos: S.H.arr(p ? p.clone().add(S.H.V(-12, 2, -9)) : null) }, 'both');
      }
      if (S.time() - t0 > 360 && !heirRead()) { hint(S, 'ch1_explore'); await c.wait(60); }
    }
    hint(S, 'ch1_after_letter');
    // let it sink in, then the clock stops
    await c.wait(S.idle(Math.max(25, 150 - (S.time() - t0))));
    await c.until(() => anyIn(S, ['hall', 'drawing_room', 'dining_room', 'study']), 40);
    S.fx('hush', { ms: 1200 }, 'both'); await c.wait(1);
    sound(S, 'clock_stop', 'clock'); S.set('clock', [23, 47, 0]); sub(S, 'snd_clock_stop');
    await c.wait(3.2);
    S.fx('lightning', { intensity: 1, near: true }, 'both');
    S.set('power', 0); sound(S, 'power_down', null); sub(S, 'snd_power_out');
    await c.wait(1.8);
    S.set('f.cutscene', 1);
    sound(S, 'door_slam', 'split_door'); S.fx('vibrate', { pattern: [120] }, 'both');
    S.fx('fade', { black: true, ms: 350 }, 'both');
    await c.wait(1.4);
    S.fx('teleport', { anchor: CHECKPOINTS[2].heir }, 'heir');
    S.fx('teleport', { anchor: CHECKPOINTS[2].spouse }, 'spouse');
    S.set('doors.split_door', 'locked');
    await c.wait(0.5);
    S.set('f.cutscene', null);
    S.next(2);
  },

  // ───────────────────────── 2 · Split · 11:47 pm ─────────────────────────
  2: async (S, c, { fresh }) => {
    S.set('power', S.flag('fuseIn') ? 1 : 0);
    if (!S.flag('fuseIn')) S.set('doors.split_door', 'locked');
    const bias = S.H.placePos('fuse_board') || S.H.placePos('generator_room');
    S.mourner.setPatrol(LOWER, bias);
    if (fresh) {
      S.fx('chapter', { n: 2 }, 'both');
      await c.wait(2);
      S.fx('fade', { black: false, ms: 2200 }, 'both');
      await c.wait(3);
      hint(S, 'ch2_heir', 'heir'); hint(S, 'ch2_spouse', 'spouse');
    }
    // nudges
    (async () => {
      try {
        await c.until(() => S.flag('codeSeen'), 40); if (!S.flag('codeSeen')) hint(S, 'ch2_photo', 'heir');
        await c.until(() => S.flag('safeOpen'), 40); if (!S.flag('safeOpen')) hint(S, 'ch2_safe', 'spouse');
      } catch (e) { /* cancelled */ }
    })();
    // the hiding lesson: the first walk
    if (!S.flag('tutorialDone') && !S.flag('fuseIn')) {
      await c.until(() => S.flag('codeSeen') || S.flag('fuseDown'), S.idle(55));
      // the lesson is said BEFORE the count, with time to read it (both: the spouse hears the count too)
      await c.wait(2);
      hint(S, 'hide_first', 'both');
      await c.wait(7);
      await count(S, c, { first: true });
      const route = ['mourner_lower_d', 'mourner_lower_c', 'mourner_lower_b', 'mourner_lower_a'];
      S.mourner.spawn({ anchor: route[0], tutorial: route.slice(1), patrol: LOWER, bias });
      await c.until(() => !S.mourner.active || S.flag('fuseIn'), 75);
      if (S.mourner.active && !S.flag('fuseIn')) { S.mourner.leave(); await c.until(() => !S.mourner.active, 15); }
      S.setFlag('tutorialDone');
      hint(S, 'hide_gone', 'heir');
    }
    // the hunt until the power is back
    while (!S.flag('fuseIn')) {
      await c.until(() => S.flag('fuseIn'), 30 + S.rand() * 25);
      if (S.flag('fuseIn')) break;
      if (S.mourner.active || S.isTaken('heir') || S.time() - (S.lastTake ?? -99) < 35) continue;
      await count(S, c);
      if (S.flag('fuseIn')) break;
      spawnAfterCount(S, { patrol: LOWER, bias, level: 'lower' });
      await c.until(() => !S.mourner.active || S.flag('fuseIn'), 70);
      if (S.mourner.active && S.mourner.state === 'walking') S.mourner.leave();
    }
    // light
    S.mourner.despawn();
    S.set('power', 1); sound(S, 'power_up', null); sub(S, 'snd_power_on');
    await c.wait(2);
    S.set('doors.split_door', 'open'); sound(S, 'door_unlock', 'split_door');
    S.setFlag('splitDone');
    hint(S, 'ch2_reunite');
    await c.until(() => allIn(S, ['hall']) || (humans(S).length === 2 && humans(S)[0].pos.distanceTo(humans(S)[1].pos) < 3), 150);
    await c.wait(2);
    S.next(3);
  },

  // ───────────────────────── 3 · Rintu's Room · 12:30 am ─────────────────────────
  3: async (S, c, { fresh }) => {
    S.set('power', 1); S.set('doors.split_door', 'open'); S.set('doors.nursery', 'open');
    if (fresh) {
      S.fx('chapter', { n: 3, chime: 1 }, 'both');
      await c.wait(6);
      hint(S, 'ch3_nursery');
    }
    if (!S.flag('melody')) {
      await c.until(() => anyIn(S, ['nursery']), 150);
      await c.wait(5);
      hint(S, 'ch3_melody');
      let t = S.time();
      while (!S.flag('melody')) {
        await c.until(() => S.flag('melody'), 90);
        if (!S.flag('melody') && S.time() - t > 85) { hint(S, 'stuck_generic'); t = S.time(); }
      }
      S.fx('toast', { text: S.G.story?.ui?.pianoRight || '' }, 'both');
      S.fx('piano_close', {}, 'both');
    }
    if (!S.flag('hasKey')) {
      sound(S, 'floorboard_pry', 'floorboard'); sub(S, 'snd_floorboard');
      hint(S, 'ch3_floorboard');
      await c.until(() => S.flag('hasKey'));
    }
    // Rintu says shh, then counts; it walks the main floor and stands between you and the hall door.
    if (!S.flag('ch3walk')) {
      S.setFlag('ch3walk');
      await c.wait(6);
      S.fx('say', { id: 'vo_rintu_shh', private: true }, 'both');
      await c.wait(2);
      await count(S, c);
      const bias = S.H.placePos('locked_room_door') || S.H.anchorPos('spawn_hall_heir');
      spawnAfterCount(S, { patrol: MAIN, bias, level: 'any' });
      await c.until(() => !S.mourner.active, 80);
      if (S.mourner.active) { S.mourner.leave(); await c.until(() => !S.mourner.active, 15); }
      S.mourner.despawn();
    }
    hint(S, 'ch3_key_door');
    await c.until(() => S.flag('triedDoor'), 120);
    await c.wait(2.5);
    S.set('f.cutscene', 1);
    S.fx('fade', { black: true, ms: 1800 }, 'both');
    await c.wait(2.4);
    S.fx('teleport', { anchor: CHECKPOINTS[4].heir }, 'heir');
    S.fx('teleport', { anchor: CHECKPOINTS[4].spouse }, 'spouse');
    S.set('f.cutscene', null);
    S.next(4);
  },

  // ───────────────────────── 4 · The Well · 2:10 am ─────────────────────────
  4: async (S, c, { fresh }) => {
    const { G } = S;
    S.set('power', 0); S.set('weather', [1, 0.9]);
    S.set('doors.flood_room', 'open'); S.set('doors.generator_room', 'open'); S.set('doors.split_door', 'open');
    // generator crank: while held the flood room has light; let go and it fades in ~3 s
    let crankNoise = 0, wasLit = false, darkT = 0;
    S.chapterTick = (dt) => {
      if (S.flag('pendulum')) { if (S.st('power')) S.set('power', 0); return; }
      const d = !!S.st('crank.d');
      let l = S.st('crank.l') || 0;
      const nl = Math.max(0, Math.min(1, l + (d ? dt * 0.6 : -dt * 0.22)));
      if (Math.abs(nl - l) > 0.04 || (nl === 0 && l !== 0) || (nl === 1 && l !== 1)) S.set('crank.l', +nl.toFixed(2));
      l = nl;
      const lit = l > 0.35;
      if (lit !== !!S.st('power')) S.set('power', lit ? 1 : 0);
      if (d) {
        crankNoise -= dt;
        if (crankNoise <= 0) { crankNoise = 2.5; S.mourner.noise(S.H.placePos('generator_crank') || S.H.placePos('generator_room'), 16); }
      }
      if (wasLit && !lit) {
        // the lights die: the water is not empty
        darkT = 0;
        sub(S, 'snd_crank_stop');
        for (const p of humans(S)) if (p.room === 'flood_room') { S.fx('scare_hands', {}, p.role); }
      }
      darkT += dt;
      wasLit = lit;
    };
    if (fresh) {
      S.fx('chapter', { n: 4 }, 'both');
      await c.wait(5);
      S.fx('lightning', { intensity: 1, near: true }, 'both');
      hint(S, 'ch4_clock');
    }
    if (!S.flag('pendulum')) {
      await c.until(() => S.flag('clockSeen'), 30);
      hint(S, 'ch4_flood'); await c.wait(5); hint(S, 'ch4_crank');
      const bias = S.H.placePos('generator_crank') || S.H.placePos('generator_room');
      const patrol = LOWER.concat(FLOOD);
      let first = true;
      while (!S.flag('pendulum')) {
        await c.until(() => S.flag('pendulum'), first ? 25 : 25 + S.rand() * 20);
        first = false;
        if (S.flag('pendulum')) break;
        if (S.mourner.active || S.time() - (S.lastTake ?? -99) < 35) continue;
        if (humans(S).some((p) => S.isTaken(p.role))) continue;
        await count(S, c);
        if (S.flag('pendulum')) break;
        spawnAfterCount(S, { patrol, bias, level: 'any' });
        await c.until(() => !S.mourner.active || S.flag('pendulum'), 90);
        if (S.mourner.active && S.mourner.state !== 'pursuing' && S.mourner.state !== 'taking') S.mourner.leave();
      }
    }
    S.mourner.despawn();
    S.set('crank', { d: 0, l: 0 });
    if (!S.flag('memory')) {
      // the memory: the courtyard, 1994, dusk
      await c.wait(2);
      S.set('f.cutscene', 1);
      S.fx('memory', {}, 'both');
      await c.wait(40);
      S.set('f.cutscene', null);
      S.setFlag('memory');
    }
    S.chapterTick = null;
    if (!S.flag('pendulumIn')) {
      const holder = S.item('pendulum') || 'heir';
      hint(S, 'ch4_return', holder);
      await c.until(() => S.flag('pendulumIn'));
    }
    sound(S, 'clock_start', 'clock'); sub(S, 'snd_clock_start');
    S.set('clock', [3, 33, 1]);
    S.setFlag('clockRuns');
    await c.wait(3);
    S.next(5);
  },

  // ───────────────────────── 5 · The Locked Room · 3:33 am ─────────────────────────
  5: async (S, c, { fresh }) => {
    const { G } = S;
    S.set('power', 1); S.set('weather', [0.6, 0.7]);
    S.set('clock', [3, 33, 1]);
    if (!S.item('key')) S.setItem('key', 'heir');
    if (fresh && !S.flag('lockedOpen')) {
      S.fx('chapter', { n: 5, chime: 3 }, 'both');
      await c.wait(6);
      hint(S, 'ch5_door');
    }
    await c.until(() => S.flag('lockedOpen'));
    await c.until(() => anyIn(S, ['locked_room']), 45);
    if (!S.flag('revealed')) {
      S.fx('locked_heir', {}, 'heir');
      S.fx('locked_spouse', {}, 'spouse');
      await c.wait(22);
      await c.until(() => S.flag('boxRead'), 50);
      S.fx('locked_heir2', {}, 'heir');
      await c.wait(14);
      S.setFlag('revealed');
    }
    // the private choice
    S.set('choice.open', 1);
    S.fx('choice', {}, 'both');
    await c.until(() => S.st('choice.heir') && S.st('choice.spouse'));
    S.fx('sound', { name: 'sting_choice' }, 'both');
    await c.wait(1.5);
    const id = `${S.st('choice.heir')}_${S.st('choice.spouse')}`;
    S.set('ending', id);
    S.setFlag('ended');
    G.bus?.emit?.('game:checkpoint', { name: 'ending', chapter: 5 });
    try { G.net?.save?.('ending'); } catch (e) { /* */ }
    S.fx('final', { id }, 'both');
  },
};

function spouseAtCoat(S) {
  const sp = S.players().find((p) => !p.bot && (p.role === 'spouse' || S.G.solo));
  const coat = S.H.placePos('deuta_coat');
  return !!(sp && coat && sp.pos.distanceTo(coat) < 2.2);
}
