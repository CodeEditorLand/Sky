/**
 * # Sky/Source/Function/Sky/Bridge/InstallComments.ts: comment-state mirror and workbench Comments viewlet bridge.
 *
 * ## Contract
 *
 * - Default export `(Dependencies) -> Promise<void>` taking `Register`; awaits
 *   `Register` for `SkyEvent.CommentsThreadsChanged`
 *   (`sky://comments/threads-changed`).
 * - Maintains a per-page mirror of comment controllers and threads keyed by
 *   `controllerHandle` and `threadHandle`; `registerController` creates the
 *   controller entry, `createThread`/`updateThread`/`revealThread`/`hideThread`
 *   upsert the thread snapshot, `deleteThread` drops it and
 *   `unregisterController` drops the controller and its threads. Other actions
 *   (`updateControllerFeatures`, `updateCommentingRanges`, `createView`,
 *   `disposeView`, `runViewAction`) are recorded on the controller entry.
 *   Both `MainThreadServices` and the `CommentsProvider` trait emit this
 *   channel with the same `{ action, controllerHandle, threadHandle, thread? }`
 *   shape, so trait-driven mutations reach the mirror too.
 * - When `__CEL_SERVICES__.Comment`/`CommentService` exposes the workbench
 *   `ICommentService`, the bridge registers one bridge `ICommentController`
 *   per Mountain controller (unique owner = the Mountain controller handle) and applies every
 *   thread snapshot through `updateComments`, so `commentsModel` and the
 *   Comments viewlet paint Mountain threads. Controller callbacks forward to
 *   the same `ExtHostComments$*` reverse routes as the DOM commands below.
 * - `revealThread` is forwarded as the active thread: the bridge calls
 *   `setCurrentCommentThread(thread)` and `setActiveCommentAndThread(owner,
 *   { thread })` on the workbench service and dispatches
 *   `cel:comments:active-thread` (`{ controllerHandle, threadHandle, thread }`).
 *   `cel:comments:activate-thread` re-activates a mirrored thread.
 * - The mirror can be seeded from `globalThis.__CEL_COMMENTS_SEED__`,
 *   `window.__CEL_COMMENTS_SEED__` or the `cel:comments:seed` DOM event:
 *   `{ controllers?: [{ handle, id?, label?, extensionId?, features? }],
 *   threads?: [{ controllerHandle, threadHandle, thread }], activeThread?:
 *   { controllerHandle, threadHandle } }`. Seeded threads are pushed to the
 *   workbench service; on `cel:services-ready` every controller is registered
 *   and every unsynced mirrored thread is pushed, so a seed or early event is
 *   not lost when the workbench service appears late.
 * - Dispatches `cel:comments:threads-changed` on `window` with the original
 *   payload so a Sky-side comments UI can subscribe without a Tauri listener.
 * - Replays Mountain's current comment state on install and on
 *   `cel:services-ready`: it invokes `MountainIPCInvoke`
 *   `{ method: "sky:comments:snapshot", params: [] }` (Mountain's
 *   `CommentsProvider::CommentsSnapshot`) and applies the returned
 *   `{ controllers, threads, activeThread }` seed through `ApplySeed`. The
 *   mirror state machine is `CommentLoaded` (only events or a local seed seen)
 *   -> `Synced` (the Mountain snapshot has been applied); every controller
 *   carries `state: "Loaded" | "Synced"`. `cel:comments:refresh` re-fetches
 *   the snapshot on demand.
 * - Listens for the `cel:comments:*` command events and forwards them to
 *   Cocoon's comments reverse callbacks through `MountainIPCInvoke`:
 *   `cel:comments:provide-commenting-ranges` (`cocoon:request`
 *   `ExtHostComments$provideCommentingRanges`, answers
 *   `cel:comments:commenting-ranges`), `cel:comments:create-thread-template`
 *   (`ExtHostComments$createCommentThreadTemplate`),
 *   `cel:comments:update-thread-template`
 *   (`ExtHostComments$updateCommentThreadTemplate`),
 *   `cel:comments:update-thread`
 *   (`cocoon:request` `ExtHostComments$updateCommentThread` for any
 *   `CommentThreadChanges` object: collapse/state/label/contextValue/visibility),
 *   `cel:comments:delete-thread` (`cocoon:notify`
 *   `ExtHostComments$deleteCommentThread`), `cel:comments:set-active-comment`
 *   (`cocoon:request` `ExtHostComments$setActiveComment`) and
 *   `cel:comments:toggle-reaction` (`ExtHostComments$toggleReaction`, answers
 *   `cel:comments:reaction-toggled`). Each command event detail is the reverse
 *   route payload (`{ controllerHandle, ... }`).
 * - A failed `ExtHostComments$*` request/notification (for example a
 *   structured `ProviderGap` from Mountain's provider proactor) is normalized
 *   through `NormalizeBridgeError`, reported to Mountain's dev log and
 *   dispatched as `cel:comments:error` (`{ error, method, outcome: "Degraded" }`);
 *   workbench controller callbacks (`createCommentThreadTemplate`,
 *   `toggleReaction`, `updateCommentThreadTemplate`) reject with the original
 *   error instead of resolving `undefined`. Commenting-range fetches still
 *   degrade to an empty range set after reporting the structured error.
 * - Commenting ranges: the bridge `ICommentController.getDocumentComments`
 *   requests `ExtHostComments$provideCommentingRanges` through `cocoon:request`
 *   with `[controllerHandle, uriComponents]` (the compiled ext host
 *   `$provideCommentingRanges(commentControllerHandle, uriComponents, token)`
 *   reply is `{ ranges: IRange[], fileComments }` or `undefined`) and returns
 *   the workbench `CommentingRanges` `{ resource, ranges, fileComments,
 *   isWholeFile }` with each `IRange` revived through
 *   `__CEL_SERVICES__.Range` when exposed. Only threads matching the requested
 *   resource that are document threads (`isDocumentCommentThread()` semantics:
 *   no range or an `IRange`) are returned; a `vscode-notebook-cell` resource
 *   returns no threads and no ranges (matching `MainThreadCommentController`).
 *   Results are cached per controller and document: the cache state machine is
 *   `RangesRequested` (request in flight, shared by concurrent calls for the
 *   same document version) -> `Provided` (reply converted) -> `Cached` (reply
 *   reused while the exposed model's `id` + `getVersionId()` fingerprint from
 *   `__CEL_SERVICES__.Models.getModel(resource)` is unchanged). A document
 *   version change (the workbench re-asks
 *   `getDocumentComments` on `onDidChangeModelContent`), an
 *   `updateCommentingRanges` event (provider or resource hints changed) or a
 *   snapshot refresh (`sky:comments:snapshot`, `cel:comments:refresh`) drops
 *   the cached entries so the next call re-requests from the ext host.
 * - Notebook comments: `getNotebookComments(resource)` mirrors
 *   `MainThreadCommentController`: only a `vscode-notebook-cell` resource
 *   yields threads, and only threads whose resource matches the cell and that
 *   are not document threads (`isDocumentCommentThread() === false`: the
 *   range is present and not an `IRange`, including the null-field range
 *   produced when a `NotebookRange`-shaped range is JSON-serialized through
 *   the ext-host RPC, or a snapshot `isDocumentCommentThread: false`). Any
 *   other resource returns an empty thread list. A plain `IRange` on a cell
 *   resource is a document thread, exactly like upstream.
 * - `ResetCommentsSession()` unregisters every bridge comment controller from
 *   the workbench `ICommentService` and clears the controller/thread mirror.
 *   The installer registers it through `RegisterCleanup` (or a one-shot
 *   `pagehide` fallback) so no comment controller from a previous extension-host
 *   session survives a bridge teardown or reinstall.
 * - `MUST NOT` throw: a malformed payload or missing `window` is ignored.
 *
 * ## Limits
 *
 * - Pre-install comment state is replayed by fetching
 *   `sky:comments:snapshot` (controllers, threads, active thread and
 *   commenting ranges) after the listener registers; when that command is
 *   unavailable or fails, the mirror starts empty unless a seed is supplied
 *   through `__CEL_COMMENTS_SEED__`/`cel:comments:seed`, and then holds every
 *   change observed after registration. A failed snapshot fetch dispatches
 *   `cel:comments:error`. A snapshot fetch is retried on
 *   `cel:services-ready` and can be forced with `cel:comments:refresh`.
 *   Controller `id`/`label`/`extensionId` default to the Mountain handle when
 *   the event carries no metadata (`CommentsProvider` trait registrations
 *   emit no controller metadata).
 * - A thread snapshot is translated into the minimal workbench
 *   `CommentThread` shape (`isDocumentCommentThread`, `commentThreadHandle`,
 *   `threadId`, `resource`, `range`, `comments`, `state`, `collapsibleState`,
 *   `label`, `contextValue`, no-op change events). Mountain's `changes` object
 *   is flattened over the stored snapshot. Comment bodies are passed through
 *   as stored; a thread with no comments renders no Comments viewlet row.
 * - The workbench `ICommentService` must be present on `__CEL_SERVICES__`
 *   (Rest `CELExposeAccessor` exposes it as `Comment`/`CommentService` from
 *   `vs/workbench/contrib/comments/browser/commentService.js`). When it is
 *   absent the mirror and DOM events still work, and controller/thread
 *   registration is retried on `cel:services-ready`.
 * - `$revealCommentThread`/`$hideCommentThread` are `MainThreadComments`
 *   methods invoked by the extension host (Mountain's `MainThreadServices`
 *   handles them), not `ExtHostComments` callbacks, and
 *   `$acceptCommentThreads` has no compiled ext-host method; no
 *   `cel:comments:*` command event maps to `$revealCommentThread` or
 *   `$hideCommentThread`.
 * - `provide-commenting-ranges` and `toggle-reaction` are forwarded here
 *   through the `cel:comments:provide-commenting-ranges` and
 *   `cel:comments:toggle-reaction` command events (`cocoon:request`
 *   `ExtHostComments$provideCommentingRanges` / `$toggleReaction`) because
 *   Mountain's `MainThreadServices` has no arm that invokes
 *   `SendProvideCommentingRanges` / `SendToggleReaction` itself. The bridge's
 *   own `getDocumentComments` uses the same `cocoon:request` route for the
 *   commenting-ranges cache; Mountain's
 *   `CommentsProvider::SendProvideCommentingRanges` sender and Cocoon's
 *   `ExtHostComments$provideCommentingRanges` reverse route already exist and
 *   are not modified here.
 * - This workbench revision's `CommentingRanges` consumes `resource`, `ranges`
 *   and `fileComments` (plus optional `showRangeBar`); it has no `isWholeFile`
 *   field, so the returned `isWholeFile` is an alias for `fileComments` (the
 *   whole-file commenting signal).
 * - When `__CEL_SERVICES__.Models` is unavailable the document version is
 *   unknown (`""`): cached entries are not reused across calls (every call
 *   re-requests, while concurrent same-version calls still share one in-flight
 *   request), so ranges are never stale at the cost of one round trip per
 *   call. When `__CEL_SERVICES__.Range` is absent the revived ranges are plain
 *   `{ startLineNumber, startColumn, endLineNumber, endColumn }` records, which
 *   the comments controller accepts.
 * - An ext-host reply of `undefined` (no `commentingRangeProvider`) is cached
 *   as `{ ranges: [], fileComments: false }`; the ext host's
 *   `$updateCommentingRanges` when a provider is installed (or its resource
 *   hints change) arrives as Mountain's `updateCommentingRanges` event and
 *   clears the cache, so the next workbench request refreshes.
 * - Notebook cell-thread identity matches upstream
 *   `MainThreadCommentThread.isDocumentCommentThread()` exactly: a thread is
 *   a document thread when `range === undefined` or the range is an `IRange`
 *   (`startLineNumber`/`startColumn`/`endLineNumber`/`endColumn` numbers);
 *   every other range (a `NotebookRange`/`ICellRange` `{ start, end }` record,
 *   the JSON-serialized `{ startLineNumber: null, ... }` record, or `null`) is
 *   a notebook cell thread. `getNotebookComments` returns only non-document
 *   threads on a `vscode-notebook-cell` resource and never requests commenting
 *   ranges (upstream `MainThreadCommentController` does not either);
 *   `getDocumentComments` returns no threads and empty commenting ranges for
 *   cell resources, matching upstream. Mountain's snapshot is a pass-through
 *   of the stored ext-host `range`; in native extension-host RPC stock
 *   `MainThreadComments` owns comment threads and cell-thread identity, and
 *   this mirror is the non-native/Mountain-origin fallback.
 */
import { VSCodeNotebookCell } from "@codeeditorland/common/Generated/URISchemeRegistry/Constants.js";
import { CelServiceKey, ReadCelServiceValue } from "../../../../../../Services.Registry.js";

import { SystemClock } from "@codeeditorland/common/Target/Function/Clock.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { HostInvoke } from "../../Polyfill/Host.js";

import { OnServicesReady } from "./ServiceReadiness.js";

import { CelServiceKey, ReadCelService } from "./Services.Registry.js";

import NormalizeBridgeError, {
	type StructuredBridgeError,
} from "./StructuredError.js";

import { ExtractURIComponents, ReviveURI } from "./URI.js";

/** Minimal `ICommentService` subset the bridge writes to. */
interface CommentServiceLike {
	registerCommentController?: (UniqueOwner: string, Control: unknown) => void;

	unregisterCommentController?: (UniqueOwner?: string) => void;

	updateComments?: (
		OwnerID: string,

		Event: {
			added: unknown[];

			changed: unknown[];

			pending: unknown[];

			removed: unknown[];
		},
	) => void;

	setWorkspaceComments?: (UniqueOwner: string, Threads: unknown[]) => void;

	updateCommentingRanges?: (OwnerID: string, ResourceHints?: unknown) => void;

	setCurrentCommentThread?: (Thread: unknown) => void;

	setActiveCommentAndThread?: (
		UniqueOwner: string,

		CommentInfo: unknown,
	) => Promise<void> | void;
}

/** One controller entry kept in the mirror. */
interface CommentControllerMirror {
	handle: string;

	id: string;

	label: string;

	extensionId: string;

	owner: string;

	uniqueOwner: string;

	features?: unknown;

	ranges?: unknown;

	lastAction?: string;

	views: Map<string, unknown>;

	threads: Map<string, unknown>;

	rangeCache: Map<string, CommentingRangesCacheEntry>;

	synced: Set<string>;

	registered: boolean;

	activeThread?: unknown;

	state: "Loaded" | "Synced";
}

/** One cached commenting-ranges result for a document on a controller. */
interface CommentingRangesCacheEntry {
	state: "RangesRequested" | "Provided" | "Cached";

	resourceText: string;

	version: string;

	fileComments: boolean;

	ranges: unknown[];

	updatedAt: number;

	inflight?: Promise<CommentingRangesSnapshot>;
}

/** Converted commenting ranges returned by the ext-host provider. */
interface CommentingRangesSnapshot {
	fileComments: boolean;

	ranges: unknown[];
}

/** Per-page comment mirror keyed by controller handle. */
const Controllers = new Map<string, CommentControllerMirror>();

/**
 * Unregister every mirrored bridge comment controller and clear the mirror so
 * a later bridge session starts from empty comment state.
 */
export const ResetCommentsSession = (): void => {
	const Service = CommentServiceOf();

	for (const Controller of Controllers.values()) {
		if (!Controller.registered) continue;

		try {
			Service?.unregisterCommentController?.(Controller.uniqueOwner);
		} catch {
			/* swallow - the workbench service may already be torn down */
		}
	}

	Controllers.clear();
};

/** Returns the workbench comment service when exposed. */
const CommentServiceOf = (): CommentServiceLike | undefined => {
	try {
		return (
			(ReadCelServiceValue<any>(CelServiceKey.Comment) as
				CommentServiceLike | undefined) ??
			(ReadCelServiceValue<any>(CelServiceKey.CommentService) as
				CommentServiceLike | undefined)
		);
	} catch {
		return undefined;
	}
};

/**
 * Reports one failed comments-provider request as a structured outcome: logs
 * the normalized error and dispatches `cel:comments:error` so consumers see
 * the provider gap instead of a silent `undefined`.
 */
const ReportCommentsError = (
	Method: string,

	Error: unknown,
): StructuredBridgeError => {
	const Structured = NormalizeBridgeError(Error, Method);

	RecordDiagnostic(
		DiagnosticEvent.BridgeServiceCallFailed,

		`comments bridge ${Method} failed: ${Structured.message}`,

		{
			Source: "InstallComments.ts:336",
			Tag: "sky-bridge",
		},
	);

	DispatchDOM("cel:comments:error", {
		error: Structured,

		method: Method,

		outcome: "Degraded",
	});

	return Structured;
};

/** Sends one `cocoon:request`, reports structured failures and rethrows them. */
const CocoonRequest = async (
	Method: string,

	Payload: unknown,
): Promise<unknown> => {
	try {
		const Call = HostInvoke();

		if (!Call) {
			throw new Error(`comments bridge has no host invoke for ${Method}`);
		}

		return await Call("MountainIPCInvoke", {
			method: Channel.CocoonRequest,

			params: [Method, Payload],
		});
	} catch (Error) {
		ReportCommentsError(Method, Error);

		throw Error;
	}
};

/** Sends one `cocoon:notify`, reports structured failures and rethrows them. */
const CocoonNotify = async (
	Method: string,

	Payload: unknown,
): Promise<unknown> => {
	try {
		const Call = HostInvoke();

		if (!Call) {
			throw new Error(`comments bridge has no host invoke for ${Method}`);
		}

		return await Call("MountainIPCInvoke", {
			method: Channel.CocoonNotify,

			params: [Method, Payload],
		});
	} catch (Error) {
		ReportCommentsError(Method, Error);

		throw Error;
	}
};

/** Dispatches one custom DOM event when a window is available. */
const DispatchDOM = (Name: string, Detail: unknown): void => {
	try {
		if (typeof window !== "undefined" && window.dispatchEvent) {
			window.dispatchEvent(new CustomEvent(Name, { detail: Detail }));
		}
	} catch {
		/* swallow - never break the bridge */
	}
};

/** Returns (and creates) the mirror entry for `Handle`. */
const ControllerOf = (Handle: string): CommentControllerMirror => {
	let Entry = Controllers.get(Handle);

	if (!Entry) {
		Entry = {
			activeThread: undefined,

			extensionId: "",

			features: undefined,

			handle: Handle,

			id: Handle,

			label: Handle,

			lastAction: "",

			owner: Handle,

			rangeCache: new Map<string, CommentingRangesCacheEntry>(),

			ranges: undefined,

			registered: false,

			state: "Loaded",

			synced: new Set<string>(),

			threads: new Map<string, unknown>(),

			uniqueOwner: Handle,

			views: new Map<string, unknown>(),
		};

		Controllers.set(Handle, Entry);
	}

	return Entry;
};

/** Applies controller metadata carried by a snapshot or seed. */
const ApplyControllerMeta = (
	Controller: CommentControllerMirror,

	Meta: unknown,
): void => {
	if (!Meta || typeof Meta !== "object") return;

	const Source = Meta as {
		id?: unknown;

		label?: unknown;

		extensionId?: unknown;

		owner?: unknown;

		features?: unknown;

		ranges?: unknown;
	};

	if (typeof Source.id === "string" && Source.id.length > 0) {
		Controller.id = Source.id;
	}

	if (typeof Source.label === "string" && Source.label.length > 0) {
		Controller.label = Source.label;
	}

	if (typeof Source.extensionId === "string") {
		Controller.extensionId = Source.extensionId;
	}

	if (typeof Source.owner === "string" && Source.owner.length > 0) {
		Controller.owner = Source.owner;
	}

	if (Source.features !== undefined) {
		Controller.features = Source.features;
	}

	if (Source.ranges !== undefined) {
		Controller.ranges = Source.ranges;
	}

	// The Mountain handle is the stable identity across register/create/update
	// events; `id`/`label`/`extensionId` are display metadata only.
	Controller.uniqueOwner = Controller.handle;
};

/** Flattens a Mountain `changes` object over the stored thread snapshot. */
const NormalizeThreadRaw = (Raw: unknown): any => {
	if (!Raw || typeof Raw !== "object") return {};

	const Source = Raw as any;

	const Snapshot: any = { ...Source };

	if (Source.changes && typeof Source.changes === "object") {
		Object.assign(Snapshot, Source.changes);
	}

	return Snapshot;
};

/** No-op event registration matching the workbench `Event` call shape. */
const NoopEvent = (): { dispose: () => void } => ({
	dispose: () => {},
});

/** Reads the URI scheme from a workbench URI object or a URI string. */
const SchemeOf = (Value: unknown): string => {
	if (Value && typeof Value === "object") {
		const Scheme = (Value as any).scheme;

		if (typeof Scheme === "string") return Scheme;
	}

	if (typeof Value === "string") {
		const Match = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(Value);

		if (Match) return Match[1] ?? "";
	}

	return "";
};

/** Returns a document version fingerprint, or `""` when unavailable. */
const DocumentVersionOf = (Resource: unknown): string => {
	try {
		const Models = ReadCelServiceValue<any>(CelServiceKey.Models);

		let Model = Models?.getModel?.(Resource);

		if (
			!Model &&
			typeof Resource === "string" &&
			typeof ReadCelServiceValue<any>(CelServiceKey.URI)?.parse === "function"
		) {
			Model = Models?.getModel?.(
				ReadCelServiceValue<any>(CelServiceKey.URI).parse(Resource),
			);
		}

		const Version = Model?.getVersionId?.();

		if (typeof Version !== "number" && typeof Version !== "string") {
			return "";
		}

		// The model id distinguishes a closed and reopened document whose
		// version counter restarted at the same value.
		const ID = typeof Model?.id === "string" ? Model.id : "";

		return `${ID}:${String(Version)}`;
	} catch {
		return "";
	}
};

/** Mirrors the workbench `isDocumentCommentThread` rule for a snapshot. */
const IsDocumentThread = (Snapshot: any): boolean => {
	if (typeof Snapshot?.isDocumentCommentThread === "boolean") {
		return Snapshot.isDocumentCommentThread;
	}

	if (typeof Snapshot?.isDocumentCommentThread === "function") {
		try {
			return !!Snapshot.isDocumentCommentThread();
		} catch {
			/* fall through to the range check */
		}
	}

	const Range = Snapshot?.range;

	if (Range === undefined) return true;

	return (
		!!Range &&
		typeof Range === "object" &&
		typeof Range.startLineNumber === "number" &&
		typeof Range.startColumn === "number" &&
		typeof Range.endLineNumber === "number" &&
		typeof Range.endColumn === "number"
	);
};

/** Revives one serialized `IRange` into the workbench `Range` when exposed. */
const ReviveRange = (Value: unknown): any => {
	if (!Value || typeof Value !== "object") return null;

	const Source = Value as any;

	if (
		typeof Source.startLineNumber !== "number" ||
		typeof Source.startColumn !== "number" ||
		typeof Source.endLineNumber !== "number" ||
		typeof Source.endColumn !== "number"
	) {
		return null;
	}

	const RangeCtor = ReadCelServiceValue<any>(CelServiceKey.Range);

	if (typeof RangeCtor === "function") {
		try {
			return new RangeCtor(
				Source.startLineNumber,

				Source.startColumn,

				Source.endLineNumber,

				Source.endColumn,
			);
		} catch {
			/* fall through to the plain range below */
		}
	}

	return {
		endColumn: Source.endColumn,

		endLineNumber: Source.endLineNumber,

		startColumn: Source.startColumn,

		startLineNumber: Source.startLineNumber,
	};
};

/** Normalizes the ext-host `$provideCommentingRanges` reply. */
const ConvertCommentingRanges = (Answer: unknown): CommentingRangesSnapshot => {
	if (Array.isArray(Answer)) {
		return {
			fileComments: false,

			ranges: Answer.map(ReviveRange).filter(
				(Each: unknown) => Each !== null,
			),
		};
	}

	if (!Answer || typeof Answer !== "object") {
		return { fileComments: false, ranges: [] };
	}

	const Source = Answer as any;

	const RawRanges = Array.isArray(Source.ranges) ? Source.ranges : [];

	return {
		fileComments:
			Source.fileComments === true || Source.enableFileComments === true,

		ranges: RawRanges.map(ReviveRange).filter(
			(Each: unknown) => Each !== null,
		),
	};
};

/** Reads the textual resource of a thread snapshot. */
const ThreadResourceTextOf = (Snapshot: any): string => {
	const Resource = ReviveURI(Snapshot.uri ?? Snapshot.resource);

	if (Resource && typeof Resource.toString === "function") {
		return String(Resource.toString());
	}

	return typeof Snapshot.uri === "string"
		? Snapshot.uri
		: typeof Snapshot.resource === "string"
			? Snapshot.resource
			: "";
};

/** Unwraps Mountain's stored `{ resourceHints }` record for the workbench. */
const ResourceHintsOf = (Value: unknown): unknown => {
	if (Value === null || Value === undefined) return undefined;

	if (
		Value &&
		typeof Value === "object" &&
		!Array.isArray(Value) &&
		"resourceHints" in (Value as any)
	) {
		return (Value as any).resourceHints ?? undefined;
	}

	return Value;
};

/** Builds the minimal workbench `CommentThread` shape from a Mountain snapshot. */
const ThreadObjectOf = (
	ControllerHandle: string,

	ThreadHandle: string,

	Raw: unknown,
): any => {
	const Snapshot = NormalizeThreadRaw(Raw);

	const ResourceText = ThreadResourceTextOf(Snapshot);

	const Comments = Array.isArray(Snapshot.comments) ? Snapshot.comments : [];

	const HandleNumber = Number(ThreadHandle);

	const ControllerNumber = Number(ControllerHandle);

	const CollapsibleState =
		typeof Snapshot.collapsibleState === "number"
			? Snapshot.collapsibleState
			: 0;

	return {
		applicability:
			typeof Snapshot.applicability === "number"
				? Snapshot.applicability
				: 0,

		canReply: true,

		collapsibleState: CollapsibleState,

		commentThreadHandle: Number.isFinite(HandleNumber) ? HandleNumber : 0,

		comments: Comments,

		contextValue:
			typeof Snapshot.contextValue === "string"
				? Snapshot.contextValue
				: undefined,

		controllerHandle: Number.isFinite(ControllerNumber)
			? ControllerNumber
			: 0,

		extensionId:
			typeof Snapshot.extensionId === "string"
				? Snapshot.extensionId
				: undefined,

		initialCollapsibleState: CollapsibleState,

		isDisposed: false,

		isDocumentCommentThread: () => IsDocumentThread(Snapshot),

		isTemplate: Snapshot.isTemplate === true,

		label: typeof Snapshot.label === "string" ? Snapshot.label : undefined,

		onDidChangeCanReply: NoopEvent,

		onDidChangeCollapsibleState: NoopEvent,

		onDidChangeComments: NoopEvent,

		onDidChangeInitialCollapsibleState: NoopEvent,

		onDidChangeInput: NoopEvent,

		onDidChangeLabel: NoopEvent,

		onDidChangeState: NoopEvent,

		range: Snapshot.range,

		resource: ResourceText,

		state: typeof Snapshot.state === "number" ? Snapshot.state : 0,

		threadId:
			typeof Snapshot.threadId === "string"
				? Snapshot.threadId
				: String(ThreadHandle),
	};
};

/**
 * Returns the workbench `CommentingRanges` for one controller/document,
 * driving the `RangesRequested -> Provided -> Cached` cache state machine.
 */
const CommentingRangesOf = async (
	Controller: CommentControllerMirror,

	Resource: unknown,
): Promise<{
	fileComments: boolean;

	isWholeFile: boolean;

	ranges: unknown[];

	resource: unknown;
}> => {
	const ResourceText = String(
		(Resource as any)?.toString?.() ?? Resource ?? "",
	);

	const Version = DocumentVersionOf(Resource);

	const Existing = Controller.rangeCache.get(ResourceText);

	const Inflight = Existing?.inflight;

	// `Cached`: the document version is unchanged, so the converted reply is
	// still current and no ext-host round trip is needed.
	if (
		Existing &&
		Existing.state === "Cached" &&
		Version !== "" &&
		Existing.version === Version
	) {
		return {
			fileComments: Existing.fileComments,

			isWholeFile: Existing.fileComments,

			ranges: Existing.ranges,

			resource: Resource,
		};
	}

	// `RangesRequested`: a request for the same version is already in flight,
	// so share it instead of issuing a duplicate `cocoon:request`.
	if (Existing && Inflight && Existing.version === Version) {
		const Shared = await Inflight;

		return {
			fileComments: Shared.fileComments,

			isWholeFile: Shared.fileComments,

			ranges: Shared.ranges,

			resource: Resource,
		};
	}

	const Components = ExtractURIComponents(Resource);

	const Handle = Number(Controller.handle);

	if (!Components || !Number.isFinite(Handle)) {
		return {
			fileComments: false,

			isWholeFile: false,

			ranges: [],

			resource: Resource,
		};
	}

	const Entry: CommentingRangesCacheEntry = {
		fileComments: false,

		inflight: undefined,

		ranges: [],

		resourceText: ResourceText,

		state: "RangesRequested",

		updatedAt: SystemClock.WallMillis(),

		version: Version,
	};

	const Pending = (async (): Promise<CommentingRangesSnapshot> => {
		const Snapshot = ConvertCommentingRanges(
			await CocoonRequest(
				"ExtHostComments$provideCommentingRanges",

				[Handle, Components],
			),
		);

		// `RangesRequested` -> `Provided` -> `Cached`. Only the entry that is
		// still current may be updated; a newer request for the same document
		// (a version change while this one was in flight) replaces it.
		if (Controller.rangeCache.get(ResourceText) === Entry) {
			Entry.fileComments = Snapshot.fileComments;

			Entry.ranges = Snapshot.ranges;

			Entry.updatedAt = SystemClock.WallMillis();

			Entry.inflight = undefined;

			Entry.state =
				DocumentVersionOf(Resource) === Version ? "Cached" : "Provided";
		}

		return Snapshot;
	})().catch((): CommentingRangesSnapshot => {
		if (Controller.rangeCache.get(ResourceText) === Entry) {
			Controller.rangeCache.delete(ResourceText);
		}

		return { fileComments: false, ranges: [] };
	});

	Entry.inflight = Pending;

	Controller.rangeCache.set(ResourceText, Entry);

	const Snapshot = await Pending;

	return {
		fileComments: Snapshot.fileComments,

		isWholeFile: Snapshot.fileComments,

		ranges: Snapshot.ranges,

		resource: Resource,
	};
};

/** Builds the bridge `ICommentController` registered with `ICommentService`. */
const ControllerBridgeOf = (Controller: CommentControllerMirror): any => ({
	activeComment: Controller.activeThread,
	contextValue: undefined,
	createCommentThreadTemplate: async (
		Resource: unknown,

		Range: unknown,

		EditorID?: unknown,
	) => {
		await CocoonRequest("ExtHostComments$createCommentThreadTemplate", [
			Number(Controller.handle),

			Resource,

			Range,

			EditorID,
		]);
	},
	deleteCommentThreadMain: (ThreadID: string) => {
		let ThreadHandle = ThreadID;

		for (const [Handle, Raw] of Controller.threads) {
			if (NormalizeThreadRaw(Raw).threadId === ThreadID) {
				ThreadHandle = Handle;

				break;
			}
		}

		void CocoonNotify("ExtHostComments$deleteCommentThread", [
			Number(Controller.handle),

			Number(ThreadHandle) || ThreadHandle,
		]).catch(() => {});
	},
	extensionId: Controller.extensionId || undefined,
	get features() {
		return Controller.features && typeof Controller.features === "object"
			? Controller.features
			: {};
	},
	getDocumentComments: async (Resource: unknown) => {
		const ResourceText = String(
			(Resource as any)?.toString?.() ?? Resource ?? "",
		);

		const Threads: unknown[] = [];

		// Notebook cell resources are served through `getNotebookComments`;
		// upstream `MainThreadCommentController.getDocumentComments` returns no
		// document threads and no commenting ranges for them either.
		if (SchemeOf(Resource) === VSCodeNotebookCell) {
			return {
				commentingRanges: {
					fileComments: false,
					isWholeFile: false,
					ranges: [],
					resource: Resource,
				},
				extensionId: Controller.extensionId || undefined,
				label: Controller.label,
				owner: Controller.owner,
				threads: [],
				uniqueOwner: Controller.uniqueOwner,
			};
		}

		for (const [ThreadHandle, Raw] of Controller.threads) {
			const Snapshot = NormalizeThreadRaw(Raw);

			if (
				ThreadResourceTextOf(Snapshot) === ResourceText &&
				IsDocumentThread(Snapshot)
			) {
				Threads.push(
					ThreadObjectOf(Controller.handle, ThreadHandle, Raw),
				);
			}
		}

		const Commenting = await CommentingRangesOf(Controller, Resource);

		return {
			commentingRanges: {
				fileComments: Commenting.fileComments,
				isWholeFile: Commenting.isWholeFile,
				ranges: Commenting.ranges,
				resource: Resource,
			},
			extensionId: Controller.extensionId || undefined,
			label: Controller.label,
			owner: Controller.owner,
			threads: Threads,
			uniqueOwner: Controller.uniqueOwner,
		};
	},
	getNotebookComments: async (Resource: unknown) => {
		const Threads: unknown[] = [];

		if (SchemeOf(Resource) === VSCodeNotebookCell) {
			const ResourceText = String(
				(Resource as any)?.toString?.() ?? Resource ?? "",
			);

			for (const [ThreadHandle, Raw] of Controller.threads) {
				const Snapshot = NormalizeThreadRaw(Raw);

				if (
					ThreadResourceTextOf(Snapshot) === ResourceText &&
					!IsDocumentThread(Snapshot)
				) {
					Threads.push(
						ThreadObjectOf(Controller.handle, ThreadHandle, Raw),
					);
				}
			}
		}

		return {
			extensionId: Controller.extensionId || undefined,
			label: Controller.label,
			threads: Threads,
			uniqueOwner: Controller.uniqueOwner,
		};
	},
	id: Controller.id,
	label: Controller.label,
	options: undefined,
	owner: Controller.owner,
	setActiveCommentAndThread: async (
		CommentInfo: { thread?: unknown } | undefined,
	) => {
		Controller.activeThread = CommentInfo?.thread;

		if (CommentInfo?.thread) {
			try {
				CommentServiceOf()?.setCurrentCommentThread?.(
					CommentInfo.thread,
				);
			} catch {
				/* swallow */
			}
		}
	},
	toggleReaction: async (
		URI: unknown,

		Thread: any,

		Comment: unknown,

		Reaction: unknown,
	) => {
		await CocoonRequest("ExtHostComments$toggleReaction", [
			Number(Controller.handle),

			Thread?.commentThreadHandle,

			URI,

			Comment,

			Reaction,
		]);
	},
	updateCommentThreadTemplate: async (
		ThreadHandle: number,

		Range: unknown,
	) => {
		await CocoonRequest("ExtHostComments$updateCommentThreadTemplate", [
			Number(Controller.handle),

			ThreadHandle,

			Range,
		]);
	},
});

/** Registers the bridge controller with the workbench comment service once. */
const EnsureControllerRegistered = (
	Controller: CommentControllerMirror,
): boolean => {
	if (Controller.registered) return true;

	const Service = CommentServiceOf();

	const Register = Service?.registerCommentController;

	if (typeof Register !== "function" || !Service) return false;

	try {
		Register.call(
			Service,

			Controller.uniqueOwner,

			ControllerBridgeOf(Controller),
		);

		Controller.registered = true;

		try {
			Service.setWorkspaceComments?.(Controller.uniqueOwner, []);
		} catch {
			/* swallow */
		}

		return true;
	} catch {
		return false;
	}
};

/** Pushes one thread snapshot into the workbench comment service. */
const PushThread = (
	Controller: CommentControllerMirror,

	ThreadHandle: string,

	Raw: unknown,

	Action: "createThread" | "updateThread" | "deleteThread",
): void => {
	const Service = CommentServiceOf();

	const Update = Service?.updateComments;

	if (!Service || typeof Update !== "function") return;

	if (!EnsureControllerRegistered(Controller)) return;

	const Thread = ThreadObjectOf(Controller.handle, ThreadHandle, Raw);

	try {
		if (Action === "deleteThread") {
			Update.call(Service, Controller.uniqueOwner, {
				added: [],
				changed: [],
				pending: [],
				removed: [Thread],
			});

			Controller.synced.delete(ThreadHandle);
		} else if (
			Action === "createThread" ||
			!Controller.synced.has(ThreadHandle)
		) {
			Update.call(Service, Controller.uniqueOwner, {
				added: [Thread],
				changed: [],
				pending: [],
				removed: [],
			});

			Controller.synced.add(ThreadHandle);
		} else {
			Update.call(Service, Controller.uniqueOwner, {
				added: [],
				changed: [Thread],
				pending: [],
				removed: [],
			});
		}
	} catch {
		/* swallow - the mirror still holds the snapshot */
	}
};

/** Forwards the revealed thread as the workbench active/current comment thread. */
const ActivateThread = (
	Controller: CommentControllerMirror,

	ThreadHandle: string,

	Raw: unknown,
): void => {
	const Thread = ThreadObjectOf(Controller.handle, ThreadHandle, Raw);

	Controller.activeThread = Thread;

	const Service = CommentServiceOf();

	if (Service) {
		EnsureControllerRegistered(Controller);

		try {
			Service.setCurrentCommentThread?.(Thread);
		} catch {
			/* swallow */
		}

		try {
			void Service.setActiveCommentAndThread?.(Controller.uniqueOwner, {
				thread: Thread,
			});
		} catch {
			/* swallow */
		}
	}

	DispatchDOM("cel:comments:active-thread", {
		controllerHandle: Controller.handle,
		thread: Raw,
		threadHandle: ThreadHandle,
	});
};

/** Applies a seed snapshot to the mirror and the workbench comment service. */
const ApplySeed = (Value: unknown, Synced = false): void => {
	if (!Value || typeof Value !== "object") return;

	const Seed = Value as {
		controllers?: unknown;

		threads?: unknown;

		activeThread?: unknown;
	};

	const SeedControllers = Array.isArray(Seed.controllers)
		? Seed.controllers
		: [];

	for (const Each of SeedControllers) {
		if (!Each || typeof Each !== "object") continue;

		const Source = Each as any;

		const Handle = String(
			Source.handle ?? Source.controllerHandle ?? Source.id ?? "",
		);

		if (!Handle) continue;

		const Controller = ControllerOf(Handle);

		ApplyControllerMeta(Controller, Source);

		Controller.state = Synced ? "Synced" : "Loaded";

		EnsureControllerRegistered(Controller);

		if (Synced && Controller.ranges !== undefined) {
			try {
				CommentServiceOf()?.updateCommentingRanges?.(
					Controller.uniqueOwner,

					ResourceHintsOf(Controller.ranges),
				);
			} catch {
				/* swallow */
			}
		}
	}

	const SeedThreads = Array.isArray(Seed.threads) ? Seed.threads : [];

	for (const Each of SeedThreads) {
		if (!Each || typeof Each !== "object") continue;

		const Source = Each as any;

		const ControllerHandle = String(
			Source.controllerHandle ?? Source.controller ?? "",
		);

		const ThreadHandle = String(Source.threadHandle ?? Source.handle ?? "");

		if (!ControllerHandle || !ThreadHandle) continue;

		const Controller = ControllerOf(ControllerHandle);

		const Raw = NormalizeThreadRaw(Source.thread ?? Source);

		Controller.threads.set(ThreadHandle, Raw);

		if (Synced) Controller.state = "Synced";

		PushThread(Controller, ThreadHandle, Raw, "createThread");
	}

	if (Seed.activeThread && typeof Seed.activeThread === "object") {
		const Active = Seed.activeThread as any;

		const ControllerHandle = String(
			Active.controllerHandle ?? Active.controller ?? "",
		);

		const ThreadHandle = String(Active.threadHandle ?? Active.handle ?? "");

		const Controller = Controllers.get(ControllerHandle);

		const Raw = Controller?.threads.get(ThreadHandle);

		if (Controller && Raw !== undefined) {
			ActivateThread(Controller, ThreadHandle, Raw);
		}
	}

	if (Synced) {
		for (const Controller of Controllers.values()) {
			Controller.state = "Synced";
		}
	}
};

/** Fetches Mountain's full comment snapshot and seeds the mirror. */
const FetchSnapshot = async (): Promise<void> => {
	try {
		const Call = HostInvoke();

		if (!Call) return;

		const Answer = await Call("MountainIPCInvoke", {
			method: "sky:comments:snapshot",

			params: [],
		});

		if (Answer && typeof Answer === "object") {
			// A snapshot refresh invalidates every cached commenting-ranges
			// result so the workbench's next request is served from the ext
			// host again (and re-seeded `ranges` hints can take effect).
			for (const Controller of Controllers.values()) {
				Controller.rangeCache.clear();
			}

			ApplySeed(Answer, true);
		}
	} catch (Error) {
		/* The mirror still holds observed events, but report the gap. */
		ReportCommentsError("sky:comments:snapshot", Error);
	}
};

/** Register the comment-state listener on the shared Sky bridge. */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: unknown) => void,
	) => Promise<void>;

	RegisterCleanup?: (Cleanup: () => void) => void;
}): Promise<void> => {
	const { Register, RegisterCleanup } = Dependencies;

	const Cleanup = (): void => ResetCommentsSession();

	if (typeof RegisterCleanup === "function") {
		RegisterCleanup(Cleanup);
	} else if (
		typeof window !== "undefined" &&
		typeof window.addEventListener === "function"
	) {
		window.addEventListener("pagehide", Cleanup, { once: true });
	}

	/** Apply one Mountain comment snapshot to the mirror and fan it out. */
	const HandleCommentsChanged = (Raw: unknown): void => {
		try {
			const Payload = (Raw ?? {}) as {
				action?: string;

				controllerHandle?: string;

				threadHandle?: string;

				thread?: unknown;
			};

			const Action =
				typeof Payload.action === "string" ? Payload.action : "";

			const ControllerHandle =
				typeof Payload.controllerHandle === "string"
					? Payload.controllerHandle
					: "";

			const ThreadHandle =
				typeof Payload.threadHandle === "string"
					? Payload.threadHandle
					: "";

			if (Action === "unregisterController") {
				const Existing = Controllers.get(ControllerHandle);

				if (Existing) {
					try {
						CommentServiceOf()?.unregisterCommentController?.(
							Existing.uniqueOwner,
						);
					} catch {
						/* swallow */
					}

					Controllers.delete(ControllerHandle);
				}
			} else if (Action === "disposeView") {
				const Controller = ControllerOf(ControllerHandle);

				Controller.lastAction = Action;

				Controller.views.delete(ControllerHandle);
			} else {
				const Controller = ControllerOf(ControllerHandle);

				Controller.lastAction = Action;

				if (Action === "registerController") {
					ApplyControllerMeta(Controller, Payload.thread);

					EnsureControllerRegistered(Controller);
				} else if (Action === "updateControllerFeatures") {
					if (Payload.thread !== undefined) {
						Controller.features = Payload.thread;
					}
				} else if (Action === "updateCommentingRanges") {
					const Hints = ResourceHintsOf(Payload.thread);

					if (Hints !== undefined) {
						Controller.ranges = Hints;
					}

					// The provider or its resource hints changed: drop cached
					// ranges so the workbench re-request refreshes them from
					// the ext host (`RangesRequested` -> `Provided` -> `Cached`
					// starts over).
					Controller.rangeCache.clear();

					try {
						CommentServiceOf()?.updateCommentingRanges?.(
							Controller.uniqueOwner,

							Hints,
						);
					} catch {
						/* swallow */
					}
				} else if (Action === "createView") {
					Controller.views.set(
						ControllerHandle,

						Payload.thread ?? true,
					);
				} else if (Action === "runViewAction") {
					Controller.views.set(
						ControllerHandle,

						Payload.thread ?? true,
					);
				} else if (Action === "deleteThread") {
					const Previous = Controller.threads.get(ThreadHandle);

					Controller.threads.delete(ThreadHandle);

					PushThread(
						Controller,

						ThreadHandle,

						Previous ?? {},

						"deleteThread",
					);
				} else if (ThreadHandle) {
					const RawThread = NormalizeThreadRaw(
						Payload.thread ??
							Controller.threads.get(ThreadHandle) ?? {
								visible: Action === "revealThread",
							},
					);

					Controller.threads.set(ThreadHandle, RawThread);

					PushThread(
						Controller,

						ThreadHandle,

						RawThread,

						Action === "createThread"
							? "createThread"
							: "updateThread",
					);

					if (Action === "revealThread") {
						ActivateThread(Controller, ThreadHandle, RawThread);
					}
				}
			}

			if (typeof window !== "undefined" && window.dispatchEvent) {
				window.dispatchEvent(
					new CustomEvent("cel:comments:threads-changed", {
						detail: Raw,
					}),
				);
			}
		} catch {
			/* swallow - never break the bridge */
		}
	};

	// The Wind `Target` artifact is generated from `Source`; fall back to the
	// wire literal when the generated table has not been rebuilt yet.
	await Register(
		SkyEvent.CommentsThreadsChanged ?? "sky://comments/threads-changed",

		HandleCommentsChanged,
	);

	// Seed from a pre-populated global (for tests or a Sky bootstrap that
	// fetched comment state before this installer ran).
	try {
		const GlobalSeed =
			(globalThis as any).__CEL_COMMENTS_SEED__ ??
			(typeof window !== "undefined"
				? (window as any).__CEL_COMMENTS_SEED__
				: undefined);

		if (GlobalSeed) ApplySeed(GlobalSeed);
	} catch {
		/* swallow */
	}

	// Replay Mountain's current comment state so the mirror starts populated
	// (the event stream only carries changes after this listener registered).
	await FetchSnapshot();

	if (typeof window !== "undefined" && window.addEventListener) {
		window.addEventListener("cel:comments:seed", (Event: Event) => {
			ApplySeed((Event as CustomEvent).detail ?? {});
		});

		window.addEventListener("cel:comments:refresh", () => {
			void FetchSnapshot();
		});

		window.addEventListener(
			"cel:comments:activate-thread",

			(Event: Event) => {
				try {
					const Detail = ((Event as CustomEvent).detail ?? {}) as {
						controllerHandle?: string;

						threadHandle?: string;
					};

					const ControllerHandle = String(
						Detail.controllerHandle ?? "",
					);

					const ThreadHandle = String(Detail.threadHandle ?? "");

					const Controller = Controllers.get(ControllerHandle);

					const Raw = Controller?.threads.get(ThreadHandle);

					if (Controller && Raw !== undefined) {
						ActivateThread(Controller, ThreadHandle, Raw);
					}
				} catch {
					/* swallow */
				}
			},
		);

		OnServicesReady(
			() => {
				try {
					void FetchSnapshot();

					for (const Controller of Controllers.values()) {
						if (!EnsureControllerRegistered(Controller)) continue;

						for (const [ThreadHandle, Raw] of Controller.threads) {
							PushThread(
								Controller,

								ThreadHandle,

								Raw,

								Controller.synced.has(ThreadHandle)
									? "updateThread"
									: "createThread",
							);
						}
					}
				} catch {
					/* swallow */
				}
			},

			{ Once: false },
		);

		window.addEventListener(
			"cel:comments:provide-commenting-ranges",

			(Event: Event) => {
				void CocoonRequest(
					"ExtHostComments$provideCommentingRanges",

					(Event as CustomEvent).detail ?? {},
				)
					.then((Answer) =>
						DispatchDOM("cel:comments:commenting-ranges", Answer),
					)
					.catch(() => {});
			},
		);

		window.addEventListener(
			"cel:comments:create-thread-template",

			(Event: Event) => {
				void CocoonRequest(
					"ExtHostComments$createCommentThreadTemplate",

					(Event as CustomEvent).detail ?? {},
				).catch(() => {});
			},
		);

		window.addEventListener(
			"cel:comments:update-thread-template",

			(Event: Event) => {
				void CocoonRequest(
					"ExtHostComments$updateCommentThreadTemplate",

					(Event as CustomEvent).detail ?? {},
				).catch(() => {});
			},
		);

		window.addEventListener(
			"cel:comments:update-thread",

			(Event: Event) => {
				void CocoonRequest(
					"ExtHostComments$updateCommentThread",

					(Event as CustomEvent).detail ?? {},
				).catch(() => {});
			},
		);

		window.addEventListener(
			"cel:comments:delete-thread",

			(Event: Event) => {
				void CocoonNotify(
					"ExtHostComments$deleteCommentThread",

					(Event as CustomEvent).detail ?? {},
				).catch(() => {});
			},
		);

		window.addEventListener(
			"cel:comments:set-active-comment",

			(Event: Event) => {
				void CocoonRequest(
					"ExtHostComments$setActiveComment",

					(Event as CustomEvent).detail ?? {},
				).catch(() => {});
			},
		);

		window.addEventListener(
			"cel:comments:toggle-reaction",

			(Event: Event) => {
				void CocoonRequest(
					"ExtHostComments$toggleReaction",

					(Event as CustomEvent).detail ?? {},
				)
					.then((Answer) =>
						DispatchDOM("cel:comments:reaction-toggled", Answer),
					)
					.catch(() => {});
			},
		);
	}
};
