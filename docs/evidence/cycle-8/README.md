# Cycle 8 evidence

Collected 2026-12-30 on the user's Mac with Blood 0.0.26, in Chromium. Linux means the container from `Dockerfile`, on ARM.

## Checks

| What | Result |
|---|---|
| `blood check`, `blood lint`, `blood test` | ok, 0 findings, 239 of 239 |
| All browser tests from a fresh clone, with the real two-minute game and the one-minute silence | 69 of 69, none skipped |
| Browser tests of Cycles 3 and 8 against the Linux container | 23 of 23 |

The browser tests add 150 ms between the players.

## The story, in two browsers

| What happens to Bob | What was checked | Screenshot |
|---|---|---|
| Refreshes in the middle of a game | Both boards, the garbage on its way and the lines sent are the same as before. Both see 3, 2, 1 and play on. An attack was waiting at the time | `bob-refreshed.png` |
| Offline for 10 seconds | Ada sees who is missing and for how long, and her board stands still. Bob comes back by himself | `ada-waits.png`, `bob-is-cut-off.png` |
| Offline for 34 seconds | Ada wins that game. Bob comes back to "You lose", and both play again | `ada-wins.png`, `bob-lost.png` |
| Plays on over a connection that is already dead | Every move he made arrives after the return | |
| His computer sleeps for ten minutes | His board does not run ahead, and the game goes on where it was | |
| Is away, and a stranger opens the room link | The stranger reads "That room is full." Bob still gets back in | |
| Opens the same seat in a second tab | The seat moves there, and the first tab says so | |
| Refreshes after the game | The result and the games won are still there | |

Hashes: the server sends the hash of each board with it. The returning page rebuilds the board and compares. Any difference sets `data-broken`, which every one of these tests checks.

## Thousands of games on a bad network

`trial/` joins the real rooms to two real pages over a simulated network. 4,000 short games, random keys, 17,549 cuts, half-dead connections and refreshes:

| Outcome | Games |
|---|---|
| Played to the end | 2,671 |
| Won because the friend stayed away | 1,319 |
| Closed because both were away for 30 seconds | 10 |

After each game that had an ending, both players started another one and both screens were compared with each other: 7,980 boards, no difference. No honest player was ever thrown out. `make check` runs 550 of these games each time.

A second test sends random messages, drops and waiting times to the rooms in any order, 30,000 steps. Nothing crashed, and every seat stayed with exactly one connection.

## Tests can fail

35 deliberate breaks, one at a time: who may take a seat, the 30 seconds and how they add up, silence, cheating, logs, owed attacks, clocks after a pause, results, and what the page rebuilds. Tests caught 32. Of the other three:

- A finished player counted as too far behind: the test's friend was too quick. The test is corrected and now catches it.
- An attack overdue right after a pause: a test was added and catches it.
- One line in the page's session turned out to do nothing, and was removed.

## Found on the way

- A player who went silent and came back at once, again and again, never used up the 30 seconds and could have stalled a game for ever. A test showed it, and it is fixed.
- The rooms had to move out of the server package to be tested together with the page. The container's recipe copies packages by name, so it was changed too.

## Changed for players

- Closing the tab no longer ends the game at once, because it looks the same as a refresh. The friend sees "Paused", and can go back to the start or win after 30 seconds.
- A cheater who goes silent loses the game, instead of ending it without a winner.

## Not covered

Safari and Firefox, and a real Wi-Fi or sleeping laptop: both were simulated. Nothing here has run over the internet yet. A restart of the server still ends all games.
