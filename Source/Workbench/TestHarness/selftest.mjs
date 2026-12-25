#!/usr/bin/env node
// # selftest.mjs: focused tests for the land-test harness and its staging gate
//
// Runnable with plain Node (no browser, no Mountain, no cargo):
//
//   node Element/Sky/Source/Workbench/TestHarness/selftest.mjs
//
// It exercises `runner.js` (Mocha TDD subset + report shape) against fixture
// modules written to a temp directory, checks `bridge.js` exports and its
// no-document error report, and runs static gates over the harness files and
// the Rest test-mode gate/staging sources. Exit code 0 = all checks passed.
//
// Limits: the DOM path of bridge.js (iframe creation) is not exercised here;
// it needs a live workbench. The Rest static gates read source text.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { run, layerOf, normaliseModule, moduleUrl } from "./runner.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../../.."); // Element/Sky/Source/Workbench/TestHarness -> repo root
const rest = path.join(repo, "Element/Rest/Configuration/Source");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "land-test-harness-"));

let passed = 0;
const failures = [];

async function check(name, fn) {
	try {
		await fn();
		passed += 1;
		console.log(`ok   ${name}`);
	} catch (error) {
		failures.push({ error, name });
		console.log(
			`FAIL ${name}\n     ${String((error && error.stack) || error)
				.split("\n")
				.join("\n     ")}`,
		);
	}
}

function fixture(id, source) {
	const file = path.join(tmp, `${id.replace(/[^A-Za-z0-9]/g, "_")}.mjs`);
	fs.writeFileSync(file, source, "utf8");
	return { file, id };
}

const importFor = (fixtures) => {
	const byId = new Map(fixtures.map((each) => [each.id, each.file]));
	let seq = 0;
	return async (_url, moduleId) => {
		const file = byId.get(moduleId);
		if (!file) {
			throw new Error(`selftest: no fixture for ${moduleId}`);
		}
		// Like the browser harness (fresh iframe + ?run=nonce), every import
		// re-evaluates the fixture instead of hitting the ESM cache.
		return import(`${pathToFileURL(file).href}?run=${++seq}`);
	};
};

// ---- fixtures ---------------------------------------------------------------

const pass = fixture(
	"vs/base/test/common/pass.test",
	`
suite('alpha', () => {
	let value = 0;
	setup(() => { value = 1; });
	teardown(() => { if (value === 99) { throw new Error('teardown saw wrong state'); } });
	test('sync passes', () => { if (value !== 1) { throw new Error('setup did not run'); } });
	test('async passes', async () => { await Promise.resolve(); if (value !== 1) { throw new Error('bad value'); } });
	test('done callback passes', (done) => { setTimeout(() => done(), 1); });
	suite('nested', () => {
		setup(() => { value += 1; });
		test('nested sees parent setup', () => { if (value !== 2) { throw new Error('value ' + value); } });
	});
	test.skip('skipped is pending', () => { throw new Error('must not run'); });
	test('this.skip is pending', function () { this.skip(); });
	test('this.timeout is accepted', async function () { this.timeout(1000); await Promise.resolve(); });
});
`,
);

const failing = fixture(
	"vs/base/test/common/fail.test",
	`
suite('beta', () => {
	teardown(function () {
		if (this.currentTest && this.currentTest.title === 'fails' && this.currentTest.state !== 'failed') {
			throw new Error('teardown did not see failed state');
		}
	});
	test('passes', () => {});
	test('fails', () => { throw new Error('boom'); });
	test('async rejects', async () => { throw new Error('async boom'); });
});
`,
);

const loadError = fixture(
	"vs/base/test/common/load-error.test",
	`
throw new Error('load boom');
`,
);

const setupFailure = fixture(
	"vs/base/test/common/setup-fail.test",
	`
suite('gamma', () => {
	setup(() => { throw new Error('setup boom'); });
	test('never runs', () => { throw new Error('body must not run'); });
});
`,
);

const skipped = fixture(
	"vs/base/test/common/skip.test",
	`
suite.skip('delta', () => { test('one', () => {}); test.skip('two', () => {}); });
suite('epsilon', () => {
	test('matched case', () => {});
	test('other case', () => {});
});
`,
);

const teardownFailure = fixture(
	"vs/base/test/common/teardown-fail.test",
	`
suite('zeta', () => {
	teardown(() => { throw new Error('teardown boom'); });
	test('passing body', () => {});
});
`,
);

const all = [pass, failing, loadError, setupFailure, skipped, teardownFailure];
const importModule = importFor(all);

// ---- runner semantics -------------------------------------------------------

await check(
	"passing module: counts, pending skips, nested setup inheritance",
	async () => {
		const report = await run(pass.id, {}, { importModule });
		assert.equal(report.schema, 1);
		assert.equal(report.module, pass.id);
		assert.equal(report.layer, "common");
		assert.equal(report.host, "workbench-iframe");
		assert.equal(report.state, "passed");
		assert.equal(report.passed, 5);
		assert.equal(report.failed, 0);
		assert.equal(report.pending, 2);
		assert.deepEqual(report.failures, []);
		assert.equal(report.error, null);
		assert.ok(report.duration_ms >= 0);
	},
);

await check(
	"failing module: failures carry suite/title/message and teardown sees failed state",
	async () => {
		const report = await run(failing.id, {}, { importModule });
		assert.equal(report.state, "failed");
		assert.equal(report.passed, 1);
		assert.equal(report.failed, 2);
		assert.deepEqual(
			report.failures.map((each) => each.title),
			["fails", "async rejects"],
		);
		assert.equal(report.failures[0].suite, "beta");
		assert.equal(report.failures[0].full_title, "beta fails");
		assert.match(report.failures[0].message, /boom/);
		assert.match(report.failures[1].message, /async boom/);
		assert.ok(report.failures[0].stack.length > 0);
	},
);

await check(
	"module that throws while loading: state errored, error names the throw",
	async () => {
		const report = await run(loadError.id, {}, { importModule });
		assert.equal(report.state, "errored");
		assert.equal(report.passed, 0);
		assert.equal(report.failed, 0);
		assert.match(report.error, /load boom/);
	},
);

await check(
	"failing setup: body does not run, one failure with the setup message",
	async () => {
		const report = await run(setupFailure.id, {}, { importModule });
		assert.equal(report.state, "failed");
		assert.equal(report.failed, 1);
		assert.equal(report.passed, 0);
		assert.equal(report.failures.length, 1);
		assert.equal(report.failures[0].title, "never runs");
		assert.equal(report.failures[0].message, "setup boom");
	},
);

await check(
	"failing teardown turns a passing body into a failure",
	async () => {
		const report = await run(teardownFailure.id, {}, { importModule });
		assert.equal(report.state, "failed");
		assert.equal(report.failed, 1);
		assert.equal(report.passed, 0);
		assert.equal(report.failures[0].message, "teardown boom");
	},
);

await check(
	"suite.skip marks tests pending; grep filters tests before pending is counted",
	async () => {
		const filteredReport = await run(
			skipped.id,
			{ grep: "matched" },
			{ importModule },
		);
		assert.equal(filteredReport.state, "passed");
		assert.equal(filteredReport.passed, 1);
		assert.equal(filteredReport.failed, 0);
		assert.equal(filteredReport.pending, 0);
		assert.equal(filteredReport.filtered, 3);

		const allReport = await run(skipped.id, {}, { importModule });
		assert.equal(allReport.state, "passed");
		assert.equal(allReport.passed, 2);
		assert.equal(allReport.failed, 0);
		assert.equal(allReport.pending, 2);
		assert.equal(allReport.filtered, 0);
	},
);

await check("TDD globals are restored after a run", async () => {
	for (const name of [
		"suite",
		"test",
		"setup",
		"teardown",
		"suiteSetup",
		"suiteTeardown",
	]) {
		assert.equal(
			typeof globalThis[name],
			"undefined",
			`${name} must not leak`,
		);
	}
	assert.equal(typeof globalThis.__LAND_TEST_RUN__, "function");
});

await check(
	"invalid module ids throw from normaliseModule and are rejected by run",
	async () => {
		assert.throws(() => normaliseModule("../etc/passwd"), TypeError);
		assert.throws(() => normaliseModule("vs/../test/x"), TypeError);
		assert.throws(() => normaliseModule("other/test/x"), TypeError);
		assert.equal(
			normaliseModule("vs/base/test/common/strings.test.js"),
			"vs/base/test/common/strings.test",
		);
		assert.equal(layerOf("vs/base/test/common/strings.test"), "common");
		assert.equal(layerOf("vs/base/test/browser/x.test"), "browser");
		assert.equal(layerOf("vs/base/test/node/x.test"), "node");
		assert.equal(
			layerOf("vs/workbench/test/electron-main/x.test"),
			"electron",
		);
		assert.equal(layerOf("vs/base/common/x.test"), "unknown");
		const report = await run("../etc/passwd", {}, { importModule });
		assert.equal(report.state, "errored");
		assert.match(report.error, /invalid module id/);
	},
);

await check(
	"moduleUrl appends .js and a run nonce under the given base",
	async () => {
		const url = moduleUrl("vs/base/test/common/strings.test", {
			base: "http://localhost:1234/Static/Application/",
			nonce: "n1",
		});
		assert.equal(
			url,
			"http://localhost:1234/Static/Application/vs/base/test/common/strings.test.js?run=n1",
		);
	},
);

await check(
	"a case that never settles times out as a failure (case_timeout_ms)",
	async () => {
		const hang = fixture(
			"vs/base/test/common/hang.test",
			`
suite('hang', () => { test('never resolves', () => new Promise(() => {})); });
`,
		);
		const report = await run(
			hang.id,
			{ case_timeout_ms: 50 },
			{ importModule: importFor([hang]) },
		);
		assert.equal(report.state, "failed");
		assert.equal(report.failed, 1);
		assert.match(report.failures[0].message, /timeout of 50ms exceeded/);
	},
);

// ---- bridge and harness files ----------------------------------------------

await check(
	"bridge.js exports run/inventory/last and installs globalThis.__LAND_TEST__",
	async () => {
		const bridge = await import("./bridge.js");
		assert.equal(typeof bridge.run, "function");
		assert.equal(typeof bridge.inventory, "function");
		assert.equal(typeof bridge.last, "function");
		assert.equal(globalThis.__LAND_TEST__.run, bridge.run);
		assert.equal(globalThis.__LAND_TEST__.last, bridge.last);
		assert.equal(bridge.last(), null);
	},
);

await check(
	"bridge.run never rejects: no document yields an errored report",
	async () => {
		const bridge = await import("./bridge.js");
		const report = await bridge.run("vs/base/test/common/strings.test");
		assert.equal(report.schema, 1);
		assert.equal(report.state, "errored");
		assert.equal(report.host, "workbench-iframe");
		assert.match(report.error, /no document/);
		assert.equal(bridge.last(), report);
	},
);

await check(
	"harness.html: import map maps bare assert before any module script; host globals set",
	() => {
		const html = fs.readFileSync(path.join(here, "harness.html"), "utf8");
		const map = html.indexOf('type="importmap"');
		const firstModule = html.indexOf('type="module"');
		assert.ok(map > 0, "import map present");
		assert.ok(firstModule > map, "import map precedes module scripts");
		assert.match(html, /"assert"\s*:\s*"\.\/assert\.js"/);
		assert.match(html, /_VSCODE_FILE_ROOT/);
		assert.match(html, /src="\.\/runner\.js"/);
	},
);

await check(
	"assert.js is the upstream ESM shim: default export, no imports",
	() => {
		const shim = fs.readFileSync(path.join(here, "assert.js"), "utf8");
		assert.match(shim, /export default assert;/);
		assert.equal(/^\s*import\s/m.test(shim), false);
		assert.match(shim, /Copyright \(c\) Microsoft Corporation/);
	},
);

await check(
	"Rest stage lists exactly the staged harness files and all exist here",
	() => {
		const harnessRs = fs.readFileSync(
			path.join(rest, "Test/Stage/Harness.rs"),
			"utf8",
		);
		const match = /pub const Files:&\[&str\] = &\[([^\]]+)\];/.exec(
			harnessRs,
		);
		assert.ok(match, "Files constant found");
		const files = [...match[1].matchAll(/"([^"]+)"/g)].map(
			(each) => each[1],
		);
		assert.deepEqual(files, [
			"harness.html",
			"runner.js",
			"bridge.js",
			"assert.js",
		]);
		for (const file of files) {
			assert.ok(
				fs.existsSync(path.join(here, file)),
				`${file} exists in the harness source`,
			);
		}
		assert.equal(
			files.includes("README.md"),
			false,
			"README is not staged",
		);
		assert.equal(
			files.includes("selftest.mjs"),
			false,
			"selftest is not staged",
		);
	},
);

// ---- static gates over the Rest test-mode wiring ---------------------------

const read = (relative) => fs.readFileSync(path.join(rest, relative), "utf8");

await check(
	"Rest: Server::Run::Fn gates the stage behind LandTestMode and clones the config",
	() => {
		const source = read("Server/Run/Fn.rs");
		assert.match(
			source,
			/let TestMode = crate::Test::Gate::Enabled::Fn\(\);/,
		);
		assert.equal(
			(source.match(/crate::Test::Stage::Run::Fn\(/g) || []).length,
			1,
			"one call site",
		);
		assert.match(
			source,
			/if TestMode \{\s*crate::Test::Stage::Run::Fn\(&Paths, &Profile\.Config\)\.await\?;\s*\}/,
		);
		assert.match(source, /Options\.Config = Profile\.Config\.clone\(\);/);
		const call = source.indexOf("crate::Test::Stage::Run::Fn(");
		assert.ok(
			call > source.indexOf("Extension::Compile::Fn(&Paths).await?;"),
			"stage runs after every product phase",
		);
		assert.ok(
			call <
				source.indexOf(
					"Staging::Swap::Fn(Final, StagingRoot, Previous)?;",
				),
			"stage runs before the swap",
		);
	},
);

await check(
	"Rest: product exclusion keeps /test/; the test gate lifts only that fragment",
	() => {
		assert.match(
			read("Server/Gate/Exclude.rs"),
			/pub\(crate\) const Const:&\[&str\] = &\["node_modules", "\.d\.ts", "\/test\/"\];/,
		);
		const gate = read("Test/Gate/Exclude.rs");
		assert.match(gate, /\.filter\(\|Each\| \*Each != "\/test\/"\)/);
		assert.match(gate, /crate::Server::Gate::Exclude::Const/);
		assert.equal(
			/pub const Const/.test(gate),
			false,
			"the test gate must not restate its own list",
		);
	},
);

await check("Rest: Enabled reads LandTestMode truthy spellings only", () => {
	const enabled = read("Test/Gate/Enabled.rs");
	assert.match(enabled, /std::env::var\("LandTestMode"\)/);
	for (const spelling of ['"1"', '"on"', '"true"', '"yes"']) {
		assert.ok(enabled.includes(spelling), `accepts ${spelling}`);
	}
});

await check(
	"Rest: Library declares the Test context; Test.rs routes Gate and Stage",
	() => {
		assert.match(read("Library.rs"), /pub mod Test;/);
		const test = read("Test.rs");
		assert.match(test, /pub mod Gate;/);
		assert.match(test, /pub mod Stage;/);
		assert.match(read("Test/Gate.rs"), /pub mod Enabled;/);
		assert.match(read("Test/Gate.rs"), /pub mod Roots;/);
		assert.match(read("Test/Gate.rs"), /pub mod Exclude;/);
		for (const child of [
			"Run",
			"Compile",
			"Harness",
			"Manifest",
			"Layer",
		]) {
			assert.match(
				read("Test/Stage.rs"),
				new RegExp(`pub mod ${child};`),
			);
		}
	},
);

await check(
	"Rest: test compile is in place (no lifecycle Rebase) so product imports stay relative",
	() => {
		const compile = read("Test/Stage/Compile.rs").replace(
			/\/\/[^\n]*/g,
			"",
		);
		assert.match(compile, /Compiler::Struct::Fn\(Config\.clone\(\)\)/);
		assert.match(compile, /\.Compile\(&Text, Source, &Destination\)/);
		assert.equal(
			/Lifecycle::Run|Rebase::Fn/.test(compile),
			false,
			"must not use the relocating lifecycle walker",
		);
		const run = read("Test/Stage/Run.rs").replace(/\/\/[^\n]*/g, "");
		assert.equal(
			/Compiler::Lifecycle/.test(run),
			false,
			"Run does not invoke the lifecycle walker",
		);
	},
);

await check(
	"Rest: stage writes only under Paths.Target/Paths.Out and refuses bad roots",
	() => {
		const run = read("Test/Stage/Run.rs");
		assert.match(
			run,
			/let Out = crate::Join!\(Paths\.Target, Paths\.Out\);/,
		);
		assert.match(
			run,
			/let Source = crate::Join!\(Paths\.Dependency, Paths\.Source\);/,
		);
		assert.match(run, /Gate::Roots::Fn\(\)\?/);
		const roots = read("Test/Gate/Roots.rs");
		assert.match(roots, /pub const Const:&str = "vs\/base\/test\/common";/);
		assert.match(roots, /LandTestRoots/);
		assert.match(roots, /Each == "\.\."/);
	},
);

// ---- summary ----------------------------------------------------------------

fs.rmSync(tmp, { force: true, recursive: true });

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
	for (const failure of failures) {
		console.log(`  FAILED: ${failure.name}`);
	}
	process.exitCode = 1;
}
