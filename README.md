# Gerrymander

A browser game about gerrymandering. Group hex tiles into districts so your candidate wins a majority of seats, even though they have fewer votes statewide.

## Start screen and sound

A normal visit opens a start screen with the title, the four core rules, a **Start tutorial** (or Continue / Replay) button with lesson progress, and **Play a map** with Mode and Map choices. Press Enter for the highlighted button; the **Menu** button in the header returns to it. Direct links (`?tutorial=`, `?state=`, `?seed=`) skip it.

Sound is synthesized in the browser (`sound.js`, no audio files): clicks for painting and erasing, a chime when a district becomes legal, a buzz for an illegal map, a drum-roll and a fanfare or falling tone for results, ticks and a thud on the stress-test sliders, and a chime for campaign events. A quiet ambient loop starts on the first Start/Play click, keeps playing across maps, speeds up while the map is legal, drops to 40% on the start screen and fades out during elections. **Sound on/off** in the header is remembered between visits.

**Music.** The soundtrack is five jazz tracks by **Alex Morgan** from [Pixabay](https://pixabay.com/) ("Smooth Jazz Lounge – Relaxing Evening", "Jazz Rainy Night", "Jazz Study", "Jazz Midnight Club" and "Jazz Restaurant"), played as a shuffled playlist with crossfades (`tracks.js`, files in `audio/`). The files are re-encoded to 128 kbps and normalized to the same loudness. The music fades for elections, plays quieter on the start screen and pauses while muted. The current track and the credit are shown in the volume panel, and the credit is on the start screen.

*Licence:* the tracks are used under the [Pixabay Content License](https://pixabay.com/service/license-summary/), which allows free use without attribution (credit is given anyway). They are **not** covered by this repository's licence and may not be redistributed on their own.

**Generated music** (`music.js`, used when `MUSIC_TRACKS_ON = false` in `tracks.js`) is a calm jazz combo generated live: a ride cymbal with the hi-hat on 2 and 4, a plucked walking bass, electric-piano chord stabs and an improvised electric-piano lead line, all swung at 96 BPM. It follows the game (sparser on the start screen, fuller once the map is legal, minor chords under pressure, a new key each campaign decade), and with it the paint clicks, legal chime and election stings play in the music's key.

## How to play

- Each hex tile shows its **population** and the **expected vote share** for your candidate.
- Divide every tile into the required number of districts.
- Every district must be **connected** and have a population within **±5%** of the ideal (total population ÷ number of districts).
- Your candidate wins a district when its population-weighted vote share is **above 50%**.
- Win at least the target number of districts (a majority) to win the map.

Controls: choose a district, then click or drag across tiles to paint them. Clicking a tile that is already in the chosen district removes it. Keyboard: `1`–`8` choose a district, `E` selects the eraser, `V` switches between the voter view and the district view.

## Tutorial

New players start with three short lessons (the **Tutorial** button reopens them, and **Skip tutorial** goes straight to the game):

1. **Every voter counts.** Each tile is one voter who votes yes or no. Districts must have exactly 5 voters. This lesson teaches cracking and packing.
2. **People, not land.** Votes are still yes or no, but tiles hold different numbers of people, and districts must be within ±10% of the ideal population.
3. **Shades of support.** The full model: each tile has a population and a percentage of people who vote for your candidate, with a ±5% limit.
4. **Wave elections.** The same map with uncertain results (Realistic mode): you need a 70% chance of winning, so narrow seats are risky.

Lesson maps are hand-picked (found with an offline search that uses the game's solver). Progress is saved in the browser, and a lesson can be linked directly with `?tutorial=1` to `4`.

## Realistic mode

Switch **Mode** to **Realistic** for uncertain elections. Each of 1,000 simulated elections shifts every tile's expected vote share by a statewide swing (±3 points), regional swings (±2 points) and local noise (±1.5 points). Because most of the swing is shared, narrow seats tend to fall together.

- Badges, the district list and the Results view show each district's **chance to win**.
- **Turnout** (generated and real-state maps): each hex has a turnout rate, the share of adults who vote. Real states use 2020 votes cast divided by adult residents; generated maps give crowded tiles slightly lower turnout. Districts must be equal in *people* but are decided by *votes cast*. Each simulated election also varies statewide turnout (about ±5%), adds an enthusiasm gap between the parties (about ±5%) and local turnout noise (about ±4%). On the map the outline of a hex's inner shape is its residents and the filled shape its votes cast; the **Turnout** colour view and label show turnout directly, and the stress test has a turnout-gap slider. Classic mode and the tutorial do not use turnout.
- A map passes when it wins the target number of seats in at least **70%** of simulations. The results show a histogram of seats won and one simulated election night.
- Realistic maps are generated and checked against this rule: the solver maximises the vote share of the weakest district you need, and few random legal plans reach 70%.

## Real states

Choose a state under **Real states (2020 data)** in the Map menu, then **Play as** Democrats or Republicans. Five states are included, each with its real number of House seats: Wisconsin (8), North Carolina (14), Pennsylvania (17), Michigan (13) and Ohio (15).

- Each hex is a county, or an equal share of a large county, with the county's real population and its 2020 two-party presidential vote share. Hexes are placed near each county's real location, so cities and regions sit where they belong.
- The seat target for each side is the smallest number of seats (at least a majority) that no more than 10% of random legal plans reach. Realistic mode has its own target, one the game's solver can win with at least a 75% chance.
- The mission and results show the real delegation elected in 2022 for comparison.
- Major cities are labelled on the map (8–9 per state, placed on their county's hexes; the tooltip names them too). The **Cities** button next to the tile-number toggle hides or shows them, and the choice is remembered.

Data sources:

- 2020 presidential results by county: [tonmcg/US_County_Level_Election_Results_08-20](https://github.com/tonmcg/US_County_Level_Election_Results_08-20)
- 2019 Census Bureau county population estimates, coordinates and land area: [evangambit/JsonOfCounties](https://github.com/evangambit/JsonOfCounties)

To rebuild `states.js` after downloading those two files (`counties.json` and `2020_US_County_Level_Presidential_Results.csv`):

```bash
python3 tools/build_states.py counties.json 2020_US_County_Level_Presidential_Results.csv layouts.json
node tools/solve_states.js layouts.json states.js
```

## Campaign mode

Choose **Mode: Campaign** to play a decade on a Realistic map (generated or a real state):

1. Draw a legal map and press **Start the decade**. The map is then locked until 2030.
2. Each year from 2021 to 2030 brings an event (housing boom, factory closure, national wave, scandal, voting restrictions, retirement) with two choices. Each choice shows how it would move your districts' expected vote share.
3. After the choice the year passes: population grows or shrinks, and each hex drifts toward one party, following trends that differ for cities, suburbs and rural areas and by region; turnout drifts too.
4. Every even year holds a House election, decided by one simulated election.
5. After 2030 the decade summary shows seats won per election. Your score is the total seats won.

The **Change** colour view shows how far each hex has moved since the map was drawn.

**Political capital (⚑).** You start each decade with 3 and earn 1 per election (2 if you reach your target). Many choices cost capital; some earn it.

**Court challenges.** Each year a lawsuit may be filed. The risk (shown in the campaign header) rises with the map's efficiency gap in your favour, with districts that have drifted outside ±5% of equal population, and if you ignore a reform campaign. You can **defend** the map (⚑2, with a win chance shown) or **settle**. Losing or settling unlocks the map for a redraw: populations must be equal at today's numbers, and the average Polsby–Popper compactness must reach a share of a neutral benchmark (the most compact of 12 random legal maps for the current board): 85% for a settlement, or 90% plus an efficiency gap of at most 7% in your favour for a court order. Submit the new map to continue the decade.

**Decades and the census.** A campaign runs three decades (2021–2050). After each decade's last election comes a census: the state gains a seat if it grew faster than the nation (about 7% a decade, varying) or loses one if it grew slower, and you redraw the map at the new population numbers before the next decade starts. Your score is the total seats won across all fifteen elections.

**Yearly drift.** Each new event card opens with what drifted over the past year (the districts that moved most, population growth and the change in win chance), and the header charts win chance year by year.

**Event chains.** Some choices lead to follow-up events a year or two later, marked 🔗: an ignored reform campaign can put an initiative on the ballot that, if it passes, makes an independent commission set strict rules (compactness at least 95% of the neutral benchmark, efficiency gap ≤ 4%) for your next census map; a scandal you rode out can bring a primary challenger; a housing boom keeps growing; a promised jobs program comes due; a leaked donation prompts an ethics investigation.

**Mid-decade redraw.** Once per decade you can redraw the whole map for ⚑3. It raises lawsuit risk by 15 points for the rest of that decade, and the year's event waits until you submit the new map.

**Events.** Housing boom, factory closure, national wave, scandal, voting restrictions, retirement, donor offer, infrastructure project, ballot measure, severe storms, leader's gaffe, independent candidate, reform campaign and strong economy. No event repeats within three years.

## How maps are made

1. **Voter geography first.** Dense cities, suburbs, countryside, a corridor (river or highway) and scattered pockets set each tile's population and vote share. No district plan is involved, so the map does not reveal an answer.
2. **Difficulty check.** About 150 random legal plans are drawn. A map is kept only if at most 5% of them reach the target, so the obvious compact districts usually lose.
3. **Solver.** Simulated annealing searches for a winning plan, which proves the map can be won. If you lose, you can reveal that plan.

A map can be shared with its URL (`?size=medium&seed=42`).

## Running

The game is plain HTML, CSS and JavaScript with no build step. Open `index.html` in a browser, or publish it with GitHub Pages: **Settings → Pages → Deploy from a branch → `main` / root**.

## Files

- `index.html` – page layout
- `style.css` – styles (supports light and dark mode)
- `game.js` – map generation, district rules and game interface
- `campaign.js`, `start.js`, `sound.js` – campaign mode, start screen, synthesized sound
- `tracks.js`, `audio/` – the recorded soundtrack (Alex Morgan, Pixabay)
- `music.js` – the generated jazz soundtrack (fallback)
- `office.css`, `office.js` – the "office" visual style
- `theme.js`, `theme.css` – the style switch and the "map room" visual style (paper-map colours, gold accent, slab headings, line icons, selected-district glow, animated results)

## Visual style

The look is switched by one line in `theme.js`: `const STYLE_THEME = 'office';`

- `'office'` (current): the game is a redistricting desk. A walnut desk lit by a lamp, a green leather blotter holding the work, the map as a pinned survey sheet with a typed title block and marker-drawn district lines, the mission on a clipboard, **Hold election** as a rubber stamp, the districts as index cards on a legal pad, the tutorial on a sticky note, campaign events as telegrams and results as a typed memo stamped CERTIFIED or REJECTED. A mug, pencil and paper clips sit on the desk, and office sounds (pencil scratch, paper rustle, typewriter, stamp) join the music. Files: `office.css`, `office.js`.
- `'maproom'`: paper-map colours, gold accent, slab headings, line icons, glowing selected district (`theme.css`).
- `false`: the original style.
