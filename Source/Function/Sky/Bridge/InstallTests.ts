import { ResolveOperationClass } from "@codeeditorland/common/Generated/DecisionPolicy/DecisionPolicy.js";

import {
	Sleep,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";

import DecodeBase64 from "@codeeditorland/common/Target/Function/DecodeBase64.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { SkyTestingAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";

import { HostInvoke } from "../../Polyfill/Host.js";

import {
	RequestWithCorrelation,
	type CancellationTokenLike,
} from "./Correlation.js";

import { Relay } from "./Relay.js";

import { OnServicesReady } from "./ServiceReadiness.js";

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests.ts: test-controller lifecycle bridge from Mountain to the workbench Testing panel
 *
 * @module Sky/Bridge/InstallTests
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: probes `ITestService`, `ITestProfileService` and `ITestResultService` at install and registers handlers for `sky://tests/controller-created`, `run-started`, `run-updated`, `run-ended`, `task-started`, `task-finished`, `result`, `coverage`, `profile`, `profile-updated`, `profile-removed` and `diff`, plus Mountain's `sky://test/run-started` and `sky://test/run-status-changed` lifecycle relays.
 * - `MUST` relay every payload as a `cel:tests:*` (Vine notification channels) or `cel:test:*` (Mountain TestProvider channels) DOM `CustomEvent`.
 * - When `globalThis.__CEL_SERVICES__.TestService` exists, registers each controller id once with an `ITestController` adapter whose `runTests`/`startContinuousRun`/`refreshTests`/`syncTests`/`configureRunProfile`/`expandTest`/`getRelatedCode` call Cocoon reverse routes `test.runTests`, `test.startContinuousRun`, `test.refreshTests`, `test.syncTests`, `test.configureRunProfile`, `test.expandTest` and `test.getRelatedCode`, and forwards `onTestRunStarted`, `onTestRunEnded` and `onTestResult` calls when those optional methods exist. `runTests` and `startContinuousRun` forward the workbench `CancellationToken` into `RequestWithCorrelation`: a cancelled token emits Mountain's `Cancel` envelope for the minted correlation id, abandons the pending `cocoon:request`, and resolves with the per-request fallback `{}` results instead of rejecting the workbench call. (Mountain's `cocoon:request` handler binds that cancel token to its cancellable gRPC send, so the cancellation reaches Cocoon's per-request scope and the ext host's `$startContinuousRun` token.) Until `__CEL_SERVICES__.TestService` is exposed, controller/profile/diff/run channel events are queued and replayed on `cel:services-ready`/`cel:workbench-ready`, and `test.poll` starts only once the service exists.
 * - `refreshTests` prefers Mountain's `sky:test:refresh` IPC command (which runs `Testing::Trait::RefreshTestController`, records reverse state and reverse-calls Cocoon `test.refreshTests`) and falls back to the direct `cocoon:request` `test.refreshTests` route when no Tauri invoke is available.
 * - Run lifecycle: `sky://tests/run-started` creates a live result through `ITestResultService.createLiveResult` only when no result with that run id already exists (a workbench-initiated run already owns its result); `sky://tests/task-started`/`task-finished` add and complete tasks; `sky://tests/run-updated` applies the ordered ext-host updates (`tests`, `state`, `messages`, `output`) to the live result with revived URIs, ranges, messages and buffers; `sky://tests/run-ended` completes only the results Sky created, leaving workbench-owned results to `ITestService.runResolvedTests`.
 * - Profiles are registered through `ITestProfileService` (`addProfile`/`updateProfile`/`removeProfile`), falling back to the `ITestService` implementation's `testProfiles` property; `sky://tests/profile` adds (or updates) a profile, `profile-updated` forwards `updateTestRunConfig`, `profile-removed` forwards `removeTestProfile`, and a profile received before its controller adapter is registered is queued and applied when the controller registers. Long-polling `test.poll` (`cocoon:request`) drains the same profile events plus controller registrations/unregistrations as a fallback; registration is idempotent per controller/profile id.
 * - Diffs: `sky://tests/diff` and poll `diff` batches are revived for every `TestsDiffOp` code (Add via `ReviveInternalTestItem`, Update via `ReviveTestItemUpdate`, DocumentSynced URI via `ReviveURI`, Remove/Retire/IncrementPendingExtHosts/AddTag/RemoveTag preserved) and passed to `ITestService.publishDiff(controllerID, diff)`; identical batches are applied once even when both Mountain and the poll deliver them.
 * - `sky://test/registered` stays a `cel:test:registered` DOM relay in `InstallFanOut`; this installer does not register it a second time.
 * - Ext-host testing callbacks: when `ITestService.registerExtHost` exists, the installer registers one workbench ext-host controller whose `provideTestFollowups`/`executeTestFollowup`/`disposeTestFollowups`/`getTestsRelatedToCode` relay to the new Cocoon routes `ExtHostTesting$provideTestFollowups` (`cocoon:request`), `ExtHostTesting$executeTestFollowup` (`cocoon:request`), `ExtHostTesting$disposeTestFollowups` (`cocoon:notify`) and `ExtHostTesting$getTestsRelatedToCode` (`cocoon:request`, URI serialized through `toJSON` and position normalized to `{ lineNumber, column }`), returning the real `{ title, id }` followup list and test-id strings. `ITestService.onDidCancelTestRun` is subscribed once and forwards `{ runId, taskId }` (absent ids as `null`, mapped to `undefined` by Cocoon) through Mountain's standalone `cancelExtensionTestRun` Track effect (`DispatchFrontendCommand`), falling back to `cocoon:notify` `ExtHostTesting$cancelExtensionTestRun` when the effect route is unavailable; the effect sends the Cocoon notification and finalizes Mountain's run record (`Cancelled` -> `ResultsPublished`). Registration is idempotent and runs at install and on controller registration.
 * - Result/profile forwarding: `ITestResultService.onResultsChanged` mirrors vanilla `MainThreadTesting`: a `completed` result that Sky did not create from `sky://tests/run-started` is serialized with `toJSONWithMessages()` and sent as `cocoon:notify` `ExtHostTesting$publishTestResults` (so the extension host's `vscode.tests.onDidChangeTestResults` fires with the real workbench result state), and a `removed` result is sent as `ExtHostTesting$disposeRun`. `ITestProfileService.onDidChange` sends `ExtHostTesting$setDefaultRunProfiles` with the `getGroupDefaultProfiles` map for the Run (2), Debug (4) and Coverage (8) bitsets. Sky-created results (Mountain's `sky://tests/run-started`) are skipped because Mountain publishes/disposes them from its own run registry. Rest's `CELExposeAccessor` now exposes the workbench `LiveTestResult` class as `__CEL_SERVICES__.LiveTestResult`/`TestLiveTestResult`.
 * - Native extension-host RPC ownership: when `SkyTestingAdapter.NativeExtensionHostOwns()` is true, stock `MainThreadTesting` receives the raw ext-host frames and owns the workbench ext-host testing controller (`registerExtHost`), the `onDidCancelTestRun` forwarder, the result/profile forwarders, controller/diff registration and profile publication/update/removal. Sky keeps the DOM relays and the Mountain `TestProvider` run mirroring (`sky://tests/*`, `sky://test/*`) but does not register the ext-host callbacks, cancel listener, forwarders, controller/diff or profile mutations, and does not start the legacy `test.poll` loop.
 * - `MUST NOT` throw when the service or a method is missing; failures are swallowed and the gap is logged once through `RecordDiagnostic`.
 *
 * ## Limits
 *
 * - Does not render a Testing panel by itself; without `TestService` the events are DOM-only.
 * - Does not create or persist test controllers or runs in Mountain; it mirrors Cocoon's notifications and registers a controller adapter with the workbench.
 * - The ext-host followup callbacks (`provideTestFollowups`, `executeTestFollowup`, `getTestsRelatedToCode`) reject with an explicit Error when the host invoke is unavailable or the `cocoon:request` fails instead of returning an empty result; `disposeTestFollowups` is a fire-and-forget notification whose transport failure is recorded through `RecordDiagnostic`. The workbench cancel listener is only attached when `ITestService.onDidCancelTestRun` is a function. When `DispatchFrontendCommand` is unavailable the non-native cancel path records a `BridgeServiceCallFailed` diagnostic and falls back to the direct `$cancelExtensionTestRun` notification; Mountain's run record is then finalized only when the ext host reports `$finishedExtensionTestRun`.
 * - Result/profile forwarding is best-effort and listener-scoped: a result without `toJSONWithMessages` (non-persisted) is skipped, `SkyCreatedRuns` membership remains the ownership test even though `LiveTestResult` is exposed (both workbench- and Sky-created live results are `LiveTestResult` instances, so the class cannot distinguish them), and the profile listener relies on `getGroupDefaultProfiles` existing. Duplicate `setDefaultRunProfiles` frames from Mountain and Sky are idempotent in the ext host; duplicate `$publishTestResults`/`$disposeRun` for one run are avoided by the `SkyCreatedRuns` split.
 * - Per-test states, messages and output are applied from `sky://tests/run-updated`; `sky://tests/result` is also relayed and applies its state when the test already exists (idempotent with `run-updated`). `sky://tests/coverage` applies the serialized file coverage to the live run task through `__CEL_SERVICES__.ApplyTestCoverage(Run, TaskID, Coverage)` (which constructs the workbench `TestCoverage` on first append); the serialized coverage's `id` (the ext-host coverage id, also accepted as `payload.coverageID`) is preserved so the workbench `TestCoverage.getCoverageDetails` callback can relay `test.getCoverageDetails` to Cocoon's `ExtHostTesting.$getCoverageDetails` and return real per-line details. The payload is still relayed as `cel:tests:coverage`, and a host without `ApplyTestCoverage` keeps the relay-only fallback.
 * - `ReviveRange` uses the workbench `Range` class exposed as `__CEL_SERVICES__.Range` (Rest `CELExposeAccessor`) when available; the local `RevivedRange` class is only a fallback for a host without that service and implements `getStartPosition`/`getEndPosition`/`isEmpty`/`setStartPosition`/`setEndPosition`/`toJSON`, which covers test decorations and diff revival but not the full workbench `Range` surface.
 * - `sky://tests/profile`/`profile-updated`/`profile-removed` and `sky://tests/diff` are also drained from `test.poll`; idempotent profile registration and bounded diff-batch signatures keep the two paths from double-applying.
 * - Every channel this installer registers (`controller-created`, `run-started`, `run-updated`, `run-ended`, `task-started`, `task-finished`, `result`, `coverage`, `profile`, `profile-updated`, `profile-removed`, `diff` and Mountain's `sky://test/run-started` / `sky://test/run-status-changed`) is declared in Common `SkyEvent.rs`, mirrored in Wind `SkyEvent.ts` and catalogued in generated `SkyChannels.ts`; the listener uses the `SkyEvent` constants rather than raw wire strings.
 */

type Handler = (Payload: any) => void;

/**
 * Stock `MainThreadTesting` receives raw ext-host test frames and owns test
 * controllers, diffs and runs in `ITestService`. Sky keeps `cel:tests:*` DOM
 * events and Mountain-native profile/callback paths, but does not register a
 * second controller or publish the same diff/run state. The yield decision is
 * the generated `SkyTestingAdapter.NativeExtensionHostOwns()` policy
 * consequence of the ownership rows (runtime native-RPC gate; non-native
 * shells keep the Sky controller/diff path).
 */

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

/** Generation fence for the test-poll loop; bumped by every session reset. */
let TestsSessionGeneration = 0;

// ---- Cocoon reverse helpers ----
//
// The ext host's `MainThreadTestingShape` calls are captured by Cocoon's
// `Protocol/Relay` and queued for `test.poll`; the controller adapter below
// turns workbench run/refresh/sync requests into `cocoon:request` calls and
// applies published test diffs to the workbench `ITestService`.

const CocoonRequest = async (
	Method: string,

	Payload: unknown,

	Token?: unknown,
): Promise<any> => {
	try {
		const Call = HostInvoke();

		if (!Call) return undefined;

		// Cancellable calls mint a correlation id so a cancelled workbench
		// token emits the `Cancel` envelope for this request and rejects
		// promptly instead of leaving Mountain's handler running.
		if (Token) {
			return await RequestWithCorrelation(
				Call,

				Channel.CocoonRequest,

				[Method, Payload],

				{ Token: Token as CancellationTokenLike },
			);
		}

		return await Call("MountainIPCInvoke", {
			method: Channel.CocoonRequest,

			params: [Method, Payload],
		});
	} catch {
		return undefined;
	}
};

/**
 * Strict `cocoon:request` used by the ext-host testing callbacks: carries the
 * transport failure to the caller instead of collapsing it into `undefined`.
 */
const CocoonRequestStrict = async (
	Method: string,

	Payload: unknown,
): Promise<{ ok: true; value: any } | { ok: false; error: string }> => {
	try {
		const Call = HostInvoke();

		if (typeof Call !== "function") {
			return { error: "host invoke unavailable", ok: false };
		}

		return {
			ok: true,

			value: await Call("MountainIPCInvoke", {
				method: Channel.CocoonRequest,

				params: [Method, Payload],
			}),
		};
	} catch (Failure) {
		return {
			error: Failure instanceof Error ? Failure.message : String(Failure),

			ok: false,
		};
	}
};

/** Sends one `MountainIPCInvoke` command to Mountain (no Cocoon hop). */
const MountainRequest = async (
	Method: string,

	Payload: unknown,
): Promise<any> => {
	try {
		const Call = HostInvoke();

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
		const Call = HostInvoke();

		if (typeof Call !== "function") return { ok: false };

		return {
			ok: true,

			value: await Call("DispatchFrontendCommand", {
				Argument,

				Command,

				argument: Argument,

				command: Command,
			}),
		};
	} catch {
		return { ok: false };
	}
};

/** Sends one `cocoon:notify` fire-and-forget notification to Cocoon. */
const CocoonNotify = (Method: string, Payload: unknown): void => {
	try {
		const Tauri = HostInvoke();

		if (typeof Tauri !== "function") return;

		const Result = Tauri("MountainIPCInvoke", {
			method: Channel.CocoonNotify,

			params: [Method, Payload],
		}) as
			| { catch?: (Handler: (Failure?: unknown) => unknown) => unknown }
			| undefined;

		Result?.catch?.((Failure?: unknown) => {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`[Sky:Tests] ${Method} notify failed: ${
					Failure instanceof Error ? Failure.message : String(Failure)
				}`,

				{ Source: "InstallTests.ts:CocoonNotify", Tag: "sky-bridge" },
			);
		});
	} catch (Failure) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] ${Method} notify failed: ${
				Failure instanceof Error ? Failure.message : String(Failure)
			}`,

			{ Source: "InstallTests.ts:CocoonNotify", Tag: "sky-bridge" },
		);
	}
};

/** Revive a serialized URI component into the workbench URI object. */
const ReviveURI = (Value: any): any => {
	if (!Value) return undefined;

	const URI = ReadCelService(CelServiceKey.URI);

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

	const RangeCtor = ReadCelService(CelServiceKey.Range);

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

	// Upstream `ITestItem.Serialized` uses `extId`; accept the legacy
	// `extID`/`id` aliases emitted by older Mountain records.
	const ExtID = Item.extId ?? Item.extID ?? Item.id;

	return {
		busy: Item.busy,

		children: undefined,

		description: Item.description,

		error: Item.error,

		extId: ExtID,

		label: Item.label,

		range: Item.range ? ReviveRange(Item.range) : null,

		sortText: Item.sortText,

		tags: Array.isArray(Item.tags) ? Item.tags : [],

		uri: ReviveURI(Item.uri),
	};
};

/** Revive one serialized `InternalTestItem`. */
const ReviveInternalTestItem = (Value: any): any => {
	const Item = ReviveTestItem(Value?.item);

	const ExtID = String(Item.extId ?? "");

	const Delimiter = ExtID.indexOf("\u0000");

	return {
		controllerID: String(
			Value?.controllerId ??
				Value?.controllerID ??
				(Delimiter === -1 ? ExtID : ExtID.slice(0, Delimiter)),
		),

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
			Item.uri = ReviveURI(Patch.uri);
		}

		if (Patch.range !== undefined) {
			Item.range = Patch.range ? ReviveRange(Patch.range) : null;
		}
	}

	return {
		expand: Value?.expand,

		extId: Value?.extId ?? Value?.extID ?? Value?.id,

		item: Item,
	};
};

/** Revive one serialized `VSBuffer` (or string) into the workbench buffer. */
const ReviveBuffer = (Value: any): any => {
	if (Value === undefined || Value === null) return null;

	const VSBuffer = ReadCelService(CelServiceKey.VSBuffer);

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

			if (typeof Bytes === "string") {
				const Decoded = DecodeBase64(Bytes);

				if (Decoded) return VSBuffer.wrap(Decoded);
			}

			if (
				Bytes &&
				typeof Bytes === "object" &&
				Bytes.data !== undefined
			) {
				return ReviveBuffer({ buffer: Bytes.data });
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

	const URI = ReviveURI(Value.uri ?? Value.resource);

	const Range = Value.range ? ReviveRange(Value.range) : undefined;

	if (!URI && !Range) return undefined;

	return { range: Range, uri: URI };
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
									column: Number(Frame.position.column ?? 1),

									lineNumber: Number(
										Frame.position.lineNumber ?? 1,
									),
								}
							: undefined,

						uri: ReviveURI(Frame?.uri),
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

			uri: ReviveURI(Value.uri),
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
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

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
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] RegisterController failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:688",
				Tag: "sky-bridge",
			},
		);
	}
};

/** Register one ext-host test run profile with the workbench profile service. */
const RegisterTestProfile = (Profile: any): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	if (!Profile || typeof Profile !== "object") return;

	const Profiles = GetTestProfileService();

	if (!Profiles || typeof Profiles.addProfile !== "function") return;

	// Upstream `ITestRunProfile` uses `controllerId`/`profileId` (numeric);
	// accept the legacy `controllerID`/`profileID` spellings too.
	const ControllerID = String(
		Profile?.controllerId ?? Profile?.controllerID ?? "",
	);

	const ProfileIDValue = Profile?.profileId ?? Profile?.profileID;

	const ProfileID = String(ProfileIDValue ?? "");

	if (!ControllerID || !ProfileID) return;

	const ProfileIDNumber = Number(ProfileIDValue);

	const NormalizedProfile = {
		...Profile,

		controllerId: ControllerID,

		group: Number.isFinite(Number(Profile.group))
			? Number(Profile.group)
			: 0,

		hasConfigurationHandler: !!Profile.hasConfigurationHandler,

		isDefault: !!Profile.isDefault,

		label: String(Profile.label ?? ""),

		profileId: Number.isFinite(ProfileIDNumber)
			? ProfileIDNumber
			: ProfileIDValue,

		supportsContinuousRun: !!Profile.supportsContinuousRun,

		tag: Profile.tag ?? null,
	};

	const Controller = RegisteredAdapters.get(ControllerID);

	if (!Controller) {
		let Pending = PendingProfiles.get(ControllerID);

		if (!Pending) {
			Pending = new Map();

			PendingProfiles.set(ControllerID, Pending);
		}

		Pending.set(ProfileID, Profile);

		return;
	}

	try {
		const Key = `${ControllerID}\u0000${ProfileID}`;

		let Known = AppliedProfileKeys.has(Key);

		if (!Known && typeof Profiles.getControllerProfiles === "function") {
			try {
				const Existing = Profiles.getControllerProfiles(ControllerID);

				Known =
					Array.isArray(Existing) &&
					Existing.some(
						(Each: any) =>
							String(Each?.profileId ?? Each?.profileID) ===
							ProfileID,
					);
			} catch {
				/* keep the local dedupe answer */
			}
		}

		if (Known && typeof Profiles.updateProfile === "function") {
			Profiles.updateProfile(
				ControllerID,

				NormalizedProfile.profileId,

				NormalizedProfile,
			);
		} else {
			Profiles.addProfile(Controller, NormalizedProfile);

			AppliedProfileKeys.add(Key);
		}
	} catch {
		/* profile shape may be incomplete */
	}
};

/** Remove one (or every) test run profile for a controller. */
const RemoveTestProfile = (
	ControllerID: string,

	ProfileID?: string | number,
): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	const Profiles = GetTestProfileService();

	if (!Profiles || typeof Profiles.removeProfile !== "function") return;

	const NormalizedProfileID =
		ProfileID === undefined || ProfileID === null
			? undefined
			: Number.isFinite(Number(ProfileID))
				? Number(ProfileID)
				: ProfileID;

	const Pending = PendingProfiles.get(ControllerID);

	if (Pending) {
		if (NormalizedProfileID === undefined) {
			PendingProfiles.delete(ControllerID);
		} else {
			Pending.delete(String(NormalizedProfileID));
		}
	}

	if (NormalizedProfileID === undefined) {
		const Prefix = `${ControllerID}\u0000`;

		for (const Key of AppliedProfileKeys) {
			if (Key.indexOf(Prefix) === 0) AppliedProfileKeys.delete(Key);
		}
	} else {
		AppliedProfileKeys.delete(
			`${ControllerID}\u0000${String(NormalizedProfileID)}`,
		);
	}

	try {
		Profiles.removeProfile(ControllerID, NormalizedProfileID);
	} catch {
		/* profile service may not know the controller */
	}
};

/** Update one test run profile configuration. */
const UpdateTestProfile = (
	ControllerID: string,

	ProfileID: string | number,

	Update: any,
): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	const Profiles = GetTestProfileService();

	if (!Profiles || typeof Profiles.updateProfile !== "function") return;

	try {
		Profiles.updateProfile(
			ControllerID,

			Number.isFinite(Number(ProfileID)) ? Number(ProfileID) : ProfileID,

			Update ?? {},
		);
	} catch {
		/* profile service may not know the profile */
	}
};

/** Deterministic JSON key order for diff batch dedupe across Rust/JS paths. */
const StableJSON = (Value: any): any => {
	if (Array.isArray(Value)) return Value.map(StableJSON);

	if (Value && typeof Value === "object") {
		const Out: any = {};

		for (const Key of Object.keys(Value).sort()) {
			Out[Key] = StableJSON(Value[Key]);
		}

		return Out;
	}

	return Value;
};

/** Publish one ext-host test diff batch to the workbench `ITestService`. */
const PublishTestDiff = (ControllerID: string, Diff: unknown): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	const Svc = GetTestService();

	if (!Svc || typeof Svc.publishDiff !== "function" || !Array.isArray(Diff)) {
		return;
	}

	let Signature = "";

	try {
		Signature = `${ControllerID}\u0000${JSON.stringify(StableJSON(Diff))}`;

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
			ControllerID,

			Diff.map(ReviveDiffOp),
		);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] PublishTestDiff failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:918",
				Tag: "sky-bridge",
			},
		);
	}
};

/**
 * Minimal observable shape the Testing panel reads with `.get()` / `.read()`.
 * `set` notifies subscribers so controller label/capability updates from
 * `$updateController` reach the workbench without re-registering.
 */
const MakeMutableObservable = <T>(Initial: T) => {
	let Current = Initial;

	const Listeners = new Set<(Value: T) => void>();

	return {
		get: () => Current,

		onDidChange: (Listener: (Value: T) => void) => {
			Listeners.add(Listener);

			return {
				dispose: () => {
					Listeners.delete(Listener);
				},
			};
		},

		read: () => Current,

		set: (Next: T) => {
			if (Object.is(Next, Current)) return;

			Current = Next;

			for (const Listener of [...Listeners]) {
				try {
					Listener(Next);
				} catch {
					/* one listener must not block the update */
				}
			}
		},
	};
};

/**
 * Build the minimal `ITestController` surface the workbench Testing panel
 * needs to list a controller. Test discovery and run execution stay in
 * Cocoon; this adapter intentionally exposes no items and no run profiles.
 */
const BuildTestController = (
	ID: string,

	Label: string,

	Capabilities?: number,
) => {
	const CapabilitiesObservable = MakeMutableObservable(
		typeof Capabilities === "number" && Number.isFinite(Capabilities)
			? Capabilities
			: 2 /* Refresh */ | 4 /* CodeRelatedToTest */,
	);

	const LabelObservable = MakeMutableObservable(Label || ID);

	return {
		capabilities: CapabilitiesObservable,

		capabilitiesObservable: CapabilitiesObservable,

		configureRunProfile: async (ProfileID: string) => {
			await CocoonRequest("test.configureRunProfile", {
				controllerID: ID,

				profileID: ProfileID,
			});
		},

		expandTest: async (TestID: string, Levels: number) => {
			await CocoonRequest("test.expandTest", {
				levels: Number.isFinite(Levels) ? Levels : -1,

				testID: TestID,
			});
		},

		getRelatedCode: async (TestID: string, _Token: unknown) => {
			const Result = await CocoonRequest("test.getRelatedCode", {
				testID: TestID,
			});

			return (Array.isArray(Result) ? Result : [])
				.map((Location: any) => ({
					range: Location?.range
						? ReviveRange(Location.range)
						: undefined,

					uri: ReviveURI(Location?.uri),
				}))
				.filter((Location: any) => !!Location.uri);
		},

		id: ID,

		label: LabelObservable,

		labelObservable: LabelObservable,

		refreshTests: async (_Token: unknown) => {
			// No Tauri invoke (or the command is unavailable): fall back to the
			// direct Cocoon reverse route, which still invokes the ext host's
			// `$refreshTests` even though Mountain's reverse state is not updated.
			if (
				(await MountainRequest("sky:test:refresh", {
					controllerID: ID,
				})) === undefined
			) {
				await CocoonRequest("test.refreshTests", {
					controllerID: ID,
				});
			}
		},

		runTests: async (Requests: unknown, Token: unknown) => {
			const Reqs = Array.isArray(Requests) ? Requests : [];

			const Result = await CocoonRequest(
				"test.runTests",

				{
					requests: Reqs,
				},

				Token,
			);

			return Array.isArray(Result)
				? Result
				: Reqs.map(() => ({}) as { error?: string });
		},

		startContinuousRun: async (Requests: unknown, Token: unknown) => {
			const Reqs = Array.isArray(Requests) ? Requests : [];

			const Result = await CocoonRequest(
				"test.startContinuousRun",

				{
					requests: Reqs,
				},

				Token,
			);

			return Array.isArray(Result)
				? Result
				: Reqs.map(() => ({}) as { error?: string });
		},

		syncTests: async () => {
			await CocoonRequest("test.syncTests", { controllerID: ID });
		},
	};
};

/** Apply an ext-host `$updateController` label/capability patch to the adapter. */
const UpdateController = (ID: string, Patch: any): void => {
	if (!ID || !Patch || typeof Patch !== "object") return;

	const Adapter = RegisteredAdapters.get(ID);

	if (!Adapter) return;

	if (typeof Patch.label === "string") {
		Adapter.labelObservable?.set(Patch.label);
	}

	if (
		typeof Patch.capabilities === "number" &&
		Number.isFinite(Patch.capabilities)
	) {
		Adapter.capabilitiesObservable?.set(Patch.capabilities);
	}
};

/**
 * Register the workbench ext-host testing controller (`ITestService.registerExtHost`)
 * so follow-up pulls and related-test lookups relay to the Cocoon
 * `ExtHostTesting$*` routes instead of no-oping.
 */
const RegisterExtHostTesting = (Svc: any): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	if (
		ExtHostTestingRegistration ||
		!Svc ||
		typeof Svc.registerExtHost !== "function"
	) {
		return;
	}

	try {
		ExtHostTestingRegistration = Svc.registerExtHost({
			disposeTestFollowups: (IDs: number[]) => {
				CocoonNotify("ExtHostTesting$disposeTestFollowups", [
					Array.isArray(IDs) ? IDs : [],
				]);
			},

			executeTestFollowup: async (ID: number) => {
				const Outcome = await CocoonRequestStrict(
					"ExtHostTesting$executeTestFollowup",

					[ID],
				);

				if (!Outcome.ok) {
					throw new Error(
						`[Sky:Tests] executeTestFollowup failed: ${Outcome.error}`,
					);
				}
			},

			getTestsRelatedToCode: async (
				URI: any,

				Position: any,

				_Token: unknown,
			) => {
				const Outcome = await CocoonRequestStrict(
					"ExtHostTesting$getTestsRelatedToCode",

					[
						URI && typeof URI.toJSON === "function"
							? URI.toJSON()
							: URI,

						Position && typeof Position === "object"
							? {
									column:
										Number(
											(Position as any).column ??
												(Position as any).character ??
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

				if (!Outcome.ok) {
					throw new Error(
						`[Sky:Tests] getTestsRelatedToCode failed: ${Outcome.error}`,
					);
				}

				return Array.isArray(Outcome.value)
					? Outcome.value.filter(
							(Each: any) => typeof Each === "string",
						)
					: [];
			},

			provideTestFollowups: async (Req: any, _Token: unknown) => {
				const Outcome = await CocoonRequestStrict(
					"ExtHostTesting$provideTestFollowups",

					[Req ?? {}],
				);

				if (!Outcome.ok) {
					throw new Error(
						`[Sky:Tests] provideTestFollowups failed: ${Outcome.error}`,
					);
				}

				if (!Array.isArray(Outcome.value)) return [];

				return Outcome.value
					.map((Each: any) => ({
						id: Number(Each?.id),

						title: String(Each?.title ?? ""),
					}))
					.filter((Each: any) => Number.isFinite(Each.id));
			},
		});
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] registerExtHost failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:1190",
				Tag: "sky-bridge",
			},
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
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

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
			const RunID = Event?.runId;

			const TaskID = Event?.taskId;

			const Payload = [
				RunID === undefined || RunID === null || RunID === ""
					? null
					: RunID,

				TaskID === undefined || TaskID === null || TaskID === ""
					? null
					: TaskID,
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

				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					"[Sky:Tests] cancelExtensionTestRun effect unavailable; using direct Cocoon notification",

					{ Source: "InstallTests.ts:RegisterCancelForwarder", Tag: "sky-bridge" },
				);

				CocoonNotify("ExtHostTesting$cancelExtensionTestRun", Payload);
			});
		});
	} catch (Error) {
		CancelForwarderRegistered = false;

		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] onDidCancelTestRun failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:1249",
				Tag: "sky-bridge",
			},
		);
	}
};

/**
 * Check whether `ITestService` is available. Returns the service
 * object or `null` so callers can gracefully degrade.
 */
const GetTestService = (): any => {
	try {
		return ReadCelService(CelServiceKey.TestService) ?? null;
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
		const Services = ReadCelService();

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
		const Services = ReadCelService();

		return Services?.TestResultService ?? Services?.TestResults ?? null;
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
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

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

						const RunID = String(Serialized?.id ?? "");

						if (!RunID || SkyCreatedRuns.has(RunID)) return;

						CocoonNotify(
							"ExtHostTesting$publishTestResults",

							[Serialized],
						);
					} else if (Event && "removed" in Event) {
						for (const Removed of Event.removed ?? []) {
							const RunID = String(Removed?.id ?? "");

							if (!RunID || SkyCreatedRuns.has(RunID)) {
								continue;
							}

							CocoonNotify("ExtHostTesting$disposeRun", [RunID]);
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
							Profiles.getGroupDefaultProfiles?.(Group) ?? [];

						for (const Profile of GroupDefaults) {
							const ControllerID = String(
								Profile?.controllerId ??
									Profile?.controllerID ??
									"",
							);

							const ProfileID =
								Profile?.profileId ?? Profile?.profileID;

							if (
								!ControllerID ||
								ProfileID === undefined ||
								ProfileID === null
							) {
								continue;
							}

							(Defaults[ControllerID] ??= []).push(ProfileID);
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

	RunID: string,

	ControllerID: string,
): any => {
	if (
		!Results ||
		typeof Results.getResult !== "function" ||
		typeof Results.createLiveResult !== "function"
	) {
		return null;
	}

	try {
		const Existing = Results.getResult(RunID);

		if (Existing) return Existing;

		const Created = Results.createLiveResult({
			continuous: false,

			controllerId: ControllerID,

			exclude: [],

			id: RunID,

			include: [],

			persist: true,

			preserveFocus: true,
		});

		SkyCreatedRuns.add(RunID);

		return Created;
	} catch {
		return null;
	}
};

/** Ensure the live result has a task entry for `TaskID` before an update. */
const EnsureTask = (
	Result: any,

	TaskID: string,

	ControllerID: string,
): void => {
	if (!Result || !TaskID || typeof Result.addTask !== "function") return;

	if (
		(Array.isArray(Result.tasks) ? Result.tasks : []).some(
			(Task: any) => String(Task?.id) === TaskID,
		)
	)
		return;

	try {
		Result.addTask({
			ctrlId: ControllerID,

			id: TaskID,

			name: TaskID,

			running: true,
		});
	} catch {
		/* task add failed - the update is dropped below */
	}
};

/** Apply one ext-host test run update to the workbench live result. */
const ApplyRunUpdate = (
	Result: any,

	ControllerID: string,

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

		if (Tests.length && typeof Result.addTestChainToRun === "function") {
			Result.addTestChainToRun(ControllerID, Tests);
		}

		return;
	}

	if (Type === "state") {
		const TaskID = String(Update.taskId ?? "");

		if (!TaskID) return;

		EnsureTask(Result, TaskID, ControllerID);

		if (typeof Result.updateState === "function") {
			Result.updateState(
				String(Update.testId ?? Update.testID ?? ""),

				TaskID,

				typeof Update.state === "number" ? Update.state : 0,

				Update.duration,
			);
		}

		return;
	}

	if (Type === "messages") {
		const TaskID = String(Update.taskId ?? "");

		if (!TaskID) return;

		EnsureTask(Result, TaskID, ControllerID);

		const Messages = Array.isArray(Update.messages) ? Update.messages : [];

		if (typeof Result.appendMessage === "function") {
			for (const Raw of Messages) {
				const Message = ReviveTestMessage(Raw);

				if (!Message) continue;

				Result.appendMessage(
					String(Update.testId ?? Update.testID ?? ""),

					TaskID,

					Message,
				);
			}
		}

		return;
	}

	if (Type === "output") {
		const TaskID = String(Update.taskId ?? "");

		if (!TaskID) return;

		EnsureTask(Result, TaskID, ControllerID);

		const Buffer = ReviveBuffer(Update.output);

		if (Buffer && typeof Result.appendOutput === "function") {
			Result.appendOutput(
				Buffer,

				TaskID,

				ReviveLocation(Update.location),

				(Update.testId ?? Update.testID)
					? String(Update.testId ?? Update.testID)
					: undefined,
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

	const RunID = String(
		Payload?.runId ??
			Payload?.id ??
			Payload?.RunIdentifier ??
			Payload?.runID ??
			"",
	);

	const ControllerID = String(
		Payload?.controllerID ??
			Payload?.controllerId ??
			Payload?.ControllerIdentifier ??
			"",
	);

	if (!RunID) return;

	try {
		if (
			typeof Results.getResult === "function" &&
			Results.getResult(RunID)
		) {
			return;
		}
	} catch {
		/* fall through to create */
	}

	const ProfileID = String(
		Payload?.profileID ??
			Payload?.profileId ??
			Payload?.profile?.id ??
			Payload?.ProfileIdentifier ??
			"",
	);

	const ProfileNumber = Number(ProfileID);

	const Group = Number.isFinite(Number(Payload?.group ?? Payload?.Group))
		? Number(Payload?.group ?? Payload?.Group)
		: 2;

	const RawInclude = Array.isArray(Payload?.include)
		? Payload.include
		: Array.isArray(Payload?.testIds)
			? Payload.testIds
			: Array.isArray(Payload?.testIDs)
				? Payload.testIDs
				: [];

	const Include =
		RawInclude.length > 0 ? RawInclude : ControllerID ? [ControllerID] : [];

	const Exclude = Array.isArray(Payload?.exclude) ? Payload.exclude : [];

	try {
		Results.createLiveResult({
			continuous: !!Payload?.continuous,

			controllerId: ControllerID,

			exclude: Exclude,

			id: RunID,

			include: Include,

			persist: Payload?.persist !== false,

			preserveFocus: Payload?.preserveFocus !== false,

			profile:
				ProfileID && Number.isFinite(ProfileNumber)
					? { group: Group, id: ProfileNumber }
					: undefined,
		});

		SkyCreatedRuns.add(RunID);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] createLiveResult failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:1700",
				Tag: "sky-bridge",
			},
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

	if (!GetTestService()) {
		let Logged = false;

		try {
			Logged = !!(globalThis as any).__CEL_TESTS_GAP_LOGGED;
		} catch {
			/* use default false */
		}

		if (!Logged) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[Sky:Tests] ITestService not exposed in __CEL_SERVICES__ - test lifecycle dispatched as cel:tests:* DOM events only (no Testing panel rendering)",

				{
					Source: "InstallTests.ts:1730",
					Tag: "sky-bridge",
				},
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
		const { controllerID, label } = Payload ?? {};

		const ID = String(
			controllerID ??
				Payload?.controllerId ??
				Payload?.ControllerIdentifier ??
				"",
		);

		if (!ID) return;

		RegisterController(
			ID,

			String(label ?? Payload?.Label ?? ID),

			typeof (Payload?.capabilities ?? Payload?.Capabilities) === "number"
				? (Payload?.capabilities ?? Payload?.Capabilities)
				: undefined,
		);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] HandleControllerCreated failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:1768",
				Tag: "sky-bridge",
			},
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

	const RunID = String(
		Payload?.runId ?? Payload?.RunIdentifier ?? Payload?.id ?? "",
	);

	const ControllerID = String(
		Payload?.controllerID ??
			Payload?.controllerId ??
			Payload?.ControllerIdentifier ??
			"",
	);

	let Updates = Payload?.updates ?? Payload?.value ?? [];

	if (Updates && !Array.isArray(Updates) && Array.isArray(Updates.value)) {
		Updates = Updates.value;
	}

	if (!RunID || !Array.isArray(Updates)) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) Result = EnsureLiveResult(Results, RunID, ControllerID);

	if (!Result) return;

	for (const Update of Updates) {
		try {
			ApplyRunUpdate(Result, ControllerID, Update);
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

	const RunID = String(
		Payload?.runId ?? Payload?.RunIdentifier ?? Payload?.id ?? "",
	);

	if (!RunID) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) {
		SkyCreatedRuns.delete(RunID);

		return;
	}

	if (
		Payload?.results &&
		typeof Payload.results === "object" &&
		Object.keys(Payload.results).length > 0 &&
		(typeof Result.getStateById !== "function" ||
			Object.keys(Payload.results).some((TestID) => {
				try {
					return !!Result.getStateById(TestID);
				} catch {
					return false;
				}
			}))
	) {
		let TaskID = String(
			(Array.isArray(Result.tasks) ? Result.tasks : [])[0]?.id ?? "",
		);

		const ControllerID = String(
			Payload?.controllerID ??
				Payload?.controllerId ??
				Payload?.ControllerIdentifier ??
				"",
		);

		if (!TaskID) {
			TaskID = "run";

			EnsureTask(Result, TaskID, ControllerID);
		}

		for (const [TestID, Record] of Object.entries(Payload.results)) {
			if (!TaskID || !Record || typeof Record !== "object") {
				continue;
			}

			if (
				typeof Result.getStateById === "function" &&
				!Result.getStateById(TestID)
			) {
				continue;
			}

			const RecordTaskID = String((Record as any).taskId ?? "") || TaskID;

			if (RecordTaskID !== TaskID) {
				EnsureTask(Result, RecordTaskID, ControllerID);
			}

			try {
				Result.updateState?.(
					TestID,

					RecordTaskID,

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
		SkyCreatedRuns.has(RunID) &&
		Result.completedAt === undefined &&
		typeof Result.markComplete === "function"
	) {
		try {
			Result.markComplete();
		} catch {
			/* result already completed by another path */
		}
	}

	SkyCreatedRuns.delete(RunID);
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

	const RunID = String(Payload?.runId ?? "");

	const Task = Payload?.task ?? Payload;

	if (!RunID || !Task || typeof Task !== "object") return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) {
		Result = EnsureLiveResult(
			Results,

			RunID,

			String(
				Payload?.controllerID ??
					Payload?.controllerId ??
					Task?.ctrlId ??
					Task?.ctrlID ??
					"",
			),
		);
	}

	if (!Result || typeof Result.addTask !== "function") return;

	const TaskID = String(Task.id ?? "");

	if (!TaskID) return;

	const Existing = (Array.isArray(Result.tasks) ? Result.tasks : []).find(
		(Each: any) => String(Each?.id) === TaskID,
	);

	if (Existing) {
		if (Task.name) Existing.name = Task.name;

		const TaskControllerID = Task.ctrlId ?? Task.ctrlID;

		if (TaskControllerID) {
			Existing.ctrlId = TaskControllerID;

			Existing.ctrlID = TaskControllerID;
		}

		if (typeof Task.running === "boolean") {
			Existing.running = Task.running;
		}

		return;
	}

	try {
		const TaskControllerID = Task.ctrlId ?? Task.ctrlID;

		Result.addTask({
			...Task,

			ctrlId: TaskControllerID,

			ctrlID: TaskControllerID,

			id: TaskID,
		});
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

	const RunID = String(Payload?.runId ?? "");

	const TaskID = String(Payload?.taskId ?? "");

	if (!RunID || !TaskID) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result || typeof Result.markTaskComplete !== "function") return;

	const Task = (Array.isArray(Result.tasks) ? Result.tasks : []).find(
		(Each: any) => String(Each?.id) === TaskID,
	);

	if (Task && Task.running === false) return;

	try {
		Result.markTaskComplete(TaskID);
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

	const RunID = String(Payload?.runId ?? Payload?.RunIdentifier ?? "");

	const TestID = String(
		Payload?.testID ?? Payload?.testId ?? Payload?.TestIdentifier ?? "",
	);

	if (!RunID || !TestID) return;

	let Result: any = null;

	try {
		Result = Results.getResult?.(RunID) ?? null;
	} catch {
		Result = null;
	}

	if (!Result) return;

	if (
		typeof Result.getStateById === "function" &&
		!Result.getStateById(TestID)
	) {
		return;
	}

	const ControllerID = String(
		Payload?.controllerID ??
			Payload?.controllerId ??
			Payload?.ControllerIdentifier ??
			"",
	);

	const Tasks = Array.isArray(Result.tasks) ? Result.tasks : [];

	let TaskID = String(Payload?.taskId ?? "");

	if (!TaskID && Tasks.length) {
		TaskID = String(Tasks[0]?.id ?? "");
	}

	if (!TaskID) TaskID = "run";

	EnsureTask(Result, TaskID, ControllerID);

	if (typeof Result.updateState === "function") {
		try {
			Result.updateState(
				TestID,

				TaskID,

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
		const Apply = ReadCelService(CelServiceKey.ApplyTestCoverage);

		if (typeof Apply !== "function") return;

		const Results = GetTestResultService();

		const RunID = String(
			Payload?.runId ?? Payload?.RunIdentifier ?? Payload?.id ?? "",
		);

		const TaskID = String(Payload?.taskId ?? Payload?.TaskIdentifier ?? "");

		const Coverage = Payload?.coverage ?? Payload?.Coverage;

		if (!RunID || !TaskID || !Coverage) return;

		// Keep the ext-host coverage id on the serialized coverage so the
		// workbench `TestCoverage.getCoverageDetails` callback can pull the
		// detailed per-line coverage through `test.getCoverageDetails`.
		const CoverageID =
			Coverage?.id ?? Payload?.coverageID ?? Payload?.CoverageId;

		if (
			CoverageID !== undefined &&
			CoverageID !== null &&
			CoverageID !== "" &&
			typeof Coverage === "object" &&
			!Coverage.id
		) {
			Coverage.id = CoverageID;
		}

		const Result = Results?.getResult?.(RunID) ?? null;

		if (!Result) return;

		Apply(Result, TaskID, Coverage);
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

	const ControllerID = String(
		Payload?.controllerID ?? Payload?.controllerId ?? "",
	);

	if (!ControllerID) return;

	UpdateTestProfile(
		ControllerID,

		Payload?.profileID ?? Payload?.profileId,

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

	const ControllerID = String(
		Payload?.controllerID ?? Payload?.controllerId ?? "",
	);

	if (!ControllerID) return;

	RemoveTestProfile(
		ControllerID,

		Payload?.profileID ?? Payload?.profileId,
	);
};

/** A test diff batch was published by Mountain. */
const HandleDiff: Handler = (Payload: any): void => {
	try {
		Relay("cel:tests:diff", Payload);
	} catch {
		/* swallow */
	}

	const ControllerID = String(
		Payload?.controllerID ??
			Payload?.controllerId ??
			Payload?.controllerIdentifier ??
			Payload?.ControllerIdentifier ??
			"",
	);

	const Diff = Payload?.diff ?? Payload?.Diff;

	if (ControllerID && Array.isArray(Diff)) {
		PublishTestDiff(ControllerID, Diff);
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
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`TestService=object methods=${
				Object.keys(Svc)
					.filter((K) => typeof Svc[K] === "function")
					.join(",") || "(none)"
			} TestProfileService=${Profiles ? "object" : "null"} TestResultService=${
				Results ? "object" : "null"
			}`,

			{
				Source: "InstallTests.ts:2372",
				Tag: "cel-services",
			},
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
const PendingEvents: Array<{ Channel: string; Payload: any }> = [];

const EventHandlers = new Map<string, Handler>();

let ReadinessHooked = false;

/**
 * Dispose every registered test controller, listener and pending event and
 * advance the session generation so an in-flight poll from the previous
 * extension-host session cannot write into the next session.
 */
export const ResetTestsSession = (): void => {
	TestsSessionGeneration += 1;

	for (const Disposable of RegisteredControllers.values()) {
		try {
			Disposable?.dispose?.();
		} catch {
			/* controller already disposed */
		}
	}

	RegisteredControllers.clear();

	RegisteredAdapters.clear();

	SkyCreatedRuns.clear();

	PendingProfiles.clear();

	AppliedProfileKeys.clear();

	AppliedDiffSignatures.clear();

	PendingEvents.splice(0);

	EventHandlers.clear();

	ReadinessHooked = false;

	try {
		ExtHostTestingRegistration?.dispose?.();
	} catch {
		/* ext-host testing registration already disposed */
	}

	ExtHostTestingRegistration = null;

	CancelForwarderRegistered = false;

	WorkbenchForwardersRegistered = false;
};

const ReplayPendingEvents = (): void => {
	const Svc = GetTestService();

	if (!Svc) return;

	RegisterExtHostTesting(Svc);

	RegisterCancelForwarder(Svc);

	RegisterWorkbenchForwarders(Svc);

	const Events = PendingEvents.splice(0);

	for (const Event of Events) {
		try {
			EventHandlers.get(Event.Channel)?.(Event.Payload);
		} catch {
			/* one bad queued event must not stop the replay */
		}
	}
};

const RegisterGuarded = async (
	Register: (Channel: string, Handler: Handler) => Promise<void>,

	Channel: string,

	Handler: Handler,
): Promise<void> => {
	EventHandlers.set(Channel, Handler);

	await Register(Channel, (Payload: any) => {
		if (!GetTestService()) {
			PendingEvents.push({ Channel, Payload });

			if (!ReadinessHooked) {
				ReadinessHooked = true;

				// Keep listening: `cel:workbench-ready` can arrive before
				// `__CEL_SERVICES__` is populated; `cel:services-ready` is
				// the event that actually carries the testing services.
				OnServicesReady(ReplayPendingEvents, { Once: false });
			}

			return;
		}

		Handler(Payload);
	});
};

export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;

	RegisterCleanup?: (Cleanup: () => void) => void;
}): Promise<void> => {
	const { Register, RegisterCleanup } = Dependencies;

	const Cleanup = (): void => ResetTestsSession();

	if (typeof RegisterCleanup === "function") {
		RegisterCleanup(Cleanup);
	} else if (
		typeof window !== "undefined" &&
		typeof window.addEventListener === "function"
	) {
		window.addEventListener("pagehide", Cleanup, { once: true });
	}

	ProbeTestService();

	RegisterExtHostTesting(GetTestService());

	RegisterCancelForwarder(GetTestService());

	RegisterWorkbenchForwarders(GetTestService());

	// Long-poll Cocoon for test controller/diff events captured from the ext
	// host's `MainThreadTestingShape` calls. A failed poll backs off before
	// retrying so a disconnected bridge does not spin.
	const StartTestPolling = (): void => {
		let Running = false;

		const Generation = TestsSessionGeneration;

		void (async (): Promise<void> => {
			if (Running) return;

			Running = true;

			for (;;) {
				if (Generation !== TestsSessionGeneration) {
					Running = false;

					return;
				}

				let Response: any;

				try {
					Response = await CocoonRequest("test.poll", {
						timeoutMs:
							ResolveOperationClass("Rpc.Request")
								.TimeoutMilliseconds,
					});
				} catch {
					Response = undefined;
				}

				if (Generation !== TestsSessionGeneration) {
					Running = false;

					return;
				}

				if (Response && Array.isArray(Response.events)) {
					for (const Event of Response.events) {
						try {
							if (Event?.kind === "controller") {
								RegisterController(
									String(Event.controllerID ?? ""),

									String(
										Event.label ?? Event.controllerID ?? "",
									),

									typeof Event.capabilities === "number"
										? Event.capabilities
										: undefined,
								);
							} else if (Event?.kind === "controller-updated") {
								UpdateController(
									String(Event.controllerID ?? ""),

									Event.patch,
								);
							} else if (
								Event?.kind === "unregister-controller"
							) {
								const ID = String(Event.controllerID ?? "");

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
									String(Event.controllerID ?? ""),

									Event.diff,
								);
							} else if (Event?.kind === "profile") {
								RegisterTestProfile(Event.profile);
							} else if (Event?.kind === "remove-profile") {
								RemoveTestProfile(
									String(Event.controllerID ?? ""),

									Event.profileID,
								);
							} else if (Event?.kind === "update-profile") {
								UpdateTestProfile(
									String(Event.controllerID ?? ""),

									Event.profileID,

									Event.update,
								);
							}
						} catch {
							/* one bad event must not kill the poll loop */
						}
					}

					continue;
				}

				await Sleep(
					SystemClock,

					ResolveOperationClass("Bridge.ServiceReadiness.Retry")
						.RetryMilliseconds,
				);
			}
		})();
	};

	if (
		!SkyTestingAdapter.NativeExtensionHostOwns() &&
		typeof HostInvoke() === "function"
	) {
		let PollingStarted = false;

		const StartPollingWhenReady = (): void => {
			if (PollingStarted || !GetTestService()) return;

			PollingStarted = true;

			StartTestPolling();
		};

		if (GetTestService()) {
			StartPollingWhenReady();
		} else {
			OnServicesReady(StartPollingWhenReady, { Once: false });
		}
	}

	await RegisterGuarded(Register, SkyEvent.TestsDiff, HandleDiff);

	await RegisterGuarded(Register, SkyEvent.TestsRunUpdated, HandleRunUpdated);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsTaskStarted,

		HandleTaskStarted,
	);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsTaskFinished,

		HandleTaskFinished,
	);

	await RegisterGuarded(Register, SkyEvent.TestsCoverage, HandleCoverage);

	await RegisterGuarded(Register, SkyEvent.TestsProfile, HandleProfile);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsProfileUpdated,

		HandleProfileUpdated,
	);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsProfileRemoved,

		HandleProfileRemoved,
	);

	await RegisterGuarded(
		Register,

		SkyEvent.TestsControllerCreated,

		HandleControllerCreated,
	);

	await RegisterGuarded(Register, SkyEvent.TestsRunStarted, HandleRunStarted);

	await RegisterGuarded(Register, SkyEvent.TestsRunEnded, HandleRunEnded);

	await RegisterGuarded(Register, SkyEvent.TestsResult, HandleTestResult);

	await RegisterGuarded(
		Register,

		SkyEvent.TestRunStarted,

		HandleTestProviderRunStarted,
	);

	await RegisterGuarded(
		Register,

		SkyEvent.TestRunStatusChanged,

		HandleTestProviderRunStatusChanged,
	);
};
