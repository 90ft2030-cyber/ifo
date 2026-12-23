// Fake `window.claude` for the online checks: pages of one browser context share an account document and a room.
export function fakeClaude() {
  if (window !== window.top) return;
  const KEY = 'fake:doc', id = Math.random().toString(36).slice(2), bus = new BroadcastChannel('fake-room'), all = new Map(), subs = [], snaps = [];
  let mine = {}; const freeze = (o) => Object.freeze(structuredClone(o));
  const list = () => [...all].map(([peer, presence]) => ({ peer, presence, by: null, isMe: peer === id, sameTab: peer === id, kind: 'viewer', guest: false }));
  const tell = () => { const peers = list(); for (const f of subs) f({ peers, joined: [], left: [], updated: [] }); };
  const say = (t) => bus.postMessage({ t, id, mine });
  bus.onmessage = ({ data: d }) => { if (d.t === 'bye') all.delete(d.id); else { all.set(d.id, freeze(d.mine)); if (d.t === 'hi') say('is'); } tell(); };
  addEventListener('pagehide', () => say('bye'));
  const room = { presence: async (p) => { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; all.set(id, freeze(mine)); say('is'); tell(); }, onPeers: (f) => { subs.push(f); all.set(id, freeze(mine)); say('hi'); queueMicrotask(tell); return () => {}; } };
  const snap = () => { const d = JSON.parse(localStorage.getItem(KEY)); return { exists: !!d, data: () => d, metadata: { fromCache: false, hasPendingWrites: false } }; };
  addEventListener('storage', (e) => { if (e.key === KEY) for (const f of snaps) f(snap()); });
  const doc = { get: async () => snap(), set: async (d) => localStorage.setItem(KEY, JSON.stringify(d)), onSnapshot: (f) => { snaps.push(f); setTimeout(() => f(snap()), 50); } };
  window.claude = { use: async (n) => ({ room, db: { doc: () => doc }, user: { id: async () => 'me' } })[n] || null };
}
