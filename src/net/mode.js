// HOSTING: which multiplayer/save backend this page uses.
//   'room' — inside the Claude artifact (window.claude present): the platform's room + db capabilities, as before.
//   'peer' — any other origin (the standalone site, e.g. GitHub Pages): PeerJS DataChannels + localStorage saves.
// ?transport=peer|room forces one (local tests: index.html then skips the dev shim for 'peer').
export function transportMode() {
  try {
    const q = new URLSearchParams(location.search).get('transport');
    if (q === 'peer' || q === 'room') return q;
  } catch { }
  return window.claude && typeof window.claude.use === 'function' ? 'room' : 'peer';
}
// true when this page is the standalone build (not inside the Claude artifact)
export const isStandalone = () => transportMode() === 'peer';
