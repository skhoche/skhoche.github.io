// ─────────────────────────────────────────────────────────────
//  Worlds: every page you can travel to through the swirl.
//
//  To add a subpage:
//    1. add an entry here (its path and the colour its first frame is dominated by),
//    2. on the homepage, link to it with  <a href="/path" data-world>…</a>,
//    3. in the subpage: put ARRIVAL_SNIPPET (shared/portal.js) inline in <head>,
//       call arrive() first thing, and use leave('/', e) on links back home.
//  The transition, hover eddy, prefetching and return trip all come for free.
// ─────────────────────────────────────────────────────────────

export const WORLDS = {
  '/': { name: 'The meadow', tint: '#6f9a4a' },
  '/ideabyafriend': { name: 'The Other Tenant', tint: '#1f7a72' },
};

export function worldFor(path) {
  const clean = (path || '/').replace(/\/+$/, '') || '/';
  return WORLDS[clean] || WORLDS['/'];
}

export function hexToRgb01(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
