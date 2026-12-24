// Solo dev partner (?solo=1): does the other role's half of every puzzle so one client can finish the game.
// Runs on the host (the solo page). Uses G.bot (ENGINE) for the visible avatar when available.

import { later, sleep } from './util.js';
export function createBot(S) {
  const { G, H } = S;
  let t = 0;
  const done = new Set();
  const queue = []; // [{at, fn}]
  const once = (key, delay, fn) => { if (done.has(key)) return; done.add(key); queue.push({ at: t + delay, fn }); };
  const role = () => G.remote?.role || H.partnerRole(G.local.role);
  const me = () => G.local.role;
  const near = (id, d = 3.5) => { const p = H.placePos(id); return !!(p && G.local.pos && G.local.pos.distanceTo(p) < d); };
  const say = (text) => S.fx('subtitle', { text, ms: 5000, who: role() }, me());
  const goTo = (place) => { try { const p = H.placePos(place) || place; G.bot?.goTo?.(p); } catch (e) { /* */ } };

  function teleport(anchor) {
    try {
      if (G.bot?.teleport) G.bot.teleport(anchor);
      else goTo(anchor);
    } catch (e) { /* */ }
  }

  // intercept fx aimed at the bot's role (it has no phone)
  function wrapFx() {
    const orig = S.fx;
    S.fx = (name, data = {}, to = 'both') => {
      if (G.solo && to === role()) {
        if (name === 'teleport') { teleport(data.anchor || data.p); return; }
        if (name === 'choice' || name === 'final') return;
        return; // other cues for the bot are not shown
      }
      if (G.solo && to === 'both' && name === 'teleport') return orig(name, data, me());
      return orig(name, data, to);
    };
  }
  wrapFx();

  function hostUpdate(dt) {
    if (!G.solo) return;
    t += dt;
    for (let i = queue.length - 1; i >= 0; i--) if (t >= queue[i].at) { const f = queue[i].fn; queue.splice(i, 1); try { f(); } catch (e) { console.error('[bot]', e); } }
    const ch = S.chapter();
    const r = role();
    const f = (n) => S.flag(n);
    // rescue the local player if taken
    if (S.isTaken(me())) once('rescue' + (S.st('stats.taken_' + me()) || 0), 10, () => { if (S.isTaken(me())) S.taken.rescue(me(), r); });

    if (ch === 1) {
      if (r === 'heir' && f('letterSpouse')) once('letter', 4, () => S.setFlag('letterHeir'));
      if (r === 'spouse' && f('letterHeir')) once('letterS', 4, () => S.setFlag('letterSpouse'));
    }
    if (ch === 2) {
      if (r === 'spouse') {
        // local = heir, below. Bot hears the code, opens the safe, sends the fuse down.
        if (f('codeSeen')) {
          once('safe', 9, () => { goTo('study_safe'); say(H.text('“Got it. Opening the safe…”')); });
          once('safe2', 15, () => { if (!f('safeOpen')) { S.setFlag('safeOpen'); S.setItem('fuse', r); } });
          once('dw', 21, () => { goTo('dumbwaiter_top'); S.puzzles.hostInteract('dumbwaiter_top', r); });
        }
      } else {
        // local = spouse, upstairs. Bot reads the code aloud.
        once('code', 18, () => { const c = String(S.st('code') || ''); S.setFlag('codeSeen'); say(H.text(`“The code — it's on the back of a photo. ${c.split('').join(' … ')}.”`)); });
        if (f('fuseDown')) {
          once('bottom', 6, () => { goTo('dumbwaiter_bottom'); S.puzzles.hostInteract('dumbwaiter_bottom', r); });
          once('board', 12, () => { goTo('fuse_board'); S.puzzles.hostInteract('fuse_board', r); });
        }
      }
    }
    if (ch === 3) {
      if (r === 'heir' && !f('melody')) {
        if (f('melodyRead') || done.has('melodyReadLocal')) {
          once('play', 10, () => {
            goTo('piano');
            const mel = S.melody();
            mel.forEach((k, i) => later(() => S.fx('sound', { name: 'piano_' + k, pos: H.arr(H.placePos('piano')) }, me()), i * 650));
            later(() => S.setFlag('melody'), mel.length * 650 + 300);
          });
        }
      }
      if (r === 'spouse' && !f('melody') && (near('piano', 4) || near('music_box', 4))) {
        once('colours', 3, () => {
          const cols = S.colourNames?.() || [];
          say(H.text('“On the wall here — coloured dots: ' + S.melody().map((k) => cols[k - 1] || k).join(', ') + '.”'));
        });
      }
    }
    if (ch === 4) {
      const holder = S.item('pendulum');
      if (!f('pendulum')) {
        const atCrank = near('generator_crank', 3.5);
        const localCranking = atCrank && S.st('crank.d') && S.st('crank.by') === me();
        if (!atCrank && !S.st('crank.d')) S.set('crank', { ...(S.st('crank') || {}), d: 1, by: r }); // bot cranks
        if (atCrank && S.st('crank.d') && S.st('crank.by') === r) S.set('crank.d', 0);                 // you take over
        if (localCranking) once('wade', 14, () => { if (!f('pendulum')) { goTo('pendulum'); S.setItem('pendulum', r); S.setFlag('pendulum'); } });
      }
      if (f('memory') && holder === r) once('clock', 8, () => { goTo('clock'); S.puzzles.hostInteract('clock', r); });
    }
    if (ch === 5) {
      if (S.item('key') !== me()) S.setItem('key', me());
      if (S.st('choice.open') && S.st('choice.' + me()) && !S.st('choice.' + r)) {
        const want = new URLSearchParams(location.search).get('botchoice');
        once('choice', 2, () => S.set('choice.' + r, want === 'stay' ? 'stay' : 'go'));
      }
    }
  }

  // the local spouse read the melody drawing → the bot heir can play it
  G.bus?.on?.('ui:note', (e) => { if (e?.id === 'drawing_melody' && e.open) done.add('melodyReadLocal'); });
  G.bus?.on?.('interact', (e) => { if (e?.id === 'drawing_melody' && (e.local || !e.remote)) done.add('melodyReadLocal'); });

  return { hostUpdate, teleport };
}
