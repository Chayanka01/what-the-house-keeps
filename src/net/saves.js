// Saves over the platform `db` capability (ENGINE). Every call guarded; the game runs without db.
import { withTimeout } from '../core/util.js';

const PATH = 'saves/current';
const AUTOSAVE_S = 20;

export function createSaves(G) {
  let db = null;
  let state = 'loading';    // loading | ready | none | error
  let current = null;       // last known save body
  let writing = false, queued = null;
  let lastSavedRev = -1, timer = 0;

  async function load() {
    if (!db) return null;
    try {
      const snap = await withTimeout(db.doc(PATH).get(), 10000, 'db get');
      const d = snap && snap.exists ? snap.data() : null;
      current = d && d.app === 'wthk' && d.state ? JSON.parse(JSON.stringify(d)) : null;
      state = 'ready';
      G.bus.emit('save:loaded', current);
      return current;
    } catch (e) {
      console.warn('[saves] load failed:', e.code || '', e.message || e);
      state = 'error';
      return null;
    }
  }

  async function doWrite(body) {
    writing = true;
    try {
      await withTimeout(db.doc(PATH).set(body), 10000, 'db set');
      current = body; lastSavedRev = body.rev;
      G.bus.emit('save:written', { checkpoint: body.checkpoint, rev: body.rev });
    } catch (e) {
      console.warn('[saves] write failed:', e.code || '', e.message || e);
    } finally {
      writing = false;
      if (queued) { const q = queued; queued = null; doWrite(q); }
    }
  }

  const saves = {
    get available() { return !!db; },
    get state() { return state; },
    get current() { return current; },
    // dbSource (HOSTING): a promise of a db-like object (standalone site: localStorage); default = the platform db
    async init(dbSource) {
      try {
        if (!dbSource && (!window.claude || typeof window.claude.use !== 'function')) { state = 'none'; return; }
        const p = dbSource || window.claude.use('db');
        let resolved = false;
        p.then((d) => {
          resolved = true;
          if (d && !db) {
            db = d; load();
            // the other phone's copy arrived (standalone saves mirror between the phones): refresh Continue
            if (typeof d.onChange === 'function') d.onChange((path, origin) => { if (path === PATH && origin === 'remote') load(); });
          } else if (!d) state = 'none';
        }).catch(() => { state = 'none'; });
        await withTimeout(p, 12000, 'db').catch(() => { });
        if (!resolved && state === 'loading') state = 'waiting';
        if (db && state === 'loading') await load();
      } catch (e) { console.warn('[saves] init', e); state = 'none'; }
    },
    load,
    summary() {
      if (!current) return { exists: false, state };
      if (current.state?.f?.ended) return { exists: false, state, ended: true };   // a finished game is not a Continue
      return {
        exists: true, state, chapter: current.chapter ?? current.state?.chapter ?? 0, checkpoint: current.checkpoint,
        savedAt: current.savedAt, names: current.names || {}, genders: current.genders || {},
      };
    },
    write(stateTree, rev, checkpoint) {
      if (!db) return Promise.resolve(false);
      const body = {
        app: 'wthk', v: 1,
        state: JSON.parse(JSON.stringify(stateTree || {})),
        chapter: stateTree?.chapter ?? 0,
        checkpoint: checkpoint || stateTree?.checkpoint || null,
        names: { ...G.names }, genders: { ...G.genders },
        roles: { heir: G.names.heir || '', spouse: G.names.spouse || '' },
        rev, savedAt: Date.now(), sid: G.sid,
      };
      if (writing) { queued = body; return Promise.resolve(true); }
      return doWrite(body).then(() => true);
    },
    tick(dt, store, rev) {
      timer += dt;
      if (timer < AUTOSAVE_S) return;
      timer = 0;
      if (!db || !G.net?.isHost() || rev === lastSavedRev) return;
      saves.write(store.get(), rev, store.get('checkpoint'));
    },
    // dev helper
    async clear() { try { if (db) await db.doc(PATH).delete(); current = null; } catch (e) { console.warn(e); } },
  };
  return saves;
}
