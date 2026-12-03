'use strict';

/* ==========================================================================
   Music: a calm, generated jazz combo (Web Audio API, no audio files).

   ROLLBACK: set MUSIC_ON to false. sound.js then plays its original ambient
   pad and pulse, and every sound effect goes back to its original pitch.

   The band, swung at 96 BPM (off-beats on the triplet, 2/3 of the beat)
   - Drums: the ride cymbal's "ding, ding-da-ding" pattern, the hi-hat closing
     on 2 and 4, a feathered kick and occasional ghosted snare comping.
   - Bass: a plucked upright with audible overtones, walking quarter notes
     toward the next chord and stepping into it by a half step.
   - Piano (FM electric piano): short rootless 7th/9th/13th chord stabs in
     syncopated comping rhythms.
   - Lead (brighter electric piano): two-bar swung eighth-note phrases built
     from the chord's scale, landing on chord tones and approached
     chromatically, with a bar or two of rest between phrases.
   Timing and loudness vary slightly on every note.

   What the music follows (sound.js passes these in)
   - Start screen: piano, bass and a soft ride only.
   - Drawing: the full combo. Legal map: fuller chords, busier lead and snare.
   - Tense (Realistic win chance under 70%, or a campaign lawsuit): minor
     progressions, from the next 4-bar phrase.
   - Campaign: each decade moves to a new key.
   Sound effects borrow the music's harmony: paint clicks play rising notes of
   the current chord, the legal chime lands on the next swung eighth, and the
   election stings are chords in the current key.
   ========================================================================== */

const MUSIC_ON = true;

const Music = (() => {
  const BPM = 96;
  const SPB = 60 / BPM;          // seconds per beat
  const BAR = 4 * SPB;
  const SWING = 2 / 3;           // where the off-beat eighth falls in a beat
  const HOME = 53;               // F3: the key of the first decade
  const DECADE_KEYS = [0, -2, 3]; // F, E♭, A♭
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const rand = Math.random;
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const chance = (p) => rand() < p;
  // Mix: per-part gain, set from rendered loudness so the lead sits on top,
  // bass and piano just under it, and the ride clearly audible behind.
  const MIX = { lead: 1, comp: 1.2, bass: 0.65, ride: 9, snare: 7, kick: 4 };

  // Chord qualities: v = piano voicing (semitones above the root, no root),
  // s = scale for the bass walk and the lead, t = chord tones for the lead.
  const Q = {
    maj9: { v: [4, 7, 11, 14], s: [0, 2, 4, 5, 7, 9, 11], t: [0, 4, 7, 11, 2] },
    m9: { v: [3, 7, 10, 14], s: [0, 2, 3, 5, 7, 9, 10], t: [0, 3, 7, 10, 2] },
    m6: { v: [3, 7, 9, 14], s: [0, 2, 3, 5, 7, 9, 11], t: [0, 3, 7, 9] },
    d13: { v: [4, 9, 10, 14], s: [0, 2, 4, 5, 7, 9, 10], t: [0, 4, 7, 10, 9] },
    d7b9: { v: [4, 7, 10, 13], s: [0, 1, 3, 4, 7, 8, 10], t: [0, 4, 7, 10, 1] },
    m7b5: { v: [3, 6, 10, 14], s: [0, 2, 3, 5, 6, 8, 10], t: [0, 3, 6, 10] },
  };
  // Four-bar progressions: [semitones above the key, quality].
  const MAJOR = [
    [[2, 'm9'], [7, 'd13'], [0, 'maj9'], [9, 'd7b9']],   // ii V I VI
    [[0, 'maj9'], [9, 'm9'], [2, 'm9'], [7, 'd13']],     // I vi ii V
    [[4, 'm9'], [9, 'd13'], [2, 'm9'], [7, 'd13']],      // iii VI ii V
    [[0, 'maj9'], [5, 'maj9'], [4, 'm9'], [9, 'd7b9']],  // I IV iii VI
    [[5, 'maj9'], [10, 'd13'], [4, 'm9'], [9, 'd7b9']],  // IV ♭VII iii VI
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
  let state = { menu: false, legal: false, tense: false, key: 0, solo: null }; // solo: test hook for mixing
  let prog = null;
  let progName = -1;
  let progPos = 0;
  let key = 0;
  let nextBar = 0;
  let lead = { rest: 1, phraseBars: 0, note: 70 };
  let lastBass = 41;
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
    const len = Math.floor(ctx.sampleRate * 1.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 4);
    }
    verb.buffer = ir;
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.18;
    verb.connect(verbOut).connect(out);
    pianoBus = ctx.createBiquadFilter();
    pianoBus.type = 'lowpass';
    pianoBus.frequency.value = 3200;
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
  // bright raises the FM index for the lead line so it cuts through.
  function epiano(at, midi, vel, dur, bus = pianoBus, bright = 1) {
    const f = hz(midi);
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modG = ctx.createGain();
    car.frequency.value = f;
    mod.frequency.value = f;
    modG.gain.setValueAtTime(f * 1.1 * bright, at);
    modG.gain.setTargetAtTime(f * 0.12 * bright, at, 0.25);
    mod.connect(modG).connect(car.frequency);
    const g = ctx.createGain();
    env(g, at, vel, 0.006, 0.4, 0.5, at + dur, 0.12);
    car.connect(g).connect(bus);
    const tine = ctx.createOscillator();
    const tg = ctx.createGain();
    tine.frequency.value = f * 4.01;
    tg.gain.setValueAtTime(vel * 0.18 * bright, at);
    tg.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    tine.connect(tg).connect(bus);
    const stop = at + dur + 0.9;
    for (const o of [car, mod, tine]) { o.start(at); o.stop(stop); }
  }

  // Upright bass: a sawtooth and a sine through a closing low-pass filter, so
  // the pluck's overtones are audible even on small speakers.
  function bass(at, midi, vel, dur) {
    const f = hz(midi);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(1500, at);
    lp.frequency.setTargetAtTime(380, at + 0.01, 0.09);
    const g = ctx.createGain();
    env(g, at, vel * MIX.bass, 0.006, 0.45, 0.22, at + dur, 0.04);
    for (const [type, level] of [['sawtooth', 0.55], ['sine', 0.7]]) {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      og.gain.value = level;
      o.connect(og).connect(lp);
      o.start(at);
      o.stop(at + dur + 0.3);
    }
    lp.connect(g).connect(dry);
  }

  // Metallic cymbal: inharmonic square waves plus noise, high-passed.
  const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800].map((x) => x * 1.6);
  function cymbal(at, vel, decay, bright = 7000) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = bright;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vel * MIX.ride, at + 0.002);
    g.gain.exponentialRampToValueAtTime(vel * MIX.ride * 0.25, at + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    for (const f of METAL) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = 0.12;
      o.connect(og).connect(hp);
      o.start(at);
      o.stop(at + decay + 0.05);
    }
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const ng = ctx.createGain();
    ng.gain.value = 0.5;
    n.connect(ng).connect(hp);
    n.start(at, rand() * 0.5);
    n.stop(at + decay + 0.05);
    hp.connect(g).connect(dry);
    const s = ctx.createGain();
    s.gain.value = 0.25;
    g.connect(s).connect(verb);
  }
  const ride = (at, vel) => cymbal(at, vel, 0.9, 6500);
  const chick = (at, vel) => cymbal(at, vel, 0.07, 8000); // hi-hat foot on 2 and 4

  function noiseHit(at, { vel, dur, type, freq, q = 0.8 }) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vel, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(dry);
    src.start(at, rand() * 0.5);
    src.stop(at + dur + 0.05);
  }

  // A soft, brushy snare ghost note.
  function snare(at, v) {
    const vel = v * MIX.snare;
    noiseHit(at, { vel, dur: 0.14, type: 'bandpass', freq: 2600, q: 0.7 });
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = 190;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vel * 0.8, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
    o.connect(g).connect(dry);
    o.start(at);
    o.stop(at + 0.1);
  }

  function kick(at, v) {
    const vel = v * MIX.kick;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(90, at);
    o.frequency.exponentialRampToValueAtTime(48, at + 0.12);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vel, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
    o.connect(g).connect(dry);
    o.start(at);
    o.stop(at + 0.3);
  }

  // Vibraphone (used by the election stings).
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
  const humanize = () => (rand() - 0.5) * 0.014;
  const velo = (v) => v * (0.85 + rand() * 0.3);
  const pc = (m) => ((m % 12) + 12) % 12;
  // The midi note of pitch class p closest to a centre note.
  const near = (p, centre) => centre + ((pc(p - centre) + 6) % 12) - 6;
  // All notes between lo and hi whose interval above root is in the set.
  function pool(root, set, lo, hi) {
    const notes = [];
    for (let m = lo; m <= hi; m++) if (set.includes(pc(m - root))) notes.push(m);
    return notes;
  }
  const closest = (notes, m) => notes.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
  const fitBass = (m) => { let x = m; while (x < 36) x += 12; while (x > 52) x -= 12; return x; };

  function nextProgression() {
    if (state.key !== key) key = state.key;
    const set = state.tense ? MINOR : MAJOR;
    let i = Math.floor(rand() * set.length);
    if ((state.tense ? 10 : 0) + i === progName) i = (i + 1) % set.length;
    progName = (state.tense ? 10 : 0) + i;
    prog = set[i];
    progPos = 0;
  }

  // ---------- Parts ----------
  // Walking bass: root on 1, two steps toward the next root, then a half-step approach.
  function walk(at, root, q, nextRoot) {
    const r = fitBass(near(pc(root), lastBass));
    let target = fitBass(near(pc(nextRoot), r));
    if (target === r) target = fitBass(r + pick([-12, 12]));
    const dir = target > r ? 1 : -1;
    const approach = target - dir * (chance(0.75) ? 1 : 2);
    const scale = pool(root, q.s, 33, 55);
    const between = scale.filter((m) => (dir > 0 ? m > r && m < approach : m < r && m > approach));
    let b2;
    let b3;
    if (between.length >= 2) {
      const step = Math.max(1, Math.floor(between.length / 3));
      const ordered = dir > 0 ? between : between.slice().reverse();
      b2 = ordered[Math.min(step - 1, ordered.length - 2)];
      b3 = ordered[Math.min(2 * step - 1, ordered.length - 1)];
    } else {
      // Not enough room: go out to the fifth or the octave and back.
      b2 = fitBass(r + ([7, 4, 3].find((x) => q.s.includes(x)) ?? 7));
      b3 = fitBass(r + pick([12, 7, 10]));
    }
    const line = [r, b2, b3, approach];
    line.forEach((m, i) => bass(at(i), m, velo(i === 0 ? 0.42 : 0.34), 0.92 * SPB));
    // Now and then a ghosted skip note into beat 3 or 4.
    if (chance(0.25)) bass(at(chance(0.5) ? 1 : 2, true), line[chance(0.5) ? 1 : 2], velo(0.14), 0.25 * SPB);
    lastBass = r;
  }

  function comp(t, at, root, q, sparse, full) {
    const base = near(pc(root), 50);
    const voicing = q.v.map((v) => base + v).map((m) => (m < 55 ? m + 12 : m > 72 ? m - 12 : m)).sort((a, b) => a - b);
    if (full) voicing.unshift(voicing[0] - (chance(0.5) ? 5 : 7)); // a lower voice for fuller chords
    const rhythm = sparse
      ? pick([[[0, false, 2.6]], [[0, false, 1.6], [2, true, 1.2]]])
      : pick([
        [[0, false, 0.9], [1, true, 0.6]],                  // Charleston
        [[0, true, 0.5], [2, true, 0.6]],                   // and-of-1, and-of-3
        [[-1 + SWING, false, 1.4], [2, false, 0.5]],        // anticipation, 3
        [[1, true, 1.0], [3, false, 0.4]],                  // and-of-2, 4
        [[0, false, 0.45], [2, false, 0.45], [3, true, 0.7]],
      ]);
    for (const [beat, off, len] of rhythm) {
      const when = beat < 0 ? t + beat * SPB : at(beat, off);
      if (when < ctx.currentTime) continue;
      const v = velo(sparse ? 0.05 : 0.045) * MIX.comp;
      voicing.forEach((m, i) => epiano(when + i * 0.006, m, v, len * SPB));
    }
  }

  // Lead line: swung eighths through the scale, chord tones on the beat,
  // phrases end on a chord tone approached from a half step below.
  function leadBar(at, root, q, full) {
    if (lead.phraseBars === 0) {
      if (lead.rest > 0) { lead.rest--; return; }
      if (!chance(full ? 0.9 : 0.7)) return;
      lead.phraseBars = pick([1, 2, 2]);
    }
    lead.phraseBars--;
    const ending = lead.phraseBars === 0;
    const scale = pool(root, q.s, 62, 82);
    const tones = pool(root, q.t, 62, 82);
    // Rhythm: which of the 8 swung eighths sound.
    const shapes = [
      [0, 1, 2, 3, 4, 5, 6],      // a run
      [1, 2, 3, 5, 6],            // starts on the and-of-1
      [0, 2, 3, 4, 6],
      [1, 3, 4, 5, 6, 7],
      [0, 1, 3, 6],
      [2, 3, 4],                  // a short pickup figure
    ];
    let slots = pick(shapes);
    if (ending) {
      // Leave room for the last note to ring: end by the third beat.
      slots = slots.filter((e) => e <= 5).slice(-5);
      if (slots.length < 3) slots = [2, 3, 4];
    }
    let note = closest(scale, lead.note);
    let dir = note > 74 ? -1 : note < 66 ? 1 : pick([-1, 1]);
    slots.forEach((e, i) => {
      const last = i === slots.length - 1;
      const onBeat = e % 2 === 0;
      if (last && ending) {
        note = closest(tones, note + dir);
      } else if (last === false && i === slots.length - 2 && ending) {
        // Chromatic approach into the final chord tone.
        const goal = closest(tones, note + 2 * dir);
        note = goal - 1;
      } else {
        const idx = scale.indexOf(closest(scale, note));
        let next = scale[Math.max(0, Math.min(scale.length - 1, idx + dir * pick([1, 1, 1, 2])))];
        if (onBeat && chance(0.6)) next = closest(tones, next);
        if (next === note) dir = -dir;
        note = next;
        if (note >= 80) dir = -1;
        if (note <= 63) dir = 1;
        if (chance(0.15)) dir = -dir;
      }
      const beat = Math.floor(e / 2);
      const len = last && ending ? 1.6 : 0.55;
      const accent = onBeat ? 0.85 : 1.05; // swing: lean on the off-beats
      epiano(at(beat, !onBeat), note, velo(0.11 * accent) * MIX.lead, len * SPB, pianoBus, 1.7);
    });
    lead.note = note;
    if (ending) lead.rest = pick([1, 1, 2]);
  }

  // ---------- One bar ----------
  function playBar(t) {
    if (!prog || progPos >= prog.length) nextProgression();
    const [deg, qn] = prog[progPos];
    const q = Q[qn];
    const keyRoot = HOME + (DECADE_KEYS[key % DECADE_KEYS.length] || 0);
    const root = keyRoot + deg;
    const nextDeg = progPos + 1 < prog.length ? prog[progPos + 1][0] : (state.tense ? MINOR : MAJOR)[0][0][0];
    progPos++;
    timeline.push({ t, root, q });
    if (timeline.length > 8) timeline.shift();

    const at = (beat, off = false) => t + (beat + (off ? SWING : 0)) * SPB + humanize();
    const sparse = state.menu;
    const full = state.legal && !sparse;

    const on = (part) => !state.solo || state.solo === part;
    if (on('comp')) comp(t, at, root, q, sparse, full);

    if (sparse) {
      // Start screen: half-note bass and a soft ride on the beats.
      const r = fitBass(near(pc(root), lastBass));
      bass(at(0), r, velo(0.36), 1.8 * SPB);
      bass(at(2), fitBass(r + 7), velo(0.3), 1.8 * SPB);
      lastBass = r;
      for (const b of [0, 1, 2, 3]) ride(at(b), velo(0.018));
      return;
    }

    if (on('bass')) walk(at, root, q, keyRoot + nextDeg);
    if (!on('drums') && !on('ride') && !on('kick') && !on('snare')) { if (on('lead')) leadBar(at, root, q, full); return; }

    // Ride: ding, ding-da, ding, ding-da. Hi-hat closes on 2 and 4.
    if (on('ride') || on('drums')) for (const [beat, off] of [[0], [1], [1, true], [2], [3], [3, true]]) {
      ride(at(beat, off), velo(off ? 0.022 : beat % 2 ? 0.036 : 0.028));
    }
    if (on('ride') || on('drums')) { chick(at(1), velo(0.03)); chick(at(3), velo(0.03)); }
    if (on('kick') || on('drums')) for (const b of [0, 1, 2, 3]) kick(at(b), velo(0.035)); // feathered
    // Snare comping: a ghost note or two, more when the map is legal.
    const ghosts = full ? 2 : 1;
    if (on('snare') || on('drums')) for (let i = 0; i < ghosts; i++) if (chance(0.55)) snare(at(Math.floor(rand() * 4), true), velo(0.035));
    if ((on('snare') || on('drums')) && progPos === prog.length && chance(0.5)) snare(at(3, true), velo(0.06)); // fill into the next phrase

    if (on('lead')) leadBar(at, root, q, full);
  }

  // ---------- API used by sound.js ----------
  function start(at) {
    nextBar = at;
    prog = null;
    lead = { rest: 1, phraseBars: 0, note: 70 };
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
