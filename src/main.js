import { Game } from './game/game.js';

const api = window.__game = { ready: false, state: () => ({}), debug: {} };

function fail(title, text) {
  const box = document.createElement('div'), h = document.createElement('h1'), p = document.createElement('p');
  box.className = 'fatal'; box.setAttribute('role', 'alert'); h.textContent = title; p.textContent = text; box.append(h, p);
  document.getElementById('ui').replaceChildren(box);
}

function hasWebGL() {
  try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; }
}

// Let the loading line paint before the world is generated.
requestAnimationFrame(() => setTimeout(() => {
  if (!hasWebGL()) { fail('جهازك ما يشغّل الرسم ثلاثي الأبعاد', 'اللعبة تحتاج WebGL 2. فعّل تسريع الرسوميات من إعدادات المتصفح، أو جرّب متصفح أحدث.'); return; }
  try {
    const game = new Game(document.getElementById('view'));
    api.state = () => game.state(); api.debug = game.debug(); api.ready = true;
  } catch (err) {
    console.error(err); fail('العالم ما اشتغل', 'صار خطأ وقت التشغيل. حدّث الصفحة وجرّب مرة ثانية.');
  }
}, 30));
