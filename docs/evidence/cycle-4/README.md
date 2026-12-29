# Cycle 4 evidence

Collected 2026-12-29 on the user's Mac with Blood 0.0.26. Rerun with `npm ci && make prove`.

## Checks

`checks.txt` is from a fresh clone. Every browser test ran twice. The one with the real two-minute clock ran once. All tests of Cycles 1 to 3 still pass.

## Real use

Two separate Chromium sessions with 150 ms added between the players.

| Match | Result on both screens |
|---|---|
| Bob is knocked out 5 times in two rounds | Ada wins round 1, then the match, 2 to 0 |
| Both ask to play again | round 1, no wins, 2:00 on the clock |
| Nobody does anything until time is up | a tie; round 1 is played again and nobody scores |
| Same KOs, Ada sent 4 lines | Ada wins, "Same KOs, more lines sent" |
| Ada sent 4 lines but was knocked out once | Bob wins, "More KOs" |
| Bob's connection stalls for 5 seconds as time runs out | Ada waits for his last reports, then both see the same result |
| Bob leaves in the middle | Ada is told |

Each test compares KOs, lines sent and the reason on both screens. Rounds last 12 seconds in the time-up tests.

- `ada-wins-round.png` and `bob-loses-round.png`: the same result from both sides, 5 KOs to 0.
- `ada-round-2.png`: the next countdown, with one round won.
- `ada-wins-match.png` and `bob-loses-match.png`: the end of the match. Bob has asked to play again.

## Random matches

2,000 random matches on the server, with players of very different speed. Every one finished, no honest report was refused, and every winner was the one the final scores name. `make check` plays 60, and requires ties, time-ups and 5-KO endings among them.

One-off run: 603 hostile connections, now also sending wrong round numbers and rematch requests in the middle of play. The server refused them and kept answering.

## Tests can fail

Each rule was broken on a copy, one at a time.

| Break | Test that failed |
|---|---|
| six KOs needed | client.a tie keeps the round number, and every reason has its own code |
| own knock-outs counted as score | core.a player scores the other one's knock-outs and their own lines |
| one player can start a rematch | server.a rematch starts from zero when both players ask |
| playing past the limit allowed | server.nobody plays past the limit |
| round number does not change | server.a rematch starts from zero when both players ask |
| winner shown from the wrong side | client.a result shows for four seconds with the old boards, then the next countdown starts |
| rematch can be asked twice | client.the match ends after the last round, and a rematch starts from zero |
| time up when one board is done | core.a round ends at the fifth KO, or when both boards reach the limit |
| one round wins the match | server.a rematch starts from zero when both players ask |
| rematch allowed during play | server.a rematch starts from zero when both players ask |
| extra moves at the last tick allowed | server.nobody plays past the limit |
| client plays past the limit | client.the round stops at the limit, while empty reports go on |
| scores shown from the wrong side | client.the result is told from our side |
| client keeps wins after a rematch | client.the match ends after the last round, and a rematch starts from zero |
| reasons mixed up | client.a tie keeps the round number, and every reason has its own code |
| lines beat KOs | core.most KOs wins, then most lines sent, and an exact tie has no winner |
| a tie gives both a win | server.a tie is played again and nobody scores |
| old reports are judged in the new round | server.reports from the round before are ignored |
| keys work after the limit | client.the round stops at the limit, while empty reports go on |
| result shows new boards | client.a result shows for four seconds with the old boards, then the next countdown starts |
| clock rounds down | client.the view carries the clock, rounded up to whole seconds |
| a tie goes to the first player | core.most KOs wins, then most lines sent, and an exact tie has no winner |
| wins survive a rematch | server.a rematch starts from zero when both players ask |
| play goes on after the match | server.nothing can be played once the match is over |
| no pause for the result | server.the next round starts after the result and a countdown |
| silent while waiting for the friend | client.the round stops at the limit, while empty reports go on |
| old reports change the new board | client.reports from the round before do not touch the new boards |
| result shows our own count, not the server's | client.the view carries the round, the wins and the result |
| a round of no length allowed | protocol.a round of no length is refused |
| a tie moves the round number on | client.a tie keeps the round number, and every reason has its own code |

The last two were not caught at first. Their tests were added or strengthened. Another break changed nothing at all, which showed that the rule was not needed, so it was removed.

## Not covered

- Safari and Firefox, and play over the internet.
- A player who loses the connection still ends the match for both. Cycle 8 changes that.
