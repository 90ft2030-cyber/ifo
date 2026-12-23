// Original line glyphs, 24x24, drawn with currentColor.
const s = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}${extra}</svg>`;
export const ICON = {
  time: s('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2.5M12 1.5v2M12 20.5v2"/>'),
  earth: s('<path d="M2 20h20M4 20l3-9 3 9M9 20l4-16 4 16M16 20l2.5-7L21 20"/>'),
  storm: s('<path d="M4 5h16M6.5 9h12M8 13h8.5M10 17h4.5M11.5 21h1.5"/>'),
  demon: s('<path d="M5 3c-1 5 1 7 3 8M19 3c1 5-1 7-3 8M7 12c0 6 3 9 5 9s5-3 5-9c-1.5-2-8.5-2-10 0zM10 15l1 .8M14 15l-1 .8"/>'),
  light: s('<path d="M3 21L15 9M15 9l1-6 5 5-6 1zM5 10l3 1M14 19l-1-3M4 4l3 3"/>'),
  void: s('<path d="M12 3a9 9 0 1 0 9 9M12 7.5a4.5 4.5 0 1 0 4.5 4.5M16 3.5l4.5 4.5M20.5 3.5l-4.5 4.5"/>'),
  attack: s('<path d="M20 3l-1 5L9 18l-3-3L16 5zM4 13l7 7M7 17l-4 4"/>'),
  jump: s('<path d="M5 12l7-7 7 7M5 19l7-7 7 7"/>'),
  fly: s('<path d="M2 15h17l3-1.5-3-1.5H2M6 10v7M8 6h6M10 20h7"/>'),
  run: s('<path d="M13 4l7 8-7 8M5 4l7 8-7 8"/>'),
  down: s('<path d="M12 4v15M5 12l7 7 7-7"/>'),
  meditate: s('<path d="M12 19c-5 0-9-2-9-5 3-.5 5 0 6 1-1-3-.5-7 3-10 3.5 3 4 7 3 10 1-1 3-1.5 6-1 0 3-4 5-9 5z"/>'),
  talk: s('<path d="M4 5h16v11H11l-4 4v-4H4zM8 9.5h8M8 12.5h5"/>'),
  pause: s('<path d="M8 5v14M16 5v14"/>'),
  map: s('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>'),
  lock: s('<rect x="6" y="11" width="12" height="9" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'),
  arrow: s('<path d="M12 3l7 17-7-4-7 4z" fill="currentColor"/>'),
};
