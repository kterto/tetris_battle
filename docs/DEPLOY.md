# Putting the game online

The game runs in one container on an Oracle ARM machine, managed with Coolify, at https://blocks-battle.duckdns.org. The server also serves the page, so nothing else is needed.

## 1. The name

DuckDNS gives a free name and points it to the machine's public IP number. That it lists the name as "http" does not matter. Ports 80 and 443 have to be open on the machine, both in Oracle's security list and in its own firewall. Port 8080 stays closed.

Coolify's automatic `sslip.io` name will not do: [Coolify's documentation](https://coolify.io/docs/core/networking/domains) says not to use it with HTTPS.

## 2. The server, in Coolify

1. In a project, choose **+ New**, then a public repository, and enter `https://github.com/kterto/tetris_battle`. Pick the branch `main`.
2. Choose **Dockerfile** as the build pack. Leave the base directory at `/` and the Dockerfile at `/Dockerfile`.
3. Set **Ports Exposes** to `8080`. Do not map a port on the machine itself; the proxy does that work.
4. Under **Domains**, choose `https`, enter the name and port `8080`, and leave the path empty. Players do not type the port.
5. Leave Coolify's own health check off. The Dockerfile already has one.
6. Set no environment variables. `TEST_SEED` and `TEST_GAME_SECONDS` are for tests and would spoil real games.
7. Press **Deploy**.

Check it: `/health` should answer `ok`, and the name alone opens the game.

## Updating

Press **Deploy** in Coolify. This ends the games in progress. Players who still have the old page open have to reload it.

## The page on another host, optional

`make site SERVER=https://blocks-battle.duckdns.org` writes the page to `build/site`, for Netlify or any other host for files. Then update both, one right after the other, because they have to come from the same version of the game.

## If something is wrong

| What you see | Likely cause |
|---|---|
| "The connection was lost." right after "Create a room" | The server is not running, or has no HTTPS yet. Open its `/health` address |
| The game stops with "the boards no longer matched" | The page is older than the server. Reload it |
| Coolify shows the server as unhealthy | Read its log. A healthy start prints one line with `http://localhost:8080` |
