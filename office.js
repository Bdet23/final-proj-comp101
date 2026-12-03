'use strict';

/* ==========================================================================
   Office style: the scenery and small behaviours that CSS alone can't do.
   Runs only when theme.js has STYLE_THEME = 'office' (office.css holds the
   look). Nothing in the game depends on this file.
   - Desk props (mug, coffee ring, pencil, paper clips) behind the work.
   - A "marker" roughen filter for district lines.
   - A typed title block across the top of the map sheet.
   - A rubber stamp on the results memo: CERTIFIED or REJECTED.
   - Office sounds layered on the existing ones: pencil scratch while
     painting, a paper rustle when a memo opens, typewriter clicks for
     campaign events, a stamp thud for results.
   ========================================================================== */

(function officeTheme() {
  if (typeof STYLE_THEME === 'undefined' || STYLE_THEME !== 'office' || typeof document === 'undefined') return;

  const PROPS = [
    // Coffee ring stain.
    { cls: 'prop-ring', style: 'right:215px;bottom:170px', w: 120, h: 120, svg: `
      <circle cx="60" cy="60" r="47" fill="none" stroke="rgba(55,28,8,0.28)" stroke-width="5" stroke-dasharray="230 18 40 12"/>
      <circle cx="60" cy="60" r="44" fill="none" stroke="rgba(55,28,8,0.12)" stroke-width="2"/>` },
    // Mug of coffee, from above.
    { style: 'right:26px;bottom:22px', w: 160, h: 140, svg: `
      <path d="M118 52 q34 0 34 18 t-34 18" fill="none" stroke="#ece6da" stroke-width="13" stroke-linecap="round"/>
      <circle cx="70" cy="70" r="56" fill="#f5f1e8" stroke="#d8d0c0" stroke-width="3"/>
      <circle cx="70" cy="70" r="45" fill="#3f2412"/>
      <circle cx="70" cy="70" r="45" fill="none" stroke="#6b4022" stroke-width="3"/>
      <ellipse cx="56" cy="56" rx="17" ry="8" fill="#8a5a34" opacity="0.45" transform="rotate(-30 56 56)"/>` },
    // Pencil.
    { style: 'right:36px;bottom:205px;transform:rotate(-24deg)', w: 270, h: 30, svg: `
      <rect x="1" y="4" width="13" height="22" rx="4" fill="#e78b91"/>
      <rect x="12" y="4" width="22" height="22" fill="#c4c7cc"/>
      <path d="M17 4v22M22 4v22M27 4v22" stroke="#9aa0a7" stroke-width="1.4"/>
      <rect x="34" y="4" width="188" height="22" fill="#f1b532"/>
      <rect x="34" y="4" width="188" height="7" fill="#f8cd62"/>
      <rect x="34" y="19" width="188" height="7" fill="#d4961c"/>
      <polygon points="222,4 258,15 222,26" fill="#e8c99b"/>
      <polygon points="248,12 266,15 248,18" fill="#33302c"/>` },
    // Paper clips.
    { style: 'right:232px;bottom:58px;transform:rotate(28deg)', w: 26, h: 58, svg: `
      <path d="M8 46V12a6 6 0 0 1 12 0v36a9 9 0 0 1-18 0V16" fill="none" stroke="#a8adb3" stroke-width="2.4" stroke-linecap="round"/>` },
    { style: 'right:268px;bottom:96px;transform:rotate(-14deg)', w: 26, h: 58, svg: `
      <path d="M8 46V12a6 6 0 0 1 12 0v36a9 9 0 0 1-18 0V16" fill="none" stroke="#b9a35a" stroke-width="2.4" stroke-linecap="round"/>` },
  ];

  function addScenery() {
    const layer = document.createElement('div');
    layer.id = 'desk-props';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = PROPS.map((p) => `<svg class="${p.cls || ''}" style="${p.style}" width="${p.w}" height="${p.h}" viewBox="0 0 ${p.w} ${p.h}">${p.svg}</svg>`).join('');
    document.body.prepend(layer);

    // District lines look drawn in marker: a gentle wobble.
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    defs.setAttribute('width', '0');
    defs.setAttribute('height', '0');
    defs.setAttribute('aria-hidden', 'true');
    defs.style.position = 'absolute';
    defs.innerHTML = `<filter id="office-marker" x="-2%" y="-2%" width="104%" height="104%">
      <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="3.5" xChannelSelector="R" yChannelSelector="G"/></filter>`;
    document.body.append(defs);

    const block = document.createElement('div');
    block.className = 'map-titleblock';
    block.setAttribute('aria-hidden', 'true');
    document.querySelector('#board-area').prepend(block);
  }

  function updateTitle() {
    const block = document.querySelector('.map-titleblock');
    if (!block || typeof game === 'undefined' || !game) return;
    const lesson = document.querySelector('#lesson');
    const sizeSel = document.querySelector('#size-select');
    let name;
    if (lesson && !lesson.hidden) name = `Tutorial · ${document.querySelector('#lesson-title').textContent}`;
    else if (game.state) name = `State of ${game.state.name}`;
    else name = `${((sizeSel.selectedOptions[0] || {}).textContent || 'Survey').split(' · ')[0]} map`;
    const mode = game.campaignMode ? 'Campaign' : game.realistic ? 'Realistic' : 'Classic';
    const plan = game.seed != null ? ` · Plan No. ${game.seed}` : '';
    block.innerHTML = `<b>${name}</b> · ${game.cfg.districts} districts · ${mode}${plan}`;
  }

  // ---------- Hooks into the game (wrapping, so the game code is unchanged) ----------
  function hook() {
    const origRender = window.render;
    window.render = function officeRender(...args) {
      const r = origRender.apply(this, args);
      updateTitle();
      return r;
    };
    updateTitle();

    const origOpen = window.openDialog;
    window.openDialog = function officeOpen(...args) {
      const r = origOpen.apply(this, args);
      Sound.play('rustle');
      return r;
    };

    const origPlay = Sound.play;
    Sound.play = (name, ...args) => {
      origPlay(name, ...args);
      if (name === 'paint' || name === 'erase') origPlay('scratch');
      if (name === 'event') origPlay('type');
    };

    // The verdict is stamped onto the memo as the sting lands.
    const origElection = Sound.election;
    Sound.election = (won, ...args) => {
      origElection(won, ...args);
      setTimeout(() => {
        const dialog = document.querySelector('#result-dialog');
        const body = document.querySelector('#result-body');
        if (!dialog.open || body.querySelector('.office-stamp')) return;
        const stamp = document.createElement('div');
        stamp.className = `office-stamp ${won ? 'won' : 'lost'}`;
        stamp.textContent = won ? 'Certified' : 'Rejected';
        body.append(stamp);
        origPlay('stamp');
      }, 1050);
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    addScenery();
    hook();
  });
})();
