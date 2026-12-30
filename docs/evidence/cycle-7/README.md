# Cycle 7 evidence

Collected 2026-12-30 on the user's Mac with Blood 0.0.26, in Chromium.

## Checks

| What | Result |
|---|---|
| `blood check`, `blood lint`, `blood test` in a fresh clone | ok, 0 findings, 195 of 195 |
| All browser tests from that clone, with the real two-minute game and the one-minute silence | 54 of 54, none skipped |

The browser tests add 150 ms between the players. The server and both browsers compare board hashes 20 times a second, and every new test ends by checking that they still agree.

## The story, in two browsers

Ada plays real key presses against known pieces.

| Ada does | Lines sent | Label on both screens | Screenshot |
|---|---|---|---|
| Turns a T under a roof and clears two rows | 4, and 4 bomb rows land on Bob | T-spin double | `ada-t-spin.png`, `bob-sees-t-spin.png` |
| Does it again | 6 more, 10 in total | Back-to-back, T-spin double | `ada-back-to-back.png`, `bob-sees-back-to-back.png` |
| Empties the board with a four | 10, and 10 bomb rows land on Bob | Four lines, Perfect clear | `ada-perfect.png` |

Screenshots were looked at: the labels sit under "Lines sent", cover no square, and go away after two seconds. Ordinary clears and bomb clears have no label.

The key scripts were found by a separate small model of the rules in Python. It predicted both T-spin doubles, and the game agreed.

## Tests can fail

23 deliberate breaks, one at a time: which turns count, corners, walls, kicks, each attack value, what keeps and ends back-to-back, perfect clear, the hash, and the labels. Tests caught 22. The missed one mixed up "T-spin" and "back-to-back" in the label data; a check was added and now catches it.

## Found on the way

- A T that climbs to the very top by kicks made the new corner check read outside the board, which would have stopped the server. A test showed it, and it is fixed.
- The "four" that earlier browser tests played left the board empty, so it became a perfect clear. Those tests now leave one piece behind and still expect 4.

## Not covered

Single and triple T-spins, and the last kick, are tested in the rules but not played in a browser. Safari and Firefox are not tested.
