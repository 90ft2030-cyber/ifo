// Spatial hash over world.colliders (vertical cylinders).
const CELL = 12;
const key = (i, j) => i * 73856093 ^ j * 19349663;

export class Solids {
  constructor(world) {
    this.world = world; this.map = new Map();
    for (const c of world.colliders) {
      const base = c.y ?? world.heightAt(c.x, c.z);
      const o = { x: c.x, z: c.z, r: c.r, top: base + c.h };
      const a = Math.floor((c.x - c.r) / CELL), b = Math.floor((c.x + c.r) / CELL);
      const p = Math.floor((c.z - c.r) / CELL), q = Math.floor((c.z + c.r) / CELL);
      for (let i = a; i <= b; i++) for (let j = p; j <= q; j++) {
        const k = key(i, j); let l = this.map.get(k); if (!l) this.map.set(k, l = []); l.push(o);
      }
    }
  }
  near(x, z) { return this.map.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || []; }

  /** Push a body of radius r out of solids whose top is above its feet. Returns true on contact. */
  resolve(pos, r) {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) for (const c of this.near(pos.x + ox, pos.z + oz)) {
        if (pos.y > c.top - 0.45) continue;
        const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d >= m) continue;
        hit = true;
        if (d < 1e-4) { pos.x += m; continue; }
        pos.x = c.x + dx / d * m; pos.z = c.z + dz / d * m;
      }
      if (!hit) break;
    }
    return hit;
  }
  /** Standing height: terrain, or the top of a solid under the feet. */
  floor(x, y, z) {
    let h = this.world.heightAt(x, z);
    for (const c of this.near(x, z)) if (c.top > h && y >= c.top - 0.45 && Math.hypot(x - c.x, z - c.z) < c.r) h = c.top;
    return h;
  }
  blocksView(x, y, z) {
    for (const c of this.near(x, z)) if (c.r > 0.9 && y < c.top && Math.hypot(x - c.x, z - c.z) < c.r) return true;
    return false;
  }
}
