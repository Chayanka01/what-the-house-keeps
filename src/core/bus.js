// Tiny event bus. Names are 'module:verb'. Handlers that throw are logged, never break the emitter.
export function createBus() {
  const map = new Map();
  const bus = {
    on(name, fn) {
      let set = map.get(name);
      if (!set) map.set(name, (set = new Set()));
      set.add(fn);
      return () => set.delete(fn);
    },
    once(name, fn) {
      const off = bus.on(name, (d) => { off(); fn(d); });
      return off;
    },
    off(name, fn) { map.get(name)?.delete(fn); },
    emit(name, data) {
      const set = map.get(name);
      if (!set || !set.size) return;
      for (const fn of [...set]) {
        try { fn(data); } catch (e) { console.error(`[bus] handler for "${name}" threw`, e); }
      }
    },
    has(name) { return !!map.get(name)?.size; },
  };
  return bus;
}
export default createBus;
