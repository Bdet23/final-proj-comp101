// Visual styles, switched by STYLE_THEME:
//   'office'  – the game as a redistricting desk: wood, a leather blotter, the
//               map as a pinned sheet, a clipboard, a legal pad, memos and a
//               rubber stamp (office.css + office.js, on top of 'maproom').
//   'maproom' – a paper-map look with a gold accent, line icons instead of
//               emoji, a slab display font and a refreshed colour palette.
//   false     – the original look.
// ROLLBACK: change the value. Every rule in theme.css is scoped to
// html[data-style~="maproom"] and every rule in office.css to
// html[data-style~="office"]; icon() falls back to the original emoji.
const STYLE_THEME = 'office';

// Loaded after game.js and before the page finishes loading, so the palettes
// below are swapped in before the first render.
const THEME_DISTRICT_COLORS = [
  '#0d9488', '#d97706', '#9333ea', '#65a30d',
  '#c026d3', '#92400e', '#15803d', '#475569',
  '#5eead4', '#fbbf24', '#c4b5fd', '#a3e635',
  '#f0abfc', '#d6a77a', '#86efac', '#94a3b8', '#854d0e',
];
const THEME_PLAYER_RGB = [47, 98, 168];   // muted blue
const THEME_OPPONENT_RGB = [180, 63, 54]; // muted red

const ICON_EMOJI = {
  ballot: '🗳', court: '⚖', chain: '🔗', trend: '📈', dice: '🎲',
  capital: '⚑', commission: '🏛', info: 'ⓘ', sound: '🔊', mute: '🔇', volume: '🎚',
};

// 24×24 line icons drawn with currentColor, so they follow the text colour.
const ICON_PATHS = {
  ballot: '<path d="M4 12h16v8H4z"/><path d="M8 12V4h8v8"/><path d="M10 8l1.5 1.5L14 7"/>',
  court: '<path d="M12 3v18M7 21h10M4 7h16"/><path d="M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0z"/>',
  chain: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  capital: '<path d="M5 21V4"/><path d="M5 4h12l-3 4 3 4H5"/>',
  commission: '<path d="M3 10l9-6 9 6z"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  volume: '<path d="M6 4v16M12 4v16M18 4v16"/><circle cx="6" cy="14" r="2.2" fill="currentColor"/><circle cx="12" cy="8" r="2.2" fill="currentColor"/><circle cx="18" cy="16" r="2.2" fill="currentColor"/>',
  mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/>',
};

// Returns the icon as inline SVG (theme on) or the original emoji (theme off).
function icon(name) {
  if (!STYLE_THEME) return ICON_EMOJI[name];
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;
}

(function applyStyleTheme() {
  if (!STYLE_THEME || typeof document === 'undefined') return;
  const office = STYLE_THEME === 'office';
  document.documentElement.dataset.style = office ? 'maproom office' : 'maproom';
  // Palettes are mutated in place so every existing reference picks them up.
  DISTRICT_COLORS.splice(0, DISTRICT_COLORS.length, ...THEME_DISTRICT_COLORS);
  PLAYER_RGB.splice(0, 3, ...THEME_PLAYER_RGB);
  OPPONENT_RGB.splice(0, 3, ...THEME_OPPONENT_RGB);
  // Display font for headings.
  for (const href of ['https://fonts.googleapis.com', 'https://fonts.gstatic.com']) {
    const l = document.createElement('link');
    l.rel = 'preconnect'; l.href = href; if (href.includes('gstatic')) l.crossOrigin = '';
    document.head.append(l);
  }
  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = office
    ? 'https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Courier+Prime:wght@400;700&family=Roboto+Slab:wght@600;800&family=Special+Elite&display=swap'
    : 'https://fonts.googleapis.com/css2?family=Roboto+Slab:wght@600;800&display=swap';
  document.head.append(font);
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'theme.css?v=26';
  document.head.append(css);
  if (office) {
    const oc = document.createElement('link');
    oc.rel = 'stylesheet';
    oc.href = 'office.css?v=26';
    document.head.append(oc);
  }
})();
