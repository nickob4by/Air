AIR ?= air
WASM ?= air_wasm
NODE ?= node
BLOOD ?= blood
BIN := build/bin
APP_AIR ?= $(BIN)/air_stage1
APP_SOURCES := $(wildcard apps/*/*.air)

.PHONY: help check smoke audit-apps tools bootstrap-linux assembler web browser apps test-imports
help:
	@echo "observe        Generate a local language assessment"
	@echo "observer-test  Check the observer and privacy safeguards"
	@echo "test-imports   Test compiled functions and website round trips"
	@echo "check          Air sources and Air Web unit tests"
	@echo "smoke          Run Hello World, Wasm Fibonacci and the Air Web build"
	@echo "tools          Compile four CLI tools into build/bin"
	@echo "browser        Build the browser engine with a Y57-capable compiler"
	@echo "assembler      Build air_asm with Blood"
	@echo "bootstrap-linux  Build the Linux compiler from pure Air (zero Blood)"
	@echo "web            Generate build/studio.html"
	@echo "audit-apps     Check every app with the pure-Air bootstrap compiler"
	@echo "apps           Compile all app sources into build/apps"

$(BIN):
	mkdir -p $@

check:
	@AIR_OBSERVER_BATCH=core ./scripts/check-sources.sh "$(AIR)" compiler/*.air lib/*.air examples/*.air bench/*.air tools/*.air tools/airverything/*.air tools/air-pressure/*.air tools/psi/*.air airweb/native/*.air
	$(NODE) airweb/test.mjs
	$(NODE) airweb/features.test.mjs

# App sources build with the pure-Air self-hosted compiler.
audit-apps: $(filter $(BIN)/air_stage1,$(APP_AIR))
	@AIR_OBSERVER_BATCH=apps ./scripts/check-sources.sh "$(APP_AIR)" $(APP_SOURCES)

apps: audit-apps
	@set -e; for src in $(APP_SOURCES); do \
		out=build/$${src%.air}; \
		mkdir -p "$$(dirname "$$out")"; \
		"$(APP_AIR)" build "$$src" -o "$$out"; \
	done

web: | $(BIN)
	./airweb/airweb build airweb/examples/studio.airweb build/studio.html

smoke: web
	$(AIR) build examples/hello.air -o $(BIN)/hello
	@test "$$($(BIN)/hello)" = "hello world"
	$(WASM) examples/fib.air -o build/fib.wasm --name fib
	$(NODE) -e 'const {fib}=new WebAssembly.Instance(new WebAssembly.Module(require("fs").readFileSync("build/fib.wasm"))).exports;require("node:assert/strict").equal(fib(10n),55n)'

tools: | $(BIN)
	$(AIR) build tools/air_wasm.air -o $(BIN)/air_wasm
	$(AIR) build tools/airverything/airverything.air -o $(BIN)/airv-core
	install -m 755 tools/airverything/airv $(BIN)/airv
	$(AIR) build tools/air-pressure/air-pressure.air -o $(BIN)/air-pressure
	$(AIR) build tools/psi/psi.air -o $(BIN)/psi

assembler: | $(BIN)
	cd tools/air_asm && $(BLOOD) build --release -o ../../$(BIN)/air_asm

$(BIN)/air_stage1: bootstrap/air_stage0.ll.gz bootstrap/build.sh compiler/air.air | $(BIN)
	sh bootstrap/build.sh --verify

bootstrap-linux: $(BIN)/air_stage1
	cp -f $(BIN)/air_stage1 $(BIN)/air
	$(BIN)/air check examples/hello.air

browser: | $(BIN)
	$(AIR) check tools/air-browser/air-browser.air
	$(AIR) build tools/air-browser/air-browser.air -o $(BIN)/air-browser
	$(BIN)/air-browser file tools/air-browser/test.html 150

test-imports:
	$(NODE) tools/airverything/test.mjs

.PHONY: observe observer-tools observer-test
observer-tools: $(BIN)/air_stage1 $(BIN)/air-meter

$(BIN)/air-meter: $(wildcard tools/observer/meter/*.blood) | $(BIN)
	cd tools/observer/meter && $(BLOOD) build --release -o ../../../$(BIN)/air-meter

observe: observer-tools
	./tools/observer/air-observe scan

observer-test: observer-tools
	cd tools/observer/meter && $(BLOOD) check && $(BLOOD) test
	$(NODE) --test tools/observer/test.mjs
