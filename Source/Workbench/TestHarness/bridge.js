// # Land test bridge: globalThis.__LAND_TEST__ in the workbench main world
//
// Contract:
// - Loaded by the DebugREPL driver with one `eval` (the workbench page must be
//   ready; the bundle CSP allows `'self'` scripts and same-origin frames).
//   DebugREPL compiles `<js>` as an async-function body, so a value needs an
//   explicit `return` (a bare expression statement yields `undefined: true`):
//     eval return import('/Static/Application/vs/land-test/bridge.js').then(() => typeof globalThis.__LAND_TEST__?.run)
//   The reply's `value` is `"function"` when the harness was staged and loaded.
//   One-shot form without a separate bootstrap:
//     eval return import('/Static/Application/vs/land-test/bridge.js').then(m => m.run('vs/base/test/common/strings.test'))
// - `run(module, opts) -> Promise<Report>`: creates a fresh same-origin iframe
//   at `vs/land-test/harness.html` (clean realm, fresh Mocha instance, fresh
//   module cache), calls the runner in that frame with `opts`, removes the
//   iframe, and resolves with the JSON report. It never rejects: an invalid
//   module id, a missing harness, a blocked frame or a timeout resolves with
//   `state: "errored"` and `error` naming the cause. `opts`: `{ grep?,
//   case_timeout_ms?, timeout_ms?, include_tests? }`; `timeout_ms` defaults to
//   60000 and bounds the whole run. The workbench's product/package JSON
//   globals are forwarded to the fresh realm when present.
// - `inventory() -> Promise<Manifest>`: fetches `vs/land-test/manifest.json`
//   (written by Rest's test stage) and caches it.
// - `last() -> Report | null`: the last report produced by `run`.
// - Also exported as ES module named exports and as the default export.
//
// Limits:
// - The bridge must be loaded from the same origin as the workbench page, and
//   the page CSP must allow `frame-src 'self'` and `script-src 'self'`. Bundled
//   Land workbench HTML allows both; the stock VS Code HTML used by Embedded
//   restricts `connect-src` (see the plan's package matrix).
// - One iframe per run; runs are sequential per driver call. A timed-out run
//   has its iframe removed, but its in-page promise may still settle later and
//   is ignored.
// - Does not modify workbench state, dispatch commands or touch the REPL;
//   integration assertions use the REPL's `call`/`extensions`/`alerts` forms.
//
// Because: the DebugREPL `eval` is a request/response bridge into the page;
// this module turns it into a test-run API without shipping any harness in a
// default (non-test-mode) build.

const BASE = new URL("./", import.meta.url).href; // .../Static/Application/vs/land-test/

const state = { inventory: null, last: null, seq: 0 };

function timeoutOf(opts) {

	const number = Number(opts && opts.timeout_ms);

	return Number.isFinite(number) && number > 0 ? number : 60000;
}

function withTimeout(promise, ms, message) {

	let timer = null;

	const timeout = new Promise((_, reject) => {
		timer = setTimeout(() => reject(new Error(message)), ms);
	});

	return Promise.race([promise, timeout]).finally(() => {
		if (timer !== null) {
			clearTimeout(timer);
		}
	});
}

function errorReport(module, error, started) {

	return {
		duration_ms: Math.max(0, Date.now() - started),

		error: String((error && error.stack) || error),

		failed: 0,

		failures: [],

		filtered: 0,

		host: "workbench-iframe",

		layer: ((moduleID) => {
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
		})(String(module)),

		module: String(module),

		passed: 0,

		pending: 0,

		schema: 1,

		state: "errored",
	};
}

/**
 * Runs one upstream test module in a fresh same-origin harness iframe.
 * Never rejects for a failing test, a harness error or a timeout.
 */
export async function run(module, opts = {}) {

	const started = Date.now();

	const limit = timeoutOf(opts);

	let frame = null;

	try {
		if (
			typeof document === "undefined" ||
			!(document.body || document.documentElement)
		) {
			throw new Error("no document: the workbench page is not available");
		}

		const clean = String(module ?? "").replace(/\.js$/, "");

		if (
			!/^vs\/[A-Za-z0-9_@./-]+$/.test(clean) ||
			clean
				.split("/")
				.some((each) => each === "" || each === "." || each === "..")
		) {
			throw new TypeError(
				`invalid module id ${JSON.stringify(module)}: expected vs/.../test/... without ..`,
			);
		}

		frame = document.createElement("iframe");

		frame.setAttribute("data-land-test", "harness");

		frame.style.cssText =
			"position:fixed;left:-10000px;top:0;width:1280px;height:1024px;border:0;visibility:hidden";

		const nonce = `${Date.now().toString(36)}-${++state.seq}`;

		const loaded = new Promise((resolve, reject) => {
			frame.addEventListener("load", () => resolve(), { once: true });

			frame.addEventListener(
				"error",

				() =>
					reject(
						new Error(
							`harness iframe failed to load: ${BASE}harness.html`,
						),
					),

				{ once: true },
			);
		});

		frame.src = `${BASE}harness.html?run=${encodeURIComponent(nonce)}`;

		(document.body || document.documentElement).appendChild(frame);

		const loadLimit = Math.min(limit, 15000);

		await withTimeout(
			loaded,

			loadLimit,

			`timeout after ${loadLimit}ms waiting for ${BASE}harness.html to load (is vs/land-test staged? was Rest run with LandTestMode=1?)`,
		);

		const runner =
			frame.contentWindow && frame.contentWindow.__LAND_TEST_RUN__;

		if (typeof runner !== "function") {
			throw new Error(
				"harness loaded but did not define __LAND_TEST_RUN__ (staged vs/land-test is incomplete or stale)",
			);
		}

		const report = await withTimeout(
			Promise.resolve().then(() => {
				/** @type {Record<string, unknown>} */
				const runnerOptions = { ...opts, nonce };

				const product = globalThis._VSCODE_PRODUCT_JSON;

				const packageJSON = globalThis._VSCODE_PACKAGE_JSON;

				// The iframe is a new realm; hand it the workbench's
				// metadata so product.ts sees the same configuration.
				if (
					product &&
					typeof product === "object" &&
					packageJSON &&
					typeof packageJSON === "object"
				) {
					runnerOptions.env = {
						package: packageJSON,
						product,
					};
				}

				return runner(clean, runnerOptions);
			}),

			limit,

			`timeout after ${limit}ms waiting for module ${clean} to run`,
		);

		state.last = report;

		return report;
	} catch (error) {
		const report = errorReport(module, error, started);

		state.last = report;

		return report;
	} finally {
		if (frame && frame.parentNode) {
			frame.parentNode.removeChild(frame);
		}
	}
}

/**
 * Reads the staged manifest written by Rest's test stage.
 */
export async function inventory() {

	if (state.inventory) {
		return state.inventory;
	}

	const response = await fetch(`${BASE}manifest.json`, { cache: "no-store" });

	if (!response.ok) {
		throw new Error(
			`manifest.json not available (${response.status}); run Rest Server with LandTestMode=1`,
		);
	}

	state.inventory = await response.json();

	return state.inventory;
}

/** The last report produced by run(), or null. */
export function last() {

	return state.last;
}

globalThis.__LAND_TEST__ = { inventory, last, run };

export default globalThis.__LAND_TEST__;
