# Airverything

Run `make tools` from the repo root, then `export PATH="$PWD/build/bin:$PATH"`. The Bash launcher sends scan, rewrite, prompt and verify to the native [Air compiler tool](airverything.air). Two additional commands use Node 26. In this checkout the installed airv command also points to the launcher. The root ./airv binary remains the native core.

## Convert a compiled function

Use a function with a known integer signature from a build you control. The output is one editable Air function. Choose a new output path.

```sh
airv lift math.wasm --function calc -o from-wasm.air
airv lift math.bc --function calc -o from-bitcode.air
airv lift math.o --function calc --params 2 -o from-object.air
airv lift program.elf --function calc --params 2 -o from-exe.air
air check from-exe.air
```

| Input | Contract |
| --- | --- |
| WebAssembly | Import-free module, exported function, uniform i32 or i64 parameters and one result. i32 is represented as signed i64 in Air. |
| LLVM bitcode | Named straight-line i64 arithmetic using llvm-dis. |
| x86-64 ELF | Named System V register-only i64 leaf in an object, shared library or executable. Requires llvm-objdump and an explicit count of 0–6 i64 parameters. |

The supported operations are integer addition, subtraction, multiplication, AND, OR and XOR. Some native moves and arithmetic address expressions are also recognized. The importer reads the file, checks the generated function with air check and writes exclusively to a new file. It does not run the supplied program. Inputs are limited to 32 MiB. Unsupported instructions, memory loads, branches, calls, stripped symbols and missing exports can prevent a lift. The native ABI and signedness cannot be inferred reliably. Verify the result against your own test vectors. The check only verifies Air syntax and types. This tool does not recover an entire application, its source names, comments or build system.

## Convert a website

Supply a local static **public output folder** with UTF-8 HTML, CSS, JavaScript and assets. Keep source repositories, server data and private files outside it. The importer copies all non-HTML files, rejects symlinks, hidden entries and several private file types, and does no network fetching. It expects a new destination outside the input folder.

```sh
airv site ./dist -o ./project
./airweb/airweb build ./project ./rebuilt
diff -qr ./dist ./rebuilt
```

- Edit `project/pages/index.html.airweb` and nested pages. Replace a page with regular Air Web source to migrate it to compact syntax.
- Keep styles, media, JS bundles and other assets at the same relative paths inside `project/assets`. Building removes the .airweb suffix and restores the public directory structure.
- For a single page use `airv site index.html -o page.airweb` then `./airweb/airweb build page.airweb rebuilt.html`. Single-page imports leave external files alone.
- The import checks that each page rebuilds byte-for-byte before saving. CSS and JS remain in their original languages. Remote links stay remote. Framework components, server routes and live session state cannot be reconstructed from a static export.
- Building a site never runs its scripts. Opening it or running browser verification can execute those scripts. Review unfamiliar content first.

The document format emits HTML by indentation. A dot adds a class. A quoted string after a tag preserves its attribute text. A vertical bar followed by a JSON string emits literal text including markup, entities, CSS and JavaScript. The !open suffix preserves omitted closing tags. Only use trusted content since literal strings are emitted verbatim.

```
document
| "<!doctype html>"
html " lang=\"en\""
  body
    h1.hero
      | "Welcome"
    a " href=\"about.html\""
      | "About"
```

## Verification

Run `make test-imports` with Clang, wasm-ld, llvm-dis, llvm-objdump, air and air_wasm on PATH. The test builds its own known fixtures, compares arithmetic outputs and verifies website files, edits and path guards. The optional `node tools/airverything/browser-test.cjs` uses playwright-core and Chrome to compare local page navigation, stylesheet application and events.
