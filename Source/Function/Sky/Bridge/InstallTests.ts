import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { ToMountain } from "./Diagnostic.js";

import { Relay } from "./Relay.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests.ts: test-controller lifecycle bridge from Mountain to the workbench Testing panel
 *
 * @module Sky/Bridge/InstallTests
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: probes `ITestService` at install and registers handlers for `sky://tests/controller-created`, `run-started`, `run-ended` and `result`.
 * - `MUST` relay every payload as a `cel:tests:*` DOM `CustomEvent`.
 * - When `globalThis.__CEL_SERVICES__.TestService` exists, forwards `registerTestController`, `onTestRunStarted`, `onTestRunEnded` and `onTestResult` calls to it.
 * - `MUST NOT` throw when the service or a method is missing; failures are swallowed and the gap is logged once through `ToMountain`.
 *
 * ## Limits
 *
 * - Does not render a Testing panel by itself; without `TestService` the events are DOM-only.
 * - Does not create or persist test controllers or runs; it mirrors Cocoon's notifications.
 */

type Handler = (Payload: any) => void;

/**
 * Check whether `ITestService` is available. Returns the service
 * object or `null` so callers can gracefully degrade.
 */
const GetTestService = (): any => {

	try {
		const Services = (globalThis as any).__CEL_SERVICES__;

		return Services?.TestService ?? null;
	} catch {
		return null;
	}
};

/**
 * Forward test lifecycle data to `ITestService` if available. Wraps
 * every method call in try/catch so one bad shape doesn't silence the
 * rest of the bridge.
 */
const ForwardToWorkbench = (Method: string, Args: any[]): void => {

	const Svc = GetTestService();

	if (!Svc) return;

	try {
		const MethodName = Svc[Method];

		if (typeof MethodName === "function") {
			MethodName.apply(Svc, Args);
		}
	} catch {
		/* swallow - service method may not exist or shape may differ */
	}
};

/**
 * A new TestController was created via `vscode.tests.createTestController(id, label)`.
 * Cocoon stores the controller state in `Context.ExtensionRegistry` and forwards
 * the creation notification so Sky can prepare the Testing panel.
 */
const HandleControllerCreated: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:controller-created", Payload);
	} catch {
		/* swallow */
	}

	const Svc = GetTestService();

	if (!Svc) {
		let Logged = false;

		try {
			Logged = !!(globalThis as any).__CEL_TESTS_GAP_LOGGED;
		} catch {
			/* use default false */
		}

		if (!Logged) {
			ToMountain(
				"sky-bridge",

				"[Sky:Tests] ITestService not exposed in __CEL_SERVICES__ - test lifecycle dispatched as cel:tests:* DOM events only (no Testing panel rendering)",
			);

			try {
				(globalThis as any).__CEL_TESTS_GAP_LOGGED = true;
			} catch {
				/* best effort */
			}
		}

		return;
	}

	try {
		const { controllerId, label } = Payload ?? {};

		if (typeof Svc.registerTestController === "function") {
			Svc.registerTestController(controllerId, label);
		}
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Tests] HandleControllerCreated failed: ${String(Error)}`,
		);
	}
};

/**
 * A TestRun has started. Extensions call `controller.createTestRun(request, name)`
 * which Cocoon forwards through Mountain → `sky://tests/run-started`.
 */
const HandleRunStarted: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:run-started", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestRunStarted", [Payload]);
};

/**
 * A TestRun has ended (`run.end()` called). Cocoon's `MakeTestRun.end()`
 * emits `tests.didChangeTestResults` with accumulated results.
 */
const HandleRunEnded: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:run-ended", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestRunEnded", [Payload]);
};

/**
 * Individual test result state change (passed/failed/errored/skipped/queued/started).
 * Extensions call `run.passed(item)`, `run.failed(item, message)`, etc. which Cocoon
 * accumulates in the run's Results map. Forwarded per-item so the Testing panel can
 * update tree node icons incrementally rather than waiting for `run.end()`.
 */
const HandleTestResult: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:result", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestResult", [Payload]);
};

/**
 * Probe `ITestService` availability at install time so the one-shot
 * gap log fires as early as possible (before any extension creates a
 * test controller).
 */
const ProbeTestService = (): void => {

	const Svc = GetTestService();

	if (Svc) {
		const Methods = Object.keys(Svc)
			.filter((K) => typeof Svc[K] === "function")
			.join(",");

		ToMountain(
			"cel-services",

			`TestService=object methods=${Methods || "(none)"}`,
		);
	}
};

/**
 * Register test-related channel handlers.
 *
 * Channels:
 *   - `sky://tests/controller-created` → new TestController created
 *   - `sky://tests/run-started`         → TestRun.begin() / run start
 *   - `sky://tests/run-ended`           → TestRun.end() with results
 *   - `sky://tests/result`              → per-item state change
 */
export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;
}): Promise<void> => {

	const { Register } = Dependencies;

	ProbeTestService();

	await Register(SkyEvent.TestsControllerCreated, HandleControllerCreated);

	await Register(SkyEvent.TestsRunStarted, HandleRunStarted);

	await Register(SkyEvent.TestsRunEnded, HandleRunEnded);

	await Register(SkyEvent.TestsResult, HandleTestResult);
};
