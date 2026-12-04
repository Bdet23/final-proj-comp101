'use strict';

/* ==========================================================================
   Sound: short synthesized effects and an ambient loop (Web Audio API, no
   audio files).

   Ambient "campaign headquarters" loop: a low pad with a slow pulse.
   - Starts the first time the player clicks Start tutorial or Play a map
     (browsers block audio until a click), fading in over 2 seconds.
   - One continuous loop for the whole session: new maps and lessons do not
     restart it. It speeds up while the current map is legal.
   - Drops to 40% volume while the start screen is open through Menu.
   - Fades out for an election and fades back in when the results close.
   - Mute silences everything at once; a muted game never starts the loop
     until the player unmutes.
   - When music.js registers (MUSIC_ON), a generated jazz trio replaces the
     pad and pulse, and the effects follow its harmony. Music and effects
     have their own volume sliders, remembered between visits.
   ========================================================================== */

const Sound = (() => {
  const MUTE_KEY = 'gerrymander.muted';
  const SFX_VOLUME = 0.22;
  const AMBIENT_VOLUME = 0.07;
  const MUSIC_VOLUME = 0.12;
  const TRACK_VOLUME = 0.12; // recorded tracks (tracks.js), normalized to -16 LUFS
  const TRACK_FADE = 3;      // seconds of crossfade between recorded tracks
  const VOL_KEYS = { music: 'gerrymander.musicVolume', sfx: 'gerrymander.sfxVolume' };
  const TEMPO = { normal: 60, legal: 80 }; // pulse beats per minute
  const CHORDS = [ // a slow progression of low chords (Hz)
    [110.0, 164.81, 220.0, 277.18],
    [98.0, 146.83, 196.0, 246.94],
    [87.31, 130.81, 174.61, 220.0],
    [98.0, 146.83, 196.0, 233.08],
  ];

  let ctx = null;
  let master = null;
  let sfxBus = null;
  let ambientBus = null;
  let noiseBuffer = null;
  let muted = false;
  try { muted = window.localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { /* storage is optional */ }
  const volume = { music: 0.8, sfx: 1 };
  for (const k of Object.keys(volume)) {
    try {
      const v = parseFloat(window.localStorage.getItem(VOL_KEYS[k]));
      if (Number.isFinite(v)) volume[k] = Math.max(0, Math.min(1, v));
    } catch (e) { /* optional */ }
  }
  let music = null; // set by music.js
  let tracks = null; // set by tracks.js: recorded music, replaces the generated band
  let trackOrder = [];
  let trackPos = 0;
  let nowPlaying = null;
  let trackFailures = 0;
  const trackListeners = [];

  let ambientWanted = false; // the player has started playing
  let scheduler = null;
  let nextBeat = 0;
  let beat = 0;
  let level = 1;             // 1 playing, 0.4 menu, 0 election
  let ducked = false;
  let menuOpen = false;
  let legal = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_VOLUME * volume.sfx;
    sfxBus.connect(master);
    ambientBus = ctx.createGain();
    ambientBus.gain.value = 0;
    ambientBus.connect(master);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    if (music) music.init({ ctx, bus: ambientBus, noise: noiseBuffer });
    // (recorded tracks are created on demand in playTrack)
    return true;
  }

  // One enveloped oscillator note.
  function tone({ freq, to = null, type = 'sine', start = 0, dur = 0.12, vol = 0.5, attack = 0.005, bus = sfxBus, at = null }) {
    const t0 = at ?? ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise({ start = 0, dur = 0.06, vol = 0.3, freq = 900 }) {
    const t0 = ctx.currentTime + start;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(sfxBus);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  const bandPlaying = () => !!(music && scheduler && level > 0);
  const effects = {
    // With the band playing, paint and erase play notes of the current chord.
    paint: () => (bandPlaying()
      ? tone({ freq: music.noteFor('paint'), type: 'triangle', dur: 0.14, vol: 0.22 })
      : tone({ freq: 880, type: 'triangle', dur: 0.05, vol: 0.25 })),
    erase: () => (bandPlaying()
      ? tone({ freq: music.noteFor('erase'), type: 'triangle', dur: 0.12, vol: 0.18 })
      : tone({ freq: 440, type: 'triangle', dur: 0.06, vol: 0.22 })),
    legal: () => {
      if (bandPlaying()) {
        // Two top notes of the current chord, landing on the next swung eighth.
        const at = music.nextEighth(true) ?? ctx.currentTime;
        const [a, b] = music.legalNotes();
        tone({ freq: a, dur: 0.3, vol: 0.26, at });
        tone({ freq: b, dur: 0.5, vol: 0.26, at: at + 0.11 });
        return;
      }
      tone({ freq: 660, dur: 0.14, vol: 0.3 });
      tone({ freq: 990, start: 0.1, dur: 0.25, vol: 0.3 });
    },
    buzz: () => tone({ freq: 140, type: 'sawtooth', dur: 0.3, vol: 0.2 }),
    tick: () => tone({ freq: 1600, type: 'square', dur: 0.02, vol: 0.08 }),
    thud: () => tone({ freq: 120, to: 45, dur: 0.3, vol: 0.6 }),
    event: () => {
      tone({ freq: 784, dur: 0.18, vol: 0.18 });
      tone({ freq: 1046.5, start: 0.12, dur: 0.3, vol: 0.18 });
    },
    drumroll: () => {
      for (let i = 0; i < 16; i++) noise({ start: i * 0.06, dur: 0.05, vol: 0.12 + i * 0.015, freq: 700 + i * 30 });
    },
    fanfare: (start = 0) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ freq: f, type: 'triangle', start: start + i * 0.12, dur: i === 3 ? 0.6 : 0.16, vol: 0.35 }));
    },
    // Office sounds (used by the office style in office.js).
    scratch: () => noise({ dur: 0.07 + Math.random() * 0.05, vol: 0.05, freq: 2600 + Math.random() * 1800 }),
    rustle: () => {
      for (let i = 0; i < 7; i++) noise({ start: i * 0.035 + Math.random() * 0.02, dur: 0.07, vol: 0.04 + Math.random() * 0.04, freq: 1400 + Math.random() * 3500 });
    },
    type: () => {
      for (let i = 0; i < 9; i++) {
        const s = i * 0.075 + Math.random() * 0.03;
        noise({ start: s, dur: 0.025, vol: 0.14, freq: 2200 + Math.random() * 800 });
        tone({ freq: 180, start: s, dur: 0.03, vol: 0.08 });
      }
    },
    stamp: () => {
      tone({ freq: 120, to: 48, dur: 0.22, vol: 0.75 });
      noise({ dur: 0.05, vol: 0.45, freq: 500 });
    },
    fall: (start = 0) => tone({ freq: 392, to: 165, type: 'triangle', start, dur: 0.9, vol: 0.35 }),
  };

  function play(name, ...args) {
    if (muted || !ensure()) return;
    if (music && name !== 'tick') music.dip(); // the band dips under each effect
    effects[name](...args);
  }

  // Results: the ambient loop fades out, a drum-roll, then a win or loss sting.
  // brass: campaign election nights add a brass stab to the sting.
  function election(won, brass = false) {
    duck();
    if (muted || !ensure()) return;
    effects.drumroll();
    if (music) music.sting(won, ctx.currentTime + 1.05, sfxBus, brass);
    else if (won) effects.fanfare(1.05); else effects.fall(1.05);
  }

  // ---------- Ambient loop ----------
  function playBeat(t, b) {
    // the slow pulse: a soft, low thump
    tone({ freq: 70, to: 42, dur: 0.45, vol: 0.55, at: t, bus: ambientBus });
    // the pad: a new chord every 8 beats, fading in and out under the pulse
    if (b % 8 === 0) {
      const spb = 60 / (legal ? TEMPO.legal : TEMPO.normal);
      const len = spb * 8;
      const chord = CHORDS.at((b / 8) % CHORDS.length);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      filter.connect(ambientBus);
      for (const f of chord) {
        for (const detune of [-4, 4]) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = f;
          osc.detune.value = detune;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.09, t + Math.min(1.5, len / 3));
          g.gain.setValueAtTime(0.09, t + len - 0.5);
          g.gain.linearRampToValueAtTime(0.0001, t + len + 1.2);
          osc.connect(g).connect(filter);
          osc.start(t);
          osc.stop(t + len + 1.3);
        }
      }
    }
  }

  function schedule() {
    if (music) { music.schedule(ctx.currentTime + 0.35); return; }
    const spb = 60 / (legal ? TEMPO.legal : TEMPO.normal);
    while (nextBeat < ctx.currentTime + 0.3) {
      playBeat(nextBeat, beat);
      nextBeat += spb;
      beat++;
    }
  }

  function applyLevel(fade) {
    if (!ctx) return;
    const base = tracks ? TRACK_VOLUME : music ? MUSIC_VOLUME : AMBIENT_VOLUME;
    const target = ambientWanted && !muted ? base * level * volume.music : 0;
    const now = ctx.currentTime;
    ambientBus.gain.cancelScheduledValues(now);
    ambientBus.gain.setValueAtTime(ambientBus.gain.value, now);
    ambientBus.gain.linearRampToValueAtTime(target, now + fade);
  }

  // ---------- Recorded tracks: a shuffled playlist with crossfades ----------
  function nextTrackIndex() {
    if (trackPos >= trackOrder.length) {
      const last = trackOrder[trackOrder.length - 1];
      trackOrder = tracks.map((_, i) => i);
      for (let i = trackOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [trackOrder[i], trackOrder[j]] = [trackOrder[j], trackOrder[i]];
      }
      if (trackOrder.length > 1 && trackOrder[0] === last) [trackOrder[0], trackOrder[1]] = [trackOrder[1], trackOrder[0]];
      trackPos = 0;
    }
    return trackOrder[trackPos++];
  }

  function playTrack() {
    const track = tracks[nextTrackIndex()];
    const el = new Audio(track.file);
    el.preload = 'auto';
    const src = ctx.createMediaElementSource(el);
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    src.connect(g).connect(ambientBus);
    const p = { el, g, track, fading: false };
    nowPlaying = p;
    trackListeners.forEach((f) => f(track));
    const fadeIn = () => {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(1, now + TRACK_FADE);
    };
    if (!muted) el.play().then(fadeIn).catch(() => {});
    el.addEventListener('playing', () => { trackFailures = 0; }, { once: true });
    el.addEventListener('timeupdate', () => {
      // Start the next track as this one fades out.
      if (p.fading || !el.duration || el.duration - el.currentTime > TRACK_FADE) return;
      p.fading = true;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, TRACK_FADE / 4);
      if (nowPlaying === p) playTrack();
    });
    const cleanup = () => { src.disconnect(); g.disconnect(); };
    el.addEventListener('ended', cleanup);
    el.addEventListener('error', () => {
      cleanup();
      // A missing or unplayable file: try the next one (but stop after a full round of failures).
      if (nowPlaying === p && ++trackFailures < tracks.length) playTrack();
    });
  }

  function runLoop() {
    if (scheduler || muted || !ensure()) return;
    if (tracks) {
      scheduler = 'tracks';
      playTrack();
      return;
    }
    nextBeat = ctx.currentTime + 0.1;
    if (music) music.start(nextBeat);
    scheduler = setInterval(schedule, 100);
    schedule();
  }

  // Called on the first click of Start tutorial or Play a map.
  function startAmbient() {
    ambientWanted = true;
    if (muted) return;
    runLoop();
    level = menuLevel();
    applyLevel(2);
  }

  // The start screen plays quieter: the old pad at 40%, the band (which also
  // thins out to piano and bass) at 75%.
  const menuLevel = () => (menuOpen ? (music || tracks ? 0.75 : 0.4) : 1);

  function duck() {
    ducked = true;
    level = 0;
    applyLevel(0.6);
  }

  function resume() {
    if (!ducked) return;
    ducked = false;
    level = menuLevel();
    applyLevel(2);
  }

  function setMenuOpen(open) {
    menuOpen = open;
    if (music) music.setState({ menu: open });
    if (ducked) return;
    level = menuLevel();
    applyLevel(1);
  }

  function setLegal(v) {
    legal = !!v;
    if (music) music.setState({ legal });
  }

  // Mood for the band: tense (minor progressions) and the campaign decade (key).
  function setMood(mood) {
    if (music) music.setState(mood);
  }

  function setVolume(kind, v) {
    volume[kind] = Math.max(0, Math.min(1, v));
    try { window.localStorage.setItem(VOL_KEYS[kind], String(volume[kind])); } catch (e) { /* optional */ }
    if (!ctx) return;
    if (kind === 'sfx') sfxBus.gain.setTargetAtTime(SFX_VOLUME * volume.sfx, ctx.currentTime, 0.03);
    else applyLevel(0.15);
  }

  function useMusic(m) {
    music = m;
  }

  // Recorded music replaces the generated band (and the effects go back to
  // their own pitches, since the tracks' chords are unknown).
  function useTracks(list) {
    tracks = list && list.length ? list : null;
    if (tracks) music = null;
  }

  function setMuted(m) {
    muted = !!m;
    try { window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* optional */ }
    if (ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
    // Recorded tracks pause while muted, so they don't stream unheard.
    if (nowPlaying) {
      if (muted) nowPlaying.el.pause();
      else nowPlaying.el.play().then(() => nowPlaying.g.gain.setTargetAtTime(1, ctx.currentTime, 0.3)).catch(() => {});
    }
    if (!muted && ambientWanted) {
      runLoop();
      applyLevel(1);
    }
  }

  return {
    play, election, startAmbient, duck, resume, setMenuOpen, setLegal, setMuted, setMood, setVolume, useMusic,
    isMuted: () => muted,
    getVolume: (kind) => volume[kind],
    hasMusic: () => !!music,
    useTracks,
    hasTracks: () => !!tracks,
    nowPlaying: () => (nowPlaying ? nowPlaying.track : null),
    onTrackChange: (f) => trackListeners.push(f),
    // for tests
    state: () => ({ ctx: ctx ? ctx.state : null, ambientWanted, looping: !!scheduler, level, muted, legal, volume: { ...volume },
      music: music ? music.state() : null }),
    _debug: () => ({ ctx, master, track: nowPlaying }),
  };
})();
