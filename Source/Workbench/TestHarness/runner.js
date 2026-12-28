// # Land test harness runner: real Mocha browser execution + report builder
//
// Contract:
// - `run(moduleID, opts, deps) -> Promise<Report>`: creates a fresh Mocha
//   instance (TDD interface, like upstream `test/unit/browser/renderer.html`),
//   emits Mocha's file lifecycle events around a dynamic import of the
//   compiled upstream test module, runs it, and returns one JSON report. It
//   never throws for a failing test or a module that fails to load: those
//   become `state: "failed"` / `state: "errored"` in the report. Only an
//   invalid module id throws from `normaliseModule`; `run` reports it as
//   errored.
// - `opts`: `{ base?, nonce?, grep?, case_timeout_ms?, timeout_ms?, timeout?,
//   host?, include_tests?, includeTests?, env? }`. `base` defaults to two
//   levels above this file (`<origin>/Static/Application/` or `/`); `grep`
//   uses Mocha's full-title grep semantics (plain text or `/regex/flags`);
//   `case_timeout_ms` (alias `timeout`) is Mocha's per-test timeout, default
//   5000; `timeout_ms` is only used by the bridge to bound the whole run.
//   `env` optionally supplies `{ product, package, fileRoot?, nlsMessages? }`
//   so the iframe does not need to fetch `env.json`.
// - `deps.Mocha` overrides the Mocha constructor (Node harness tests pass the
//   real `mocha` package); the browser default is the global `Mocha` loaded by
//   `harness.html` from `vendor/mocha.js`.
// - `deps.importModule(url, moduleID)` overrides dynamic import.
// - `deps.loadEnv()` overrides the host environment fetch.
// - Report: `{schema:1, module, layer, host, state, passed, failed, pending,
//   filtered, duration_ms, failures:[{type?, suite, title, full_title, message,
//   stack}], error, tests?}`. `tests` is present when `include_tests` is set.
//
// Host environment:
// - Before the module is imported, `loadHostEnvironment` applies
//   `_VSCODE_PRODUCT_JSON`, `_VSCODE_PACKAGE_JSON`, `_VSCODE_FILE_ROOT` (and
//   `_VSCODE_NLS_MESSAGES` when present). Sources, in order: `opts.env`,
//   `deps.loadEnv()`, `./env.json` (written/served by the browser lane), then
//   `../../product.json` / `../../package.json`; missing values fall back to
//   `{}`.
//
// Uncaught errors:
// - Window `error` / `unhandledrejection` events raised while the module runs
//   are captured. Mocha attributes errors thrown in a test to that test; any
//   uncaught error not already present in `failures` is appended as a
//   `type: "uncaught"` failure so a module cannot pass with a swallowed async
//   error. `Canceled` rejections are ignored like upstream renderer.html.
//
// Limits:
// - A module that never settles is bounded by Mocha's per-test timeout; the
//   bridge/standalone lane bounds the whole module run separately.
// - `filtered` is derived after the run: registered tests minus
//   passed/pending/failed tests; a failing hook is counted in `failed` but not
//   as a test.
// - Loaded by harness.html as an ES module in a same-origin iframe; it also
//   attaches `globalThis.__LAND_TEST_RUN__`. Node tests import `run` directly.
//
// Because: upstream tests are Mocha TDD files, so the harness runs real Mocha
// with the upstream renderer's host setup instead of emulating Mocha.

const TDD_NAMES = [
	"suite",

	"suiteSetup",

	"suiteTeardown",

	"setup",

	"teardown",

	"test",

	"run",
];

/** The upstream layer of a module id: common | browser | node | electron | unknown. */
export function layerOf(moduleID) {

	const segments = String(moduleID).split("/");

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
export function normaliseModule(moduleID) {

	if (typeof moduleID !== "string") {
		throw new TypeError("module must be a string");
	}

	let module = moduleID.trim().replace(/^\/+/, "");

	if (module.endsWith(".js")) {
		module = module.slice(0, -3);
	}

	const segments = module.split("/");

	if (
		!/^vs\/[A-Za-z0-9_@./-]+$/.test(module) ||
		segments.some((each) => each === "" || each === "." || each === "..")
	) {
		throw new TypeError(
			`invalid module id ${JSON.stringify(moduleID)}: expected vs/.../test/... without ..`,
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
export function moduleURL(module, opts = {}) {

	return `${opts.base || defaultBase()}${module}.js?run=${encodeURIComponent(
		opts.nonce ||
			`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
	)}`;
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

function describeParts(error) {

	if (error instanceof Error) {
		return {
			message: error.message,

			stack: error.stack ? String(error.stack) : "",
		};
	}

	if (error && typeof error === "object") {
		const message =
			typeof error.message === "string" ? error.message : String(error);

		return {
			message,

			stack: typeof error.stack === "string" ? error.stack : "",
		};
	}

	return { message: String(error), stack: "" };
}

function describe(error) {

	if (error instanceof Error) {
		return error.stack || `${error.name}: ${error.message}`;
	}

	if (error && typeof error === "object" && typeof error.stack === "string") {
		return error.stack;
	}

	return String(error);
}

function saveTdd() {

	const saved = {};

	for (const name of TDD_NAMES) {
		saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
	}

	return saved;
}

function restoreTdd(saved) {

	for (const name of TDD_NAMES) {
		if (saved[name]) {
			Object.defineProperty(globalThis, name, saved[name]);
		} else {
			delete globalThis[name];
		}
	}
}

const environment = { applied: false, promise: null };

function applyEnvironment(env) {

	const source = env && typeof env === "object" ? env : {};

	globalThis._VSCODE_PRODUCT_JSON =
		source.product && typeof source.product === "object"
			? source.product
			: {};

	globalThis._VSCODE_PACKAGE_JSON =
		source.package && typeof source.package === "object"
			? source.package
			: {};

	if (typeof source.fileRoot === "string" && source.fileRoot.length > 0) {
		globalThis._VSCODE_FILE_ROOT = source.fileRoot;
	}

	if (source.nlsMessages && typeof source.nlsMessages === "object") {
		globalThis._VSCODE_NLS_MESSAGES = source.nlsMessages;
	}

	environment.applied = true;
}

async function fetchJSON(url) {

	try {
		const response = await fetch(url, { cache: "no-store" });

		if (!response.ok) {
			return null;
		}

		return await response.json();
	} catch {
		return null;
	}
}

/**
 * Apply product/package JSON and file-root globals before a module imports
 * product code. See the file header for the source order.
 */
export async function loadHostEnvironment(opts = {}, deps = {}) {

	if (opts.env && typeof opts.env === "object") {
		applyEnvironment(opts.env);

		return;
	}

	if (typeof deps.loadEnv === "function") {
		applyEnvironment(await deps.loadEnv());

		return;
	}

	if (!environment.promise) {
		environment.promise = (async () => {
			// The standalone lane serves ./env.json next to runner.js.
			const local = await fetchJSON(
				new URL("./env.json", import.meta.url).href,
			);

			if (local && typeof local === "object") {
				return local;
			}

			// Tauri/workbench: product/package metadata may sit beside the
			// compiled tree (<out>/product.json, <out>/package.json).
			const [product, packageJSON] = await Promise.all([
				fetchJSON(new URL("../../product.json", import.meta.url).href),

				fetchJSON(new URL("../../package.json", import.meta.url).href),
			]);

			return {
				package: packageJSON ?? {},
				product: product ?? {},
			};
		})();
	}

	applyEnvironment(await environment.promise);
}

/** The active collector; Mocha instantiates the reporter synchronously. */
let activeCollector = null;

function createCollector(report, opts) {

	const includeTests = Boolean(opts.include_tests ?? opts.includeTests);

	const tests = [];

	const testEntries = new WeakMap();

	const passedTests = new WeakSet();

	const recordTest = (test, state) => {
		if (!includeTests) {
			return;
		}

		const existing = testEntries.get(test);

		const entry = existing ?? {
			durationMs: 0,

			state,

			title:
				typeof test.fullTitle === "function"
					? test.fullTitle()

					: String(test.title ?? ""),
		};

		entry.state = state;

		if (typeof test.duration === "number" && test.duration > 0) {
			entry.durationMs = test.duration;
		}

		if (!existing) {
			tests.push(entry);

			testEntries.set(test, entry);
		}
	};

	return {
		failedTests: 0,

		get tests() {
			return tests;
		},

		totalTests: 0,

		onFail(runnable, error) {
			const isHook = Boolean(runnable && runnable.type === "hook");

			const parts = describeParts(error);

			const fullTitle =
				runnable && typeof runnable.fullTitle === "function"
					? runnable.fullTitle()

					: String((runnable && runnable.title) ?? "unknown");

			const parent = runnable && runnable.parent;

			const suiteTitle =
				parent && typeof parent.fullTitle === "function"
					? parent.fullTitle()

					: "";

			if (!isHook && passedTests.has(runnable)) {
				// A test that passed and then failed in a hook is not a pass.
				report.passed = Math.max(0, report.passed - 1);

				passedTests.delete(runnable);
			}

			report.failed += 1;

			if (!isHook) {
				this.failedTests += 1;
			}

			const failure = {
				full_title: fullTitle,

				message: parts.message,

				stack: parts.stack,

				suite: suiteTitle,

				title: String((runnable && runnable.title) ?? fullTitle),

				type: isHook ? "hook" : "test",
			};

			report.failures.push(failure);

			if (!isHook) {
				recordTest(runnable, "failed");
			}
		},

		onPass(test) {
			if (!test || test.type === "hook") {
				return;
			}

			report.passed += 1;

			passedTests.add(test);

			recordTest(test, "passed");
		},

		onPending(test) {
			if (!test || test.type === "hook") {
				return;
			}

			report.pending += 1;

			recordTest(test, "pending");
		},
	};
}

/**
 * Mocha reporter constructor. Mocha calls `new Reporter(runner, options)`
 * synchronously inside `mocha.run`, before any test event fires.
 */
function LandReporter(runner) {

	const collector = activeCollector;

	if (!collector) {
		return;
	}

	runner.on("pass", (test) => collector.onPass(test));

	runner.on("pending", (test) => collector.onPending(test));

	runner.on("fail", (runnable, error) => collector.onFail(runnable, error));
}

function countTests(suite) {

	let count = Array.isArray(suite.tests) ? suite.tests.length : 0;

	for (const child of suite.suites ?? []) {
		count += countTests(child);
	}

	return count;
}

function countFiltered(suite, grep) {

	if (!(grep instanceof RegExp)) {
		return 0;
	}

	let filtered = 0;

	const visit = (current) => {
		for (const test of current.tests ?? []) {
			grep.lastIndex = 0;

			if (!grep.test(test.fullTitle())) {
				filtered += 1;
			}
		}

		for (const child of current.suites ?? []) {
			visit(child);
		}
	};

	visit(suite);

	return filtered;
}

/**
 * Runs one compiled upstream test module with real Mocha and returns its
 * report. Never rejects for a failing test or a load error.
 */
export async function run(moduleID, opts = {}, deps = {}) {

	const started = now();

	const report = {
		duration_ms: 0,

		error: null,

		failed: 0,

		failures: [],

		filtered: 0,

		host: opts.host || "workbench-iframe",

		layer: "unknown",

		module: String(moduleID ?? ""),

		passed: 0,

		pending: 0,

		schema: 1,

		state: "passed",
	};

	const saved = saveTdd();

	const uncaught = [];

	const onWindowError = (event) => {
		const error = event && (event.error ?? event.reason ?? event.message);

		const name = error && typeof error === "object" ? error.name : "";

		if (name === "Canceled") {
			return;
		}

		uncaught.push({ kind: "error", ...describeParts(error) });
	};

	const onUnhandledRejection = (event) => {
		const reason = event && event.reason;

		const name = reason && typeof reason === "object" ? reason.name : "";

		if (name === "Canceled") {
			return;
		}

		uncaught.push({
			kind: "unhandledrejection",
			...describeParts(reason),
		});
	};

	const hasWindow =
		typeof window !== "undefined" &&
		typeof window.addEventListener === "function";

	let collector = null;

	try {
		const module = normaliseModule(moduleID);

		report.module = module;

		report.layer = layerOf(module);

		const MochaConstructor = deps.Mocha ?? globalThis.Mocha;

		if (typeof MochaConstructor !== "function") {
			throw new Error(
				"Mocha browser build is not loaded: harness.html must load vendor/mocha.js before runner.js",
			);
		}

		await loadHostEnvironment(opts, deps);

		const timeout = positive(opts.case_timeout_ms ?? opts.timeout) ?? 5000;

		collector = createCollector(report, opts);

		activeCollector = collector;

		/** @type {Record<string, unknown>} */
		const mochaOptions = {
			color: false,

			failZero: false,

			reporter: LandReporter,

			timeout,

			ui: "tdd",
		};

		if (typeof opts.grep === "string" && opts.grep.length > 0) {
			mochaOptions.grep = opts.grep;
		}

		const mocha = new MochaConstructor(mochaOptions);

		const constants = MochaConstructor.Suite?.constants;

		if (!constants) {
			throw new Error(
				"Mocha browser build does not expose Mocha.Suite.constants",
			);
		}

		if (hasWindow) {
			window.addEventListener("error", onWindowError);

			window.addEventListener(
				"unhandledrejection",

				onUnhandledRejection,
			);
		}

		const importModule = deps.importModule ?? ((url) => import(url));

		// Mirror upstream renderer.html loadModules(): the TDD interface is
		// installed on globalThis by the pre-require file event, and the
		// module id becomes `test.file` for snapshot helpers.
		mocha.suite.emit(
			constants.EVENT_FILE_PRE_REQUIRE,

			globalThis,

			module,

			mocha,
		);

		const loaded = await importModule(moduleURL(module, opts), module);

		mocha.suite.emit(constants.EVENT_FILE_REQUIRE, loaded, module, mocha);

		mocha.suite.emit(
			constants.EVENT_FILE_POST_REQUIRE,

			globalThis,

			module,

			mocha,
		);

		restoreTdd(saved);

		// Rest's CSS rewrite calls _LOAD_CSS_WORKER during module evaluation;
		// wait for those stylesheets before running the tests.
		if (typeof globalThis.__LAND_TEST_CSS_IDLE__ === "function") {
			try {
				await globalThis.__LAND_TEST_CSS_IDLE__(5000);
			} catch {
				// CSS loading is best-effort; tests report real failures.
			}
		}

		collector.totalTests = countTests(mocha.suite);

		await new Promise((resolve, reject) => {
			try {
				mocha.run((failureCount) => resolve(failureCount));
			} catch (error) {
				reject(error);
			}
		});

		const knownMessages = new Set(
			report.failures.map((failure) => failure.message),
		);

		for (const item of uncaught) {
			if (knownMessages.has(item.message)) {
				continue;
			}

			report.failed += 1;

			report.failures.push({
				full_title: item.kind,
				message: item.message,
				stack: item.stack,
				suite: "",
				title: item.kind,
				type: "uncaught",
			});

			knownMessages.add(item.message);
		}

		if (uncaught.length > 0) {
			report.uncaught = uncaught;
		}

		report.filtered = countFiltered(mocha.suite, mocha.options.grep);

		report.state = report.failed > 0 ? "failed" : "passed";

		if (opts.include_tests ?? opts.includeTests) {
			report.tests = collector.tests.map((entry) => ({
				durationMs: entry.durationMs,
				state: entry.state,
				title: entry.title,
			}));
		}
	} catch (error) {
		report.state = "errored";

		report.error = describe(error);
	} finally {
		activeCollector = null;

		restoreTdd(saved);

		if (hasWindow) {
			window.removeEventListener("error", onWindowError);

			window.removeEventListener(
				"unhandledrejection",

				onUnhandledRejection,
			);
		}

		report.duration_ms = Math.max(0, Math.round(now() - started));
	}

	return report;
}

if (typeof globalThis !== "undefined") {

	globalThis.__LAND_TEST_RUN__ = (moduleID, opts) => run(moduleID, opts);
}
