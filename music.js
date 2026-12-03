'use strict';

/* ==========================================================================
   Music: a calm, generated jazz trio (Web Audio API, no audio files).

   ROLLBACK: set MUSIC_ON to false. sound.js then plays its original ambient
   pad and pulse, and every sound effect goes back to its original pitch.

   The band
   - Electric piano (two-operator FM, like a Rhodes): rootless 7th/9th/13th
     voicings, comping on 1 and the swung "and" of 2.
   - Upright-style bass: walks quarter notes through each chord and approaches
     the next chord's root by a half step.
   - Brushes (filtered noise) on every beat, a soft kick, and a ride cymbal
     that joins once the map is legal.
   - Vibraphone: now and then a short improvised phrase from the chord's scale.
   Swing: off-beats land at 64% of the beat; timing and loudness vary slightly.

   What the music follows (sound.js passes these in)
   - Start screen: piano and bass only, sparse.
   - Drawing: the full trio, no ride. Legal map: ride cymbal, fuller chords,
     more melody.
   - Tense (Realistic win chance under 70%, or a campaign lawsuit): minor
     progressions, from the next 4-bar phrase.
   - Campaign: each decade moves to a new key.
   Sound effects borrow the music's harmony: paint clicks play rising notes of
   the current chord, the legal chime lands on the next swung eighth, and the
   election stings are chords in the current key.
   ========================================================================== */

const MUSIC_ON = true;

const Music = (() => {
  const BPM = 76;
  const SPB = 60 / BPM;          // seconds per beat
  const BAR = 4 * SPB;
  const SWING = 0.64;            // where the off-beat eighth falls in a beat
  const HOME = 53;               // F3: the key of the first decade
  const DECADE_KEYS = [0, -2, 3]; // F, E♭, A♭
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const rand = Math.random;
  const pick = (a) => a[Math.floor(rand() * a.length)];

  // Chord qualities: v = piano voicing (semitones above the root, no root),
  // s = scale used by the bass walk and the melody.
  const Q = {
    maj9: { v: [4, 7, 11, 14], s: [0, 2, 4, 7, 9, 11] },
    m9: { v: [3, 7, 10, 14], s: [0, 2, 3, 5, 7, 10] },
    m6: { v: [3, 7, 9, 14], s: [0, 2, 3, 5, 7, 9] },
    d13: { v: [4, 9, 10, 14], s: [0, 2, 4, 7, 9, 10] },
    d7b9: { v: [4, 7, 10, 13], s: [0, 4, 7, 10] },
    m7b5: { v: [3, 6, 10, 14], s: [0, 3, 6, 10] },
  };
  // Four-bar progressions: [semitones above the key, quality].
  const MAJOR = [
    [[2, 'm9'], [7, 'd13'], [0, 'maj9'], [9, 'd7b9']],   // ii V I VI
    [[0, 'maj9'], [9, 'm9'], [2, 'm9'], [7, 'd13']],     // I vi ii V
    [[4, 'm9'], [9, 'd13'], [2, 'm9'], [7, 'd13']],      // iii VI ii V
    [[0, 'maj9'], [5, 'maj9'], [4, 'm9'], [9, 'd13']],   // I IV iii VI
  ];
  const MINOR = [
    [[0, 'm9'], [5, 'm9'], [10, 'd13'], [3, 'maj9']],    // i iv ♭VII ♭III
    [[0, 'm6'], [8, 'maj9'], [2, 'm7b5'], [7, 'd7b9']],  // i ♭VI ii° V
    [[0, 'm9'], [0, 'm6'], [5, 'm9'], [7, 'd7b9']],      // i i iv V
  ];

  let ctx = null;
  let noiseBuf = null;
  let out = null;       // ducking gain → sound.js's music bus
  let pianoBus = null;
  let dry = null;
  let verb = null;
  let state = { menu: false, legal: false, tense: false, key: 0 };
  let prog = null;
  let progName = -1;
  let progPos = 0;
  let key = 0;
  let nextBar = 0;
  let melodyRest = 1;
  let timeline = [];    // [{t, root, q}] chords as scheduled
  let paintRun = { idx: 0, last: 0 };

  function init(env) {
    ctx = env.ctx;
    noiseBuf = env.noise;
    out = ctx.createGain();
    out.connect(env.bus);
    dry = ctx.createGain();
    dry.connect(out);
    // A small room: a generated impulse response.
    verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.2);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    verb.buffer = ir;
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.28;
    verb.connect(verbOut).connect(out);
    pianoBus = ctx.createBiquadFilter();
    pianoBus.type = 'lowpass';
    pianoBus.frequency.value = 2400;
    pianoBus.connect(dry);
    pianoBus.connect(verb);
  }

  // ---------- Instruments ----------
  function env(g, at, peak, attack, decayTo, decayTau, end, release) {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.setTargetAtTime(peak * decayTo, at + attack, decayTau);
    g.gain.setTargetAtTime(0.0001, end, release);
  }

  // Electric piano: an FM sine pair plus a short bell "tine".
  function epiano(at, midi, vel, dur, bus = pianoBus) {
    const f = hz(midi);
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modG = ctx.createGain();
    car.frequency.value = f;
    mod.frequency.value = f;
    modG.gain.setValueAtTime(f * (0.6 + vel * 4), at);
    modG.gain.setTargetAtTime(f * 0.05, at, 0.35);
    mod.connect(modG).connect(car.frequency);
    const g = ctx.createGain();
    env(g, at, vel, 0.008, 0.35, 0.6, at + dur, 0.25);
    car.connect(g).connect(bus);
    const tine = ctx.createOscillator();
    const tg = ctx.createGain();
    tine.frequency.value = f * 4.01;
    tg.gain.setValueAtTime(vel * 0.12, at);
    tg.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
    tine.connect(tg).connect(bus);
    const stop = at + dur + 1.6;
    for (const o of [car, mod, tine]) { o.start(at); o.stop(stop); }
  }

  function bass(at, midi, vel, dur) {
    const f = hz(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const g = ctx.createGain();
    env(g, at, vel, 0.015, 0.45, 0.35, at + dur, 0.06);
    for (const [type, level] of [['sine', 1], ['triangle', 0.35]]) {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      og.gain.value = level;
      o.connect(og).connect(lp);
      o.start(at);
      o.stop(at + dur + 0.5);
    }
    lp.connect(g).connect(dry);
  }

  function noiseHit(at, { vel, attack, dur, type, freq, q = 0.8, send = 0 }) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = 0.8 + rand() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vel, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + dur);
    src.connect(f).connect(g).connect(dry);
    if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s).connect(verb); }
    src.start(at, rand() * 0.5);
    src.stop(at + attack + dur + 0.05);
  }

  const brush = (at, vel, long) => noiseHit(at, { vel, attack: long ? 0.06 : 0.02, dur: long ? 0.35 : 0.14, type: 'bandpass', freq: 3800, q: 0.6, send: 0.3 });
  const ride = (at, vel) => noiseHit(at, { vel, attack: 0.003, dur: 0.55, type: 'bandpass', freq: 8200, q: 2.5, send: 0.4 });

  function kick(at, vel) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(68, at);
    o.frequency.exponentialRampToValueAtTime(44, at + 0.3);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vel, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    o.connect(g).connect(dry);
    o.start(at);
    o.stop(at + 0.45);
  }

  // Vibraphone: a sine with a quiet 4th partial and a gentle tremolo.
  function vibe(at, midi, vel, dur, bus = pianoBus) {
    const f = hz(midi);
    const g = ctx.createGain();
    env(g, at, vel, 0.01, 0.4, 0.5, at + dur, 0.35);
    const trem = ctx.createGain();
    trem.gain.value = 1;
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.value = 5.2;
    lfoG.gain.value = 0.22;
    lfo.connect(lfoG).connect(trem.gain);
    for (const [mult, level] of [[1, 1], [4, 0.08]]) {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.frequency.value = f * mult;
      og.gain.value = level;
      o.connect(og).connect(g);
      o.start(at);
      o.stop(at + dur + 1.5);
    }
    g.connect(trem).connect(bus);
    lfo.start(at);
    lfo.stop(at + dur + 1.5);
  }

  // ---------- Harmony helpers ----------
  const humanize = () => (rand() - 0.5) * 0.016;
  const velo = (v) => v * (0.85 + rand() * 0.3);
  const pc = (m) => ((m % 12) + 12) % 12;
  // The midi note of pitch class p closest to a centre note.
  const near = (p, centre) => centre + ((pc(p - centre) + 6) % 12) - 6;
  // All notes of the chord's scale between lo and hi.
  function pool(root, scale, lo, hi) {
    const notes = [];
    for (let m = lo; m <= hi; m++) if (scale.includes(pc(m - root))) notes.push(m);
    return notes;
  }

  function nextProgression() {
    if (state.key !== key) key = state.key;
    const set = state.tense ? MINOR : MAJOR;
    let i = Math.floor(rand() * set.length);
    const name = (state.tense ? 10 : 0) + i;
    if (name === progName) i = (i + 1) % set.length;
    progName = (state.tense ? 10 : 0) + i;
    prog = set[i];
    progPos = 0;
  }

  // ---------- One bar ----------
  function playBar(t) {
    if (!prog || progPos >= prog.length) nextProgression();
    const [deg, qn] = prog[progPos];
    const q = Q[qn];
    const keyRoot = HOME + (DECADE_KEYS[key % DECADE_KEYS.length] || 0);
    const root = keyRoot + deg;
    const nextDeg = progPos + 1 < prog.length ? prog[progPos + 1][0] : 0;
    progPos++;
    timeline.push({ t, root, q });
    if (timeline.length > 8) timeline.shift();

    const at = (beat, off = false) => t + (beat + (off ? SWING : 0)) * SPB + humanize();
    const sparse = state.menu;
    const full = state.legal && !sparse;

    // Piano: voicing centred around middle C.
    const base = near(pc(root), 50);
    const voicing = q.v.map((v) => base + v).map((m) => (m < 55 ? m + 12 : m > 72 ? m - 12 : m));
    if (full) voicing.push(Math.max(...voicing) + 5 > 76 ? voicing[0] + 12 : Math.max(...voicing) + 5);
    const comp = sparse ? [[0, false, 3.6]] : pick([
      [[0, false, 1.4], [1, true, 1.6]],     // 1, and-of-2
      [[0, false, 3.4]],                     // one held chord
      [[-0.36, false, 1.2], [2, false, 1.6]], // anticipation, 3
      [[0, false, 0.8], [2, true, 1.2]],     // 1, and-of-3
    ]);
    for (const [beat, off, len] of comp) {
      const when = beat < 0 ? t + beat * SPB : at(beat, off);
      if (when < ctx.currentTime) continue;
      const v = velo(sparse ? 0.07 : 0.085);
      voicing.forEach((m, i) => epiano(when + i * 0.008, m, v, len * SPB));
    }

    // Bass.
    const b = (m) => { let x = m; while (x < 33) x += 12; while (x > 50) x -= 12; return x; };
    const bRoot = b(near(pc(root), 40));
    if (sparse) {
      bass(at(0), bRoot, velo(0.32), 1.8 * SPB);
      bass(at(2), b(bRoot + 7), velo(0.26), 1.8 * SPB);
    } else {
      const scale = pool(root, q.s, bRoot - 5, bRoot + 12);
      const step2 = pick(scale.filter((m) => m > bRoot && m <= bRoot + 5)) ?? bRoot + 2;
      const step3 = pick([bRoot + 7, bRoot + q.v[0], b(bRoot + 12)]);
      const nextRoot = b(near(pc(keyRoot + nextDeg), bRoot));
      const step4 = nextRoot + pick([-1, 1, 1, 2]);
      [bRoot, step2, b(step3), b(step4)].forEach((m, i) => bass(at(i), m, velo(i === 0 ? 0.34 : 0.28), 0.82 * SPB));
    }

    if (!sparse) {
      // Brushes, kick, ride.
      for (let i = 0; i < 4; i++) brush(at(i), velo(i % 2 ? 0.05 : 0.03), i % 2 === 0);
      if (rand() < 0.5) brush(at(3, true), velo(0.022), false);
      kick(at(0), velo(0.12));
      if (rand() < 0.3) kick(at(2), velo(0.07));
      if (full) {
        for (const [beat, off] of [[0], [1], [1, true], [2], [3], [3, true]]) ride(at(beat, off), velo(off ? 0.02 : 0.032));
      }

      // Vibraphone phrase, with rests between phrases.
      if (melodyRest > 0) melodyRest--;
      else if (rand() < (full ? 0.55 : 0.35)) {
        const notes = pool(root, q.s, 65, 81);
        let idx = Math.floor(notes.length / 2 + (rand() - 0.5) * 4);
        const count = 3 + Math.floor(rand() * 3);
        const start = Math.floor(rand() * 4);
        const slots = [];
        for (let e = start; e < 8 && slots.length < count; e++) if (rand() < 0.75) slots.push(e);
        slots.forEach((e, i) => {
          const last = i === slots.length - 1;
          idx = Math.max(0, Math.min(notes.length - 1, idx + pick(last ? [-1, -2] : [-2, -1, 1, 1, 2])));
          vibe(at(Math.floor(e / 2), e % 2 === 1), notes[idx], velo(last ? 0.06 : 0.05), (last ? 1.4 : 0.55) * SPB);
        });
        melodyRest = 1 + Math.floor(rand() * 2);
      }
    }
  }

  // ---------- API used by sound.js ----------
  function start(at) {
    nextBar = at;
    prog = null;
    melodyRest = 1;
  }

  function schedule(until) {
    while (nextBar < until) {
      playBar(nextBar);
      nextBar += BAR;
    }
  }

  function setState(s) {
    state = { ...state, ...s };
  }

  function current() {
    const now = ctx ? ctx.currentTime : 0;
    let c = null;
    for (const x of timeline) if (x.t <= now) c = x;
    return c || { t: now, root: HOME, q: Q.maj9 };
  }

  // Paint and erase: consecutive clicks climb (or fall) through the chord.
  function noteFor(kind) {
    const c = current();
    const tones = pool(c.root, [0, ...c.q.v.map((v) => v % 12)], 72, 88);
    const now = ctx.currentTime;
    if (now - paintRun.last > 0.7) paintRun.idx = 0;
    paintRun.last = now;
    const i = paintRun.idx++ % tones.length;
    return hz(kind === 'erase' ? tones[tones.length - 1 - i] - 12 : tones[i]);
  }

  // The next swung eighth after now (or null when the band is not playing).
  function nextEighth(playing) {
    if (!playing || !timeline.length) return null;
    const now = ctx.currentTime + 0.02;
    const bar = current();
    for (let k = 0; k < 12; k++) {
      const when = bar.t + (Math.floor(k / 2) + (k % 2 ? SWING : 0)) * SPB;
      if (when > now) return when;
    }
    return null;
  }

  function legalNotes() {
    const c = current();
    const top = c.q.v.map((v) => near(pc(c.root + v), 80)).sort((a, b) => a - b);
    return [hz(top[top.length - 2]), hz(top[top.length - 1])];
  }

  function dip() {
    if (!out) return;
    const now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setTargetAtTime(0.6, now, 0.02);
    out.gain.setTargetAtTime(1, now + 0.15, 0.3);
  }

  // Election stings in the current key, on the sound-effects bus.
  function sting(won, at, bus, brass) {
    const keyRoot = HOME + (DECADE_KEYS[key % DECADE_KEYS.length] || 0);
    const r = near(pc(keyRoot), 60);
    if (won) {
      const chord = [r - 12, r + 4, r + 7, r + 11, r + 14];
      chord.forEach((m, i) => epiano(at + i * 0.07, m, 0.3, 2.2, bus));
      vibe(at + 0.45, r + 19, 0.22, 1.6, bus);
      vibe(at + 0.7, r + 24, 0.2, 2.2, bus);
    } else {
      [r - 12, r + 3, r + 6, r + 9].forEach((m, i) => epiano(at + i * 0.12, m, 0.26, 2.4, bus));
      vibe(at + 0.6, r + 8, 0.18, 2, bus);
    }
    if (brass) {
      // Election night in a campaign: a short brass stab under the chord.
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(400, at);
      lp.frequency.linearRampToValueAtTime(2200, at + 0.12);
      lp.frequency.setTargetAtTime(700, at + 0.15, 0.2);
      const g = ctx.createGain();
      env(g, at, 0.12, 0.06, 0.5, 0.3, at + 0.7, 0.15);
      lp.connect(g).connect(bus);
      for (const m of won ? [r - 5, r, r + 4, r + 7] : [r - 5, r, r + 3, r + 6]) {
        for (const det of [-6, 6]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = hz(m);
          o.detune.value = det;
          o.connect(lp);
          o.start(at);
          o.stop(at + 1.4);
        }
      }
    }
  }

  return {
    init, start, schedule, setState, noteFor, nextEighth, legalNotes, dip, sting,
    state: () => ({ ...state, key, progName, bars: timeline.length }),
  };
})();

if (MUSIC_ON) Sound.useMusic(Music);
