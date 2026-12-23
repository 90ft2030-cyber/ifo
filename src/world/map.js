// The planet disc, drawn like the author's sheet: flat coloured continents, ink outlines, the crossed wasteland.
import { CONTINENTS, LANDMARKS, PLANET, REGIONS } from '../data/lore.js';

const cache = new Map();
function paint(c, size) {
  const R = size / 2, k = R / PLANET.radius, X = (x) => R + x * k, big = size >= 260;
  c.clearRect(0, 0, size, size); c.save(); c.lineJoin = c.lineCap = 'round';
  c.beginPath(); c.arc(R, R, R, 0, 7); c.clip();
  const sea = c.createRadialGradient(R, R, R * 0.1, R, R, R); sea.addColorStop(0, '#cfe6f2'); sea.addColorStop(0.8, '#a3cbe3'); sea.addColorStop(1, '#6f9fc4');
  c.fillStyle = sea; c.fillRect(0, 0, size, size);
  const path = (poly) => { c.beginPath(); const n = poly.length; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n], mx = X((a[0] + b[0]) / 2), my = X((a[1] + b[1]) / 2); if (!i) { const z = poly[n - 1]; c.moveTo(X((z[0] + a[0]) / 2), X((z[1] + a[1]) / 2)); } c.quadraticCurveTo(X(a[0]), X(a[1]), mx, my); } c.closePath(); };
  for (const o of CONTINENTS) {
    path(o.polygon); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = Math.max(2, size * 0.016); c.stroke();
    c.fillStyle = o.color; c.fill(); c.strokeStyle = '#1d1522'; c.lineWidth = Math.max(1, size * 0.0045); c.stroke();
  }
  const g = LANDMARKS.find((l) => l.id === 'gate').pos; c.beginPath(); c.arc(X(g[0]), X(g[1]), Math.max(2.5, 62 * k), 0, 7); c.fillStyle = '#d9d6e6'; c.fill(); c.stroke();
  // the X through the wasteland
  const w = CONTINENTS[0], [cx, cz] = w.center; c.save(); path(w.polygon); c.clip(); c.beginPath(); for (const s of [1, -1]) { c.moveTo(X(cx - 700), X(cz - 700 * s)); c.lineTo(X(cx + 700), X(cz + 700 * s)); } c.strokeStyle = 'rgba(29,21,34,.75)'; c.stroke(); c.restore();
  if (big) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'rtl';
    const text = (s, x, y, px, col = '#1d1522') => { c.font = `700 ${px}px "Segoe UI", Tahoma, "Noto Sans Arabic", sans-serif`; c.lineWidth = px * 0.24; c.strokeStyle = 'rgba(255,250,240,.88)'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); };
    const f = Math.max(11, size * 0.03), s = Math.max(9, size * 0.019);
    for (const o of CONTINENTS) { const up = o.id === 'wasteland' ? 62 : o.id === 'heavenly' ? 78 : o.id === 'demon' ? 95 : 50; text(o.name, X(o.center[0] - (o.id === 'wasteland' ? 185 : 0)), X(o.center[1] - up), o.id === 'dark' ? f * 0.72 : f); }
    text(REGIONS.north, X(cx), X(cz - 205), s, '#3b3350'); text(REGIONS.south, X(cx - 10), X(cz + 108), s, '#3b3350'); text(REGIONS.east, X(cx + 150), X(cz + 28), s, '#3b3350'); text(REGIONS.west, X(cx - 165), X(cz + 22), s, '#3b3350');
  }
  c.beginPath(); c.arc(R, R, R - size * 0.004, 0, 7); c.strokeStyle = '#1d1522'; c.lineWidth = Math.max(1.5, size * 0.008); c.stroke();
  c.restore();
}
export function drawMap(ctx, sizePx) {
  const size = Math.max(16, Math.round(sizePx)); let m = cache.get(size);
  if (!m && typeof document !== 'undefined') { m = document.createElement('canvas'); m.width = m.height = size; paint(m.getContext('2d'), size); if (cache.size > 6) cache.clear(); cache.set(size, m); }
  if (m) ctx.drawImage(m, 0, 0, sizePx, sizePx); else paint(ctx, size);
}
