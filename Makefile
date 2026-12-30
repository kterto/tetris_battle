BLOOD ?= $(HOME)/.blood/bin/blood

.PHONY: build run check e2e prove site
build:
	mkdir -p build
	$(BLOOD) build client --target wasm32-unknown-unknown --emit cdylib -o build/client.wasm
	$(BLOOD) build server.main -o build/server
run: build
	./build/server
site: build
	sh deploy/site.sh "$(SERVER)"
check:
	$(BLOOD) check
	$(BLOOD) lint
	$(BLOOD) test
e2e: build
	npx playwright test
prove: export FULL_CLOCK = 1
prove: check e2e
