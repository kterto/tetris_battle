# Cycle 5 evidence

Collected 2026-12-29 on the user's Mac with Blood 0.0.26. Rerun with `npm ci && make prove`.

## Checks

`checks.txt` is from fresh clones. Every browser test ran twice, and the real two-minute game once. All tests of Cycles 1 to 4 still pass, with the colors they look for changed to the new ones.

## Real use

Two separate Chromium sessions with 150 ms added between the players.

- **Themes.** Ada picks Daylight during play: both of her boards and the next pieces change at once, and Bob's do not. Bob picks Pine. Ada's choice is there after a reload.
- **Keys.** A new key works in the game and the old one stops. Giving a used key to another action makes the two trade. Escape gives up. The choice survives a reload, and "Use the defaults" undoes it.
- **Repeat.** A held key moves 1 to 3 columns in 420 ms with the slowest setting, and at least 5 with the fastest.
- **Sound.** The tones the page starts were recorded: moving, turning, holding, landing, a four-line clear, sending lines, incoming garbage and a KO each give their own. Muted, there are none.
- **Effects.** Closing rows and flying lines appear on both screens and end by themselves. With reduced motion, that player sees none, and the counters still change.
- **Broken saved settings** of five kinds load as the defaults.
- **Contrast** in all three themes: text on the page at least 4.5 to 1; pieces, marks, garbage and bombs at least 3 to 1.

Screenshots: `playing-slate.png`, `playing-daylight.png`, `playing-pine.png`, `settings-daylight.png`, `settings-keys.png`, `marks.png`, `four-lines.png`, `ada-scores.png`, `bob-asks-again.png`, `start-slate.png`. The sketches the user chose from are `looks.html` (rejected) and `looks-lean.html` (liked).

## Drawing speed

12 seconds of play in headless Chromium at double pixel density, with 40 rows closing and 40 lines flying every half second, which is far more than a game can cause: 720 frames, 60.0 per second, none late. Our own work took 0.2 ms per frame (median), 0.3 ms (99%) and 1.2 ms (worst), of the 16.7 ms available. This does not include the time the browser needs to put the picture on a real display.

## Tests can fail

Each rule was broken on a copy, one at a time.

| Break | Test that failed |
|---|---|
| removed rows not forgotten | core.a board remembers which rows the last piece removed |
| locked pieces not counted | client.cues tell what changed since the last time, once |
| falling makes a sound | client.falling and a wall make no sound |
| a new game starts with old cues | client.a new game starts without cues |
| repeat without an upper limit | client.the repeat delay and speed can be changed, within reason |
| bomb rows not remembered | core.rows are remembered where they were before any bomb went off |
| cues never forgotten | client.clears, lines sent and knock-outs have their own cues |
| own and friend KOs mixed up | client.clears, lines sent and knock-outs have their own cues |
| repeat delay ignored | client.the repeat delay and speed can be changed, within reason |
| rows of the wrong board shown | client.the view carries locked pieces and removed rows for both boards |
| full rows remembered after the drop | core.rows are remembered where they were before any bomb went off |
| a clear sounds like a landing | client.clears, lines sent and knock-outs have their own cues |
| theme not saved | browser: each player has their own theme, during play and after a reload |
| an action can end up without a key | browser: keys can be changed, never do two things, and are kept |
| repeat settings not passed on | browser: the repeat delay and speed change how a held key moves |
| no sound for garbage | browser: everything that happens has its own sound, and mute is silent |
| any saved value is trusted | browser: broken saved settings fall back to the defaults, one by one |
| Escape becomes a game key | browser: keys can be changed, never do two things, and are kept |
| marks never drawn | browser: marks tell the pieces apart without color |
| motion shown to everyone | browser: nothing flies for a player who asks for less motion |
| saved keys not checked | browser: broken saved settings fall back to the defaults, one by one |
| one key can do two things | browser: keys can be changed, never do two things, and are kept |
| keys play behind the settings | browser: game keys do nothing while the settings are open |
| mute still plays | browser: everything that happens has its own sound, and mute is silent |
| effects never end | browser: cleared rows and lines sent move, then everything is still again |
| cancelled garbage sounds like a hit | client.cues tell what changed since the last time, once |
| repeat of zero ticks allowed | client.the repeat delay and speed can be changed, within reason (it stops with an error) |
| boards keep the old colors | browser: each player has their own theme, during play and after a reload |
| GO covers the boards | browser: GO and the countdown never cover a board, and Done is always in reach |
| Done scrolls away | browser: GO and the countdown never cover a board, and Done is always in reach |

Two were not caught at first: old colors staying until the next move, and cancelled garbage sounding like a hit. Their tests were made stricter.

## Fixed after the user tried it

The user could not start a game. Their server runs the new version, and a fresh game started there. Reloading a page whose address held a room from before the restart gave "That room does not exist." and nothing to click. The same dead end came after a friend left or the connection dropped. It dates from Cycle 1.

Now a room that cannot be joined brings back the start page with the reason, and an ended game has a "Back to the start" button. A link opened in a tab that already shows the page also works. Four new browser tests fail on the old page and pass on the new one; the whole suite then passed with 41 tests. `checks.txt` is from before this fix.

## Not covered

- How the sounds feel. A test can only say that they play.
- Safari and Firefox, and play over the internet.
- The keys are named as on a US keyboard.
