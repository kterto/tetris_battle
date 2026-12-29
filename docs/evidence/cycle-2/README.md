# Cycle 2 evidence

Collected 2026-12-29 on the user's Mac with Blood 0.0.26. Rerun with `npm ci && make prove`.

## Checks

`checks.txt` is from a fresh clone, with every browser test run twice.

## Real use

Two separate Chromium sessions with 150 ms added between the players.

- `ada-cleared.png`: a small bot, reading only the screen and pressing keys, played Ada's side until a row was removed. Her board shows the ghost of the square and five next pieces.
- `bob-cleared.png`: Bob sees the same leftover squares on Ada's board, one next piece and no ghost.
- Another test plays both boards until they are full, using every key, then requires each board to be the same picture on both screens.

## Random games

5,000 random games kept every rule: no overlaps, no full rows left, exactly 4 squares per piece, and square counts that add up. `make check` plays 2,000 of them.

## Tests can fail

Each rule was broken on a copy, one at a time.

| Break | Test that failed |
|---|---|
| bag not shuffled | core.seeds give different games |
| full rows stay | core.a full row is removed and the rows above move down |
| moves do not restart the lock delay | core.moving a landed piece restarts the half second |
| released key keeps repeating | client.a held sideways key moves once, waits, then repeats |
| turn right goes left | core.a T turns through its four shapes |
| soft drop locks | core.a soft drop moves one row and never locks |
| hold any number of times | core.hold works once per piece |
| friend sees all next pieces | client.we see five of our next pieces and one of the friend's |
| kicks go down instead of up | core.a kick can lift a piece upwards |
| lock delay one tick short | core.a landed piece locks after half a second |
| held piece keeps its turn | core.the first hold takes the next piece and later ones swap |
| friend's ghost shown | client.our board shows the piece and its ghost, and the friend's only the piece |
| no wall kicks for the long piece | core.wall kicks match the published SRS tables |
| no limit on restarts | core.moves at the very moment of landing count towards the limit |
| ghost one row high | core.falling to a lower row gives a piece its full wait again |
| repeat starts one tick early | client.a held sideways key moves once, waits, then repeats |
| two actions share a number | protocol.every action has its own number and no other number is one |
| locking out of sight allowed | core.locking wholly above the visible rows ends the game |
| hash ignores the turn | core.the hash notices what is held, turned or next |
| hash ignores the next pieces | core.the hash notices what is held, turned or next |

Three were not caught at first (locking out of sight, and two parts of the hash). Their tests were strengthened.

## Found and fixed while proving

- Falling to a lower row did not give a piece its lock-delay restarts back, and moves at the exact moment of landing were not counted. Both have tests.
- Empty squares were painted in the colour of the square before them. The browser tests read colours from the screen and caught it.

## Not covered

- Safari and Firefox, and play over the internet.
- How the key repeat speed feels. The user judges that.
