#!/usr/bin/env node
// # selftest.mjs: focused tests for the land-test harness and its opt-in gates
//
// Runnable with plain Node (no browser, no Mountain, no cargo):
//
//   node Element/Sky/Source/Workbench/TestHarness/selftest.mjs
//
// It exercises `runner.js` with the real Mocha package from the workspace
// against fixture modules written to a temp directory, checks `bridge.js`
// exports and its no-document error report, and runs static gates over the
// harness files, the vendored browser assets and the default-off packaging
// boundaries. Exit code 0 = all checks passed.
//
// Limits: the DOM path of bridge.js (iframe creation) and the browser Mocha
// build are exercised by `Script/Test/test/browser-lane.test.mjs` with a real
// headless browser when one is installed; this file is the Node-only baseline.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import Mocha from "mocha";

import { run, layerOf, normaliseModule, moduleURL } from "./runner.js";

// Mocha's Node runner attaches process-level uncaught listeners per instance;
// this self-test creates many short-lived Mocha instances sequentially.
process.setMaxListeners(0);

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../../.."); // Element/Sky/Source/Workbench/TestHarness -> repo root
const sky = path.resolve(here, "../../.."); // .../Element/Sky
const editor = path.join(repo, "Dependency/Microsoft/Dependency/Editor");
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
	const byID = new Map(fixtures.map((each) => [each.id, each.file]));
	let seq = 0;
	return async (_url, moduleID) => {
		const file = byID.get(moduleID);
		if (!file) {
			throw new Error(`selftest: no fixture for ${moduleID}`);
		}
		// Like the browser harness (fresh iframe + ?run=nonce), every import
		// re-evaluates the fixture instead of hitting the ESM cache.
		return import(`${pathToFileURL(file).href}?run=${++seq}`);
	};
};

const loadEnv = async () => ({ package: {}, product: {} });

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

const suiteHooks = fixture(
	"vs/base/test/common/suite-hooks.test",
	`
suite('hooks', () => {
	let value = 0;
	suiteSetup(() => { value = 1; });
	suiteTeardown(() => { if (value === 99) { throw new Error('suite teardown saw wrong state'); } });
	test('sees suiteSetup', () => { if (value !== 1) { throw new Error('value ' + value); } });
	suite('nested', () => {
		suiteSetup(() => { value += 1; });
		test('sees both suiteSetups', () => { if (value !== 2) { throw new Error('value ' + value); } });
	});
});
`,
);

const suiteTeardownFailure = fixture(
	"vs/base/test/common/suite-teardown-fail.test",
	`
suite('eta', () => {
	suiteTeardown(() => { throw new Error('suite teardown boom'); });
	test('passes body', () => {});
});
`,
);

const onlyAndRetries = fixture(
	"vs/base/test/common/only-retries.test",
	`
suite('theta', () => {
	let attempts = 0;
	test('retries then passes', function () {
		this.retries(2);
		attempts += 1;
		if (attempts < 2) { throw new Error('flaky attempt ' + attempts); }
	});
});
`,
);

const importModule = importFor([
	pass,
	failing,
	loadError,
	setupFailure,
	skipped,
	teardownFailure,
	suiteHooks,
	suiteTeardownFailure,
	onlyAndRetries,
]);

const deps = { Mocha, importModule, loadEnv };
const runFixture = (id, opts = {}) => run(id, opts, deps);

// ---- runner semantics (real Mocha) -----------------------------------------

await check(
	"passing module: counts, pending skips, nested setup inheritance",
	async () => {
		const report = await runFixture(pass.id);
		assert.equal(report.schema, 1);
		assert.equal(report.module, pass.id);
		assert.equal(report.layer, "common");
		assert.equal(report.host, "workbench-iframe");
		assert.equal(report.state, "passed");
		assert.equal(report.passed, 5);
		assert.equal(report.failed, 0);
		assert.equal(report.pending, 2);
		assert.equal(report.filtered, 0);
		assert.deepEqual(report.failures, []);
		assert.equal(report.error, null);
		assert.ok(report.duration_ms >= 0);
	},
);

await check(
	"failing module: failures carry suite/title/message and teardown sees failed state",
	async () => {
		const report = await runFixture(failing.id);
		assert.equal(report.state, "failed");
		assert.equal(report.passed, 1);
		assert.equal(report.failed, 2);
		assert.deepEqual(
			report.failures.map((each) => each.title),
			["fails", "async rejects"],
		);
		assert.equal(report.failures[0].suite, "beta");
		assert.equal(report.failures[0].full_title, "beta fails");
		assert.equal(report.failures[0].type, "test");
		assert.match(report.failures[0].message, /boom/);
		assert.match(report.failures[1].message, /async boom/);
		assert.ok(report.failures[0].stack.length > 0);
	},
);

await check(
	"module that throws while loading: state errored, error names the throw",
	async () => {
		const report = await runFixture(loadError.id);
		assert.equal(report.state, "errored");
		assert.equal(report.passed, 0);
		assert.equal(report.failed, 0);
		assert.match(report.error, /load boom/);
	},
);

await check(
	"failing setup: body does not run, hook failure attributed with real Mocha title",
	async () => {
		const report = await runFixture(setupFailure.id);
		assert.equal(report.state, "failed");
		assert.equal(report.failed, 1);
		assert.equal(report.passed, 0);
		assert.equal(report.filtered, 0);
		assert.equal(report.failures.length, 1);
		assert.equal(report.failures[0].type, "hook");
		assert.match(report.failures[0].title, /before each.*never runs/);
		assert.equal(report.failures[0].suite, "gamma");
		assert.equal(report.failures[0].message, "setup boom");
	},
);

await check(
	"failing teardown turns a passing body into a failed module with a hook failure",
	async () => {
		const report = await runFixture(teardownFailure.id);
		assert.equal(report.state, "failed");
		assert.equal(report.failed, 1);
		assert.equal(report.passed, 1);
		assert.equal(report.failures[0].type, "hook");
		assert.match(report.failures[0].title, /after each.*passing body/);
		assert.equal(report.failures[0].message, "teardown boom");
	},
);

await check("suiteSetup/suiteTeardown hooks run (real Mocha TDD)", async () => {
	const report = await runFixture(suiteHooks.id);
	assert.equal(report.state, "passed");
	assert.equal(report.passed, 2);
	assert.equal(report.failed, 0);
	assert.deepEqual(report.failures, []);

	const failed = await runFixture(suiteTeardownFailure.id);
	assert.equal(failed.state, "failed");
	assert.equal(failed.failed, 1);
	assert.equal(failed.passed, 1);
	assert.equal(failed.failures[0].type, "hook");
	assert.match(failed.failures[0].title, /after all.*passes body/);
	assert.equal(failed.failures[0].message, "suite teardown boom");
});

await check("real Mocha retries and this.retries work", async () => {
	const report = await runFixture(onlyAndRetries.id);
	assert.equal(report.state, "passed");
	assert.equal(report.passed, 1);
	assert.equal(report.failed, 0);
});

await check(
	"suite.skip marks tests pending; grep filters tests before pending is counted",
	async () => {
		const filteredReport = await runFixture(skipped.id, {
			grep: "matched",
		});
		assert.equal(filteredReport.state, "passed");
		assert.equal(filteredReport.passed, 1);
		assert.equal(filteredReport.failed, 0);
		assert.equal(filteredReport.pending, 0);
		assert.equal(filteredReport.filtered, 3);

		const regexReport = await runFixture(skipped.id, {
			grep: "/OTHER CASE/i",
		});
		assert.equal(regexReport.passed, 1);
		assert.equal(regexReport.filtered, 3);

		const allReport = await runFixture(skipped.id);
		assert.equal(allReport.state, "passed");
		assert.equal(allReport.passed, 2);
		assert.equal(allReport.failed, 0);
		assert.equal(allReport.pending, 2);
		assert.equal(allReport.filtered, 0);
	},
);

await check("include_tests emits per-test outcomes", async () => {
	const report = await runFixture(pass.id, { include_tests: true });
	assert.equal(report.tests.length, 7);
	assert.equal(
		report.tests.filter((each) => each.state === "passed").length,
		5,
	);
	assert.equal(
		report.tests.filter((each) => each.state === "pending").length,
		2,
	);
	const failingReport = await runFixture(failing.id, {
		include_tests: true,
	});
	const failedEntry = failingReport.tests.find(
		(each) => each.state === "failed",
	);
	assert.ok(failedEntry);
	assert.match(failedEntry.title, /fails/);
});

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
		const report = await runFixture("../etc/passwd");
		assert.equal(report.state, "errored");
		assert.match(report.error, /invalid module id/);
	},
);

await check(
	"moduleURL appends .js and a run nonce under the given base",
	async () => {
		assert.equal(
			moduleURL("vs/base/test/common/strings.test", {
				base: "http://localhost:1234/Static/Application/",
				nonce: "n1",
			}),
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
			{
				Mocha,
				importModule: importFor([hang]),
				loadEnv,
			},
		);
		assert.equal(report.state, "failed");
		assert.equal(report.failed, 1);
		assert.equal(report.failures[0].title, "never resolves");
		assert.match(report.failures[0].message, /Timeout of 50ms exceeded/i);
	},
);

await check(
	"host environment: opts.env and deps.loadEnv set product/package globals before import",
	async () => {
		const envFixture = fixture(
			"vs/base/test/common/env.test",
			`
import assert from 'assert';
suite('env', () => {
	test('reads product/package', () => {
		assert.strictEqual(globalThis._VSCODE_PRODUCT_JSON.nameShort, 'FromEnv');
		assert.strictEqual(globalThis._VSCODE_PACKAGE_JSON.name, 'env-fixture');
	});
});
`,
		);
		const report = await run(
			envFixture.id,
			{},
			{
				Mocha,
				importModule: importFor([envFixture]),
				loadEnv: async () => ({
					package: { name: "env-fixture" },
					product: { nameShort: "FromEnv" },
				}),
			},
		);
		assert.equal(report.state, "passed", report.error ?? "");
		assert.equal(report.passed, 1);

		const viaOpts = await run(
			envFixture.id,
			{
				env: {
					package: { name: "env-fixture" },
					product: { nameShort: "FromEnv" },
				},
			},
			{
				Mocha,
				importModule: importFor([envFixture]),
				loadEnv: async () => ({ package: {}, product: {} }),
			},
		);
		assert.equal(viaOpts.state, "passed", viaOpts.error ?? "");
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
	"harness.html: real Mocha + upstream renderer setup + import map + host hooks",
	() => {
		const html = fs.readFileSync(path.join(here, "harness.html"), "utf8");
		const mochaCSS = html.indexOf('href="./vendor/mocha.css"');
		const mochaJs = html.indexOf('src="./vendor/mocha.js"');
		const map = html.indexOf('type="importmap"');
		const firstModule = html.indexOf('type="module"');
		assert.ok(mochaCSS > 0, "mocha.css linked");
		assert.ok(mochaJs > 0, "mocha.js script present");
		assert.ok(map > mochaJs, "import map after mocha script");
		assert.ok(firstModule > map, "import map precedes module scripts");
		for (const specifier of [
			'"assert": "./assert.js"',
			'"sinon": "./vendor/sinon-esm.js"',
			'"sinon-test": "./vendor/sinon-test-es.js"',
			'"@xterm/xterm": "./vendor/xterm.mjs"',
			'"@vscode/iconv-lite-umd": "./vendor/iconv-lite-umd.js"',
			'"jschardet": "./vendor/jschardet.min.js"',
		]) {
			assert.ok(html.includes(specifier), `import map has ${specifier}`);
		}
		for (const token of [
			"Mocha.Runner.immediately",
			"mocha.setup({",
			"window.open = function",
			"window.alert = function",
			"window.confirm = function",
			"Canceled",
			"_VSCODE_FILE_ROOT",
			"_VSCODE_PRODUCT_JSON",
			"_VSCODE_PACKAGE_JSON",
			"_VSCODE_CSS_LOAD",
			"_LOAD_CSS_WORKER",
			"__LAND_TEST_CSS_IDLE__",
			"__readFileInTests",
			"__writeFileInTests",
			"__readDirInTests",
			"__unlinkInTests",
			"__mkdirPInTests",
			'src="./runner.js"',
		]) {
			assert.ok(html.includes(token), `harness.html has ${token}`);
		}
	},
);

await check(
	"assert.js is upstream test/unit/assert.js verbatim (ESM shim, no imports)",
	() => {
		const shim = fs.readFileSync(path.join(here, "assert.js"));
		const upstream = path.join(editor, "test/unit/assert.js");
		if (fs.existsSync(upstream)) {
			assert.ok(
				shim.equals(fs.readFileSync(upstream)),
				"assert.js must be byte-identical to upstream test/unit/assert.js",
			);
		}
		const text = shim.toString("utf8");
		assert.match(text, /export default assert;/);
		assert.equal(/^\s*import\s/m.test(text), false);
		assert.match(text, /Copyright \(c\) Microsoft Corporation/);
	},
);

await check(
	"runner.js uses real Mocha (TDD pre-require, reporter events, no custom TDD subset)",
	() => {
		const source = fs.readFileSync(path.join(here, "runner.js"), "utf8");
		assert.match(source, /EVENT_FILE_PRE_REQUIRE/);
		assert.match(source, /mocha\.run\(/);
		assert.match(source, /new MochaConstructor\(mochaOptions\)/);
		assert.match(source, /ui: "tdd"/);
		assert.equal(
			/function installTdd|executeSuite|createSuite/.test(source),
			false,
			"the custom TDD subset must be gone",
		);
	},
);

await check(
	"vendored browser assets exist, are ESM/browser builds and match node_modules provenance",
	() => {
		const vendor = path.join(here, "vendor");
		const expected = [
			["mocha.js", "node_modules/mocha/mocha.js", /mocha@1[02]\./],
			["mocha.css", "node_modules/mocha/mocha.css", /#mocha/],
			[
				"sinon-esm.js",
				"node_modules/sinon/pkg/sinon-esm.js",
				/export default/,
			],
			[
				"sinon-test-es.js",
				"node_modules/sinon-test/dist/sinon-test-es.js",
				/export \{ lib as default \}/,
			],
			[
				"xterm.mjs",
				"node_modules/@xterm/xterm/lib/xterm.mjs",
				/export\s*\{[^}]*Terminal/,
			],
			[
				"iconv-lite-umd.js",
				"node_modules/@vscode/iconv-lite-umd/lib/iconv-lite-umd.js",
				/iconv-lite-umd/,
			],
			[
				"jschardet.min.js",
				"node_modules/jschardet/dist/jschardet.min.js",
				/jschardet|\$jscomp/,
			],
		];
		for (const [name, source, pattern] of expected) {
			const vendored = path.join(vendor, name);
			assert.ok(fs.existsSync(vendored), `${name} exists`);
			const bytes = fs.readFileSync(vendored);
			assert.ok(bytes.length > 1000, `${name} is non-trivial`);
			assert.match(
				bytes.toString("utf8"),
				pattern,
				`${name} looks right`,
			);
			const upstream = path.join(repo, ...source.split("/"));
			if (fs.existsSync(upstream)) {
				assert.ok(
					bytes.equals(fs.readFileSync(upstream)),
					`${name} matches ${source}`,
				);
			}
		}
	},
);

// ---- default-off packaging gates -------------------------------------------

await check(
	"root package.json: browser test deps are devDependencies only, no lifecycle hooks added",
	() => {
		const root = JSON.parse(
			fs.readFileSync(path.join(repo, "package.json"), "utf8"),
		);
		for (const [name, version] of [
			["@xterm/xterm", "6.1.0-beta.340"],
			["@vscode/iconv-lite-umd", "0.7.1"],
			["jschardet", "3.1.4"],
			["sinon-test", "4.0.0"],
		]) {
			assert.equal(
				root.devDependencies?.[name],
				version,
				`${name} devDependency`,
			);
			assert.equal(
				root.dependencies?.[name],
				undefined,
				`${name} is not a runtime dependency`,
			);
		}
		const scripts = JSON.stringify(root.scripts ?? {});
		assert.equal(/TestHarness|land-test/i.test(scripts), false);
		for (const hook of [
			"prepare",
			"prepublishOnly",
			"prebuild",
			"postbuild",
			"preinstall",
			"postinstall",
		]) {
			assert.equal(
				/build|upstream|oracle|browser/i.test(
					String(root.scripts?.[hook] ?? ""),
				),
				false,
				`${hook} does not run upstream tests automatically`,
			);
		}
		assert.equal(root.scripts?.prepare, undefined);
		assert.equal(root.scripts?.postinstall, undefined);
	},
);

await check(
	"Sky package/config cannot pick up TestHarness/vendor in normal builds",
	() => {
		const skyPackage = JSON.parse(
			fs.readFileSync(path.join(sky, "package.json"), "utf8"),
		);
		const allDeps = {
			...(skyPackage.dependencies ?? {}),
			...(skyPackage.devDependencies ?? {}),
		};
		for (const name of [
			"mocha",
			"sinon",
			"sinon-test",
			"@xterm/xterm",
			"@vscode/iconv-lite-umd",
			"jschardet",
		]) {
			assert.equal(
				allDeps[name],
				undefined,
				`Sky must not depend on ${name}`,
			);
		}
		assert.equal(
			/browser|TestHarness|land-test/i.test(
				JSON.stringify(
					Object.fromEntries(
						Object.entries(skyPackage.scripts ?? {}).filter(
							([name]) => name !== "test:harness",
						),
					),
				),
			),
			false,
		);
		const astro = fs.readFileSync(
			path.join(sky, "astro.config.ts"),
			"utf8",
		);
		assert.match(astro, /publicDir:\s*"\.\/Public"/);
		assert.equal(
			/TestHarness|land-test/.test(astro),
			false,
			"Sky Astro config must not reference the harness",
		);
		assert.match(
			fs.readFileSync(path.join(sky, ".npmignore"), "utf8"),
			/^Source\/$/m,
		);
		const tsconfig = JSON.parse(
			fs.readFileSync(path.join(sky, "tsconfig.json"), "utf8"),
		);
		assert.equal(tsconfig.compilerOptions?.checkJs, false);
	},
);

await check(
	"no Sky source outside TestHarness imports the harness or its vendor assets",
	() => {
		const sourceRoot = path.join(sky, "Source");
		const hits = [];
		const walk = (dir) => {
			for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
				const full = path.join(dir, entry.name);
				if (entry.isDirectory()) {
					if (entry.name === "TestHarness") {
						continue;
					}
					walk(full);
				} else if (/\.(?:ts|tsx|js|mjs|astro|json)$/.test(entry.name)) {
					const text = fs.readFileSync(full, "utf8");
					if (/TestHarness|land-test|vendor\/mocha/.test(text)) {
						hits.push(path.relative(sky, full));
					}
				}
			}
		};
		walk(sourceRoot);
		assert.deepEqual(hits, []);
	},
);

await check(
	"harness file list includes every browser asset (Rest Harness.rs staging plan)",
	async () => {
		const { HARNESS_FILES, missingHarnessFiles } = await import(
			pathToFileURL(path.join(repo, "Script/Test/lib/browser-server.mjs"))
				.href
		);
		for (const relative of HARNESS_FILES) {
			assert.ok(
				fs.existsSync(path.join(here, ...relative.split("/"))),
				`${relative} exists in the harness source`,
			);
		}
		assert.ok(HARNESS_FILES.includes("vendor/mocha.js"));
		assert.ok(HARNESS_FILES.includes("vendor/sinon-test-es.js"));
		assert.equal(HARNESS_FILES.includes("selftest.mjs"), false);
		assert.equal(HARNESS_FILES.includes("README.md"), false);
		const missing = missingHarnessFiles(path.join(tmp, "vs"));
		assert.equal(missing.length, HARNESS_FILES.length);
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
