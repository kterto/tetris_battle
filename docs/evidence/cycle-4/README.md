# Cycle 4 evidence

Collected 2026-12-29 on the user's Mac with Blood 0.0.26, after the user corrected the rules: no rounds, and a match counts games won. It replaces the evidence for best of 3 rounds, which is in the git history. Rerun with `npm ci && make prove`.

## Checks

`checks.txt` is from a fresh clone. Every browser test ran twice. The one with the real two-minute clock ran once; the game took 120.5 seconds. All tests of Cycles 1 to 3 still pass. Between the two browser runs only one Blood test was added; the game itself did not change.

## Real use

Two separate Chromium sessions with 150 ms added between the players.

| Game | Result on both screens |
|---|---|
| Bob is knocked out 5 times | The game ends at once with time left on the clock. Ada wins; games won 1 to 0 |
| Bob asks to play again, then Ada accepts | Game 2, 2:00 on the clock, KOs back to 0, games won kept |
| Ada loses game 2 and wins game 3 | Games won 1 to 1, then 2 to 1, and still 2 to 1 in game 4 |
| Nobody does anything until time is up | A tie; games won stays 0 to 0 |
| Same KOs, Ada sent 4 lines | Ada wins, "Same KOs, more lines sent" |
| Ada sent 4 lines but was knocked out once | Bob wins, "More KOs" |
| Bob's connection stalls for 5 seconds as time runs out | Ada waits for his last reports, then both see the same result |
| Bob leaves in the middle | Ada is told |

Each test compares KOs, lines sent and the reason on both screens. Games last 12 seconds in the time-up tests.

- `ada-wins.png` and `bob-loses.png`: the same result from both sides, 5 KOs to 0.
- `bob-asks-again.png`: what Ada sees when Bob wants another game.
- `after-three-games.png`: games won 2 to 1.

## Random games

2,000 random games on the server, with players of very different speed. Every one finished, no honest report was refused, and every winner was the one the final scores name. `make check` plays 60, and requires ties, time-ups and 5-KO endings among them.

One-off run: 603 hostile connections, also sending wrong game numbers and requests for another game in the middle of play. The server kept answering.

## Tests can fail

Each rule was broken on a copy, one at a time.

| Break | Test that failed |
|---|---|
| six KOs needed | client.every way to end a game has its own code |
| own knock-outs counted as score | core.a player scores the other one's knock-outs and their own lines |
| another game allowed during play | server.another game starts when both players ask, however many there were |
| no countdown before another game | server.another game starts with a countdown |
| a tie counts as a win | client.the match counts the games each player won, without an end |
| asking allowed during play | client.a rematch can only be asked for after a game |
| client plays past the limit | client.the game stops at the limit, while empty reports go on |
| games won cut to one byte | client.the view carries the game, the games won and the result |
| a game of no length allowed | protocol.a game of no length is refused |
| four KOs are enough | client.every way to end a game has its own code |
| lines beat KOs | core.most KOs wins, then most lines sent, and an exact tie has no winner |
| game number does not change | server.another game can follow a tie |
| playing past the limit allowed | server.nobody plays past the limit |
| winner shown from the wrong side | client.every way to end a game has its own code |
| old request stays in the next game | client.a result stays with the finished boards until both want another game |
| keys work after the limit | client.the game stops at the limit, while empty reports go on |
| clock rounds down | client.the view carries the clock, rounded up to whole seconds |
| KOs do not end the game early | core.a game ends at the fifth KO, or when both boards reach the limit |
| a tie goes to the first player | core.most KOs wins, then most lines sent, and an exact tie has no winner |
| play goes on after the game | server.nothing can be played between games, and leaving still tells the friend |
| extra moves at the last tick allowed | server.nobody plays past the limit |
| scores shown from the wrong side | client.the result is told from our side |
| old result stays in the next game | client.a result stays with the finished boards until both want another game |
| silent while waiting for the friend | client.the game stops at the limit, while empty reports go on |
| reasons mixed up | client.every way to end a game has its own code |
| time up when one board is done | core.a game ends at the fifth KO, or when both boards reach the limit |
| one player can start another game | server.another game can follow a tie |
| old reports are judged in the new game | server.reports from the game before are ignored |
| games won are forgotten | client.the match counts the games each player won, without an end |
| asked for twice | client.a result stays with the finished boards until both want another game |
| old reports change the new board | client.reports from the game before do not touch the new boards |
| result shows our own count, not the server's | client.the view carries the game, the games won and the result |
| unsent moves leak into the next game | client.the last keys of a game do not count in the next one |

The last one was not caught at first, so its test was added.

## Not covered

- Safari and Firefox, and play over the internet.
- A player who loses the connection still ends the game for both, and the count is lost. Cycle 8 changes that.
