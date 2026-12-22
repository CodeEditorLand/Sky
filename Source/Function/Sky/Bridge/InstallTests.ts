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
 * - `default(<Dependencies>) -> Promise<void>`: probes `ITestService` at install and registers handlers for `sky://tests/controller-created`, `run-started`, `run-ended` and `result`, plus Mountain's `sky://test/run-started` and `sky://test/run-status-changed` lifecycle relays.
 * - `MUST` relay every payload as a `cel:tests:*` (Vine notification channels) or `cel:test:*` (Mountain TestProvider channels) DOM `CustomEvent`.
 * - When `globalThis.__CEL_SERVICES__.TestService` exists, registers each controller id once with a minimal `ITestController` adapter (readonly label/capabilities observables plus no-op run/refresh methods) so the Testing panel can list it, and forwards `onTestRunStarted`, `onTestRunEnded` and `onTestResult` calls when those optional methods exist.
 * - `sky://test/registered` stays a `cel:test:registered` DOM relay in `InstallFanOut`; this installer does not register it a second time.
 * - `MUST NOT` throw when the service or a method is missing; failures are swallowed and the gap is logged once through `ToMountain`.
 *
 * ## Limits
 *
 * - Does not render a Testing panel by itself; without `TestService` the events are DOM-only.
 * - Does not create or persist test controllers or runs in Mountain; it mirrors Cocoon's notifications and registers a display-only controller adapter with the workbench.
 */

type Handler = (Payload: any) => void;

/** Controller ids already handed to the workbench `ITestService`. */
const RegisteredControllers = new Map<string, any>();

/** Minimal readonly observable shape the Testing panel reads with `.get()` / `.read()`. */
const MakeReadonlyObservable = <T>(Value: T) => ({
	get: () => Value,

	onDidChange: () => ({ dispose: () => {} }),

	read: () => Value,
});

/**
 * Build the minimal `ITestController` surface the workbench Testing panel
 * needs to list a controller. Test discovery and run execution stay in
 * Cocoon; this adapter intentionally exposes no items and no run profiles.
 */
const BuildTestController = (ID: string, Label: string) => ({
	capabilities: MakeReadonlyObservable(2 /* TestControllerCapability.Refresh */),

	configureRunProfile: async (_ProfileID: string) => {},

	expandTest: async (_TestID: string, _Levels: number) => {},

	getRelatedCode: async (_TestID: string, _Token: unknown) => [],

	id: ID,

	label: MakeReadonlyObservable(Label || ID),

	refreshTests: async (_Token: unknown) => {},

	runTests: async (_Requests: unknown, _Token: unknown) => {},

	startContinuousRun: async (_Requests: unknown, _Token: unknown) => {},

	syncTests: async () => {},
});

/**
 * Check whether `ITestService` is available. Returns the service
 * object or `null` so callers can gracefully degrade.
 */
const GetTestService = (): any => {

	try {
		return (globalThis as any).__CEL_SERVICES__?.TestService ?? null;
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

		const ID = String(controllerId ?? Payload?.ControllerIdentifier ?? "");

		if (!ID) return;

		if (
			typeof Svc.registerTestController === "function" &&
			!RegisteredControllers.has(ID)
		) {
			const Disposable = Svc.registerTestController(
				ID,

				BuildTestController(
					ID,

					String(label ?? Payload?.Label ?? ID),
				),
			);

			RegisteredControllers.set(ID, Disposable);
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
 * Mountain's `sky://test/run-started` (TestProvider.RunTests) carries
 * `{ ControllerIdentifier, RunIdentifier }`. Relay it so Sky-side test
 * mirrors can follow the run.
 */
const HandleTestProviderRunStarted: Handler = (Payload: any): void => {

	try {
		Relay("cel:test:run-started", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestRunStarted", [Payload]);
};

/**
 * Mountain's `sky://test/run-status-changed` carries
 * `{ RunIdentifier, Status }`; relay it for test-result mirrors.
 */
const HandleTestProviderRunStatusChanged: Handler = (Payload: any): void => {

	try {
		Relay("cel:test:run-status-changed", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestRunStatusChanged", [Payload]);
};

/**
 * Probe `ITestService` availability at install time so the one-shot
 * gap log fires as early as possible (before any extension creates a
 * test controller).
 */
const ProbeTestService = (): void => {

	const Svc = GetTestService();

	if (Svc) {
		ToMountain(
			"cel-services",

			`TestService=object methods=${
				Object.keys(Svc)
					.filter((K) => typeof Svc[K] === "function")
					.join(",") || "(none)"
			}`,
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
 *   - `sky://test/run-started`          → Mountain TestProvider run started
 *   - `sky://test/run-status-changed`   → Mountain TestProvider run status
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

	await Register(
		SkyEvent.TestRunStarted,

		HandleTestProviderRunStarted,
	);

	await Register(
		SkyEvent.TestRunStatusChanged,

		HandleTestProviderRunStatusChanged,
	);
};
