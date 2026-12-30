# Cycle 6 evidence, before going online

Collected 2026-12-29 on the user's Mac with Blood 0.0.26. Linux means the container from `Dockerfile`, on ARM like the Oracle machine. Nothing here has run on the internet yet.

## Checks

| What | Result |
|---|---|
| `blood check`, `blood lint`, `blood test` in a fresh clone | ok, 0 findings, 167 of 167 |
| Browser tests on the Mac, with the real two-minute game and the one-minute silence | 51 of 51 |
| Browser tests against the Linux container | 47 passed, 4 skipped: the two slow ones, and the two for a separate page |
| Separate page, under Netlify's headers, on the Linux container | A game ran, both boards agreed, no browser errors: `page-apart-from-linux-server.png` |

The tests add 150 ms between the players, and compare board hashes 20 times a second between the server and both browsers.

## Attacks on the Linux container

Run with `deploy/attack.pl`, with 128 MB of memory, no root, no privileges and a read-only disk.

| Attack | What happened | Server memory |
|---|---|---|
| Before | | 0.8 MB |
| 260 rooms asked for | 200 made, 60 told the server is full | |
| 1,300 more connections | 1,000 stay open in total | 2.8 MB |
| 600 connections with random bytes | Nothing | 2.2 MB |
| 50 connections flooding for 8 seconds | All 50 cut | 1.1 MB |
| Server killed | Docker had it running again within 4 seconds | |

`/health` answered after each one. Stopping takes 0.1 seconds.

## Tests can fail

15 deliberate breaks, one at a time, in the room limit, both expiry rules, silent games, message allowance, pings, dead connections, slow requests, `/health` and the new refusals. A test caught each one.

## Found on the way

- A click on "Create a room" before the page had finished loading was lost. This was always so, and a slow connection would have made it common. The buttons now wait, and the page says "Loading…".
- The first attack ran through colima's port forwarding on the Mac and broke that link for all containers. The containers kept running; the link was put back by hand. The attack now stays inside Docker.

## Not covered yet

The public address, real distance between players, Safari and Firefox, and the proxy's own limits on quiet connections. The server's pings every 20 seconds are meant for those.

## On the internet, 2026-12-30

The user deployed `main`, with Cycles 7 and 8, to https://blocks-battle.duckdns.org. Measured from the user's Mac:

| What | Result |
|---|---|
| `/health`, HTTPS certificate, http | `ok`, valid (Let's Encrypt), redirected to https |
| Page files | The same as in `main` |
| Port 8080 from outside | Closed |
| Message to the server and back | 70 ms, between 68 and 77 in 12 tries |
| Browser tests that work with random pieces, with 150 ms more delay added | 17 of 17, among them a whole match, a 10-second cut and a refresh |

The first run failed three tests. The simulated network went on sending after its line was cut, which only shows when closing takes real time. One test also relied on the Mac being fast. Both were faults of the tests and are corrected.

Not tested on the live server: scripted pieces, because its pieces are random, and attacks on it.
