# Putting the game online

The game server runs in a container on an Oracle ARM machine, managed with Coolify. The page is on Netlify and talks to the server.

You need a name for the server, such as `game.example.com`. Coolify's automatic `sslip.io` name will not do: [Coolify's documentation](https://coolify.io/docs/core/networking/domains) says not to use it with HTTPS, and a page on Netlify can only reach a server that has HTTPS.

## 1. The name

At your domain's DNS provider, add an `A` record from the name to the public IP number of the Oracle machine. Ports 80 and 443 have to be open on that machine, both in Oracle's security list and in its own firewall. If other websites already work on it, they are.

## 2. The server, in Coolify

1. In a project, choose **+ New**, then a public repository, and enter `https://github.com/kterto/tetris_battle`. Pick the branch `main`.
2. Choose **Dockerfile** as the build pack. Leave the base directory at `/` and the Dockerfile at `/Dockerfile`.
3. Set **Ports Exposes** to `8080`. Do not map a port on the machine itself; the proxy does that work.
4. Under **Domains**, enter `https://` and your name.
5. Leave Coolify's own health check off. The Dockerfile already has one.
6. Set no environment variables. `TEST_SEED` and `TEST_GAME_SECONDS` are for tests and would spoil real games.
7. Press **Deploy**. The first build downloads about 144 MB for Blood, plus system packages.

Check it: `https://game.example.com/health` should answer `ok`, and `https://game.example.com` is already a complete game.

## 3. The page, on Netlify

On your own computer:

```sh
make site SERVER=https://game.example.com
npx netlify-cli login
npx netlify-cli deploy --prod --no-build --dir=build/site
```

The first deploy asks for a site or creates one. You can also drag the folder `build/site` to https://app.netlify.com/drop.

## Updating

Update both, one right after the other, because the page and the server have to come from the same version of the game. Press **Deploy** in Coolify, wait until it is healthy, then repeat step 3. This ends the games in progress.

## If something is wrong

| What you see | Likely cause |
|---|---|
| "The connection was lost." right after "Create a room" | The server has no HTTPS yet, is not running, or the address given to `make site` is wrong. Open its `/health` address |
| The game stops with "the boards no longer matched" | The page and the server are from different versions. Update both |
| Coolify shows the server as unhealthy | Read its log. A healthy start prints one line with `http://localhost:8080` |
