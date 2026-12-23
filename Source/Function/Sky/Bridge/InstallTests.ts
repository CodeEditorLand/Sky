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
 * - `default(<Dependencies>) -> Promise<void>`: probes `ITestService`, `ITestProfileService` and `ITestResultService` at install and registers handlers for `sky://tests/controller-created`, `run-started`, `run-updated`, `run-ended`, `task-started`, `task-finished`, `result`, `coverage`, `profile`, `profile-updated`, `profile-removed` and `diff`, plus Mountain's `sky://test/run-started` and `sky://test/run-status-changed` lifecycle relays.
 * - `MUST` relay every payload as a `cel:tests:*` (Vine notification channels) or `cel:test:*` (Mountain TestProvider channels) DOM `CustomEvent`.
 * - When `globalThis.__CEL_SERVICES__.TestService` exists, registers each controller id once with an `ITestController` adapter whose `runTests`/`startContinuousRun`/`refreshTests`/`syncTests`/`configureRunProfile`/`expandTest`/`getRelatedCode` call Cocoon reverse routes `test.runTests`, `test.startContinuousRun`, `test.refreshTests`, `test.syncTests`, `test.configureRunProfile`, `test.expandTest` and `test.getRelatedCode`, and forwards `onTestRunStarted`, `onTestRunEnded` and `onTestResult` calls when those optional methods exist.
 * - `refreshTests` prefers Mountain's `sky:test:refresh` IPC command (which runs `Testing::Trait::RefreshTestController`, records reverse state and reverse-calls Cocoon `test.refreshTests`) and falls back to the direct `cocoon:request` `test.refreshTests` route when no Tauri invoke is available.
 * - Run lifecycle: `sky://tests/run-started` creates a live result through `ITestResultService.createLiveResult` only when no result with that run id already exists (a workbench-initiated run already owns its result); `sky://tests/task-started`/`task-finished` add and complete tasks; `sky://tests/run-updated` applies the ordered ext-host updates (`tests`, `state`, `messages`, `output`) to the live result with revived URIs, ranges, messages and buffers; `sky://tests/run-ended` completes only the results Sky created, leaving workbench-owned results to `ITestService.runResolvedTests`.
 * - Profiles are registered through `ITestProfileService` (`addProfile`/`updateProfile`/`removeProfile`), falling back to the `ITestService` implementation's `testProfiles` property; `sky://tests/profile` adds (or updates) a profile, `profile-updated` forwards `updateTestRunConfig`, `profile-removed` forwards `removeTestProfile`, and a profile received before its controller adapter is registered is queued and applied when the controller registers. Long-polling `test.poll` (`cocoon:request`) drains the same profile events plus controller registrations/unregistrations as a fallback; registration is idempotent per controller/profile id.
 * - Diffs: `sky://tests/diff` and poll `diff` batches are revived for every `TestsDiffOp` code (Add via `ReviveInternalTestItem`, Update via `ReviveTestItemUpdate`, DocumentSynced URI via `ReviveUri`, Remove/Retire/IncrementPendingExtHosts/AddTag/RemoveTag preserved) and passed to `ITestService.publishDiff(controllerId, diff)`; identical batches are applied once even when both Mountain and the poll deliver them.
 * - `sky://test/registered` stays a `cel:test:registered` DOM relay in `InstallFanOut`; this installer does not register it a second time.
 * - Ext-host testing callbacks (Wave 8): when `ITestService.registerExtHost` exists, the installer registers one workbench ext-host controller whose `provideTestFollowups`/`executeTestFollowup`/`disposeTestFollowups`/`getTestsRelatedToCode` relay to the new Cocoon routes `ExtHostTesting$provideTestFollowups` (`cocoon:request`), `ExtHostTesting$executeTestFollowup` (`cocoon:request`), `ExtHostTesting$disposeTestFollowups` (`cocoon:notify`) and `ExtHostTesting$getTestsRelatedToCode` (`cocoon:request`, URI serialized through `toJSON` and position normalized to `{ lineNumber, column }`), returning the real `{ title, id }` followup list and test-id strings. `ITestService.onDidCancelTestRun` is subscribed once and forwards `{ runId, taskId }` (absent ids as `null`, mapped to `undefined` by Cocoon) through Mountain's standalone `cancelExtensionTestRun` Track effect (`DispatchFrontendCommand`), falling back to `cocoon:notify` `ExtHostTesting$cancelExtensionTestRun` when the effect route is unavailable; the effect sends the Cocoon notification and finalizes Mountain's run record (`Cancelled` -> `ResultsPublished`). Registration is idempotent and runs at install and on controller registration.
 * - Result/profile forwarding (Wave 8): `ITestResultService.onResultsChanged` mirrors vanilla `MainThreadTesting`: a `completed` result that Sky did not create from `sky://tests/run-started` is serialized with `toJSONWithMessages()` and sent as `cocoon:notify` `ExtHostTesting$publishTestResults` (so the extension host's `vscode.tests.onDidChangeTestResults` fires with the real workbench result state), and a `removed` result is sent as `ExtHostTesting$disposeRun`. `ITestProfileService.onDidChange` sends `ExtHostTesting$setDefaultRunProfiles` with the `getGroupDefaultProfiles` map for the Run (2), Debug (4) and Coverage (8) bitsets. Sky-created results (Mountain's `sky://tests/run-started`) are skipped because Mountain publishes/disposes them from its own run registry. Rest's `CELExposeAccessor` now exposes the workbench `LiveTestResult` class as `__CEL_SERVICES__.LiveTestResult`/`TestLiveTestResult`.
 * - `MUST NOT` throw when the service or a method is missing; failures are swallowed and the gap is logged once through `ToMountain`.
 *
 * ## Limits
 *
 * - Does not render a Testing panel by itself; without `TestService` the events are DOM-only.
 * - Does not create or persist test controllers or runs in Mountain; it mirrors Cocoon's notifications and registers a controller adapter with the workbench.
 * - The ext-host callback relays are best-effort: a missing Tauri invoke, a failed `cocoon:request` or an unknown route yields `[]`/no-op for followups and related tests; the workbench cancel listener is only attached when `ITestService.onDidCancelTestRun` is a function. When `DispatchFrontendCommand` is unavailable the cancel falls back to the direct `$cancelExtensionTestRun` notification and Mountain's run record is finalized only when the ext host reports `$finishedExtensionTestRun`.
 * - Result/profile forwarding is best-effort and listener-scoped: a result without `toJSONWithMessages` (non-persisted) is skipped, `SkyCreatedRuns` membership remains the ownership test even though `LiveTestResult` is exposed (both workbench- and Sky-created live results are `LiveTestResult` instances, so the class cannot distinguish them), and the profile listener relies on `getGroupDefaultProfiles` existing. Duplicate `setDefaultRunProfiles` frames from Mountain and Sky are idempotent in the ext host; duplicate `$publishTestResults`/`$disposeRun` for one run are avoided by the `SkyCreatedRuns` split.
 * - Per-test states, messages and output are applied from `sky://tests/run-updated`; `sky://tests/result` is also relayed and applies its state when the test already exists (idempotent with `run-updated`). `sky://tests/coverage` applies the serialized file coverage to the live run task through `__CEL_SERVICES__.ApplyTestCoverage(Run, TaskId, Coverage)` (which constructs the workbench `TestCoverage` on first append); the serialized coverage's `id` (the ext-host coverage id, also accepted as `payload.coverageId`) is preserved so the workbench `TestCoverage.getCoverageDetails` callback can relay `test.getCoverageDetails` to Cocoon's `ExtHostTesting.$getCoverageDetails` and return real per-line details. The payload is still relayed as `cel:tests:coverage`, and a host without `ApplyTestCoverage` keeps the relay-only fallback.
 * - `ReviveRange` uses the workbench `Range` class exposed as `__CEL_SERVICES__.Range` (Rest `CELExposeAccessor`) when available; the local `RevivedRange` class is only a fallback for a host without that service and implements `getStartPosition`/`getEndPosition`/`isEmpty`/`setStartPosition`/`setEndPosition`/`toJSON`, which covers test decorations and diff revival but not the full workbench `Range` surface.
 * - `sky://tests/profile`/`profile-updated`/`profile-removed` and `sky://tests/diff` are also drained from `test.poll`; idempotent profile registration and bounded diff-batch signatures keep the two paths from double-applying.
 * - Every channel this installer registers (`controller-created`, `run-started`, `run-updated`, `run-ended`, `task-started`, `task-finished`, `result`, `coverage`, `profile`, `profile-updated`, `profile-removed`, `diff` and Mountain's `sky://test/run-started` / `sky://test/run-status-changed`) is declared in Common `SkyEvent.rs`, mirrored in Wind `SkyEvent.ts` and catalogued in generated `SkyChannels.ts`; the listener uses the `SkyEvent` constants rather than raw wire strings.
 */

type Handler = (Payload: any) => void;

/** Controller ids already handed to the workbench `ITestService`. */
const RegisteredControllers = new Map<string, any>();

/** Controller adapter instances keyed by controller id (for profile wiring). */
const RegisteredAdapters = new Map<string, any>();

/** Run ids whose live result was created by Sky (not by the workbench). */
const SkyCreatedRuns = new Set<string>();

/** Profiles received before their controller adapter was registered. */
const PendingProfiles = new Map<string, Map<string, any>>();

/** Controller/profile keys already added to the workbench profile service. */
const AppliedProfileKeys = new Set<string>();

/** Recent diff batch signatures so Mountain + poll do not double-apply. */
const AppliedDiffSignatures = new Set<string>();

/** Disposable for the workbench ext-host testing controller registration. */
let ExtHostTestingRegistration: any = null;

/** Whether the workbench `onDidCancelTestRun` forwarder is subscribed. */
let CancelForwarderRegistered = false;

/** Whether the workbench result/profile forwarding listeners are attached. */
let WorkbenchForwardersRegistered = false;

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

/** Sends one `MountainIPCInvoke` command to Mountain (no Cocoon hop). */
const MountainRequest = async (
	Method: string,

	Payload: unknown,
): Promise<any> => {

	try {
		const Call = TauriInvoke();

		if (!Call) return undefined;

		return await Call("MountainIPCInvoke", {
			method: Method,

			params: [Payload],
		});
	} catch {
		return undefined;
	}
};

/**
 * Runs one Mountain Track effect through `DispatchFrontendCommand` (the same
 * route Sky's SCM bridge uses). Returns `{ ok: false }` when no Tauri invoke is
 * available or the effect is rejected so callers can fall back to a direct
 * Cocoon notification.
 */
const MountainEffect = async (
	Command: string,

	Argument: unknown,
): Promise<{ ok: boolean; value?: any }> => {

	try {
		const Call = TauriInvoke();

		if (typeof Call !== "function") return { ok: false };

		const Value = await Call("DispatchFrontendCommand", {
			Argument,

			Command,

			argument: Argument,

			command: Command,
		});

		return { ok: true, value: Value };
	} catch {
		return { ok: false };
	}
};

/** Sends one `cocoon:notify` fire-and-forget notification to Cocoon. */
const CocoonNotify = (Method: string, Payload: unknown): void => {
	try {
		const Tauri = TauriInvoke();

		if (typeof Tauri !== "function") return;

		Tauri("MountainIPCInvoke", {
			method: "cocoon:notify",

			params: [Method, Payload],
		}).catch(() => {});
	} catch {
		/* swallow */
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
 * Minimal `IRange` implementation for revived test items, used only when
 * `__CEL_SERVICES__.Range` is unavailable (test decorations call
 * `getStartPosition`/`isEmpty` on `item.range` directly).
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

	const RangeCtor = (globalThis as any).__CEL_SERVICES__?.Range;

	if (typeof RangeCtor === "function") {
		try {
			return new RangeCtor(
				Value.startLineNumber,

				Value.startColumn,

				Value.endLineNumber,

				Value.endColumn,
			);
		} catch {
			/* fall back to the minimal range below */
		}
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

		extId: Item.extId ?? Item.id,

		label: Item.label,

		range: Item.range ? ReviveRange(Item.range) : null,

		sortText: Item.sortText,

		tags: Array.isArray(Item.tags) ? Item.tags : [],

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
		Item = {};

		for (const Key of [
			"label",
			"tags",
			"busy",
			"description",
			"error",
			"sortText",
		]) {
			if (Patch[Key] !== undefined) Item[Key] = Patch[Key];
		}

		if (Patch.uri !== undefined && Patch.uri !== null) {
			Item.uri = ReviveUri(Patch.uri);
		}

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

/** Revive one serialized `VSBuffer` (or string) into the workbench buffer. */
const ReviveBuffer = (Value: any): any => {

	if (Value === undefined || Value === null) return null;

	const VSBuffer = (globalThis as any).__CEL_SERVICES__?.VSBuffer;

	if (!VSBuffer) return null;

	try {
		if (typeof Value === "string") return VSBuffer.fromString(Value);

		if (Value instanceof Uint8Array) return VSBuffer.wrap(Value);

		if (Array.isArray(Value)) return VSBuffer.wrap(Uint8Array.from(Value));

		if (Value && typeof Value === "object") {
			const Bytes = Value.buffer ?? Value.data ?? Value.bytes;

			if (Bytes instanceof Uint8Array) return VSBuffer.wrap(Bytes);

			if (Array.isArray(Bytes)) {
				return VSBuffer.wrap(Uint8Array.from(Bytes));
			}

			if (Bytes && typeof Bytes === "object") {
				const Numeric = Object.keys(Bytes)
					.filter((Key) => /^\d+$/.test(Key))
					.sort((A, B) => Number(A) - Number(B))
					.map((Key) => Number(Bytes[Key]));

				if (Numeric.length) {
					return VSBuffer.wrap(Uint8Array.from(Numeric));
				}
			}

			if (typeof Value.value === "string") {
				return VSBuffer.fromString(Value.value);
			}
		}
	} catch {
		/* fall through to the string coercion below */
	}

	if (Value && typeof Value === "object") return null;

	try {
		return VSBuffer.fromString(String(Value ?? ""));
	} catch {
		return null;
	}
};

/** Revive one serialized `IRichLocation`. */
const ReviveLocation = (Value: any): any => {
	if (!Value || typeof Value !== "object") return undefined;

	const Uri = ReviveUri(Value.uri ?? Value.resource);

	const Range = Value.range ? ReviveRange(Value.range) : undefined;

	if (!Uri && !Range) return undefined;

	return { range: Range, uri: Uri };
};

/** Revive one serialized `ITestMessage`. */
const ReviveTestMessage = (Value: any): any => {
	if (!Value || typeof Value !== "object") return null;

	const Type = typeof Value.type === "number" ? Value.type : 0;

	const Location = Value.location
		? ReviveLocation(Value.location)
		: undefined;

	if (Type === 0) {
		return {
			actual: Value.actual,

			contextValue: Value.contextValue,

			expected: Value.expected,

			location: Location,

			message: Value.message,

			stackTrace: Array.isArray(Value.stackTrace)
				? Value.stackTrace.map((Frame: any) => ({
						label: Frame?.label,

						position: Frame?.position
							? {
									column: Number(
										Frame.position.column ?? 1,
									),

									lineNumber: Number(
										Frame.position.lineNumber ?? 1,
									),
								}
							: undefined,

						uri: ReviveUri(Frame?.uri),
					}))
				: undefined,

			type: 0,
		};
	}

	return {
		length: Value.length,

		location: Location,

		message: Value.message,

		offset: Value.offset,

		type: 1,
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

	if (Value.op === 3) {
		// Remove: `{ op: 3, itemId }` needs no revival.
		return { itemId: Value.itemId, op: 3 };
	}

	if (Value.op === 4) {
		// IncrementPendingExtHosts: `{ op: 4, amount }`.
		return { amount: Value.amount, op: 4 };
	}

	if (Value.op === 5) {
		// Retire: `{ op: 5, itemId }`.
		return { itemId: Value.itemId, op: 5 };
	}

	if (Value.op === 6) {
		// AddTag: `{ op: 6, tag: { id } }`.
		return { op: 6, tag: Value.tag };
	}

	if (Value.op === 7) {
		// RemoveTag: `{ op: 7, id }`.
		return { id: Value.id, op: 7 };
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

	RegisterExtHostTesting(Svc);

	RegisterCancelForwarder(Svc);

	RegisterWorkbenchForwarders(Svc);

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

		const Pending = PendingProfiles.get(ID);

		if (Pending && GetTestProfileService()) {
			PendingProfiles.delete(ID);

			for (const Profile of Pending.values()) {
				RegisterTestProfile(Profile);
			}
		}
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Tests] RegisterController failed: ${String(Error)}`,
		);
	}
};

/** Register one ext-host test run profile with the workbench profile service. */
const RegisterTestProfile = (Profile: any): void => {

	if (!Profile || typeof Profile !== "object") return;

	const Profiles = GetTestProfileService();

	if (!Profiles || typeof Profiles.addProfile !== "function") return;

	const ControllerId = String(Profile?.controllerId ?? "");

	const ProfileId = String(Profile?.profileId ?? "");

	if (!ControllerId || !ProfileId) return;

	const Controller = RegisteredAdapters.get(ControllerId);

	if (!Controller) {
		let Pending = PendingProfiles.get(ControllerId);

		if (!Pending) {
			Pending = new Map();

			PendingProfiles.set(ControllerId, Pending);
		}

		Pending.set(ProfileId, Profile);

		return;
	}

	try {
		const Key = `${ControllerId}\u0000${ProfileId}`;

		let Known = AppliedProfileKeys.has(Key);

		if (!Known && typeof Profiles.getControllerProfiles === "function") {
			try {
				const Existing = Profiles.getControllerProfiles(ControllerId);

				Known =
					Array.isArray(Existing) &&
					Existing.some(
						(Each: any) =>
							String(Each?.profileId) === ProfileId,
					);
			} catch {
				/* keep the local dedupe answer */
			}
		}

		if (
			Known &&
			typeof Profiles.updateProfile === "function"
		) {
			Profiles.updateProfile(
				ControllerId,
				Profile.profileId,
				Profile,
			);
		} else {
			Profiles.addProfile(Controller, Profile);

			AppliedProfileKeys.add(Key);
		}
	} catch {
		/* profile shape may be incomplete */
	}
};

/** Remove one (or every) test run profile for a controller. */
const RemoveTestProfile = (
	ControllerId: string,

	ProfileId?: string | number,
): void => {

	const Profiles = GetTestProfileService();

	if (!Profiles || typeof Profiles.removeProfile !== "function") return;

	const Pending = PendingProfiles.get(ControllerId);

	if (Pending) {
		if (ProfileId === undefined || ProfileId === null) {
			PendingProfiles.delete(ControllerId);
		} else {
			Pending.delete(String(ProfileId));
		}
	}

	if (ProfileId === undefined || ProfileId === null) {
		const Prefix = `${ControllerId}\u0000`;

		for (const Key of AppliedProfileKeys) {
			if (Key.indexOf(Prefix) === 0) AppliedProfileKeys.delete(Key);
		}
	} else {
		AppliedProfileKeys.delete(`${ControllerId}\u0000${String(ProfileId)}`);
	}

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

	const Profiles = GetTestProfileService();

	if (!Profiles || typeof Profiles.updateProfile !== "function") return;

	try {
		Profiles.updateProfile(ControllerId, ProfileId, Update ?? {});
	} catch {
		/* profile service may not know the profile */
	}
};

/** Deterministic JSON key order for diff batch dedupe across Rust/JS paths. */
const StableJson = (Value: any): any => {
	if (Array.isArray(Value)) return Value.map(StableJson);

	if (Value && typeof Value === "object") {
		const Out: any = {};

		for (const Key of Object.keys(Value).sort()) {
			Out[Key] = StableJson(Value[Key]);
		}

		return Out;
	}

	return Value;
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

	let Signature = "";

	try {
		Signature = `${ControllerId}\u0000${JSON.stringify(StableJson(Diff))}`;

		if (AppliedDiffSignatures.has(Signature)) return;

		AppliedDiffSignatures.add(Signature);

		if (AppliedDiffSignatures.size > 512) {
			const First = AppliedDiffSignatures.values().next().value;

			if (First !== undefined) AppliedDiffSignatures.delete(First);
		}
	} catch {
		/* an unserializable batch still applies below */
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
		const Result = await MountainRequest("sky:test:refresh", {
			controllerId: ID,
		});

		// No Tauri invoke (or the command is unavailable): fall back to the
		// direct Cocoon reverse route, which still invokes the ext host's
		// `$refreshTests` even though Mountain's reverse state is not updated.
		if (Result === undefined) {
			await CocoonRequest("test.refreshTests", {
				controllerId: ID,
			});
		}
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
 * Register the workbench ext-host testing controller (`ITestService.registerExtHost`)
 * so follow-up pulls and related-test lookups relay to the Cocoon
 * `ExtHostTesting$*` routes instead of no-oping.
 */
const RegisterExtHostTesting = (Svc: any): void => {
	if (
		ExtHostTestingRegistration ||
		!Svc ||
		typeof Svc.registerExtHost !== "function"
	) {
		return;
	}

	try {
		ExtHostTestingRegistration = Svc.registerExtHost({
			disposeTestFollowups: (Ids: number[]) => {
				CocoonNotify("ExtHostTesting$disposeTestFollowups", [
					Array.isArray(Ids) ? Ids : [],
				]);
			},

			executeTestFollowup: async (Id: number) => {
				await CocoonRequest("ExtHostTesting$executeTestFollowup", [Id]);
			},

			getTestsRelatedToCode: async (
				Uri: any,
				Position: any,
				_Token: unknown,
			) => {
				const Result = await CocoonRequest(
					"ExtHostTesting$getTestsRelatedToCode",
					[
						Uri && typeof Uri.toJSON === "function"
							? Uri.toJSON()
							: Uri,

						Position && typeof Position === "object"
							? {
									column:
										Number(
											(Position as any).column ??
												(Position as any)
													.character ??
												1,
										) || 1,

									lineNumber:
										Number(
											(Position as any).lineNumber ??
												(Position as any).line ??
												1,
										) || 1,
								}
							: { column: 1, lineNumber: 1 },
					],
				);

				return Array.isArray(Result)
					? Result.filter((Each: any) => typeof Each === "string")
					: [];
			},

			provideTestFollowups: async (Req: any, _Token: unknown) => {
				const Result = await CocoonRequest(
					"ExtHostTesting$provideTestFollowups",
					[Req ?? {}],
				);

				if (!Array.isArray(Result)) return [];

				return Result.map((Each: any) => ({
					id: Number(Each?.id),

					title: String(Each?.title ?? ""),
				})).filter((Each: any) => Number.isFinite(Each.id));
			},
		});
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Tests] registerExtHost failed: ${String(Error)}`,
		);
	}
};

/**
 * Forward workbench test-run cancellation to the ext host's
 * `$cancelExtensionTestRun(runId, taskId)` through Mountain's standalone
 * `cancelExtensionTestRun` Track effect, falling back to a direct
 * `cocoon:notify` when the effect route is unavailable.
 */
const RegisterCancelForwarder = (Svc: any): void => {
	if (
		CancelForwarderRegistered ||
		!Svc ||
		typeof Svc.onDidCancelTestRun !== "function"
	) {
		return;
	}

	CancelForwarderRegistered = true;

	try {
		Svc.onDidCancelTestRun((Event: any) => {
			const RunId = Event?.runId;

			const TaskId = Event?.taskId;

			const Payload = [
				RunId === undefined || RunId === null || RunId === ""
					? null
					: RunId,

				TaskId === undefined || TaskId === null || TaskId === ""
					? null
					: TaskId,
			];

			// Prefer Mountain's standalone `cancelExtensionTestRun` Track
			// effect: it sends `$cancelExtensionTestRun` to Cocoon AND
			// finalizes Mountain's run record (`Cancelled` ->
			// `ResultsPublished`). Fall back to the direct Cocoon notification
			// when the effect route is unavailable.
			void MountainEffect("cancelExtensionTestRun", {
				runId: Payload[0],

				taskId: Payload[1],
			}).then((Result) => {
				if (Result.ok) return;

				CocoonNotify("ExtHostTesting$cancelExtensionTestRun", Payload);
			});
		});
	} catch (Error) {
		CancelForwarderRegistered = false;

		ToMountain(
			"sky-bridge",

			`[Sky:Tests] onDidCancelTestRun failed: ${String(Error)}`,
		);
	}
};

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
 * Resolve the workbench `ITestProfileService` (`TestProfileService` with the
 * `TestProfiles` alias, falling back to `ITestService.testProfiles`).
 */
const GetTestProfileService = (): any => {

	try {
		const Services = (globalThis as any).__CEL_SERVICES__;

		return (
			Services?.TestProfileService ??
			Services?.TestProfiles ??
			Services?.TestService?.testProfiles ??
			null
		);
	} catch {
		return null;
	}
};

/**
 * Resolve the workbench `ITestResultService` (`TestResultService` with the
 * `TestResults` alias).
 */
const GetTestResultService = (): any => {

	try {
		const Services = (globalThis as any).__CEL_SERVICES__;

		return (
			Services?.TestResultService ??
			Services?.TestResults ??
			null
		);
	} catch {
		return null;
	}
};

/**
 * Mirror vanilla `MainThreadTesting`'s result/profile forwarding: a completed
 * workbench-owned result is serialized and published to the ext host
 * (`ExtHostTesting$publishTestResults`), removed results are disposed
 * (`ExtHostTesting$disposeRun`), and default-profile changes are forwarded as
 * `ExtHostTesting$setDefaultRunProfiles`. Results Sky created from Mountain's
 * `sky://tests/run-started` are skipped here because Mountain publishes and
 * disposes those itself from its run registry.
 */
const RegisterWorkbenchForwarders = (_Svc: any): void => {
	if (WorkbenchForwardersRegistered) return;

	const Results = GetTestResultService();

	const Profiles = GetTestProfileService();

	if (
		(!Results || typeof Results.onResultsChanged !== "function") &&
		(!Profiles || typeof Profiles.onDidChange !== "function")
	) {
		return;
	}

	WorkbenchForwardersRegistered = true;

	try {
		if (Results && typeof Results.onResultsChanged === "function") {
			Results.onResultsChanged((Event: any) => {
				try {
					if (Event && "completed" in Event) {
						const Serialized =
							Event.completed?.toJSONWithMessages?.();

						const RunId = String(Serialized?.id ?? "");

						if (!RunId || SkyCreatedRuns.has(RunId)) return;

						CocoonNotify(
							"ExtHostTesting$publishTestResults",
							[Serialized],
						);
					} else if (Event && "removed" in Event) {
						for (const Removed of Event.removed ?? []) {
							const RunId = String(Removed?.id ?? "");

							if (!RunId || SkyCreatedRuns.has(RunId)) {
								continue;
							}

							CocoonNotify("ExtHostTesting$disposeRun", [
								RunId,
							]);
						}
					}
				} catch {
					/* result shape may be incomplete */
				}
			});
		}

		if (Profiles && typeof Profiles.onDidChange === "function") {
			Profiles.onDidChange(() => {
				const Defaults: Record<string, Array<string | number>> = {};

				// TestRunProfileBitset: Run = 2, Debug = 4, Coverage = 8.
				for (const Group of [2, 4, 8]) {
					try {
						const GroupDefaults =
							Profiles.getGroupDefaultProfiles?.(Group) ??
							[];

						for (const Profile of GroupDefaults) {
							const ControllerId = String(
								Profile?.controllerId ?? "",
							);

							const ProfileId = Profile?.profileId;

							if (
								!ControllerId ||
								ProfileId === undefined ||
								ProfileId === null
							) {
								continue;
							}

							(Defaults[ControllerId] ??= []).push(
								ProfileId,
							);
						}
					} catch {
						/* profile service shape may differ */
					}
				}

				CocoonNotify(
					"ExtHostTesting$setDefaultRunProfiles",
					[Defaults],
				);
			});
		}
	} catch {
		WorkbenchForwardersRegistered = false;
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
 * Create a minimal live result for a run Sky learned about from Mountain, or
 * return the existing one. Workbench-initiated runs already own a result with
 * the same run id, so this is a no-op for them.
 */
const EnsureLiveResult = (
	Results: any,
	RunId: string,
	ControllerId: string,
): any => {
	if (
		!Results ||
		typeof Results.getResult !== "function" ||
		typeof Results.createLiveResult !== "function"
	) {
		return null;
	}

	try {
		const Existing = Results.getResult(RunId);

		if (Existing) return Existing;

		const Created = Results.createLiveResult({
			continuous: false,

			controllerId: ControllerId,

			exclude: [],

			id: RunId,

			include: [],

			persist: true,

			preserveFocus: true,
		});

		SkyCreatedRuns.add(RunId);

		return Created;
	} catch {
		return null;
	}
};

/** Ensure the live result has a task entry for `TaskId` before an update. */
const EnsureTask = (
	Result: any,
	TaskId: string,
	ControllerId: string,
): void => {
	if (!Result || !TaskId || typeof Result.addTask !== "function") return;

	const Tasks = Array.isArray(Result.tasks) ? Result.tasks : [];

	if (Tasks.some((Task: any) => String(Task?.id) === TaskId)) return;

	try {
		Result.addTask({
			ctrlId: ControllerId,

			id: TaskId,

			name: TaskId,

			running: true,
		});
	} catch {
		/* task add failed - the update is dropped below */
	}
};

/** Apply one ext-host test run update to the workbench live result. */
const ApplyRunUpdate = (
	Result: any,
	ControllerId: string,
	Update: any,
): void => {
	if (!Result || !Update || typeof Update !== "object") return;

	const Type = String(Update.type ?? "");

	if (Type === "tests") {
		const Tests = Array.isArray(Update.tests)
			? Update.tests
					.map((Test: any) => ReviveTestItem(Test))
					.filter((Test: any) => !!Test?.extId)
			: [];

		if (
			Tests.length &&
			typeof Result.addTestChainToRun === "function"
		) {
			Result.addTestChainToRun(ControllerId, Tests);
		}

		return;
	}

	if (Type === "state") {
		const TaskId = String(Update.taskId ?? "");

		if (!TaskId) return;

		EnsureTask(Result, TaskId, ControllerId);

		if (typeof Result.updateState === "function") {
			Result.updateState(
				String(Update.testId ?? ""),

				TaskId,

				typeof Update.state === "number" ? Update.state : 0,

				Update.duration,
			);
		}

		return;
	}

	if (Type === "messages") {
		const TaskId = String(Update.taskId ?? "");

		if (!TaskId) return;

		EnsureTask(Result, TaskId, ControllerId);

		const Messages = Array.isArray(Update.messages)
			? Update.messages
			: [];

		if (typeof Result.appendMessage === "function") {
			for (const Raw of Messages) {
				const Message = ReviveTestMessage(Raw);

				if (!Message) continue;

				Result.appendMessage(
					String(Update.testId ?? ""),

					TaskId,

					Message,
				);
			}
		}

		return;
	}

	if (Type === "output") {
		const TaskId = String(Update.taskId ?? "");

		if (!TaskId) return;

		EnsureTask(Result, TaskId, ControllerId);

		const Buffer = ReviveBuffer(Update.output);

		if (
			Buffer &&
			typeof Result.appendOutput === "function"
		) {
			Result.appendOutput(
				Buffer,

				TaskId,

				ReviveLocation(Update.location),

				Update.testId ? String(Update.testId) : undefined,
			);
		}
	}
};

/**
 * Apply a run-started payload to `ITestResultService` without relaying it, so
 * both `sky://tests/run-started` and the legacy `sky://test/run-started` relay
 * share one idempotent path.
 */
const ApplyRunStarted = (Payload: any): void => {
	const Results = GetTestResultService();

	if (!Results || typeof Results.createLiveResult !== "function") return;

	const RunId = String(
		Payload?.runId ??
			Payload?.id ??
			Payload?.RunIdentifier ??
			Payload?.runID ??
			"",
	);

	const ControllerId = String(
		Payload?.controllerId ??
			Payload?.ControllerIdentifier ??
			Payload?.controllerID ??
			"",
	);

	if (!RunId) return;

	try {
		if (typeof Results.getResult === "function" && Results.getResult(RunId)) {
			return;
		}
	} catch {
		/* fall through to create */
	}

	const ProfileId = String(
		Payload?.profileId ??
			Payload?.profile?.id ??
			Payload?.ProfileIdentifier ??
			"",
	);

	const RawInclude = Array.isArray(Payload?.include)
		? Payload.include
		: Array.isArray(Payload?.testIds)
			? Payload.testIds
			: [];

	const Include =
		RawInclude.length > 0
			? RawInclude
			: ControllerId
				? [ControllerId]
				: [];

	const Exclude = Array.isArray(Payload?.exclude) ? Payload.exclude : [];

	try {
		Results.createLiveResult({
			continuous: !!Payload?.continuous,

			controllerId: ControllerId,

			exclude: Exclude,

			id: RunId,

			include: Include,

			persist: Payload?.persist !== false,

			preserveFocus: Payload?.preserveFocus !== false,

			profile: ProfileId ? { id: ProfileId } : undefined,
		});

		SkyCreatedRuns.add(RunId);
	} catch (Error) {
		ToMountain(
			"sky-bridge",

			`[Sky:Tests] createLiveResult failed: ${String(Error)}`,
		);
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

	ApplyRunStarted(Payload);

	ForwardToWorkbench("onTestRunStarted", [Payload]);
};

/**
 * Ordered ext-host run updates (`tests`, `state`, `messages`, `output`) from
 * Mountain's `applyTestRunUpdates` (and the direct append/state arms).
 */
const HandleRunUpdated: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:run-updated", Payload);
	} catch {
		/* swallow */
	}

	const Results = GetTestResultService();

	if (!Results) return;

	const RunId = String(
		Payload?.runId ?? Payload?.RunIdentifier ?? Payload?.id ?? "",
	);

	const ControllerId = String(
		Payload?.controllerId ?? Payload?.ControllerIdentifier ?? "",
	);

	let Updates = Payload?.updates ?? Payload?.value ?? [];

	if (
		Updates &&
		!Array.isArray(Updates) &&
		Array.isArray(Updates.value)
	) {
		Updates = Updates.value;
	}

	if (!RunId || !Array.isArray(Updates)) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunId) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) Result = EnsureLiveResult(Results, RunId, ControllerId);

	if (!Result) return;

	for (const Update of Updates) {
		try {
			ApplyRunUpdate(Result, ControllerId, Update);
		} catch {
			/* one bad update must not stop the batch */
		}
	}

	if (
		Result.completedAt !== undefined &&
		typeof Result.markTaskComplete === "function" &&
		Array.isArray(Result.tasks)
	) {
		for (const Task of Result.tasks) {
			if (Task?.running) {
				try {
					Result.markTaskComplete(Task.id);
				} catch {
					/* task already complete */
				}
			}
		}
	}
};

/**
 * A TestRun has ended (`run.end()` called, or Mountain's provider run proxy
 * completed). Only results Sky created are completed here; workbench-owned
 * results are completed by `ITestService.runResolvedTests`.
 */
const HandleRunEnded: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:run-ended", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestRunEnded", [Payload]);

	const Results = GetTestResultService();

	if (!Results) return;

	const RunId = String(
		Payload?.runId ?? Payload?.RunIdentifier ?? Payload?.id ?? "",
	);

	if (!RunId) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunId) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) {
		SkyCreatedRuns.delete(RunId);

		return;
	}

	if (
		Payload?.results &&
		typeof Payload.results === "object" &&
		Object.keys(Payload.results).length > 0 &&
		(typeof Result.getStateById !== "function" ||
			Object.keys(Payload.results).some((TestId) => {
				try {
					return !!Result.getStateById(TestId);
				} catch {
					return false;
				}
			}))
	) {
		const Tasks = Array.isArray(Result.tasks) ? Result.tasks : [];

		let TaskId = String(Tasks[0]?.id ?? "");

		const ControllerId = String(
			Payload?.controllerId ??
				Payload?.ControllerIdentifier ??
				"",
		);

		if (!TaskId) {
			TaskId = "run";

			EnsureTask(Result, TaskId, ControllerId);
		}

		for (const [TestId, Record] of Object.entries(
			Payload.results,
		)) {
			if (
				!TaskId ||
				!Record ||
				typeof Record !== "object"
			) {
				continue;
			}

			if (
				typeof Result.getStateById === "function" &&
				!Result.getStateById(TestId)
			) {
				continue;
			}

			const RecordTaskId =
				String((Record as any).taskId ?? "") || TaskId;

			if (RecordTaskId !== TaskId) {
				EnsureTask(Result, RecordTaskId, ControllerId);
			}

			try {
				Result.updateState?.(
					TestId,

					RecordTaskId,

					typeof (Record as any).state === "number"
						? (Record as any).state
						: 0,

					(Record as any).duration,
				);
			} catch {
				/* unknown task or result shape mismatch */
			}
		}
	}

	if (
		SkyCreatedRuns.has(RunId) &&
		Result.completedAt === undefined &&
		typeof Result.markComplete === "function"
	) {
		try {
			Result.markComplete();
		} catch {
			/* result already completed by another path */
		}
	}

	SkyCreatedRuns.delete(RunId);
};

/** A test run task started; add it to the live result. */
const HandleTaskStarted: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:task-started", Payload);
	} catch {
		/* swallow */
	}

	const Results = GetTestResultService();

	if (!Results) return;

	const RunId = String(Payload?.runId ?? "");

	const Task = Payload?.task ?? Payload;

	if (!RunId || !Task || typeof Task !== "object") return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunId) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) {
		Result = EnsureLiveResult(
			Results,
			RunId,

			String(Payload?.controllerId ?? Task?.ctrlId ?? ""),
		);
	}

	if (!Result || typeof Result.addTask !== "function") return;

	const TaskId = String(Task.id ?? "");

	if (!TaskId) return;

	const Tasks = Array.isArray(Result.tasks) ? Result.tasks : [];

	const Existing = Tasks.find((Each: any) => String(Each?.id) === TaskId);

	if (Existing) {
		if (Task.name) Existing.name = Task.name;

		if (Task.ctrlId) Existing.ctrlId = Task.ctrlId;

		if (typeof Task.running === "boolean") {
			Existing.running = Task.running;
		}

		return;
	}

	try {
		Result.addTask({ ...Task, id: TaskId });
	} catch {
		/* task shape may be incomplete */
	}
};

/** A test run task finished; mark it complete on the live result. */
const HandleTaskFinished: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:task-finished", Payload);
	} catch {
		/* swallow */
	}

	const Results = GetTestResultService();

	if (!Results) return;

	const RunId = String(Payload?.runId ?? "");

	const TaskId = String(Payload?.taskId ?? "");

	if (!RunId || !TaskId) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunId) ?? null;
	} catch {
		Result = null;
	}

	if (!Result || typeof Result.markTaskComplete !== "function") return;

	const Tasks = Array.isArray(Result.tasks) ? Result.tasks : [];

	const Task = Tasks.find((Each: any) => String(Each?.id) === TaskId);

	if (Task && Task.running === false) return;

	try {
		Result.markTaskComplete(TaskId);
	} catch {
		/* task already completed or unknown */
	}
};

/**
 * Individual test result state change (passed/failed/errored/skipped/queued/started).
 * The workbench state is primarily applied from `sky://tests/run-updated`; this
 * handler also applies the state when the result/test already exists so direct
 * `sky://tests/result` emitters (provider `PublishTestResults`) still update the
 * tree. Applying the same state twice is idempotent.
 */
const HandleTestResult: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:result", Payload);
	} catch {
		/* swallow */
	}

	ForwardToWorkbench("onTestResult", [Payload]);

	const Results = GetTestResultService();

	if (!Results) return;

	const RunId = String(Payload?.runId ?? Payload?.RunIdentifier ?? "");

	const TestId = String(Payload?.testId ?? Payload?.testID ?? "");

	if (!RunId || !TestId) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunId) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) return;

	if (
		typeof Result.getStateById === "function" &&
		!Result.getStateById(TestId)
	) {
		return;
	}

	const ControllerId = String(
		Payload?.controllerId ?? Payload?.ControllerIdentifier ?? "",
	);

	const Tasks = Array.isArray(Result.tasks) ? Result.tasks : [];

	let TaskId = String(Payload?.taskId ?? "");

	if (!TaskId && Tasks.length) {
		TaskId = String(Tasks[0]?.id ?? "");
	}

	if (!TaskId) TaskId = "run";

	EnsureTask(Result, TaskId, ControllerId);

	if (typeof Result.updateState === "function") {
		try {
			Result.updateState(
				TestId,

				TaskId,

				typeof Payload?.state === "number" ? Payload.state : 0,

				Payload?.duration,
			);
		} catch {
			/* unknown task or result shape mismatch */
		}
	}
};

/**
 * Coverage is applied to the live run task through the accessor's
 * `ApplyTestCoverage` helper (which owns the workbench `TestCoverage` class),
 * and relayed as a DOM event for diagnostics.
 */
const HandleCoverage: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:coverage", Payload);
	} catch {
		/* swallow */
	}

	try {
		const Services = (globalThis as any).__CEL_SERVICES__;

		const Apply = Services?.ApplyTestCoverage;

		if (typeof Apply !== "function") return;

		const Results = GetTestResultService();

		const RunId = String(
			Payload?.runId ??
				Payload?.RunIdentifier ??
				Payload?.id ??
				"",
		);

		const TaskId = String(
			Payload?.taskId ?? Payload?.TaskIdentifier ?? "",
		);

		const Coverage = Payload?.coverage ?? Payload?.Coverage;

		if (!RunId || !TaskId || !Coverage) return;

		// Keep the ext-host coverage id on the serialized coverage so the
		// workbench `TestCoverage.getCoverageDetails` callback can pull the
		// detailed per-line coverage through `test.getCoverageDetails`.
		const CoverageId =
			Coverage?.id ??
			Payload?.coverageId ??
			Payload?.CoverageId;

		if (
			CoverageId !== undefined &&
			CoverageId !== null &&
			CoverageId !== "" &&
			typeof Coverage === "object" &&
			!Coverage.id
		) {
			Coverage.id = CoverageId;
		}

		const Result = Results?.getResult?.(RunId) ?? null;

		if (!Result) return;

		Apply(Result, TaskId, Coverage);
	} catch {
		/* swallow: the relay above already delivered the payload */
	}
};

/** A run profile was published by an extension host. */
const HandleProfile: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:profile", Payload);
	} catch {
		/* swallow */
	}

	const Profile = Payload?.profile ?? Payload;

	if (Profile && typeof Profile === "object") {
		RegisterTestProfile(Profile);
	}
};

/** A run profile configuration was updated (`updateTestRunConfig`). */
const HandleProfileUpdated: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:profile-updated", Payload);
	} catch {
		/* swallow */
	}

	const ControllerId = String(Payload?.controllerId ?? "");

	if (!ControllerId) return;

	UpdateTestProfile(
		ControllerId,

		Payload?.profileId,

		Payload?.update ?? {},
	);
};

/** A run profile was removed (`removeTestProfile`). */
const HandleProfileRemoved: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:profile-removed", Payload);
	} catch {
		/* swallow */
	}

	const ControllerId = String(Payload?.controllerId ?? "");

	if (!ControllerId) return;

	RemoveTestProfile(ControllerId, Payload?.profileId);
};

/** A test diff batch was published by Mountain. */
const HandleDiff: Handler = (Payload: any): void => {

	try {
		Relay("cel:tests:diff", Payload);
	} catch {
		/* swallow */
	}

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

	ApplyRunStarted(Payload);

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

	const Profiles = GetTestProfileService();

	const Results = GetTestResultService();

	if (Svc) {
		ToMountain(
			"cel-services",

			`TestService=object methods=${
				Object.keys(Svc)
					.filter((K) => typeof Svc[K] === "function")
					.join(",") || "(none)"
			} TestProfileService=${Profiles ? "object" : "null"} TestResultService=${
				Results ? "object" : "null"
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
 *   - `sky://tests/run-updated`         → ordered ext-host run updates
 *   - `sky://tests/run-ended`           → TestRun.end() with results
 *   - `sky://tests/task-started`        → run task started
 *   - `sky://tests/task-finished`       → run task finished
 *   - `sky://tests/result`              → per-item state change (DOM relay)
 *   - `sky://tests/coverage`            → coverage payload (applied + DOM relay)
 *   - `sky://tests/profile`             → run profile published
 *   - `sky://tests/profile-updated`     → run profile configuration updated
 *   - `sky://tests/profile-removed`     → run profile removed
 *   - `sky://tests/diff`                → test diff batch published
 *   - `sky://test/run-started`          → Mountain TestProvider run started
 *   - `sky://test/run-status-changed`   → Mountain TestProvider run status
 */
export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;
}): Promise<void> => {

	const { Register } = Dependencies;

	ProbeTestService();

	RegisterExtHostTesting(GetTestService());

	RegisterCancelForwarder(GetTestService());

	RegisterWorkbenchForwarders(GetTestService());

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
	}

	await Register(SkyEvent.TestsDiff, HandleDiff);

	await Register(SkyEvent.TestsRunUpdated, HandleRunUpdated);

	await Register(SkyEvent.TestsTaskStarted, HandleTaskStarted);

	await Register(SkyEvent.TestsTaskFinished, HandleTaskFinished);

	await Register(SkyEvent.TestsCoverage, HandleCoverage);

	await Register(SkyEvent.TestsProfile, HandleProfile);

	await Register(SkyEvent.TestsProfileUpdated, HandleProfileUpdated);

	await Register(SkyEvent.TestsProfileRemoved, HandleProfileRemoved);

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
