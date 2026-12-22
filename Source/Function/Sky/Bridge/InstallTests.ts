import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { TauriInvoke } from "../../Polyfill/Tauri.js";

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
 * - When `globalThis.__CEL_SERVICES__.TestService` exists, registers each controller id once with an `ITestController` adapter whose `runTests`/`startContinuousRun`/`refreshTests`/`syncTests`/`configureRunProfile`/`expandTest`/`getRelatedCode` call Cocoon reverse routes `test.runTests`, `test.startContinuousRun`, `test.refreshTests`, `test.syncTests`, `test.configureRunProfile`, `test.expandTest` and `test.getRelatedCode`, and forwards `onTestRunStarted`, `onTestRunEnded` and `onTestResult` calls when those optional methods exist.
 * - Long-polls `test.poll` (`cocoon:request`) for controller registrations/unregistrations, run-profile publish/update/remove and `publishDiff` batches captured by Cocoon's `Protocol/Relay`; diffs are revived (URI via `__CEL_SERVICES__.URI`, ranges via a minimal `RevivedRange`) and passed to `ITestService.publishDiff(controllerId, diff)`. Profiles are registered through the `ITestService` implementation's `testProfiles` service (`addProfile`/`updateProfile`/`removeProfile`) because `ITestProfileService` is not exposed on `__CEL_SERVICES__`. The optional `sky://tests/diff` channel does the same for direct Mountain emitters.
 * - `sky://test/registered` stays a `cel:test:registered` DOM relay in `InstallFanOut`; this installer does not register it a second time.
 * - `MUST NOT` throw when the service or a method is missing; failures are swallowed and the gap is logged once through `ToMountain`.
 *
 * ## Limits
 *
 * - Does not render a Testing panel by itself; without `TestService` the events are DOM-only.
 * - Does not create or persist test controllers or runs in Mountain; it mirrors Cocoon's notifications and registers a controller adapter with the workbench.
 * - Test run results (`ITestResultService`) are not exposed on `__CEL_SERVICES__`: `$startedExtensionTestRun`/`$applyTestRunUpdates`/`$finishedExtensionTestRun` and coverage notifications are not applied, so the workbench creates and completes a live result but per-test states, messages and output stay empty. Profile wiring depends on the compiled `TestService.testProfiles` property; when that internal property is absent, no profiles are registered and the workbench cannot resolve a default profile to run.
 */

type Handler = (Payload: any) => void;

/** Controller ids already handed to the workbench `ITestService`. */
const RegisteredControllers = new Map<string, any>();

/** Controller adapter instances keyed by controller id (for profile wiring). */
const RegisteredAdapters = new Map<string, any>();

// ---- Cocoon reverse helpers ----
//
// The ext host's `MainThreadTestingShape` calls are captured by Cocoon's
// `Protocol/Relay` and queued for `test.poll`; the controller adapter below
// turns workbench run/refresh/sync requests into `cocoon:request` calls and
// applies published test diffs to the workbench `ITestService`.

const CocoonRequest = async (
	Method: string,

	Payload: unknown,
): Promise<any> => {

	try {
		const Call = TauriInvoke();

		if (!Call) return undefined;

		return await Call("MountainIPCInvoke", {
			method: "cocoon:request",

			params: [Method, Payload],
		});
	} catch {
		return undefined;
	}
};

/** Revive a serialized URI component into the workbench URI object. */
const ReviveUri = (Value: any): any => {
	if (!Value) return undefined;

	const URI = (globalThis as any).__CEL_SERVICES__?.URI;

	try {
		if (typeof Value === "string") {
			return typeof URI?.parse === "function" ? URI.parse(Value) : Value;
		}

		if (typeof URI?.revive === "function") return URI.revive(Value);

		if (typeof URI?.from === "function") return URI.from(Value);
	} catch {
		/* fall back to the raw value */
	}

	return Value;
};

/**
 * Minimal `IRange` implementation for revived test items. The workbench
 * `Range` class is not exposed on `__CEL_SERVICES__`, and test decorations call
 * `getStartPosition`/`isEmpty` on `item.range` directly.
 */
class RevivedRange {

	constructor(
		public startLineNumber: number,

		public startColumn: number,

		public endLineNumber: number,

		public endColumn: number,
	) {}

	toJSON(): any {
		return {
			endColumn: this.endColumn,

			endLineNumber: this.endLineNumber,

			startColumn: this.startColumn,

			startLineNumber: this.startLineNumber,
		};
	}

	getStartPosition(): { lineNumber: number; column: number } {
		return { column: this.startColumn, lineNumber: this.startLineNumber };
	}

	getEndPosition(): { lineNumber: number; column: number } {
		return { column: this.endColumn, lineNumber: this.endLineNumber };
	}

	isEmpty(): boolean {
		return (
			this.startLineNumber === this.endLineNumber &&
			this.startColumn === this.endColumn
		);
	}

	setStartPosition(Line: number, Column: number): RevivedRange {
		return new RevivedRange(
			Line,
			Column,
			this.endLineNumber,
			this.endColumn,
		);
	}

	setEndPosition(Line: number, Column: number): RevivedRange {
		return new RevivedRange(
			this.startLineNumber,
			this.startColumn,
			Line,
			Column,
		);
	}
}

/** Revive one serialized `IRange`. */
const ReviveRange = (Value: any): any => {
	if (!Value || typeof Value !== "object") return null;

	if (
		typeof Value.startLineNumber !== "number" ||
		typeof Value.startColumn !== "number" ||
		typeof Value.endLineNumber !== "number" ||
		typeof Value.endColumn !== "number"
	) {
		return null;
	}

	return new RevivedRange(
		Value.startLineNumber,

		Value.startColumn,

		Value.endLineNumber,

		Value.endColumn,
	);
};

/** Revive one serialized `ITestItem`. */
const ReviveTestItem = (Value: any): any => {
	const Item = Value && typeof Value === "object" ? Value : {};

	return {
		busy: Item.busy,

		children: undefined,

		description: Item.description,

		error: Item.error,

		extId: Item.extId,

		label: Item.label,

		range: Item.range ? ReviveRange(Item.range) : null,

		sortText: Item.sortText,

		tags: Item.tags,

		uri: ReviveUri(Item.uri),
	};
};

/** Revive one serialized `InternalTestItem`. */
const ReviveInternalTestItem = (Value: any): any => {
	const Item = ReviveTestItem(Value?.item);

	const ExtId = String(Item.extId ?? "");

	const Delimiter = ExtId.indexOf("\u0000");

	return {
		controllerId:
			Delimiter === -1 ? ExtId : ExtId.slice(0, Delimiter),

		expand: typeof Value?.expand === "number" ? Value.expand : 0,

		item: Item,
	};
};

/** Revive one serialized `ITestItemUpdate`. */
const ReviveTestItemUpdate = (Value: any): any => {
	const Patch = Value?.item;

	let Item: any;

	if (Patch && typeof Patch === "object") {
		Item = { ...Patch };

		if (Patch.range !== undefined) {
			Item.range = Patch.range ? ReviveRange(Patch.range) : null;
		}
	}

	return {
		expand: Value?.expand,

		extId: Value?.extId,

		item: Item,
	};
};

/** Revive one serialized `TestsDiffOp`. */
const ReviveDiffOp = (Value: any): any => {
	if (!Value || typeof Value !== "object") return Value;

	if (Value.op === 0) {
		return {
			item: ReviveInternalTestItem(Value.item),

			op: 0,
		};
	}

	if (Value.op === 1) {
		return {
			item: ReviveTestItemUpdate(Value.item),

			op: 1,
		};
	}

	if (Value.op === 2) {
		return {
			docv: Value.docv,

			op: 2,

			uri: ReviveUri(Value.uri),
		};
	}

	return Value;
};

/** Register one controller adapter with the workbench `ITestService`. */
const RegisterController = (
	ID: string,

	Label: string,

	Capabilities?: number,
): void => {

	const Svc = GetTestService();

	if (!Svc) return;

	if (!ID || RegisteredControllers.has(ID)) return;

	if (typeof Svc.registerTestController !== "function") return;

	try {
		const Controller = BuildTestController(ID, Label, Capabilities);

		const Disposable = Svc.registerTestController(
			ID,

			Controller,
		);

		RegisteredControllers.set(ID, Disposable);

		RegisteredAdapters.set(ID, Controller);
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Tests] RegisterController failed: ${String(Error)}`,
		);
	}
};

/** Register one ext-host test run profile with the workbench profile service. */
const RegisterTestProfile = (Profile: any): void => {

	const Svc = GetTestService();

	const Profiles = Svc?.testProfiles;

	if (!Profiles || typeof Profiles.addProfile !== "function") return;

	const ControllerId = String(Profile?.controllerId ?? "");

	const Controller = RegisteredAdapters.get(ControllerId);

	if (!Controller) return;

	try {
		Profiles.addProfile(Controller, Profile);
	} catch {
		/* profile shape may be incomplete */
	}
};

/** Remove one (or every) test run profile for a controller. */
const RemoveTestProfile = (
	ControllerId: string,

	ProfileId?: string | number,
): void => {

	const Svc = GetTestService();

	const Profiles = Svc?.testProfiles;

	if (!Profiles || typeof Profiles.removeProfile !== "function") return;

	try {
		Profiles.removeProfile(ControllerId, ProfileId);
	} catch {
		/* profile service may not know the controller */
	}
};

/** Update one test run profile configuration. */
const UpdateTestProfile = (
	ControllerId: string,

	ProfileId: string | number,

	Update: any,
): void => {

	const Svc = GetTestService();

	const Profiles = Svc?.testProfiles;

	if (!Profiles || typeof Profiles.updateProfile !== "function") return;

	try {
		Profiles.updateProfile(ControllerId, ProfileId, Update ?? {});
	} catch {
		/* profile service may not know the profile */
	}
};

/** Publish one ext-host test diff batch to the workbench `ITestService`. */
const PublishTestDiff = (ControllerId: string, Diff: unknown): void => {

	const Svc = GetTestService();

	if (
		!Svc ||
		typeof Svc.publishDiff !== "function" ||
		!Array.isArray(Diff)
	) {
		return;
	}

	try {
		Svc.publishDiff(
			ControllerId,

			Diff.map(ReviveDiffOp),
		);
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Tests] PublishTestDiff failed: ${String(Error)}`,
		);
	}
};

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
const BuildTestController = (
	ID: string,

	Label: string,

	Capabilities?: number,
) => ({
	capabilities: MakeReadonlyObservable(
		typeof Capabilities === "number" && Number.isFinite(Capabilities)
			? Capabilities
			: 2 /* Refresh */ | 4 /* CodeRelatedToTest */,
	),

	configureRunProfile: async (ProfileID: string) => {
		await CocoonRequest("test.configureRunProfile", {
			controllerId: ID,

			profileId: ProfileID,
		});
	},

	expandTest: async (TestID: string, Levels: number) => {
		await CocoonRequest("test.expandTest", {
			levels: Number.isFinite(Levels) ? Levels : -1,

			testId: TestID,
		});
	},

	getRelatedCode: async (TestID: string, _Token: unknown) => {
		const Result = await CocoonRequest("test.getRelatedCode", {
			testId: TestID,
		});

		return (Array.isArray(Result) ? Result : [])
			.map((Location: any) => ({
				range: Location?.range
					? ReviveRange(Location.range)
					: undefined,

				uri: ReviveUri(Location?.uri),
			}))
			.filter((Location: any) => !!Location.uri);
	},

	id: ID,

	label: MakeReadonlyObservable(Label || ID),

	refreshTests: async (_Token: unknown) => {
		await CocoonRequest("test.refreshTests", {
			controllerId: ID,
		});
	},

	runTests: async (Requests: unknown, _Token: unknown) => {
		const Reqs = Array.isArray(Requests) ? Requests : [];

		const Result = await CocoonRequest("test.runTests", {
			requests: Reqs,
		});

		return Array.isArray(Result)
			? Result
			: Reqs.map(() => ({}) as { error?: string });
	},

	startContinuousRun: async (Requests: unknown, _Token: unknown) => {
		const Reqs = Array.isArray(Requests) ? Requests : [];

		const Result = await CocoonRequest("test.startContinuousRun", {
			requests: Reqs,
		});

		return Array.isArray(Result)
			? Result
			: Reqs.map(() => ({}) as { error?: string });
	},

	syncTests: async () => {
		await CocoonRequest("test.syncTests", { controllerId: ID });
	},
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

		RegisterController(
			ID,

			String(label ?? Payload?.Label ?? ID),

			typeof (Payload?.capabilities ?? Payload?.Capabilities) ===
				"number"
				? (Payload?.capabilities ?? Payload?.Capabilities)
				: undefined,
		);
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

	// Long-poll Cocoon for test controller/diff events captured from the ext
	// host's `MainThreadTestingShape` calls. A failed poll backs off before
	// retrying so a disconnected bridge does not spin.
	const StartTestPolling = (): void => {

		let Running = false;

		const Poll = async (): Promise<void> => {
			if (Running) return;

			Running = true;

			for (;;) {
				let Response: any;

				try {
					Response = await CocoonRequest("test.poll", {
						timeoutMs: 15000,
					});
				} catch {
					Response = undefined;
				}

				if (Response && Array.isArray(Response.events)) {
					for (const Event of Response.events) {
						try {
							if (Event?.kind === "controller") {
								RegisterController(
									String(Event.controllerId ?? ""),

									String(
										Event.label ??
											Event.controllerId ??
											"",
									),

									typeof Event.capabilities === "number"
										? Event.capabilities
										: undefined,
								);
							} else if (
								Event?.kind === "unregister-controller"
							) {
								const ID = String(Event.controllerId ?? "");

								const Disposable =
									RegisteredControllers.get(ID);

								RegisteredControllers.delete(ID);

								RegisteredAdapters.delete(ID);

								RemoveTestProfile(ID);

								try {
									Disposable?.dispose?.();
								} catch {
									/* controller already disposed */
								}
							} else if (Event?.kind === "diff") {
								PublishTestDiff(
									String(Event.controllerId ?? ""),

									Event.diff,
								);
							} else if (Event?.kind === "profile") {
								RegisterTestProfile(Event.profile);
							} else if (Event?.kind === "remove-profile") {
								RemoveTestProfile(
									String(Event.controllerId ?? ""),

									Event.profileId,
								);
							} else if (Event?.kind === "update-profile") {
								UpdateTestProfile(
									String(Event.controllerId ?? ""),

									Event.profileId,

									Event.update,
								);
							}
						} catch {
							/* one bad event must not kill the poll loop */
						}
					}

					continue;
				}

				await new Promise((Resolve) => setTimeout(Resolve, 500));
			}
		};

		void Poll();
	};

	if (typeof TauriInvoke() === "function") {
		StartTestPolling();
	} else {
		// Tauri globals may appear after this installer runs; retry briefly.
		let Attempts = 0;

		const WaitForTauri = (): void => {
			if (typeof TauriInvoke() === "function") {
				StartTestPolling();

				return;
			}

			Attempts += 1;

			if (Attempts < 40) setTimeout(WaitForTauri, 500);
		};

		setTimeout(WaitForTauri, 500);
	}

	await Register("sky://tests/diff", (Payload: any) => {
		const ControllerId = String(
			Payload?.controllerId ??
				Payload?.controllerIdentifier ??
				Payload?.ControllerIdentifier ??
				"",
		);

		const Diff = Payload?.diff ?? Payload?.Diff;

		if (ControllerId && Array.isArray(Diff)) {
			PublishTestDiff(ControllerId, Diff);
		}
	});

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
