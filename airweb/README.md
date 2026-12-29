# Air Web 0.4 alpha

Write a page in one file. The reference compiler uses Node and emits standalone HTML. It needs no npm runtime packages. The examples and benchmark tools were tested with Node 26.13.1. The optional native compiler currently covers plain static markup.

```sh
./airweb check examples/studio.airweb
./airweb build examples/studio.airweb examples/studio.html
./airweb optimize examples/counter.airweb /tmp/counter.html
./airweb bench examples/studio.airweb
./airweb verify examples/studio.airweb
```

[Orbit Lab demo](examples/studio.html) · [Source](examples/studio.airweb) · [Particle demo](examples/particles.html) · [Benchmarks](BENCHMARKS.md)

Open a generated file in a modern browser. Check validates syntax and reports basic issues. Build writes HTML. Optimize also removes an empty style block and optional document end tags. Bench takes 21 warm compiler samples without disk writes. Verify runs Chrome at 375, 768 and 1440 pixels, including reduced motion at phone width. It checks for page errors, empty buttons, horizontal overflow, obvious low contrast on opaque RGB backgrounds and motion. It blocks remote HTTP requests. This is a limited diagnostic pass. Test keyboard, screen reader, real-device and user workflows separately.

## Compact syntax

Omit the standalone `view` line to use compact syntax. Indent children with two spaces. Put optional raw CSS after a standalone `style` line.

```
title Counter
token accent #bcff79
@count=0
component Metric label
  card p16 r12 bg#192038 white
    small $label
    out {count}
main grid gap16
  h1 size:64 sm:36 Samples
    enter fade up20 600ms
  Metric Total
  btn bg$accent p16 Record -> count++
    tap pulse 220ms
  btn Reset -> count=0
```

- `@n=0` declares signed 64-bit state. Use `n++`, `n--` or `n=expression` after a button arrow. Expressions allow one arithmetic operation. State is shared across component instances.
- `component Name arg` declares a reusable block. Invoke it with whitespace-separated values and double-quote multiword arguments. Substitute parameters and design tokens with `$name`. A `repeat 12` block exposes a one-based `$i`. Up to 20,000 repetitions and 60,000 expanded nodes are accepted.
- Use `btn`, `out`, `text`, `card` and `grid` as aliases for button, output, paragraph, section and a grid div. HTML tags from the original grammar also work, along with `a`, `img`, `picture`, `source`, `svg` (`path`, `circle`, `rect`, `line`, `polyline`, `polygon`), `video`, tables, article, nav, lists, form, label and input. Use safe bracketed attributes such as `a.nav [href="#work" aria-label="Work"] Work` or `img [src="hero.jpg" alt="Hero" loading="lazy"]`. Use `input email contact required` inside a label for native validation. Input types include email, text, number and search. These examples have no storage or submission backend.
- Place utilities before text. Use `flex`, `column`, `wrap`, `center`, `bold`, `white`, `clip` (`overflow:clip`), `bg#123456`, `c#123456`, `p16`, `m8`, `gap12`, `r8`, `w100%`, `h50vh`, `maxw960` and `size:20`. Use quotes around text that would otherwise be parsed as a utility. Generated styles are shared across identical utility groups.
- Use `include path/to/file.airweb` to compose multi-file pages (relative to the including file, with cycle detection). Add an indented `style` block inside a `component` to emit scoped `.awC_<Name>` CSS once regardless of instance count.
- Use `grid cols:4 md:2 sm:1` for four columns, two at up to 900px and one at up to 600px. A breakpoint can also prefix a full utility, such as `sm:p8`.
- Indent `enter fade up24 400ms`, `hover scale1.05 180ms`, `exit fade 150ms`, `stagger 80ms`, `scroll-timeline --name`, `scroll parallax -60..60`, `scroll zoom 0.46..1`, `scroll glow #2e2e2e..#fff`, `scroll reveal 40px` (all accepting optional `on --name`), or legacy `scroll parallax.4` under an element. Exit styling targets the hidden attribute. Stagger needs CSS sibling-index for distinct delays. Scroll uses view timelines when supported and `scroll-timeline` sets `overflow:clip` automatically. A button can use `tap pulse 220ms` through the Web Animations API. Generated motion respects reduced motion.
- `--batch` updates state synchronously and coalesces display writes into a microtask. Reads of the DOM within the same task may see the previous value. `--loops` moves eligible repeated literal subtrees of at least 32 items to browser-side JavaScript. Leave it off for static content that must be present without scripting. `--wasm` compiles active state handlers through air and air_wasm on PATH. JavaScript is the default for simple arithmetic.

## Graphics

Use one shape per named scene. Drag to change its rotation. Multiple scenes can share a page. WebGL2 draws instanced cubes or spheres and point particles. WebGPU is optional for particles and falls back to WebGL2 if no adapter is available. Inspect the canvas data-backend attribute to see the selected renderer.

```
scene cluster
  cube 24
  camera 0 0 5
  sun 1 2 3
  color #bcff79
  period 8
  size 1.1
```

A scene accepts `ambient`, `sun`, `camera`, `size`, `period` in seconds and a six-digit hex color. Use `sphere 4` or `particles 100000` in place of cube. Particle scenes support `backend webgpu` and `gravity .02`. Gravity compiles a small displacement function from native/gravity.air via air_wasm at build time. This is a procedural effect. There is no collision solver, asset loader or physics engine. WebGPU and WebGL point shading differ.

## Native static compiler

```sh
./native/build.sh
native/airweb-static examples/static.airweb > /tmp/static.html
```

The build uses air_asm, air, airv, air_wasm and Node to assemble, guard, compare and test. The resulting native executable takes a path and writes HTML to stdout. Its input is a restricted dialect of plain nested tags with literal text, LF line endings, one tag per line and no blank lines. Use main, section, header, footer, h1 through h6, p, div, span, strong, small, article, ul, li and nav. Keep input at or below 1 MiB and 128 levels. The static dialect treats utility words literally. Use the reference compiler for compact features, styles, bindings and graphics.

## Tests and development dependencies

```sh
node test.mjs --wasm
node features.test.mjs
# This machine already has the two optional development packages.
export NODE_PATH="$HOME/browser-comparison/node_modules"
node bench/interaction.cjs
node bench/gpu.cjs
node bench/suite.cjs
node bench/types.cjs
```

On a fresh machine install the development dependencies from package.json. Browser tests expect Google Chrome at /usr/bin/google-chrome-stable. The verify command accepts a CHROME path override. Run the GPU probe only on the local trusted demo. It requests experimental software WebGPU in a temporary headless profile.

## Import a static website

Run `airv site ./dist -o ./project` and `./airweb build ./project ./rebuilt` from this directory. The [import guide](../tools/airverything/README.md) covers the document syntax, single pages, preserved scripts and folder layout.

## Original explicit syntax

```sh
node airweb.mjs score.airweb index.html
node test.mjs
```

Open index.html directly in a browser. Reloading restores initial values. The build replaces the output file.

```
title Counter
state count: i64 = 0
on add: count = count + 1
view
main
  output Count: {count}
  button @add Add one
style
main | display grid | gap 1rem
button:hover | color navy
```

Declare state before actions. Initial values and literal operands are nonnegative decimal signed 64-bit integers. Each click assigns one state variable from a literal, a state name or two operands joined by +, - or *. Arithmetic wraps at 64 bits. Handlers use BigInt and update only bound text nodes for the assigned state. With --wasm each handler instead computes the value via an embedded Wasm module. Both modes use JavaScript for DOM updates.

Indent children by two spaces. Use tag.class.other for classes and @action on buttons. Supported tags are main, section, header, footer, div, span, h1 through h6, p, button, strong, output and small. Text is HTML escaped. Blank lines and lines starting with // are ignored.

The optional final style section accepts selector | property value | property value and ordinary CSS lines without the spaced pipe delimiter. The browser validates CSS. Use trusted sources only. CSS can load external resources.

State remains i64 only. Expressions have no function calls. Components use the compact frontend.

## Scoreboard benchmark

Run from this directory with Node 26, Chrome stable, playwright-core and js-tiktoken. On this machine the benchmark dependencies are already installed in browser-comparison.

```sh
node test.mjs --wasm
NODE_PATH="$HOME/browser-comparison/node_modules" node bench/run.cjs > bench/results.json
```

bench/baseline.json holds the original measurements. bench/prefix.html freezes the original HTML and CSS for the controls. The runner rotates page order over 15 rounds. Each fresh page verifies both teams and resets, warms up with 2,000 clicks, then times 10,000 synchronous clicks and verifies final scores. Painting is excluded. The both control rewrites both scores. The text control updates one text node. JS and TS use Number while Air Web preserves signed 64-bit semantics. Build measurements include Node startup and file I/O. TypeScript uses type stripping without checking. Compression uses gzip level 9 and Node default Brotli settings.

The compiler can omit binding wrappers on standalone outputs and button markers when tag order suffices. Repeated independent control groups with identical initial values and operations share setup code. Cross-state reads fall back to separate handlers. Use explicit classes for styling rather than generated wrappers.

The fast control is compact hand-written Number-based JS. The cached variant substitutes cached text nodes in the repeated loop. bench/v02.json and bench/scalar.json preserve earlier runs. Compare timings within a run because system load varies.

## UI, motion and CSS 3D benchmark

Run `NODE_PATH="$HOME/browser-comparison/node_modules" node bench/visual.cjs` with the same Chrome and Playwright setup. It writes raw samples and summary data to bench/visual.json. The three fixtures render at 1280 × 800 in headless Chrome. Each implementation gets three runs with rotated ordering, 20 warmup frames and 90 measured frames per run.

- Dashboard updates 96 visible outputs per synthetic click.
- Motion animates opacity and transforms on 48 cards.
- Cubes animates 24 CSS preserve-3d objects with six faces each. No WebGL or mesh renderer is involved.

Every frame includes a button click and a layout read. Motion and cubes change one counter. The same CSS runs in each version. Air Web uses i64 and the controls use Number. TypeScript is stripped to equivalent JavaScript. The tests check element counts, viewport fit, final values and animation clocks.

Hz measures requestAnimationFrame callback cadence. over25ms counts intervals longer than 25 ms out of 270. Work measures synchronous click handling through the layout read. These metrics exclude user input delay and do not establish actual displayed FPS, INP, accessibility or perceived usability.
