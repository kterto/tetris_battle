#!/bin/sh
# Writes the finished page for a host such as Netlify: site.sh https://game.example.com [folder inside build]
set -eu
server=${1:?"give the server address, such as https://game.example.com"}
out=build/${2:-site}
# Browsers refuse a plain connection from a secure page, so plain is for this computer only.
if ! printf '%s\n' "$server" | grep -Eqx 'https://[A-Za-z0-9.-]+(:[0-9]+)?|http://127\.0\.0\.1:[0-9]+'; then
  echo "The address must look like https://game.example.com, without a slash at the end: $server" >&2
  exit 1
fi
socket=ws${server#http}
rm -rf "$out"
mkdir -p "$out"
cp web/* build/client.wasm "$out"
sed "s|name=\"game-server\" content=\"\"|name=\"game-server\" content=\"$server\"|" web/index.html > "$out/index.html"
grep -q "content=\"$server\"" "$out/index.html"
cat > "$out/_headers" <<END
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data:; connect-src 'self' $socket; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Cache-Control: no-cache
/client.wasm
  Content-Type: application/wasm
END
echo "$out is ready, and plays on $server"
