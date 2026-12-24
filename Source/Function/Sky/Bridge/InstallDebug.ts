/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallDebug.ts: relays debug and custom-editor channels to `cel:*` DOM events and wires breakpoints to `IDebugService`.
 *
 * ## Contract
 *
 * - `InstallDebug({ Register, GetServices }) -> Promise<void>`: registers `Relays` (extension-host debug reload/close, debug session start/end, console append, DAP message, custom-editor saved) as `SimpleRelay` DOM-event re-dispatchers, then registers the two breakpoint channels.
 * - `sky://debug/addBreakpoints`: dispatches `cel:debug:addBreakpoints` and feeds the workbench `IDebugService`: source records are grouped per URI and passed to `addBreakpoints(uri, rawBreakpoints)` with the record `id` preserved and 1-based `lineNumber`/`column`; `function` records go to `addFunctionBreakpoint(opts, id)`; `data` records go to `addDataBreakpoint(opts, id)` (the compiled service generates the model id for data breakpoints). Payloads may be an array, `{ breakpoints }`, `{ added }` or `{ delta }`; `sourceMulti` DTOs are expanded; source records whose URI cannot be parsed are dropped.
 * - `sky://debug/removeBreakpoints`: dispatches `cel:debug:removeBreakpoints` and removes only the matching workbench model breakpoints: by preserved `id` when the payload record carries one (source and function breakpoints keep the ext-host id), otherwise by URI + line + column for source records, function name (+ condition/hitCondition) for function records, and data id/label for data records. Calls `removeBreakpoints(ids)`, `removeFunctionBreakpoints(id)` and `removeDataBreakpoints(id)`.
 * - MUST NOT add the breakpoint channels to `Relays`: they have dedicated handlers, and registering both would dispatch the DOM event twice.
 * - Emitter provenance: `addBreakpoints`/`removeBreakpoints` are emitted by Track's `CreateEffectForRequest/Debug/CreateEffect.rs` (`registerBreakpoints`/`unregisterBreakpoints`, with `id`, `type`, `uri`, `line`/`character`, `lineNumber`/`column` and function/data fields) and by the raw-notification paths in Vine's `Server/Notification/DebugLifecycle.rs` (dynamic `format!("sky://debug/{}", ...)`, dispatched by `MountainVinegRPCService::send_cocoon_notification`) and Mountain's `RPC/CocoonService/GenericNotification/SkyEmit/DebugLifecycle.rs` (generic-notification dispatcher with a fixed suffix allowlist). `consoleAppend` is emitted by the same raw-notification paths and the DAP readers/effects. Generated `SkyChannels.ts` lists all emitters in `EmittedFrom`. Mountain's `sky://debug/breakpointsChanged` is a separate channel relayed in `InstallDeadChannelListeners.ts`, not a replacement for the add/remove listeners.
 * - When `GetServices().Debug` exposes `getViewModel()`, subscribes to `onDidFocusStackFrame` and `onDidFocusThread` and sends `cocoon:request` `debug.focusStackFrame` with the focused `{ kind, threadId, frameId, sessionId }` DTO (or `null` when focus clears), feeding `ExtHostDebugService.$acceptStackFrameFocus`.
 *
 * ## Limits
 *
 * - A missing `Debug` service, missing method or empty breakpoint list is a silent no-op; failures are swallowed.
 * - A remove record without `id` is matched by URI + line + column (source), function name (+ condition/hitCondition), or data id/label, and only when exactly one model breakpoint matches; a record with neither `id` nor a position removes nothing.
 * - The DAP relay forwards `{ sessionId, message }` unchanged; it does not decode or frame DAP.
 */
import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { HostInvoke } from "../../Polyfill/Host.js";

import { Relay, SimpleRelay, type Handler } from "./Relay.js";

/** Pure DOM-event relays registered before the dedicated breakpoint handlers. */
const Relays: Array<readonly [string, Handler]> = [
	[SkyEvent.ExtHostDebugReload, SimpleRelay("cel:exthost:debug-reload")],

	[SkyEvent.ExtHostDebugClose, SimpleRelay("cel:exthost:debug-close")],

	[SkyEvent.DebugSessionStart, SimpleRelay("cel:debug:sessionStart")],

	[SkyEvent.DebugSessionEnd, SimpleRelay("cel:debug:sessionEnd")],

	// sky://debug/addBreakpoints and removeBreakpoints are NOT in the Relays
	// array: they have dedicated handlers below that wire IDebugService too.
	// Keeping them here caused double-registration: the DOM relay fired AND
	// the real handler fired, double-dispatching cel:debug:addBreakpoints on
	// every emit. The channels are emitted by Track's breakpoint RPC handlers
	// and by Vine's DebugLifecycle (Cocoon debug.* notifications), distinct
	// from Mountain's sky://debug/breakpointsChanged relayed in
	// InstallDeadChannelListeners.

	// Emitted by Vine's DebugLifecycle from Cocoon's debug.consoleAppend
	// notification; Mountain's DebugProvider forwards raw DAP messages
	// (including output events) on sky://debug/dap-message instead.
	[SkyEvent.DebugConsoleAppend, SimpleRelay("cel:debug:consoleAppend")],

	[SkyEvent.DebugDapMessage, SimpleRelay("cel:debug:dap-message")],

	[SkyEvent.CustomEditorSaved, SimpleRelay("cel:customEditor:saved")],
];

/** One breakpoint record accepted from a Sky debug channel. */
interface BreakpointRecord {
	accessType?: any;
	accessTypes?: any;
	canPersist?: any;
	character?: any;
	column?: any;
	condition?: any;
	dataId?: any;
	description?: any;
	enabled?: any;
	functionName?: any;
	hitCondition?: any;
	id?: any;
	kind?: any;
	label?: any;
	line?: any;
	lineNumber?: any;
	lines?: any;
	location?: any;
	logMessage?: any;
	mode?: any;
	name?: any;
	resource?: any;
	source?: any;
	src?: any;
	type?: any;
	uri?: any;
}

/** Unwraps the payload shapes emitted by Mountain/Vine for breakpoint channels. */
const BreakpointList = (Payload: any): BreakpointRecord[] => {
	if (Array.isArray(Payload)) return Payload;

	if (Array.isArray(Payload?.breakpoints)) return Payload.breakpoints;

	if (Array.isArray(Payload?.added)) return Payload.added;

	if (Array.isArray(Payload?.removed)) return Payload.removed;

	if (Array.isArray(Payload?.delta?.added)) return Payload.delta.added;

	if (Array.isArray(Payload?.delta?.removed)) return Payload.delta.removed;

	return [];
};

/** Expands raw `sourceMulti` DTOs into per-line source records. */
const ExpandBreakpoints = (List: BreakpointRecord[]): BreakpointRecord[] => {
	const Out: BreakpointRecord[] = [];

	for (const Each of List) {
		if (!Each || typeof Each !== "object") continue;

		if (
			Array.isArray(Each.lines) &&
			(Each.type === "sourceMulti" || Each.uri !== undefined)
		) {
			for (const Line of Each.lines) {
				Out.push({
					...Line,
					type: "source",
					uri:
						Line?.uri ??
						Line?.resource ??
						Each.uri ??
						Each.resource,
				});
			}

			continue;
		}

		Out.push(Each);
	}

	return Out;
};

/** Returns the breakpoint kind: `source`, `function` or `data`. */
const BreakpointKind = (
	Record: BreakpointRecord,
): "source" | "function" | "data" => {
	const Declared = String(Record?.type ?? Record?.kind ?? "").toLowerCase();

	if (
		Declared === "function" ||
		Declared === "data" ||
		Declared === "source"
	) {
		return Declared as "source" | "function" | "data";
	}

	if (Record?.dataId !== undefined || Record?.src !== undefined)
		return "data";

	if (
		Record?.functionName !== undefined ||
		(Record?.name !== undefined &&
			Record?.uri === undefined &&
			Record?.location === undefined &&
			Record?.line === undefined &&
			Record?.lineNumber === undefined &&
			Record?.dataId === undefined &&
			Record?.src === undefined)
	) {
		return "function";
	}

	return "source";
};

/** Reads a URI-shaped value into its string form. */
const UriText = (Value: any): string => {
	if (typeof Value === "string") return Value;

	if (Value && typeof Value === "object") {
		if (typeof Value.external === "string") return Value.external;

		if (typeof Value.value === "string") return Value.value;

		if (typeof Value.path === "string") {
			if (typeof Value.scheme === "string") {
				return `${Value.scheme}://${Value.authority ?? ""}${Value.path}`;
			}

			return Value.path;
		}
	}

	return "";
};

/** Parses a URI string or revives a `URIComponents` object with `Services.URI`. */
const ParseUri = (Services: any, Value: any): any => {
	const Uri = Services?.URI;

	if (!Uri || Value === undefined || Value === null) return undefined;

	if (typeof Value === "object" && typeof Value.scheme === "string") {
		if (typeof Uri.revive === "function") {
			try {
				return Uri.revive(Value);
			} catch {
				return undefined;
			}
		}

		if (typeof Uri.from === "function") {
			try {
				return Uri.from({
					authority: Value.authority,
					fragment: Value.fragment,
					path: Value.path,
					query: Value.query,
					scheme: Value.scheme,
				});
			} catch {
				return undefined;
			}
		}
	}

	const Text = UriText(Value);

	if (!Text || typeof Uri.parse !== "function") return undefined;

	try {
		return Uri.parse(Text);
	} catch {
		return undefined;
	}
};

/** Reads a 0-based line/character pair from a breakpoint record. */
const BreakpointPosition = (
	Record: BreakpointRecord,
): { Character: number; Line: number } | undefined => {
	const Start = Record?.location?.range?.start;

	if (Start) {
		const Line = Number(Start.line);

		if (Number.isFinite(Line)) {
			const Character = Number(Start.character);

			return {
				Character: Number.isFinite(Character)
					? Math.max(0, Character)
					: 0,

				Line: Math.max(0, Line),
			};
		}
	}

	if (typeof Record?.line === "number" && Number.isFinite(Record.line)) {
		const Character =
			typeof Record.character === "number" &&
			Number.isFinite(Record.character)
				? Record.character
				: 0;

		return {
			Character: Math.max(0, Character),

			Line: Math.max(0, Record.line),
		};
	}

	if (
		typeof Record?.lineNumber === "number" &&
		Number.isFinite(Record.lineNumber)
	) {
		const Character =
			typeof Record.column === "number" && Number.isFinite(Record.column)
				? Math.max(0, Record.column - 1)
				: 0;

		return {
			Character,

			Line: Math.max(0, Record.lineNumber - 1),
		};
	}

	return undefined;
};

/** Whether an existing source breakpoint matches a payload record. */
const MatchSource = (
	Services: any,

	Bp: any,

	Record: BreakpointRecord,
): boolean => {
	const URIValue =
		Record?.location?.uri ??
		Record?.uri ??
		Record?.resource ??
		Record?.source?.uri;

	const PayloadURI = ParseUri(Services, URIValue);

	const PayloadText =
		PayloadURI?.toString?.() ??
		(typeof URIValue === "string" ? URIValue : "");

	const BpURI = Bp?.originalUri ?? Bp?.uri;

	const BpText = String(BpURI?.toString?.() ?? BpURI ?? "");

	if (!PayloadText || PayloadText !== BpText) return false;

	const Position = BreakpointPosition(Record);

	if (!Position) return false;

	const Agnostic = Bp?.sessionAgnosticData;

	const BpLine =
		typeof Agnostic?.lineNumber === "number"
			? Agnostic.lineNumber
			: Bp?.lineNumber;

	if (typeof BpLine !== "number" || BpLine !== Position.Line + 1) {
		return false;
	}

	const RawColumn =
		typeof Agnostic?.column === "number" ? Agnostic.column : Bp?.column;

	const BpCharacter =
		typeof RawColumn === "number" && RawColumn > 0 ? RawColumn - 1 : 0;

	return BpCharacter === Position.Character;
};

/** Whether an existing function breakpoint matches a payload record. */
const MatchFunction = (Bp: any, Record: BreakpointRecord): boolean => {
	const Name = String(Record?.functionName ?? Record?.name ?? "");

	if (!Name || String(Bp?.name ?? "") !== Name) return false;

	if (
		Record?.condition !== undefined &&
		Record.condition !== null &&
		Bp?.condition !== Record.condition
	) {
		return false;
	}

	if (
		Record?.hitCondition !== undefined &&
		Record.hitCondition !== null &&
		Bp?.hitCondition !== Record.hitCondition
	) {
		return false;
	}

	return true;
};

/** Whether an existing data breakpoint matches a payload record. */
const MatchData = (Bp: any, Record: BreakpointRecord): boolean => {
	const DataId = String(
		Record?.dataId ?? Record?.src?.dataId ?? Record?.src?.address ?? "",
	);

	if (DataId) {
		return String(Bp?.src?.dataId ?? Bp?.dataId ?? "") === DataId;
	}

	const Label = String(Record?.label ?? Record?.description ?? "");

	return (
		Label.length > 0 && String(Bp?.description ?? Bp?.label ?? "") === Label
	);
};

/** Register the debug and custom-editor relays plus the breakpoint handlers. */
export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;

	GetServices: () => Record<string, unknown> | null;
}): Promise<void> => {
	const { Register, GetServices } = Dependencies;

	for (const [Channel, Handle] of Relays) {
		await Register(Channel, Handle);
	}

	// Wire breakpoint changes to the workbench's IDebugService so breakpoint
	// glyphs appear in the Monaco gutter when extensions call
	// `vscode.debug.addBreakpoints()` / `removeBreakpoints()`.
	await Register(SkyEvent.DebugAddBreakpoints, (Payload: any) => {
		Relay("cel:debug:addBreakpoints", Payload);

		try {
			const Services = GetServices();

			const DebugService = (Services as any)?.Debug;

			if (!DebugService) return;

			const Records = ExpandBreakpoints(BreakpointList(Payload));

			if (Records.length === 0) return;

			const SourceGroups = new Map<string, { Raw: any[]; Uri: any }>();

			const Functions: Array<{ Id: string | undefined; Opts: any }> = [];

			const Data: Array<{ Id: string | undefined; Opts: any }> = [];

			for (const Record of Records) {
				const Kind = BreakpointKind(Record);

				const Id =
					typeof Record.id === "string" && Record.id.length > 0
						? Record.id
						: undefined;

				if (Kind === "function") {
					Functions.push({
						Id,
						Opts: {
							condition: Record.condition,
							enabled: Record.enabled !== false,
							hitCondition: Record.hitCondition,
							logMessage: Record.logMessage,
							mode: Record.mode,
							name: Record.functionName ?? Record.name ?? "",
						},
					});

					continue;
				}

				if (Kind === "data") {
					Data.push({
						Id,
						Opts: {
							accessType: Record.accessType,
							accessTypes: Record.accessTypes,
							canPersist: Record.canPersist === true,
							condition: Record.condition,
							description:
								Record.label ?? Record.description ?? "",
							enabled: Record.enabled !== false,
							hitCondition: Record.hitCondition,
							logMessage: Record.logMessage,
							mode: Record.mode,
							// `DataBreakpointSetType.Variable` is `0` in the
							// compiled workbench `debug.js` enum.
							src: {
								dataId:
									Record.dataId ??
									Record.src?.dataId ??
									Record.src?.address ??
									"",
								type: 0,
							},
						},
					});

					continue;
				}

				const Position = BreakpointPosition(Record);

				if (!Position) continue;

				const URIValue =
					Record?.location?.uri ??
					Record?.uri ??
					Record?.resource ??
					Record?.source?.uri;

				const URI = ParseUri(Services, URIValue);

				if (!URI) continue;

				const Key = URI.toString();

				let Group = SourceGroups.get(Key);

				if (!Group) {
					Group = { Raw: [], Uri: URI };

					SourceGroups.set(Key, Group);
				}

				Group.Raw.push({
					column:
						Position.Character > 0
							? Position.Character + 1
							: undefined,
					condition: Record.condition,
					enabled: Record.enabled !== false,
					hitCondition: Record.hitCondition,
					id: Id,
					lineNumber: Position.Line + 1,
					logMessage: Record.logMessage,
					mode: Record.mode,
				});
			}

			for (const Group of SourceGroups.values()) {
				if (typeof DebugService.addBreakpoints !== "function") {
					break;
				}

				void Promise.resolve(
					DebugService.addBreakpoints(Group.Uri, Group.Raw),
				).catch(() => {});
			}

			if (typeof DebugService.addFunctionBreakpoint === "function") {
				for (const { Id, Opts } of Functions) {
					void Promise.resolve(
						DebugService.addFunctionBreakpoint(Opts, Id),
					).catch(() => {});
				}
			}

			if (typeof DebugService.addDataBreakpoint === "function") {
				for (const { Id, Opts } of Data) {
					void Promise.resolve(
						DebugService.addDataBreakpoint(Opts, Id),
					).catch(() => {});
				}
			}
		} catch {
			/* non-fatal */
		}
	});

	await Register(SkyEvent.DebugRemoveBreakpoints, (Payload: any) => {
		Relay("cel:debug:removeBreakpoints", Payload);

		try {
			const Services = GetServices();

			const DebugService = (Services as any)?.Debug;

			if (!DebugService) return;

			const Records = ExpandBreakpoints(BreakpointList(Payload));

			if (Records.length === 0) return;

			const Model = DebugService.getModel?.();

			const Existing: any[] = Model?.getBreakpoints?.() ?? [];

			const ExistingFunctions: any[] =
				Model?.getFunctionBreakpoints?.() ?? [];

			const ExistingData: any[] = Model?.getDataBreakpoints?.() ?? [];

			const RemoveIds = new Set<string>();

			const RemoveFunctionIds = new Set<string>();

			const RemoveDataIds = new Set<string>();

			for (const Record of Records) {
				const Declared = String(
					Record?.type ?? Record?.kind ?? "",
				).toLowerCase();

				const Kind: "source" | "function" | "data" =
					Declared === "function" ||
					Declared === "data" ||
					Declared === "source"
						? (Declared as "source" | "function" | "data")
						: BreakpointKind(Record);

				const Id =
					typeof Record.id === "string" && Record.id.length > 0
						? Record.id
						: undefined;

				if (Kind === "function") {
					let MatchedById = false;

					if (Id) {
						RemoveFunctionIds.add(Id);

						for (const Bp of ExistingFunctions) {
							if (Bp?.getId?.() === Id) {
								MatchedById = true;
							}
						}
					}

					if (!MatchedById) {
						const Matches = ExistingFunctions.filter((Bp) =>
							MatchFunction(Bp, Record),
						);

						if (Matches.length === 1) {
							const Found = Matches[0]?.getId?.();

							if (typeof Found === "string" && Found.length > 0) {
								RemoveFunctionIds.add(Found);
							}
						}
					}

					continue;
				}

				if (Kind === "data") {
					let MatchedById = false;

					if (Id) {
						RemoveDataIds.add(Id);

						for (const Bp of ExistingData) {
							if (Bp?.getId?.() === Id) {
								MatchedById = true;
							}
						}
					}

					if (!MatchedById) {
						const Matches = ExistingData.filter((Bp) =>
							MatchData(Bp, Record),
						);

						if (Matches.length === 1) {
							const Found = Matches[0]?.getId?.();

							if (typeof Found === "string" && Found.length > 0) {
								RemoveDataIds.add(Found);
							}
						}
					}

					continue;
				}

				let MatchedById = false;

				for (const Bp of Existing) {
					if (Id && Bp?.getId?.() === Id) {
						MatchedById = true;

						RemoveIds.add(Id);

						continue;
					}
				}

				if (!MatchedById) {
					const Matches = Existing.filter((Bp) =>
						MatchSource(Services, Bp, Record),
					);

					if (Matches.length === 1) {
						const Found = Matches[0]?.getId?.();

						if (typeof Found === "string" && Found.length > 0) {
							RemoveIds.add(Found);
						}
					}
				}

				if (Id) {
					RemoveIds.add(Id);

					// A bare `{ id }` record (no kind/uri) may name a
					// function or data breakpoint: route it to that list
					// when the model holds it there.
					if (!Declared) {
						for (const Bp of ExistingFunctions) {
							if (Bp?.getId?.() === Id) {
								RemoveFunctionIds.add(Id);
							}
						}

						for (const Bp of ExistingData) {
							if (Bp?.getId?.() === Id) {
								RemoveDataIds.add(Id);
							}
						}
					}
				}
			}

			if (
				RemoveIds.size > 0 &&
				typeof DebugService.removeBreakpoints === "function"
			) {
				void Promise.resolve(
					DebugService.removeBreakpoints([...RemoveIds]),
				).catch(() => {});
			}

			if (
				RemoveFunctionIds.size > 0 &&
				typeof DebugService.removeFunctionBreakpoints === "function"
			) {
				for (const Id of RemoveFunctionIds) {
					void Promise.resolve(
						DebugService.removeFunctionBreakpoints(Id),
					).catch(() => {});
				}
			}

			if (
				RemoveDataIds.size > 0 &&
				typeof DebugService.removeDataBreakpoints === "function"
			) {
				for (const Id of RemoveDataIds) {
					void Promise.resolve(
						DebugService.removeDataBreakpoints(Id),
					).catch(() => {});
				}
			}
		} catch {
			/* non-fatal */
		}
	});

	// ---- Active stack item ----
	// The workbench debug view model owns stack-frame focus. Forward each focus
	// change to the ext host's `$acceptStackFrameFocus` so
	// `vscode.debug.onDidChangeActiveStackItem` fires for extensions.
	try {
		const DebugService: any = (GetServices() as any)?.Debug;

		const ViewModel = DebugService?.getViewModel?.();

		if (
			ViewModel &&
			typeof ViewModel.onDidFocusStackFrame === "function" &&
			typeof ViewModel.onDidFocusThread === "function"
		) {
			const SendFocus = (): void => {
				try {
					const StackFrame = ViewModel.focusedStackFrame;

					const Thread = ViewModel.focusedThread;

					let Focus: any;

					if (StackFrame) {
						Focus = {
							frameId: StackFrame.frameId,

							kind: "stackFrame",

							sessionId: StackFrame.thread?.session?.getId?.(),

							threadId: StackFrame.thread?.threadId,
						};
					} else if (Thread) {
						Focus = {
							kind: "thread",

							sessionId: Thread.session?.getId?.(),

							threadId: Thread.threadId,
						};
					}

					const Inv = HostInvoke();

					if (typeof Inv !== "function") return;

					void Inv("MountainIPCInvoke", {
						method: "cocoon:request",

						params: [
							"debug.focusStackFrame",
							{ focus: Focus ?? null },
						],
					}).catch(() => {});
				} catch {
					/* non-fatal: focus forwarding must not break the debug UI */
				}
			};

			try {
				ViewModel.onDidFocusStackFrame(SendFocus);
			} catch {
				/* swallow */
			}

			try {
				ViewModel.onDidFocusThread(SendFocus);
			} catch {
				/* swallow */
			}
		}
	} catch {
		/* non-fatal: Debug service may not be exposed yet */
	}
};
