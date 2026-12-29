# Cycle 1 evidence

Collected 2026-12-29 on the user's Mac with Blood 0.0.26. Rerun with `npm ci && make prove`.

## Checks

`make prove` output from a fresh clone is in `checks.txt`.

## Real use

Two separate Chromium sessions, 75 ms added to every message each way, so 150 ms from one player to the other.

- `ada.png`: Ada's board has an S and a T placed. Bob's board, on the right, has his O placed.
- `bob.png`: Bob's own O is placed. Ada's S is there, but her T is still at the top. It was dropped just before the screenshot and had not arrived yet, which is what the added delay should look like.

## Agreement

Every 3 ticks each browser sends its moves and board hash. The native server replays the moves and ends the game if its hash differs. The friend's browser replays them too and sets `data-broken`. The test plays past tick 200 on both sides, with moves, and requires that the game is still running and `data-broken` is 0. The breaks below show that both checks do fail when the hashes differ.

## Tests can fail

Each rule was broken on a copy, one at a time.

| Break | Test that failed |
|---|---|
| walls | core.walls stop a piece on both sides |
| overlap allowed | core.pieces stack instead of overlapping |
| gravity one tick too fast | core.a piece falls one row per second |
| hash ignores piece column | core.the hash notices one moved piece |
| replay accepts old events | core.replay refuses events out of order or past the end |
| extra bytes accepted | protocol.cut or padded messages are refused |
| third player allowed | server.a third player is refused and the game goes on |
| server skips hash check | server.a board that does not match the moves ends the game |
| moves echoed to sender | server.a third player is refused and the game goes on |
| both seats get one seed | client.each seat plays its own seed |
| countdown skipped | client.each seat plays its own seed |
| bad friend report ignored | client.a report that does not add up is noticed |

The gravity break was not caught at first, because the test read the same constant it was checking. The test now uses the number 60.

## Hostile input

503 connections sent random bytes, broken WebSocket frames, an oversized header and random game messages to a running server. It kept running and still served the page. This was one run of a throwaway script. The random-message tests in `protocol/` run every time.

## Found and fixed while proving

- Moves still on their way when a friend left were reported as mismatched boards. The added delay exposed it. Covered by `moves still on their way when the room closes are ignored`.
- The page repainted 400 cells on every frame, which made the headless test browser take about a second per key press. It now repaints only when a board changes.

## Found by the user

The friend's board froze after the first update. Game time ran from the browser's paint callback, which browsers pause while a page is hidden: another tab in front, or the window fully covered. The hidden player's game stopped, so their friend saw a frozen board. Time now comes from a worker (`web/ticker.js`).

Measured in ordinary Chrome with the friend's tab hidden and its paint count standing still:

| Version | My tick | Friend's tick on my screen |
|---|---|---|
| Before | 419 | 0 |
| After | 420 | 417 |

Covered by `a player's game keeps running while their page is hidden`, which failed before the fix. The earlier test missed this because it checked for only one change on the friend's board, with both pages visible.

## Not covered

- Play over the real internet.
- Safari and Firefox.
