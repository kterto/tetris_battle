# Cycle 3 evidence

Collected 2026-12-29 on the user's Mac with Blood 0.0.26. Rerun with `npm ci && make prove`.

## Checks

`checks.txt` is from a fresh clone, with every browser test run twice. The tests of Cycles 1 and 2 still pass. One Cycle 2 test changed on purpose: it used to play until both boards were full, and boards no longer end.

## Real use

Two separate Chromium sessions with 150 ms added between the players. The test server deals known pieces, so the moves are scripted.

- `bob-buried.png`: Ada cleared four lines. Exactly 4 garbage rows sit under Bob's pieces, each with one bomb in its own column. Ada's lines sent is 4.
- `ada-scores.png`: Bob topped out. Ada sees the KO sign over his board, still with its 4 garbage rows, and her KO count is 1.
- `bob-plays-on.png`: a moment later Bob's garbage is gone, his own stack is still there, and he has placed another piece.
- A combo of bomb row, bomb row, ordinary row sends 0, 1 and 1, as the table says.
- A four-line clear against 4 waiting lines cancels them all and sends nothing.

## Agreement

The server replays every report and compares its hash with the browser's, 20 times a second. The friend's browser does the same. Every browser test above ends with the game running and no mismatch.

## Cheating and bad connections

Bob's messages were changed on their way, in real browsers:

| Bob's client | Result |
|---|---|
| hides an attack | the server ends the game after 10 seconds |
| shrinks an attack from 4 lines to 1 | the server ends the game at once |
| goes silent when attacked | the server ends the game after 10 seconds |
| honest, but the connection stalls for 5 seconds during an attack | the game goes on, and the 4 rows land |

One-off run: 603 hostile connections, 200 of them pairs in real rooms sending forged logs with invented attacks. The server refused them and kept answering.

## Random battles

2,000 random two-player battles of 160 pieces. After every piece, a separate model in the test checked lines sent, cancelled and landed, garbage removed by a KO, and the piece order. `make check` plays 60, and requires more than 50 each of KOs, landings, bomb clears and cancels.

## Tests can fail

Each rule was broken on a copy, one at a time.

| Break | Test that failed |
|---|---|
| a triple sends 1 | core.bomb rows and full rows cleared by one piece are added together |
| a miss does not end the combo | core.a piece that clears nothing ends the combo |
| full garbage rows clear by themselves | core.a KO takes the garbage away and leaves the player's own stack |
| attacks do not cancel | core.an attack cancels waiting garbage before it sends any |
| keys work during a KO | core.a piece with no room is a KO, and the board freezes for a second |
| own KOs shown as score | client.the view carries the held piece and a KO |
| server accepts an attack twice | server.an attack is accepted once, exactly as it was sent |
| an attack of zero lines allowed | protocol.an attack of no lines is refused |
| five rows send five lines | core.five bombs at once count as four lines |
| garbage lands even after a clear | core.a KO ends the combo |
| bombs never go off | core.a bomb clear carries a combo on, in the middle and at the start |
| cancelled lines still count as sent | core.an attack cancels waiting garbage before it sends any |
| KO always clears the whole board | core.a KO takes the garbage away and leaves the player's own stack |
| KO brings a different piece | core.a piece with no room is a KO, and the board freezes for a second |
| attacks not written in our log | client.an attack waits on our board and goes into our log |
| server never misses an attack | server.an attack has to be accepted within ten seconds |
| combo bonus one clear late | core.a KO ends the combo |
| bombs all in one column | core.every garbage row picks its own bomb column |
| only one bomb per piece | core.bombs go off one after another while the piece lands on them |
| KO one tick short | core.a piece with no room is a KO, and the board freezes for a second |
| KO never clears the whole board | core.a KO with no room left clears the whole board |
| hash ignores garbage waiting | core.the hash notices waiting garbage, the combo, lines sent and the next bombs |
| server never passes attacks on | server.a four-row clear sends four lines to the other player, once |
| server ignores silence | server.a player in slow motion falls too far behind |
| long combos lose the bonus | core.each further clear in a row adds the measured bonus |
| garbage uses the piece randomness | core.garbage never changes which pieces come |
| bomb rows do not count as lines | core.a bomb clear carries a combo on, in the middle and at the start |
| KO keeps the garbage | core.a KO takes the garbage away and leaves the player's own stack |
| KO keeps the combo | core.a KO ends the combo |
| hash ignores KOs | core.the hash notices a KO and the time left in it |
| server accepts any size of attack | server.a smaller, larger or invented attack ends the game |
| server allows racing ahead | server.nobody can play during the countdown |
| KO keeps waiting garbage | core.a KO also removes garbage that a clear was holding back |

The last one was not caught at first, and got a new test.

## Found while proving

- The lines-sent counters used an element that screen readers announce on every change. They are plain text now.
- The simulated bad connection delivered messages out of order, which a real one never does. The test tool was fixed; the server had been right to refuse them.
- Repeating every browser test showed that one scripted test read the screen before it was repainted, and expected the wrong number of rows. The game was right. Scripted moves now wait for the repaint.

## Not covered

- Safari and Firefox, and play over the internet.
- A cheater can still delay garbage by up to 10 seconds, by design.
- A game lasting hours could drift past the half second allowed between clocks. Rounds of 2 minutes in Cycle 4 remove that.
- Whether the attack strength feels right. The user judges that.
