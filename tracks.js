'use strict';

/* ==========================================================================
   Recorded soundtrack: five jazz tracks by Alex Morgan, from Pixabay.

   Played as a shuffled playlist with 3-second crossfades, through the same
   music volume, mute, start-screen and election fades as before (sound.js).
   The files in audio/ are re-encoded to 128 kbps and normalized to -16 LUFS
   so every track plays at the same loudness.

   Licence: Pixabay Content License (https://pixabay.com/service/license-summary/).
   Free to use in this game without attribution, but credit is given anyway.
   The tracks are not covered by this repository's own licence and must not
   be redistributed on their own.

   ROLLBACK: set MUSIC_TRACKS_ON to false to go back to the generated jazz in
   music.js (which also makes the paint clicks follow the music's chords).
   ========================================================================== */

const MUSIC_TRACKS_ON = true;

const MUSIC_CREDIT = {
  artist: 'Alex Morgan',
  artistUrl: 'https://pixabay.com/music/search/alex%20morgan/',
  source: 'Pixabay',
  sourceUrl: 'https://pixabay.com/',
};

const MUSIC_TRACKS = [
  { file: 'audio/smooth-jazz-lounge.mp3', title: 'Smooth Jazz Lounge – Relaxing Evening', artist: 'Alex Morgan', pixabayId: 537465 },
  { file: 'audio/jazz-rainy-night.mp3', title: 'Jazz Rainy Night', artist: 'Alex Morgan', pixabayId: 563584 },
  { file: 'audio/jazz-study.mp3', title: 'Jazz Study', artist: 'Alex Morgan', pixabayId: 563581 },
  { file: 'audio/jazz-midnight-club.mp3', title: 'Jazz Midnight Club', artist: 'Alex Morgan', pixabayId: 563583 },
  { file: 'audio/jazz-restaurant.mp3', title: 'Jazz Restaurant', artist: 'Alex Morgan', pixabayId: 563578 },
];

if (MUSIC_TRACKS_ON) Sound.useTracks(MUSIC_TRACKS);
