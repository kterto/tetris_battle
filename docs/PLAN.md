# Battle game plan

A two-player falling-block battle in the browser. One player creates a room, sends the link, and the friend joins from anywhere. The reference is the 2019 Facebook game Tetris Battle, as seen in two videos: https://www.youtube.com/shorts/ULNJwKpAmRg (V1) and https://www.youtube.com/watch?v=ZGtqg_YCtAA (V2).

## Status

**Next action:** the user and the friend play a match from two networks at https://blocks-battle.duckdns.org. Record their comments. After that everything planned is done; see "Later" for ideas.

Commands: `make run` plays, `make check` runs the Blood checks, `make e2e` runs the two-browser tests, `make prove` runs both. `make site SERVER=https://...` writes the page for Netlify. Run `npm ci` once first.

| Cycle | What a player can do afterwards | State |
|---|---|---|
| 1 | Open a link, join a friend, see both boards move | done |
| 2 | Play the full falling-block game side by side | done |
| 3 | Attack the friend and score KOs | done |
| 4 | Win a game, play again, and count the games won | done |
| 5 | Enjoy it: theme, effects, sound, key settings | done |
| 6 | Play a friend over the internet | online, waiting for the match with the friend |
| 7 | Use T-spins and back-to-backs | done |
| 8 | Survive a refresh or a dropped connection | merged |

## How to work on this plan

1. Read this file, then the last entry in the session log at the bottom.
2. Work on one cycle at a time, in order. Do not start the next until every proof box is checked.
3. Use TDD for each behavior box. Write the test, run it, see it fail for the expected reason, write the least code that passes, then refactor.
4. Check a box only when it is true now. A behavior box needs a passing test. A proof box needs its evidence in `docs/evidence/cycle-N/`.
5. Work on a branch named `cycle-N`, made from an up-to-date `main`. Commit after each green behavior. When every proof box except the user check is ticked, push the branch and open a pull request to `main`. It is merged after the user has played the cycle and agrees.
6. Before ending a session, update the status table, the next action and the session log.
7. If a rule here turns out wrong, change it here first, then in the tests.

## Agreed with the user

- Online play through a shared link.
- A game lasts 2 minutes, or until a player scores 5 KOs. At time up, most KOs wins, then most lines sent. There are no rounds. A match only counts how many games each player won. The user corrected this after trying Cycle 4; the first agreement was best of 3 rounds.
- Desktop keyboard only.
- No items in v1. See "Later".
- Built in Blood, the user's choice.

## Rules

Source key: **V** seen in a video. **U** decided by the user. **A** assumed; the user can veto it.

| Rule | Value | Source |
|---|---|---|
| Board | 10 wide, 20 visible rows, plus hidden rows above | V, hidden rows A |
| Shown | Ghost piece, hold, 5 next pieces, or fewer if the player prefers; only 1 next piece for the opponent | V, U |
| Start | Game number, then 3, 2, 1, GO | V |
| Garbage row | 9 solid cells and 1 bomb. Every row picks its own random column, even within one attack | V |
| Bomb | A piece that locks directly on top of a bomb removes that row. It counts as a cleared line: it starts or continues a combo, and the combo bonus sends garbage | U |
| Bomb chain | If the piece then rests on another bomb, that row goes too, in the same clear | A |
| KO | Any top-out scores a KO for the opponent, even a self-inflicted one. The player's garbage, on the board and incoming, is removed and play continues | V, U |
| KO with no room left | If the player's own stack still reaches above the visible rows, or blocks the spawn, clear the whole board | A |
| KO pause | The knocked-out board freezes for 1 second under a KO sign, then its garbage goes and it plays on. The other board never stops. In V2 the sign shows at 1:37 and play is back at 1:36 | pause V, exact length A |
| Attack from bombs | Bomb rows and full rows cleared by one piece are added together, then read from the attack table. Five or more count as four | A |
| Lines sent | Counts only garbage that gets past cancelling | A |
| 5 KOs end the game | At once, also before the 2 minutes are over. V2 ends on KO 5 with 0:35 left, and says "you scored 5 KOs" | V, U |
| Exact tie | The game ends and counts for nobody | A |
| Clock | Each player gets exactly 2 minutes of play on their own board. A player who finishes first waits for the other | A |
| Between games | The result stays until both players press "Play again" | A |
| End of a match | None. The count goes on until a player leaves | A |
| Leaving during a game | Pressing "Back to the start" ends the game without a winner, and the count ends | A |
| Losing the connection | The game waits. 30 seconds away in one game, in total, loses that game | A |
| Piece order | Each player gets their own random sequence | V, U |
| Randomizer | 7-bag, so no long droughts | A |
| Rotation | SRS with wall kicks | A |
| Gravity and lock | 1 row per second, 500 ms lock delay, at most 15 delay resets | A |
| Key repeat | Sideways starts after 10 ticks (167 ms), then every 2 ticks (33 ms). Down moves every 2 ticks | A |
| Lock above the visible rows | Counts as a top-out | A |
| Incoming garbage | Waits in a visible meter, can be cancelled by attacking, and all of it lands on the next lock that clears nothing | meter V, timing A |

Attack values. Keep them in one table so they are easy to tune. "Measured" means read from the "lines sent" counter in V2.

| Clear | Lines sent | Source |
|---|---|---|
| Single, double, four | 0, 1, 4 | measured, U |
| Triple | 2 | U |
| Combo bonus. Combo 1 is the 2nd clear in a row | combos 1 to 7: +1, 1, 2, 2, 3, 3, 4 | measured (5, 6, 7, 9, 11, 14, 17, 21) |
| Combo 8 and above | +4 | A |
| T-spin double (Cycle 7) | 4 | measured |
| T-spin single, triple (Cycle 7) | 2, 6 | A |
| Back-to-back four (Cycle 7) | 6 in total | measured seven times |
| Back-to-back T-spin (Cycle 7) | +2, to match the four | A |
| Perfect clear (Cycle 7) | 10 in total, whatever else the clear was; only the combo bonus is added | A |

Default keys: left and right move, down soft drop, space hard drop, up or X rotate right, Z rotate left, C or Shift hold.

## Design

The game is written in Blood, pinned to 0.0.26. The same `core` code is compiled twice: natively for the server and to WebAssembly for the browser.

A browser gives WebAssembly no direct access to the page, so a thin JavaScript file stays. It passes key presses, socket messages and frames in, and paints what Blood tells it to. It holds no game rules.

| Folder | Language | Owns |
|---|---|---|
| `core/` | Blood | Pure game rules. No capabilities: no clock, network or randomness from outside |
| `protocol/` | Blood | Message encoding, and validation of everything received |
| `rooms/` | Blood | Rooms, match state, pauses, results and relaying. Pure, like the core |
| `server/` | Blood | Sockets, limits per connection, serving the page |
| `client/` | Blood to WebAssembly | Input handling, both boards, the list of things to draw |
| `trial/` | Blood | Tests only: the real rooms and two real pages over a simulated bad network |
| `web/` | HTML, JavaScript | Canvas, keyboard, sound and WebSocket glue only |
| `e2e/` | JavaScript | Two-browser tests with Playwright. Test tool only, never shipped |

Server: one thread and one poll loop, `std.sys` sockets, with the WebSocket handshake and frames from Blood's `http` package. Blood's own TLS is unaudited, so on the internet the host's proxy handles HTTPS.

**A board is a pure function of a seed and an ordered event log.** The game runs at 60 ticks per second:

```rust
pub struct PlayerEvent { pub tick: u32, pub what: Happening }  // Did(Action) or Attacked(lines)
pub fn Board.apply(mut b: Board, action: Action)
pub fn Board.advance(mut b: Board)
pub fn Board.replay(mut b: Board, events: [PlayerEvent], upto: u32) fails BadLog
pub fn Board.hash(b: Board) -> u64
```

- Your own board reacts at once, with no network wait. The client sends its event log to the server.
- The server replays each log with the same `core` code. It alone decides attacks, KOs, the clock and results.
- For an incoming attack, the client logs the tick at which it received it. Server and client therefore apply it at the same tick, and no rollback is needed.
- The friend's client replays your log to draw your board.
- The match is a state machine: `waiting -> countdown -> playing -> gameOver -> countdown`. While a player is away, `playing` stands still.
- Rooms live in memory in one server process. No database or accounts.

### Checked before choosing this design

Throwaway trials on 2026-12-29 with Blood 0.0.26 on the user's Mac:

- A tiny game core passed its tests natively and compiled for WebAssembly up to the final link. The link needs `wasm-ld`. Cycle 1 then proved the real core in Chromium against the native server.
- A Blood WebSocket server passed 2,000 messages between two Node clients, in order, on one machine. This shows it works; it says nothing about internet delay.

Useful for Cycle 1:

- Start the server from `~/.blood/default/share/skill/examples/kqueue_server.blood`, plus `http.write_websocket_upgrade`, `http.ws_decode_frame` and `http.ws_encode_frame_into`. Adding `http` needs three `Grant` lines; `blood pkg add http --dry-run` prints them.
- Header names arrive in any letter case. Node sends lowercase.
- Browser state lives behind a handle: `std.hot.try_box_new` and `std.hot.try_with_box_mut`.
- Build the module with `blood build <package> --target wasm32-unknown-unknown --emit cdylib`.

Rejected: Blood's own `ui.web` interface library, because it targets app screens and a game needs only a canvas. Rejected: relaying boards with no server rules (players can disagree on who won); sending every key to the server before showing it (adds lag to every move).

## Proof required at the end of every cycle

A cycle's own proof boxes come on top of these. Copy the results into `docs/evidence/cycle-N/README.md`.

- **Checks.** `blood check`, `blood lint`, `blood test` and the two-browser tests pass from a clean checkout. Save the output.
- **Real use.** Drive two real browsers through the cycle's story, with 150 ms of added network delay. Save screenshots, look at them, and write down what they show.
- **Agreement.** Board hashes on the server (native) and both clients (WebAssembly) match at the same ticks.
- **Tests can fail.** Break each of the cycle's main rules on purpose, confirm a test fails, then restore it. List each break and the test that caught it.
- **No regressions.** The two-browser tests of all earlier cycles still pass.
- **User check.** The user plays it and agrees before the next cycle starts.

## Cycle 1. Join by link and see both boards move

Story: I create a room, send the link, my friend opens it, and we each see the other's pieces fall and move.

- [x] Install `wasm-ld` with `brew install lld` (23.1.8)
- [x] **Go or no-go:** the core runs in a real browser and gives the same hash as the native build. If it cannot, stop and talk to the user
- [x] Set up the project: git, Blood workspace pinned to 0.0.26, Playwright, and one command each to run, test and prove
- [x] Core: a piece spawns, falls, moves within the walls, hard drops and locks
- [x] Core: the same seed and log always give the same board hash
- [x] Protocol: malformed messages are rejected and do not crash the server
- [x] Server: create a room, join it, refuse a third player, handle an unknown room
- [x] Server: replay each player's log and relay it to the other player
- [x] Client: create-room page with a copy-link button, waiting screen, countdown
- [x] Client: two boards; mine follows the keyboard, the other follows my friend

Proof:
- [x] All shared proof items except the user check
- [x] The user plays it and agrees
- [x] Two browsers join by link, and a move in each appears in the other
- [x] A third browser sees "room is full"

## Cycle 2. Play the full falling-block game

Story: we both play a complete game side by side.

- [x] Core: 7-bag order, with a different seed for each player
- [x] Core: SRS rotation and wall kicks for every piece
- [x] Core: line clears, soft drop, lock delay and its reset limit
- [x] Core: hold, once per piece
- [x] Core: ghost position and top-out detection
- [x] Client: held-key repeat, with a delay and a rate
- [x] Client: ghost, hold and 5 next pieces; only 1 next piece for the opponent

Proof:
- [x] All shared proof items except the user check
- [x] The user plays it and agrees
- [x] Thousands of random games never break the board's invariants (no overlaps, no full rows left, exactly 4 cells per piece)
- [x] A scripted game clears 1, 2, 3 and 4 lines on both screens

## Cycle 3. Attack and KO

Story: my clears bury my friend in garbage until I score a KO, and they play on.

### Design

What one attack does, end to end:

1. My piece locks and clears rows. My board works out the attack, cancels my own waiting garbage with it, and adds the rest to `sent`.
2. The server replays my log. `sent` rose by n, so it queues n lines against my friend and sends them `Attacked { lines: n }`.
3. My friend's client records "n lines arrived" in its own log, at its current tick. The garbage waits in the meter.
4. The server checks that entry against its queue. My screen gets the same entry with the next relayed log, so it shows the same garbage.

Decisions:

- **Log entries.** `PlayerEvent.action` becomes `what: Happening`, either `Did(Action)` or `Attacked(lines)`. The keyboard can only produce the first.
- **Cells.** 8 is garbage and 9 is a bomb. A garbage row has no empty cell, so the full-row check must skip it.
- **Bomb columns** come from a second random stream in the board, seeded from the same seed. Garbage therefore never changes a player's piece order, and no message carries columns.
- **Order inside a lock:** place the piece; set off bombs under it, again and again while it drops onto another; clear full rows; count the combo; cancel; if nothing cleared, land the waiting garbage; check for a top-out; spawn.
- **KO.** `over` is removed. `Board` gains `waiting`, `streak`, `sent`, `kos` (times knocked out) and `frozen` (ticks left). All of them go into the hash. My KO count is my friend's `kos`. Keys do nothing while frozen. Garbage that arrives while frozen waits for afterwards.
- **Server time.** The lobby gets the current time with each message, so tests can set it. The server uses Blood's `std.sys.Clock`.
- **Cheating by not cooperating.** A log may not run more than half a second ahead of the server's clock. A player may be at most 10 seconds behind, both in reporting and in accepting an attack. The friend's reports trigger that check, so silence does not help either. Past the limit the room closes with a clear message. A cheater can still delay garbage by up to 10 seconds. A tighter limit would throw out honest players on a bad connection. Cycle 8 turns this ending into a pause.
- **Scripted browser tests** need known pieces. The server gets a `TEST_SEED` setting, used only by the test runner, and prints a warning when it is on.

### Work, in order

Each slice ends green and committed. The game stays playable after every one.

1. Attack reaches the friend
   - [x] Core: attack table for ordinary clears, combo counter and bonus
   - [x] Core: garbage arrives at its logged tick, waits, and lands on the next lock that clears nothing
   - [x] Protocol: `Attacked` message and log entry; bad ones are rejected
   - [x] Server: route each attack once, in order
   - [x] Client: record attacks, draw garbage and bombs, and show the meter and lines sent on both boards
2. Bombs and cancelling
   - [x] Core: bombs clear rows, including one after another, and count as cleared lines
   - [x] Core: ordinary and bomb clears both feed the combo
   - [x] Core: my attack cancels waiting garbage before it sends any
3. KO
   - [x] Core: a top-out freezes the board, removes garbage and plays on; full clear when there is no room
   - [x] Client: KO sign and KO counter on both screens
   - [x] Replace the Cycle 2 browser test that plays until "Both boards are full", because boards no longer end
4. Server rules
   - [x] Refuse logs that skip, change, invent or reorder an attack
   - [x] Refuse logs that run ahead of the clock, and close the room when a player falls too far behind

### Proof

- [x] All shared proof items except the user check
- [x] The user plays it and agrees
- [x] A scripted four-line clear puts exactly 4 bomb rows on the friend's board
- [x] A scripted combo that includes a bomb clear sends exactly the garbage the table says
- [x] A scripted KO shows on both screens, the counter rises by 1, and the friend continues
- [x] A tampered client cannot dodge garbage: it skips an attack, shrinks it, or goes silent, and the server ends the game each time
- [x] Thousands of random two-player games with attacks: garbage sent always equals garbage waiting, landed or removed by cancelling or a KO, and piece order never changes
- [x] An honest game survives a 5-second network stall in the middle of an attack

## Cycle 4. Win a match

Story: we play a game, see who won, play again, and see how many games each of us has won.

### Design

- **The clock is the board's own tick.** A game is 7,200 ticks. Both boards must reach exactly that tick before time up is decided, so network delay never costs anyone playing time. A log past the limit is refused. A client that has finished keeps sending empty reports, so a silent friend is still noticed.
- **The server decides.** After every accepted report: 5 KOs end the game at once; otherwise, when both boards are at the limit, most KOs wins, then most lines sent, else it is a tie. It tells both players with one `GameOver` message holding the winner and the final scores. Both screens show the scores from that message, not their own.
- **Room states:** `waiting -> playing -> over`, and `over -> playing` when both ask for another game. The server needs no timer.
- **Reports carry a game number.** Reports from an earlier game can still be on their way, and are ignored.
- **Each client counts the games won** from the `GameOver` messages, which are the same for both. Cycle 8 has to hand the count to a player who comes back.
- `TEST_GAME_SECONDS` shortens the clock for browser tests, like `TEST_SEED`. The server tells the clients the length.

### Work, in order

1. A game ends
   - [x] Protocol: game length, game number and result; bad ones are rejected
   - [x] Server: 2-minute clock, 5-KO finish, time-up decision; stale reports ignored, reports past the limit refused
   - [x] Client: clock, GO, and win, lose and tie screens
2. The match goes on
   - [x] Server: another game starts when both ask, as often as they like, and not before
   - [x] Client: "Play again", game number, and games won by each player

### Proof

- [x] All shared proof items except the user check
- [x] The user plays it and agrees
- [x] Two-browser games end by 5 KOs, by KO count at time up, and by lines sent. Tests use a short clock; one run uses the real 2 minutes
- [x] A tie counts for nobody, and games won add up over several games, in two browsers
- [x] Both screens always show the same result
- [x] Thousands of random games on the server always finish, with a winner the rules agree with

## Cycle 5. Look and feel

Story: it looks calm and polished, sounds alive, and each of us sets it up our own way.

### Design

- **The look is lean and sober**, chosen by the user from `docs/evidence/cycle-5/looks-lean.html`: solid flat pieces, plain text, no frames, and motion only where it tells something. They rejected the decorated sketches in `looks.html`.
- **Three themes, Slate, Daylight and Pine.** Each player picks their own; the friend's screen does not change. Slate is the default. A theme is a set of CSS variables, and the canvases read the same variables.
- **Effects:** cleared rows become bars that close; each line sent flies to the friend's meter; a KO dims the board and lights the count. With reduced motion, nothing flies or closes.
- **Blood says what happened, the page shows it.** `Board` keeps how many pieces have locked and which visible rows the last one removed. `Session.cues` compares the boards with the last time it was asked and returns what changed, for the sounds. None of this is in the hash, because it follows from what already is.
- **Sounds** are short synthesized tones made in the page, so there are no files to load. A mute button and a volume. Browsers allow sound only after a key or click.
- **Settings** live in the browser's storage: theme, marks on pieces, how many next pieces to show (1 to 5), sound, volume, keys, repeat delay and repeat speed. Anything unreadable falls back to the default. The game keeps running while they are open.
- **Marks on pieces** are off by default, for players who confuse some of the colors.

### Work, in order

1. What the page needs to know
   - [x] Core: pieces locked, and rows removed by the last one, also after bombs
   - [x] Client: cues, and an adjustable repeat delay and speed
2. The look
   - [x] Three themes, the lean page, start page and result
   - [x] Clear, attack and KO effects, and none of the motion when the player asks for less
   - [x] A favicon
3. Sound
   - [x] A sound for everything that happens, with mute and volume
4. Settings
   - [x] Theme, marks, sound, keys, repeat delay and speed; saved, with a way back to the defaults

### Proof

- [x] All shared proof items except the user check
- [x] Each player's theme is their own, changes during play, and survives a reload
- [x] Every setting works in a real game, and broken saved settings do no harm
- [x] Each cue makes its own sound, and mute is silent
- [x] Text and pieces have enough contrast in every theme
- [x] Drawing holds 60 frames per second during heavy effects, measured on the user's Mac
- [x] The user plays it and agrees

The match between the user and the friend moves to Cycle 6, because it needs the internet.

## Cycle 6. Play over the internet

Story: I send my friend a real link and we play from different homes.

### Design

- **Where it runs, chosen by the user:** the game server on one of their always-free Oracle machines (Ampere, ARM) managed with Coolify; the page on Netlify. At deploy time they dropped Netlify: the server serves the page too, so one address is enough.
- **The page can live apart from the server.** `make site SERVER=https://...` writes the finished page to `build/site`, with the server's address in it and a `_headers` file whose security policy allows only that server. With no address the page talks to the server it came from, so `make run` works as before, and the server alone is still a complete game.
- **One container, built by Coolify from the repository.** The first stage downloads the pinned Blood for Linux, checks its checksum, and builds. The second holds only the server and the page. It runs without root.
- **Health:** `GET /health` answers `ok`. Docker restarts the server if it exits. A restart ends the games in progress.
- **HTTPS** ends at Coolify's proxy. The page is on HTTPS, so its connection must be too; that needs a name for the server, which the user picks at deploy time.
- **Limits.** All players arrive through the proxy, so limits are per connection and in total, not per address. One determined person could still fill the server; that would stop new games, not harm anyone.

| Limit | Value |
|---|---|
| Message size | 4 KB, since Cycle 1 |
| Messages | 60 per second on average, 600 in a burst. The game sends 20, and a 10-second stall delivers 200 at once |
| Open rooms | 200, then new ones are refused with a clear message |
| Connections | 1,000 |
| Room waiting for a friend, or showing a result | Closes after 30 minutes with a clear message |
| Game in which both players went silent | Closes after 10 seconds, like when one does |
| Connection that sends no complete request | 10 seconds |
| Connection that belongs to no room | 60 seconds |

- **Pings.** The server pings each player every 20 seconds, because proxies cut quiet connections and a waiting player sends nothing. No sign of life for 60 seconds ends the connection.

### Work, in order

1. Limits
   - [x] Server: most rooms, expiring rooms, and games where both went silent
   - [x] Server: message rate, most connections, slow requests, pings and dead connections
   - [x] Client: clear messages for "busy" and "expired"
2. Ready to deploy
   - [x] Server: `/health`
   - [x] Page and server on different addresses
   - [x] Container for ARM Linux, with a health check
   - [x] `docs/DEPLOY.md`, steps for Coolify and Netlify
3. Deploy
   - [x] **Stop. The user picks the server's address and deploys, or approves each deploy step.** Online at https://blocks-battle.duckdns.org since 2026-12-30

### Proof

- [x] All shared proof items except the user check
- [x] The browser tests pass against the Linux container
- [x] The browser tests pass with page and server on different addresses, under the security policy Netlify will send
- [x] Hostile connections cannot stop the server or grow its memory without end
- [x] The two-browser test passes against the public address: 17 tests that work with random pieces
- [ ] The user and the friend finish a match from two networks. Record the measured delay and their comments

## Cycle 7. Skill moves

Story: T-spins and back-to-backs hit harder, and the game names them.

### Design

- **T-spin.** The piece is a T, the last thing that moved it was a turn, and at least 3 of the 4 squares diagonal to its middle are taken. Walls, the floor, garbage and bombs count as taken. Any later move or fall cancels it; a hard drop that moves nothing does not.
- **Weak T-spins count as ordinary clears.** These have a gap on the side the T points to. The exception is a turn that needed the last kick, which is how a T-spin triple gets in. (A)
- **Rows.** Bomb rows and full rows are added together, as in every other attack. A T-spin that clears nothing sends nothing and gets no label.
- **Back-to-back.** Fours and T-spin clears are hard clears. A hard clear right after another one sends 2 more. Pieces that clear nothing in between do not matter. An ordinary clear or a KO ends it. (KO: A)
- **Perfect clear.** Not one square is left on the board after the clear.
- **State.** `twist` (how the last turn got in, 0 when the piece moved since) and `hard` (the last clear was a hard one) decide attacks, so both go into the hash. `last_clear` is only for showing, like `gone`.
- **Labels.** "T-spin single, double, triple", "Four lines" and "Perfect clear", with "Back-to-back" above when it applies. Shown for 2 seconds beside the board of the player who did it, on both screens, without covering any square.
- **Server and page must be updated together**, because the hash changed.

### Work, in order

- [x] Core: T-spin detection, including kicks and cases that must not count
- [x] Core: back-to-back and perfect clear, with their resets
- [x] Client: labels for each move on both screens

### Proof

- [x] All shared proof items except the user check
- [x] A scripted T-spin double, the move in the reference video, sends 4 lines
- [x] The user played it and merged it, without changing any attack value

## Cycle 8. Survive a bad connection

Story: if one of us refreshes or drops, the match waits and carries on.

### Design

- **A private ticket.** Taking a seat gives the page a random 64-bit token, which only that player is told. Room code plus token gets the seat back. The page keeps it in the tab's own storage, so a refresh finds it, and the same browser can still play both sides in two tabs. The link alone never takes a seat, not even an empty one.
- **Gone is not left.** A closed connection means "away". Only "Back to the start" leaves for good, and says so to the server; that closes the room at once, as before.
- **Pause.** When a player goes away during a game, both boards and the clock stop. When both are here again, 3, 2, 1, and play goes on from the same ticks.
- **30 seconds away in one game loses it** (A: in total, not for each drop, so nobody can stall a game for ever). The friend wins that game and the room stays, so the player can still come back and play again. If both are away nobody wins, and the room closes after 30 seconds.
- **Silence counts.** 10 seconds without a report is treated as gone, and those 10 seconds count. A player who keeps reporting but does not accept an attack for 10 seconds is cheating, and that ends the game as before.
- **Coming back.** The server keeps both logs of the current game, at most 15,000 entries each. It sends them back in pieces with the hashes to expect, then the attacks not yet accepted. A page that was only cut off adds the moves the server had not received, so nothing is lost. A refreshed page loses at most what was on its way, about a tenth of a second.
- **Clocks.** "Nobody plays faster than the clock" is checked against all the time since the game began, pauses included, because a pause takes time to reach the other player. "Too far behind" is counted from each player's own tick at the last resume.
- **Noticing a dead connection.** The server sends every seated player a beat each second. A page that hears nothing for 6 seconds, also after the computer slept, stops its game and reconnects by itself, again and again, until it is back or the player gives up. Stalls of up to 5 seconds still pass without a pause.
- **One tab per seat.** Opening the same seat in another tab moves it there, and the old tab says so.
- **The server counts the games won**, because a refreshed page has forgotten them.

### Work, in order

1. The seat waits
   - [x] Protocol: ticket, away, here, restore, leave and beat; bad ones are rejected
   - [x] Server: a private token gives a returning player their seat back
   - [x] Server: pause both boards and the clock on a drop; forfeit after 30 seconds away
   - [x] Server: send a returning player both logs, and the attacks still owed
2. The page comes back
   - [x] Client: rebuild the boards, and add what the server had missed
   - [x] Client: reconnect by itself, with a "waiting for friend" overlay and a resume countdown
   - [x] Client: a background tab plays on, and a sleeping computer reconnects

### Proof

- [x] All shared proof items except the user check
- [x] Refresh during play: hashes before and after match
- [x] Cut the network for 10 seconds, then for more than 30
- [x] A link holder without the token cannot take a seat
- [x] Thousands of random drops and returns: both screens and the server always agree, and every game ends
- [x] The user merged it

## Later, not in v1

Items (the three slots in the video), phone support, accounts and rankings, matchmaking with strangers, spectators.

## Risks

| Risk | Where it is handled |
|---|---|
| Blood is pre-alpha: compiler bugs, few outside answers | Pin 0.0.26, upgrade only on purpose, go or no-go first in Cycle 1. Keep the rules plain so they could be ported |
| A runtime trap (such as an index out of range) stops the whole server and every match | Validate all input, random-input tests every cycle, automatic restart from Cycle 6 |
| Blood's cryptography and TLS are unaudited | HTTPS at the host's proxy. No passwords or personal data in the game |
| Client and server boards drift apart | Pure core, and hash checks from Cycle 1 |
| Real internet behaves worse than simulated delay | Deploy in Cycle 6, right after the look. The user chose this order |
| Some attack values are assumed | One table, user check in Cycle 7 |
| A server restart loses matches in progress | Accepted for v1 |

## Session log

Newest last. One entry per session: date, what changed, what is proven, what is next.

- 2026-12-29: Studied the video through stills and a one-frame-per-second preview, without sound or full motion. Agreed the main decisions. Wrote this plan. No code yet.
- 2026-12-29: The user chose Blood instead of TypeScript. Tried the risky parts, then rewrote the design. The game rules and cycles are unchanged. Next: approval, then the go or no-go check in Cycle 1.
- 2026-12-29: Plan approved. The user corrected two rules (bomb clears feed combos, separate piece sequences) and sent V2, which gave measured attack values. Installed lld; Homebrew also upgraded llvm to 23.1.8 and z3 to 5.5.0.
- 2026-12-29: Built and proved Cycle 1; see `docs/evidence/cycle-1/README.md`. Playwright is pinned to 1.66.0 because its browser was already on the Mac. Next: the user plays it, then Cycle 2.
- 2026-12-29: The user tried Cycle 1 and found that the friend's board froze. Fixed: a hidden page no longer stops its game. Next: the user confirms the fix, then Cycle 2.
- 2026-12-29: The user confirmed Cycle 1. Built and proved Cycle 2; see `docs/evidence/cycle-2/README.md`. A full board simply stops for now; KOs come in Cycle 3. Next: the user plays it.
- 2026-12-29: The user confirmed Cycle 2, and it was pushed to GitHub. Planned Cycle 3 in detail. The stills of V1 and V2 showed that bombs in one attack sit in different columns, and that a KO stops the board for about a second. Next: approval, then slice 1.
- 2026-12-29: The user approved the Cycle 3 plan, and asked for one branch and one pull request per cycle. Built and proved Cycle 3 on `cycle-3`; see `docs/evidence/cycle-3/README.md`. Next: the user plays it, then the merge.
- 2026-12-29: The user played Cycle 3 and is happy with how it plays. They asked for sound, a favicon, and a more polished look with animations; added to Cycle 8. Next: the merge, and the order of the next cycles.
- 2026-12-29: Cycle 3 merged. The user chose Cycle 4 next, then the look and sound, so that became Cycle 5; the internet is now Cycle 6, skill moves 7 and bad connections 8. Entries above use the old numbers. Designed Cycle 4.
- 2026-12-29: Built and proved Cycle 4 on `cycle-4`; see `docs/evidence/cycle-4/README.md`. Next: the user plays it, then the merge.
- 2026-12-29: The user tried Cycle 4 and corrected the rules: there are no rounds; 5 KOs or 2 minutes end a game, and a match counts games won. They first asked for 3 KOs, then agreed on the 5 seen in V2. Changed on `cycle-4`, with the proof repeated. Next: the user plays it again, then the merge.
- 2026-12-29: The user accepted and merged Cycle 4. Started Cycle 5 on `cycle-5` with sketches of the look.
- 2026-12-29: The user rejected three decorated looks and liked all three lean ones, so players can choose their theme. Designed Cycle 5.
- 2026-12-29: Built and proved Cycle 5 on `cycle-5`; see `docs/evidence/cycle-5/README.md`. Next: the user plays it, then the merge.
- 2026-12-29: The user could not start a game: a reloaded page with an old room code was a dead end. Fixed on `cycle-5`, together with the same dead end after a game stops. Next: the user confirms, then the merge.
- 2026-12-29: The user merged Cycle 5. They chose Coolify on their Oracle ARM machine for the server and Netlify for the page. Designed Cycle 6.
- 2026-12-29: Built Cycle 6 up to the deploy on `cycle-6`; see `docs/evidence/cycle-6/README.md`. Next: the user picks the server's name and deploys.
- 2026-12-30: The user merged Cycle 6 and asked to go on before deploying. Designed, built and proved Cycle 7 on `cycle-7`; see `docs/evidence/cycle-7/README.md`. Next: the user plays it and judges the attack values. The deploy is still open.
- 2026-12-30: The user merged Cycle 7. Designed, built and proved Cycle 8 on `cycle-8`; see `docs/evidence/cycle-8/README.md`. The rooms are now their own package. Next: the user plays it, then the merge and the deploy.
- 2026-12-30: The user merged Cycle 8 and deployed the game with Coolify and a free DuckDNS name, without Netlify. The browser tests pass against it. Next: the match with the friend.
