# Workbench test harness (`vs/land-test`)

Source of the opt-in harness that lets the original Microsoft VS Code unit tests
run in a built Land workbench through Mountain's DebugREPL `eval` bridge (no
CDP, no Playwright).

**Not a product asset.** These files are staged into the Rest output tree at
`out/vs/land-test/` only when `Rest Server` runs with `LandTestMode=1`
(`Element/Rest/Configuration/Source/Test/Stage/Harness.rs`), and are copied into
a package only because Maintain already copies Rest's `out/vs` to
`Static/Application/vs`. With the gate off no package contains this directory.

## Files

| File            | Role                                                                                                                                                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `harness.html`  | Same-origin iframe document: import map (`assert` → `./assert.js`), host globals (`_VSCODE_FILE_ROOT`, `_VSCODE_CSS_LOAD`, product/package placeholders), loads `runner.js`.                                                                                                             |
| `runner.js`     | ES module: Mocha TDD subset (`suite`, `test`, `setup`, `teardown`, `suiteSetup`, `suiteTeardown`, `.skip`, `this.skip()`, `this.timeout()`, `done` callbacks) and the JSON report builder. Exports `run(moduleId, opts, deps)`; also sets `globalThis.__LAND_TEST_RUN__` for the bridge. |
| `bridge.js`     | ES module loaded into the workbench main world by the driver's `eval`: defines `globalThis.__LAND_TEST__ = { run, inventory, last }`. `run()` creates a fresh iframe per module and resolves with the report (never rejects for a failing test/harness error).                           |
| `assert.js`     | Upstream `test/unit/assert.js` browser assert shim, vendored verbatim (MIT header retained).                                                                                                                                                                                             |
| `manifest.json` | Not in this directory: written by Rest's test stage next to these files, listing the compiled test modules (`{schema, generator, roots, harness, modules:[{module, layer, kind}]}`).                                                                                                     |

## Driver usage (once the package is built from a `LandTestMode=1` Rest tree)

```powershell
# Load the bridge into the workbench page (eval reply value is "function").
# DebugREPL compiles the JS as an async-function body: a value needs an
# explicit `return`; a bare expression statement yields `undefined: true`.
pwsh -NoProfile -File "$env:USERPROFILE\.dsh\skills\land-app-testing\scripts\repl-client.ps1" `
  "eval return import('/Static/Application/vs/land-test/bridge.js').then(() => typeof globalThis.__LAND_TEST__?.run)"

# Run one compiled upstream module; timeout_ms must exceed the bridge's own
# run limit (default 60000 ms), so give eval 90000+.
pwsh -NoProfile -File "$env:USERPROFILE\.dsh\skills\land-app-testing\scripts\repl-client.ps1" -TimeoutMs 120000 `
  '{"form":"eval","js":"return __LAND_TEST__.run(\"vs/base/test/common/strings.test\")","timeout_ms":100000}'

# One-shot (no separate bootstrap): import the bridge and run in one eval.
pwsh -NoProfile -File "$env:USERPROFILE\.dsh\skills\land-app-testing\scripts\repl-client.ps1" -TimeoutMs 120000 `
  '{"form":"eval","js":"return import(\"/Static/Application/vs/land-test/bridge.js\").then(m => m.run(\"vs/base/test/common/strings.test\"))","timeout_ms":100000}'
```

The reply is `ok {"id":N,"value":<report>,"undefined":false}`; the report is
`{schema, module, layer, host:"workbench-iframe", state:"passed|failed|errored", passed, failed, pending, filtered, duration_ms, failures:[{suite,title, full_title,message,stack}], error}`.

## Verification without Mountain

`runner.js` is importable from Node. Its `run(moduleId, opts, { importModule })`
accepts an import override, so the TDD subset and report shape are unit-tested
with fixture modules under `Element/Sky/Test/TestHarness/` (no browser needed).
`bridge.js` is syntax-checked; its DOM path is exercised only in a live
workbench.

See `land-app-testing/references/ms-test-repl-plan.md` for the full MVP-1
architecture, package matrix and acceptance criteria.
