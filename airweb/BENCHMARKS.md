# Air Web measurements

The ten examples use 539 o200k_base tokens, compared with 1,901 for the conventional HTML, CSS and JS fixtures and 1,915 for the equivalent HTML, CSS and erasable TypeScript fixtures. These are totals for the included sources. The savings depend on page boilerplate, CSS conventions and component reuse.

| Example | Air tokens | Web tokens | Saved | Warm median ms | Air HTML bytes | Web HTML bytes |
|---|---:|---:|---:|---:|---:|---:|
| Landing |84|210|60.0%|0.64|733|672|
| Portfolio |64|215|70.2%|1.53|1,275|681|
| Dashboard |52|245|78.8%|8.08|7,369|828|
| Table |28|107|73.8%|289.98|439,103|359|
| Form |49|114|57.0%|0.24|403|391|
| Store |64|244|73.8%|4.82|4,584|801|
| Mobile |53|212|75.0%|1.09|1,657|667|
| Motion |70|303|76.9%|2.23|2,780|982|
| Product |42|128|67.2%|0.19|5,002|5,003|
| Particles |33|123|73.2%|6.32|6,291|6,292|

The default table emits all 10,000 rows with zero JavaScript. With `--loops` it compiles in a warm median of 0.40 ms to 530 bytes, 362 gzip. The conventional table also creates rows in the browser. The compact version took longer to load than static HTML in three of four local runs. Load event timing excludes some rendering work. Use the raw observations rather than assuming a transfer-size win guarantees a faster page.

The native static sample took a median of 1.99 ms over 21 invocations including process startup, stdout capture and a file write. The reference compiler columns measure seven warm in-process compilations without startup or final output writes. These figures do not establish sub-10 ms cold builds for the full grammar.

## Method

- Chrome 159, 375 and 1280 pixel viewports, two visits per width and variant with reduced motion enabled. The runner checked visible text and a content bounding box, every table cell, required email validity and selected interactions. Visit order was fixed by width. These are exploratory measurements.
- The two scene controls share the generated renderer. The source baseline counts a library call and the standalone page includes the same renderer. The suite exercised WebGL2. A separate software adapter probe reached WebGPU. No physical GPU or comparative graphics speed claim follows.
- The TypeScript comparison inserts erasable annotations into eligible scripts and verifies matching emitted code after whitespace normalization. It shares the JS runtime observations. No TypeScript type-check time is included.
- The conventional fixtures are manually authored examples with their own tradeoffs. Repeated content often uses JavaScript loops where the default compiler expands static markup. Token savings measure source length, not total model cost or accuracy.
- The earlier scoreboard and CSS motion results remain historical snapshots. See [suite data](bench/suite.json), [token counts](bench/tokens.json), [controls](bench/conventional.cjs) and [runner](bench/suite.cjs).
