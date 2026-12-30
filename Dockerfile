# The game server with its page, for ARM or Intel Linux.
FROM debian:trixie-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates clang curl git lld musl-dev
ARG BLOOD=0.0.26
RUN set -eu; \
    case "$(uname -m)" in \
      aarch64) name=linux-arm64 sum=5dfb7513c951b806aa32caf6c2bfedefd07e509571634624f5f27062ad219870 ;; \
      x86_64) name=linux-x86_64 sum=48d8559540831112ae35d5699db990eec5176566eee8e3ac29505fd34e62c1e6 ;; \
    esac; \
    curl -fsSLo /tmp/blood.tar.gz "https://github.com/anomalyco/blood/releases/download/v$BLOOD/blood-$BLOOD-$name.tar.gz"; \
    echo "$sum  /tmp/blood.tar.gz" | sha256sum -c -; \
    mkdir /opt/blood; tar xzf /tmp/blood.tar.gz -C /opt/blood; rm /tmp/blood.tar.gz
WORKDIR /game
COPY workspace.blood package.lock ./
COPY core core
COPY protocol protocol
COPY client client
COPY rooms rooms
COPY server server
COPY trial trial
RUN mkdir build \
 && /opt/blood/blood build client --release --target wasm32-unknown-unknown --emit cdylib -o build/client.wasm \
 && /opt/blood/blood build server.main --release --target "$(uname -m)-unknown-linux-musl" -o build/server

FROM alpine:3.22
WORKDIR /game
COPY web web
COPY --from=build /game/build build
USER nobody
ENV HOST=0.0.0.0 PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s CMD wget -qO- "http://127.0.0.1:$PORT/health" || exit 1
# The server keeps nothing worth saving, so there is no reason to wait for it.
STOPSIGNAL SIGKILL
CMD ["./build/server"]
