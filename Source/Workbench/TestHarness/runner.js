// # Land test harness runner: Mocha TDD subset + report builder
//
// Contract:
// - `run(moduleId, opts, deps) -> Promise<Report>`: installs the Mocha TDD
//   globals (`suite`, `suite.skip`, `test`, `test.skip`, `setup`, `teardown`,
//   `suiteSetup`, `suiteTeardown`), dynamically imports the compiled upstream
//   test module, executes its registered suites/tests and returns one JSON
//   report. It never throws for a failing test or a module that fails to
//   load: those become `state: "failed"` / `state: "errored"` in the report.
//   Only an invalid module id throws.
// - `opts`: `{ base?, nonce?, grep?, case_timeout_ms?, host? }`. `base`
//   defaults to two levels above this file (`<origin>/Static/Application/`);
//   `grep` is a substring filter on the full test title; `case_timeout_ms`
//   defaults to 5000.
// - `deps.importModule(url, moduleId)` overrides dynamic import (used by the
//   Node harness tests); the browser default is `(url) => import(url)`.
// - Report: `{schema:1, module, layer, host, state, passed, failed, pending,
//   filtered, duration_ms, failures:[{suite,title,full_title,message,stack}],
//   error}`.
// - `this` in a test/hook is a Mocha-like context: `timeout(ms)`, `skip()`,
//   `retries()`, `slow()`, `test {title, fullTitle()}`, `currentTest {state,
//   title, fullTitle()}`. A test may be synchronous, return a Promise, or take
//   a `done` callback. `this.skip()` marks the test pending, not failed.
//
// Limits:
// - A subset of Mocha TDD: no `suite.only`/`test.only` (they throw at
//   registration), no retries, no per-test `slow`; `this.timeout(ms)` arms the
//   timer when called before the test awaits, and a timeout does not adjust a
//   timer already running.
// - `suiteSetup` failure marks the suite's runnable tests failed with one
//   `(suiteSetup)` failure entry; `suiteTeardown` failures are reported as
//   `(suiteTeardown)` entries.
// - Hooks are inherited root-to-leaf for `setup` and leaf-to-root for
//   `teardown`; `suiteSetup`/`suiteTeardown` run for their own suite only.
// - `grep` filters before `pending` is counted: a skipped test whose full
//   title does not contain `grep` is counted as `filtered`, not `pending`.
// - Loaded by harness.html as an ES module in a same-origin iframe; it also
//   attaches `globalThis.__LAND_TEST_RUN__`. Node tests import `run` directly.
//
// Because: the upstream tests are Mocha TDD files; running them without a
// browser test runner or CDP needs only these globals and one report shape.

const SCHEMA = 1;

const TDD_NAMES = [
	"suite",

	"suiteSetup",

	"suiteTeardown",

	"setup",

	"teardown",

	"test",
];

const SKIP = Symbol.for("land.test.skip");

/** The upstream layer of a module id: common | browser | node | electron | unknown. */
export function layerOf(moduleId) {

	const segments = String(moduleId).split("/");

	const index = segments.indexOf("test");

	const next = index >= 0 ? (segments[index + 1] ?? "") : "";

	if (next === "common" || next === "browser" || next === "node") {
		return next;
	}

	if (next.startsWith("electron")) {
		return "electron";
	}

	return "unknown";
}

/** Validates a module id and returns it without a trailing `.js`. */
export function normaliseModule(moduleId) {

	if (typeof moduleId !== "string") {
		throw new TypeError("module must be a string");
	}

	let module = moduleId.trim().replace(/^\/+/, "");

	if (module.endsWith(".js")) {
		module = module.slice(0, -3);
	}

	const segments = module.split("/");

	if (
		!/^vs\/[A-Za-z0-9_@./-]+$/.test(module) ||
		segments.some((each) => each === "" || each === "." || each === "..")
	) {
		throw new TypeError(
			`invalid module id ${JSON.stringify(moduleId)}: expected vs/.../test/... without ..`,
		);
	}

	return module;
}

/** The base URL the compiled `vs` tree is served from. */
function defaultBase() {

	try {
		return new URL("../../", import.meta.url).href;
	} catch {
		return "/Static/Application/";
	}
}

/** The URL a compiled test module is imported from, cache-busted by nonce. */
export function moduleUrl(module, opts = {}) {

	const base = opts.base || defaultBase();

	const nonce =
		opts.nonce ||
		`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

	return `${base}${module}.js?run=${encodeURIComponent(nonce)}`;
}

function skipError() {

	const error = new Error("pending");

	error[SKIP] = true;

	return error;
}

function isSkip(error) {

	return Boolean(error && error[SKIP]);
}

function positive(value) {

	const number = Number(value);

	return Number.isFinite(number) && number > 0 ? number : null;
}

function now() {

	return typeof performance !== "undefined" &&
		typeof performance.now === "function"
		? performance.now()

		: Date.now();
}

function messageOf(error) {

	return error instanceof Error ? error.message : String(error);
}

function stackOf(error) {

	return error instanceof Error && error.stack ? String(error.stack) : "";
}

function describe(error) {

	if (error instanceof Error) {
		return error.stack || `${error.name}: ${error.message}`;
	}

	return String(error);
}

function saveGlobals() {

	const saved = {};

	for (const name of TDD_NAMES) {
		saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
	}

	return saved;
}

function restoreGlobals(saved) {

	for (const name of TDD_NAMES) {
		if (saved[name]) {
			Object.defineProperty(globalThis, name, saved[name]);
		} else {
			delete globalThis[name];
		}
	}
}

function createSuite(title, parent) {

	return {
		items: [],

		parent,

		pending: false,

		setup: [],

		suiteSetup: [],

		suiteTeardown: [],

		teardown: [],

		title,

		type: "suite",
	};
}

function suiteFullTitle(suite) {

	const titles = [];

	for (let each = suite; each && each.parent; each = each.parent) {
		titles.unshift(each.title);
	}

	return titles.join(" ");
}

function fullTitleOf(suite, title) {

	const prefix = suiteFullTitle(suite);

	return prefix ? `${prefix} ${title}` : title;
}

function chainOf(suite) {

	const chain = [];

	for (let each = suite; each; each = each.parent) {
		chain.unshift(each);
	}

	return chain;
}

function makeContext(env, state, testTitle, fullTitle) {

	const context = {
		timeout(ms) {
			return context;
		},

		slow() {
			return context;
		},

		retries() {
			return context;
		},

		skip() {
			throw skipError();
		},

		test:
			testTitle === undefined
				? undefined
				: { fullTitle: () => fullTitle, title: testTitle },

		currentTest: state,
	};

	return context;
}

/**
 * Calls a test or hook with a Mocha-like `this`, awaiting a returned promise
 * or a `done` callback, bounded by `timeoutMs` (or `this.timeout(ms)`).
 */
function invoke(fn, context, timeoutMs) {

	return new Promise((resolve, reject) => {
		let settled = false;

		let timer = null;

		const finish = (error) => {
			if (settled) {
				return;
			}

			settled = true;

			if (timer !== null) {
				clearTimeout(timer);
			}

			if (error) {
				reject(error);
			} else {
				resolve();
			}
		};

		const arm = (ms) => {
			if (timer !== null) {
				clearTimeout(timer);
			}

			const limit = positive(ms) ?? timeoutMs;

			timer = setTimeout(
				() => finish(new Error(`timeout of ${limit}ms exceeded`)),

				limit,
			);
		};

		context.timeout = (ms) => {
			arm(Number(ms));

			return context;
		};

		arm(timeoutMs);

		try {
			if (fn.length >= 1) {
				fn.call(context, (error) =>
					finish(
						error
							? error instanceof Error
								? error
								: new Error(String(error))
							: undefined,
					),
				);
			} else {
				const result = fn.call(context);

				if (result && typeof result.then === "function") {
					result.then(
						() => finish(),

						(error) =>
							finish(
								error ??
									new Error(
										"test rejected with a falsy reason",
									),
							),
					);
				} else {
					finish();
				}
			}
		} catch (error) {
			finish(error ?? new Error("thrown falsy value"));
		}
	});
}

async function runHook(hook, state, env) {

	const context = makeContext(env, state, undefined, undefined);

	await invoke(hook.fn, context, env.caseTimeout);
}

function installTdd(root) {

	let current = root;

	const registerSuite = (title, fn, pending) => {
		const parent = current;

		const child = createSuite(String(title), parent);

		child.pending = pending;

		parent.items.push(child);

		if (typeof fn === "function") {
			current = child;

			try {
				// Mocha's suite callback has `this` with timeout/retries/slow.
				fn.call({ timeout() {}, retries() {}, slow() {} });
			} finally {
				current = parent;
			}
		}
	};

	const suite = (title, fn) => registerSuite(title, fn, false);

	suite.skip = (title, fn) => registerSuite(title, fn, true);

	suite.only = () => {
		throw new Error("suite.only is not supported by the land-test runner");
	};

	const test = (title, fn) => {
		current.items.push({
			fn,
			pending: false,
			title: String(title),
			type: "test",
		});
	};

	test.skip = (title, fn) => {
		current.items.push({
			fn: typeof fn === "function" ? fn : () => {},
			pending: true,
			title: String(title),
			type: "test",
		});
	};

	test.only = () => {
		throw new Error("test.only is not supported by the land-test runner");
	};

	const hook = (kind) => (fn) => {
		current[kind].push({ fn });
	};

	Object.assign(globalThis, {
		setup: hook("setup"),
		suite,
		suiteSetup: hook("suiteSetup"),
		suiteTeardown: hook("suiteTeardown"),
		teardown: hook("teardown"),
		test,
	});
}

function markPending(suite, env) {

	for (const item of suite.items) {
		if (item.type === "suite") {
			markPending(item, env);

			continue;
		}

		if (env.grep && !fullTitleOf(suite, item.title).includes(env.grep)) {
			env.report.filtered += 1;

			continue;
		}

		env.report.pending += 1;
	}
}

function countRunnable(suite, grep) {

	let count = 0;

	for (const item of suite.items) {
		if (item.type === "suite") {
			count += countRunnable(item, grep);

			continue;
		}

		if (item.pending) {
			continue;
		}

		if (grep && !fullTitleOf(suite, item.title).includes(grep)) {
			continue;
		}

		count += 1;
	}

	return count;
}

async function runTest(suite, test, fullTitle, env) {

	const state = {
		fullTitle: () => fullTitle,

		state: "pending",

		title: test.title,
	};

	const chain = chainOf(suite);

	let failure = null;

	let skipped = false;

	for (const level of chain) {
		for (const hook of level.setup) {
			try {
				await runHook(hook, state, env);
			} catch (error) {
				if (isSkip(error)) {
					skipped = true;
				} else {
					failure = error;
				}

				break;
			}
		}

		if (failure || skipped) {
			break;
		}
	}

	if (!failure && !skipped) {
		const context = makeContext(env, state, test.title, fullTitle);

		try {
			await invoke(test.fn, context, env.caseTimeout);
		} catch (error) {
			if (isSkip(error)) {
				skipped = true;
			} else {
				failure = error;
			}
		}
	}

	state.state = failure ? "failed" : skipped ? "pending" : "passed";

	for (const level of chain.slice().reverse()) {
		for (const hook of level.teardown) {
			try {
				await runHook(hook, state, env);
			} catch (error) {
				if (isSkip(error)) {
					continue;
				}

				if (!failure) {
					failure = error;

					state.state = "failed";
				}
			}
		}
	}

	if (skipped) {
		env.report.pending += 1;

		return;
	}

	if (failure) {
		env.report.failed += 1;

		env.report.failures.push({
			full_title: fullTitle,
			message: messageOf(failure),
			stack: stackOf(failure),
			suite: suiteFullTitle(suite),
			title: test.title,
		});
	} else {
		env.report.passed += 1;
	}
}

async function executeSuite(suite, env) {

	if (suite.pending) {
		markPending(suite, env);

		return;
	}

	let suiteFailure = null;

	for (const hook of suite.suiteSetup) {
		try {
			await runHook(hook, null, env);
		} catch (error) {
			if (!isSkip(error)) {
				suiteFailure = error;
			}

			break;
		}
	}

	if (suiteFailure) {
		env.report.failed += countRunnable(suite, env.grep);

		env.report.failures.push({
			full_title: `${suiteFullTitle(suite)} (suiteSetup)`.trim(),
			message: messageOf(suiteFailure),
			stack: stackOf(suiteFailure),
			suite: suiteFullTitle(suite),
			title: "(suiteSetup)",
		});
	} else {
		for (const item of suite.items) {
			if (item.type === "suite") {
				await executeSuite(item, env);

				continue;
			}

			if (item.pending) {
				env.report.pending += 1;

				continue;
			}

			const fullTitle = fullTitleOf(suite, item.title);

			if (env.grep && !fullTitle.includes(env.grep)) {
				env.report.filtered += 1;

				continue;
			}

			await runTest(suite, item, fullTitle, env);
		}
	}

	for (const hook of suite.suiteTeardown) {
		try {
			await runHook(hook, null, env);
		} catch (error) {
			if (!isSkip(error)) {
				env.report.failed += 1;

				env.report.failures.push({
					full_title:
						`${suiteFullTitle(suite)} (suiteTeardown)`.trim(),
					message: messageOf(error),
					stack: stackOf(error),
					suite: suiteFullTitle(suite),
					title: "(suiteTeardown)",
				});
			}
		}
	}
}

/**
 * Runs one compiled upstream test module and returns its report.
 */
export async function run(moduleId, opts = {}, deps = {}) {

	const started = now();

	const report = {
		duration_ms: 0,

		error: null,

		failed: 0,

		failures: [],

		filtered: 0,

		host: opts.host || "workbench-iframe",

		layer: "unknown",

		module: String(moduleId ?? ""),

		passed: 0,

		pending: 0,

		schema: SCHEMA,

		state: "passed",
	};

	const importModule = deps.importModule ?? ((url) => import(url));

	const saved = saveGlobals();

	try {
		const module = normaliseModule(moduleId);

		report.module = module;

		report.layer = layerOf(module);

		const root = createSuite("", null);

		installTdd(root);

		await importModule(moduleUrl(module, opts), module);

		restoreGlobals(saved);

		const env = {
			caseTimeout: positive(opts.case_timeout_ms) ?? 5000,

			grep:
				typeof opts.grep === "string" && opts.grep.length > 0
					? opts.grep
					: null,

			report,
		};

		await executeSuite(root, env);

		if (report.failed > 0) {
			report.state = "failed";
		}
	} catch (error) {
		report.state = "errored";

		report.error = describe(error);
	} finally {
		restoreGlobals(saved);

		report.duration_ms = Math.max(0, Math.round(now() - started));
	}

	return report;
}

if (typeof globalThis !== "undefined") {

	globalThis.__LAND_TEST_RUN__ = (moduleId, opts) => run(moduleId, opts);
}
