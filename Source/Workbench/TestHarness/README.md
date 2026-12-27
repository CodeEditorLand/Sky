# Workbench test harness (`vs/land-test`)

Source of the opt-in harness that runs upstream Microsoft VS Code unit tests in
a built Land workbench (via Mountain's DebugREPL `eval` bridge) or in a
standalone headless Edge/Chrome (via raw CDP), using **real Mocha** and the
upstream `test/unit/browser/renderer.html` conventions.

**Not a product asset. Fully opt-in.** These files are staged into the Rest
output tree at `out/vs/land-test/` only when `Rest Server` runs with
`LandTestMode=1` (`Element/Rest/Configuration/Source/Test/Stage/Harness.rs`),
and reach a package only because Maintain already copies Rest's `out/vs` to
`Static/Application/vs`. With the gate off no package contains this directory or
the `vendor/` browser bundles. The standalone lane never stages anything unless
`--stage-harness` is passed explicitly; there are no package lifecycle hooks.

## Files

| File                       | Role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `harness.html`             | Same-origin iframe document and standalone harness page. Loads `vendor/mocha.js` + `vendor/mocha.css`, applies the upstream renderer's `window.open/alert/confirm` throws, `Canceled` rejection ignore, `setTimeout0` / `Mocha.Runner.immediately`, `mocha.setup({ui:'tdd'})`, the bare-specifier import map (`assert`, `sinon`, `sinon-test`, `@xterm/xterm`, `@vscode/iconv-lite-umd`, `jschardet`, `vs/`), product/package/file-root globals, `_LOAD_CSS_WORKER`/`_VSCODE_CSS_LOAD` + `__LAND_TEST_CSS_IDLE__`, and the upstream `__readFileInTests`/`__writeFileInTests`/`__readDirInTests`/`__unlinkInTests`/`__mkdirPInTests` RPC globals. Loads `runner.js` as a module. |
| `runner.js`                | ES module: `run(moduleID, opts, deps)` creates a fresh real Mocha instance (TDD interface), emits Mocha's file lifecycle events (`EVENT_FILE_PRE_REQUIRE/REQUIRE/POST_REQUIRE`) around a nonce-busted dynamic import, collects Mocha `pass`/`pending`/`fail` events through a reporter, attributes hook and uncaught failures, awaits CSS loads, and returns the schema-1 host report. Exports `layerOf`, `normaliseModule`, `moduleURL`, `loadHostEnvironment`, `run`; sets `globalThis.__LAND_TEST_RUN__`.                                                                                                                                                                    |
| `bridge.js`                | ES module loaded into the workbench main world by the driver's `eval`: defines `globalThis.__LAND_TEST__ = { run, inventory, last }`. `run()` creates a fresh same-origin iframe per module, forwards the workbench's `_VSCODE_PRODUCT_JSON`/`_VSCODE_PACKAGE_JSON` to the fresh realm, and resolves with the report (never rejects for a failing test/harness error).                                                                                                                                                                                                                                                                                                          |
| `assert.js`                | Upstream `test/unit/assert.js` browser assert shim, vendored **verbatim** (byte-identical; MIT header retained).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `vendor/mocha.js`          | Mocha `12.0.3` browser UMD build (`Mocha`, `mocha`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `vendor/mocha.css`         | Mocha `12.0.3` browser CSS.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `vendor/sinon-esm.js`      | Sinon `22.1.0` browser ESM build (`node_modules/sinon/pkg/sinon-esm.js`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `vendor/sinon-test-es.js`  | `sinon-test` `4.0.0` browser ESM build (works with the root Sinon 22; `sinonTest(sinon)`, `this.stub`, `this.clock`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `vendor/xterm.mjs`         | `@xterm/xterm` `6.1.0-beta.340` ESM build (`lib/xterm.mjs`; the UMD `lib/xterm.js` cannot satisfy `import { Terminal }`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `vendor/iconv-lite-umd.js` | `@vscode/iconv-lite-umd` `0.7.1` browser bundle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `vendor/jschardet.min.js`  | `jschardet` `3.1.4` browser bundle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `manifest.json`            | Not in this directory: written by Rest's test stage next to these files, schema 2 with `host` and `requirements` per module.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `selftest.mjs`             | Node-only baseline using the real `mocha` package (not staged).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

The browser vendor assets are reproduced from root `devDependencies` (added for
the browser test lane only): `@xterm/xterm@6.1.0-beta.340`,
`@vscode/iconv-lite-umd@0.7.1`, `jschardet@3.1.4`, `sinon-test@4.0.0`; `mocha`
and `sinon` were already root devDependencies. `selftest.mjs` verifies the
vendored files byte-for-byte against `node_modules` when present.

## Rest staging integration (remaining)

`Rest Harness.rs` must copy **only** these files from
`Element/Sky/Source/Workbench/TestHarness/` into `<Out>/vs/land-test/` when
`LandTestMode` is on (list exported as `HARNESS_FILES` from
`Script/Test/lib/browser-server.mjs`):

```
harness.html
runner.js
bridge.js
assert.js
vendor/mocha.js
vendor/mocha.css
vendor/sinon-esm.js
vendor/sinon-test-es.js
vendor/xterm.mjs
vendor/iconv-lite-umd.js
vendor/jschardet.min.js
```

`vendor/` needs `create_dir_all` on the destination (the current `Files` list is
flat). `README.md` and `selftest.mjs` are never staged. Until Rest copies the
vendor files, standalone runs can pass `--stage-harness`; a package built
without them will fail the bridge import with a clear missing-asset error.

## CLI usage

```powershell
# Standalone: headless installed Edge/Chrome/Chromium/Brave over raw CDP.
# Stages the harness + vendor assets into <out>/vs/land-test first.
node Script/Test/lanes/browser.mjs --mode standalone --out Target/out/vs `
  --stage-harness --module vs/base/test/common/strings.test --include-tests

# Through the shared CLI (mode defaults to standalone; env vars select others):
node Script/Test/run.mjs --lane browser --out Target/out/vs `
  --module vs/base/test/common/strings.test --json Target/tmp/land-test/browser.report.json
# LAND_TEST_BROWSER_MODE=tauri LAND_REPL_PORT=5051 node Script/Test/run.mjs --lane browser --out ...

# Tauri/WebView: running Mountain with DebugREPL=1 and the harness staged in the package.
node Script/Test/lanes/browser.mjs --mode tauri --port 5051 --out Target/out/vs `
  --module vs/base/test/common/strings.test
```

- Selection: `--module` (repeatable/comma-separated),
  `--grep <text|/regex/flags>`, `--timeout <ms>` (Mocha per-test, default 5000 /
  30000 in CI), `--run-timeout <ms>` (whole module/bridge bound, default 60000).
- Manifest schema-2 `host.browser` (or universal host aliases) and
  `requirements.nodeBuiltin|electron` decide eligibility; ineligible modules are
  reported `not_applicable` with a reason and never sent to the browser.
  Schema-1 manifests fall back to layer + upstream browser-runner path rules.
  Missing `requirements.sinon|sinonTest` vendor assets are a module `error`
  before launch.
- Report: `land.test.report.v1`, built with the shared
  `Script/Test/lib/external.mjs` adapter (`adaptWorkbenchModuleReport`) and
  `report.mjs` (`createReport`/`finalizeReport`/`makeModuleResult`). The lane
  never invents a separate report format. Exit codes: 0 ok, 1 test/run failure,
  2 usage/manifest error, 3 legacy no-`--out` invocation (old `run.mjs` shape).

## Harness capabilities and limits

- **Product/package JSON**: `runner.js` applies `opts.env` (bridge forwards the
  workbench globals), else `deps.loadEnv()`, else fetches `./env.json` (the
  standalone server serves it from the out tree/repo `resolveVscodeGlobals`),
  else `../../product.json`/`../../package.json`; missing values fall back to
  `{}`.
- **Fixture RPC**: standalone's static server implements the five upstream
  `/<prefix>/remoteMethod/<name>` file operations restricted to the compiled out
  tree. Paths containing `/src/vs/` (upstream snapshot helper) map to
  `<out>/vs/...` because Rest carries fixtures beside compiled tests. The Tauri
  bridge has no host filesystem RPC; those globals reject with a clear error.
- **CSS**: Rest's test rewrite turns side-effect `.css` imports into
  `_LOAD_CSS_WORKER(...)`; the harness appends `<link>` elements and the runner
  waits for them (`__LAND_TEST_CSS_IDLE__`) before tests start.
  `_VSCODE_CSS_LOAD` mirrors upstream's `@import` style rule.
- **Uncaught errors**: window `error`/`unhandledrejection` events are captured;
  Mocha-attributed errors stay on their test/hook; unattributed ones are added
  as `type:"uncaught"` failures. `Canceled` rejections are ignored like
  upstream.
- **Timeout**: Mocha bounds each test/hook; the bridge bounds the whole module
  (default 60000ms) and the standalone lane uses CDP's `Runtime.evaluate`
  timeout plus its own bound and relaunches the browser after a timeout.
- **Isolation**: one fresh iframe (bridge) or fresh page navigation (standalone)
  per module gives each module a clean Mocha instance, module cache and globals.
- **Not covered**: upstream parallel test-file claims/workers, reruns, coverage,
  product CSS preloading via `_devCssData` (CSS loads on demand), and Electron.

## Default-off packaging isolation

- Sky's Astro build copies only `publicDir: "./Public"` and bundles only
  `Source/Workbench/Bundled/<Variant>/Entry.ts` inputs; no Sky source outside
  `TestHarness/` references `TestHarness`, `land-test` or `vendor/mocha`.
- Sky's `.npmignore` excludes `Source/`; its `tsconfig` has `checkJs: false`;
  Sky's `package.json` does not depend on Mocha/Sinon/xterm/iconv/jschardet and
  has no harness script.
- Root `package.json` lists the browser test packages only under
  `devDependencies`; no `prepare`/`postinstall` or other lifecycle hook runs the
  lane or copies vendor assets.
- Rest's test stage (behind `LandTestMode`) is the only producer of
  `<out>/vs/land-test/`; the next normal Rest Server replaces the tree without
  it. `selftest.mjs` asserts these boundaries.

## Verification without Mountain

```powershell
node Element/Sky/Source/Workbench/TestHarness/selftest.mjs
node --test Script/Test/test/browser-lane.test.mjs
```

The first runs the runner with the real `mocha` package and static gates over
the harness/opt-in boundaries. The second covers eligibility, report adaptation,
fixture RPC/static server, the DebugREPL client against a fake loopback server,
and (when a Chromium-family browser is installed) real headless runs of the
standalone lane, `run.mjs --lane browser`, and the bridge iframe path
(`run`/`inventory`/`last`, env forwarding).
