/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallDebug.ts: relays debug and custom-editor channels to `cel:*` DOM events and wires breakpoints to `IDebugService`.
 *
 * ## Contract
 *
 * - `InstallDebug({ Register, GetServices }) -> Promise<void>`: registers `AlwaysRelays` (extension-host debug reload/close, custom-editor saved) in every shell, registers `NativeFallbackRelays` (debug session start/end, console append, DAP message) only when `SkyDebugAdapter.NativeExtensionHostOwns()` is false, then registers the two breakpoint channels.
 * - `sky://debug/addBreakpoints`: dispatches `cel:debug:addBreakpoints` and feeds the workbench `IDebugService`: source records are grouped per URI and passed to `addBreakpoints(uri, rawBreakpoints)` with the record `id` preserved and 1-based `lineNumber`/`column`; `function` records go to `addFunctionBreakpoint(opts, id)`; `data` records go to `addDataBreakpoint(opts, id)` (the compiled service generates the model id for data breakpoints). Payloads may be an array, `{ breakpoints }`, `{ added }` or `{ delta }`; `sourceMulti` DTOs are expanded; source records whose URI cannot be parsed are dropped.
 * - `sky://debug/removeBreakpoints`: dispatches `cel:debug:removeBreakpoints` and removes only the matching workbench model breakpoints: by preserved `id` when the payload record carries one (source and function breakpoints keep the ext-host id), otherwise by URI + line + column for source records, function name (+ condition/hitCondition) for function records, and data id/label for data records. Calls `removeBreakpoints(ids)`, `removeFunctionBreakpoints(id)` and `removeDataBreakpoints(id)`.
 * - MUST NOT add the breakpoint channels to `AlwaysRelays` or `NativeFallbackRelays`: they have dedicated handlers, and registering both would dispatch the DOM event twice.
 * - Emitter provenance: `addBreakpoints`/`removeBreakpoints` are emitted by Track's `CreateEffectForRequest/Debug/CreateEffect.rs` (`registerBreakpoints`/`unregisterBreakpoints`, with `id`, `type`, `uri`, `line`/`character`, `lineNumber`/`column` and function/data fields) and by the raw-notification paths in Vine's `Server/Notification/DebugLifecycle.rs` (dynamic `format!("sky://debug/{}", ...)`, dispatched by `MountainVinegRPCService::send_cocoon_notification`) and Mountain's `RPC/CocoonService/GenericNotification/SkyEmit/DebugLifecycle.rs` (generic-notification dispatcher with a fixed suffix allowlist). `consoleAppend` is emitted by the same raw-notification paths and the DAP readers/effects. Generated `SkyChannels.ts` lists all emitters in `EmittedFrom`. Mountain's `sky://debug/breakpointsChanged` is a separate channel relayed in `InstallDeadChannelListeners.ts`, not a replacement for the add/remove listeners.
 * - When `GetServices().Debug` exposes `getViewModel()`, subscribes to `onDidFocusStackFrame` and `onDidFocusThread` and sends `cocoon:request` `debug.focusStackFrame` with the focused `{ kind, threadId, frameId, sessionId }` DTO (or `null` when focus clears), feeding `ExtHostDebugService.$acceptStackFrameFocus`.
 * - Native extension-host RPC ownership: under `SkyDebugAdapter.NativeExtensionHostOwns()` stock `MainThreadDebugService` receives the raw ext-host frames and owns `IDebugService` breakpoint mutations, DAP sessions and `$acceptStackFrameFocus` focus forwarding. Sky keeps the always-live DOM relays and the breakpoint DOM mirror but does not register the breakpoint model mirror, the focus forwarder, or the DOM-only `cel:debug:sessionStart`/`sessionEnd`/`consoleAppend`/`dap-message` DAP/session relays in native mode (Mountain-native debug sessions are refused there); non-native shells keep the full fallback.
 *
 * ## Limits
 *
 * - A missing `Debug` service, missing method or empty breakpoint list is a silent no-op; failures are swallowed in the non-native fallback paths.
 * - A remove record without `id` is matched by URI + line + column (source), function name (+ condition/hitCondition), or data id/label, and only when exactly one model breakpoint matches; a record with neither `id` nor a position removes nothing.
 * - The DAP relay forwards `{ sessionId, message }` unchanged; it does not decode or frame DAP. It is the non-native DOM mirror for Mountain-native adapter sessions (Grove `debug.startDebugging` / inline adapters) and is not registered under native extension-host RPC; ext-host debug sessions are owned by stock `MainThreadDebugService` through the raw ext-host relay and Mountain-native sessions are refused there (`DebugProvider::IsStockDebugOwner`).
 */
import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";
import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { SkyDebugAdapter } from "../../../Generated/Bridge/SkyBridgeAdapters/Debug.js";
import { HostInvoke } from "../../Polyfill/Host.js";
import { Relay, SimpleRelay, type Handler } from "./Relay.js";
import { CelServiceKey, ReadCelService } from "./Services.Registry.js";
import {
	DescriptorChannelsByPrefix,
	DescriptorDOMEvent,
	DescriptorForChannel,
} from "./SurfaceDescriptorBridge.js";
import { ReviveURI } from "./URI.js";

/**
 * Pure DOM-event relays derived from the generated SkyEvent descriptor rows:
 * ext-host debug service reload/close phases and custom-editor saves.
 */
const AlwaysChannels = DescriptorChannelsByPrefix(
	"sky://exthost/debug-",

	"sky://customEditor/",
);

const AlwaysRelays: Array<readonly [string, Handler]> = AlwaysChannels.map(
	(Channel) => [Channel, SimpleRelay(DescriptorDOMEvent(Channel))] as const,
);

/**
 * Descriptor debug channels owned by dedicated breakpoint handlers or effect
 * claims; the remaining descriptor channels are the DOM-only DAP/session
 * mirror retired under native extension-host RPC.
 */
const DedicatedDebugChannels: ReadonlySet<string> = new Set(
	DescriptorChannelsByPrefix("sky://debug/").filter(
		(Channel) =>
			Channel.endsWith("/addBreakpoints") ||
			Channel.endsWith("/removeBreakpoints") ||
			DescriptorForChannel(Channel)?.EffectPolicy === "EffectClaims",
	),
);

const NativeFallbackChannels = DescriptorChannelsByPrefix(
	"sky://debug/",
).filter(
	(Channel) =>
		!DedicatedDebugChannels.has(Channel) &&
		/(sessionStart|sessionEnd|consoleAppend|dap-message)$/.test(Channel),
);

const NativeFallbackRelays: Array<readonly [string, Handler]> =
	NativeFallbackChannels.map(
		(Channel) =>
			[Channel, SimpleRelay(DescriptorDOMEvent(Channel))] as const,
	);

// sky://debug/addBreakpoints and removeBreakpoints are NOT in either relay
// array: they have dedicated handlers below that wire IDebugService too.
// Keeping them in a relay array caused double-registration: the DOM relay
// fired AND the real handler fired, double-dispatching cel:debug:addBreakpoints
// on every emit. The channels are emitted by Track's breakpoint RPC handlers
// and by Vine's DebugLifecycle (Cocoon debug.* notifications), distinct from
// Mountain's sky://debug/breakpointsChanged relayed in
// InstallDeadChannelListeners.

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

/** Parses a URI string or revives a `URIComponents` object with `Services.URI`. */
const ParseURI = (Services: any, Value: any): any => ReviveURI(Value, Services);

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
		return {
			Character: Math.max(
				0,

				typeof Record.character === "number" &&
					Number.isFinite(Record.character)
					? Record.character
					: 0,
			),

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

	const PayloadText =
		ParseURI(Services, URIValue)?.toString?.() ??
		(typeof URIValue === "string" ? URIValue : "");

	const BpURI = Bp?.originalUri ?? Bp?.uri;

	if (
		!PayloadText ||
		PayloadText !== String(BpURI?.toString?.() ?? BpURI ?? "")
	)
		return false;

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

	return (
		(typeof RawColumn === "number" && RawColumn > 0 ? RawColumn - 1 : 0) ===
		Position.Character
	);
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
	const DataID = String(
		Record?.dataId ?? Record?.src?.dataId ?? Record?.src?.address ?? "",
	);

	if (DataID) {
		return String(Bp?.src?.dataId ?? Bp?.dataId ?? "") === DataID;
	}

	const Label = String(Record?.label ?? Record?.description ?? "");

	return (
		Label.length > 0 && String(Bp?.description ?? Bp?.label ?? "") === Label
	);
};

/**
 * Register the debug and custom-editor relays plus the breakpoint handlers.
 *
 * Stock `MainThreadDebugService` receives raw ext-host breakpoint frames and
 * owns `IDebugService` breakpoint mutations. Sky keeps `cel:debug:*` DOM
 * relays and session/DAP notifications but must not add/remove the same
 * breakpoint a second time. The yield decision is the generated
 * `SkyDebugAdapter.NativeExtensionHostOwns()` policy consequence of the
 * ownership rows (runtime native-RPC gate; non-native shells keep the Sky
 * breakpoint model path).
 */

export default async (Dependencies: {
	Register: (Channel: string, Handler: Handler) => Promise<void>;

	GetServices: () => Record<string, unknown> | null;

	Claim?: (Channel: string) => void;
}): Promise<void> => {
	const { Claim, Register, GetServices } = Dependencies;

	for (const [Channel, Handle] of AlwaysRelays) {
		await Register(Channel, Handle);
	}

	if (!SkyDebugAdapter.NativeExtensionHostOwns()) {
		for (const [Channel, Handle] of NativeFallbackRelays) {
			await Register(Channel, Handle);
		}
	} else {
		// Reserve the descriptor channels intentionally retired under native RPC
		// so the descriptor fan-out does not register them as DOM relays.
		for (const Channel of NativeFallbackChannels) Claim?.(Channel);
	}

	// Wire breakpoint changes to the workbench's IDebugService so breakpoint
	// glyphs appear in the Monaco gutter when extensions call
	// `vscode.debug.addBreakpoints()` / `removeBreakpoints()`.
	await Register(SkyEvent.DebugAddBreakpoints, (Payload: any) => {
		Relay("cel:debug:addBreakpoints", Payload);

		if (SkyDebugAdapter.NativeExtensionHostOwns()) return;

		try {
			const Services = GetServices();

			const DebugService = ReadCelService<any>(
				CelServiceKey.Debug,

				Services,
			);

			if (!DebugService) return;

			const Records = ExpandBreakpoints(BreakpointList(Payload));

			if (Records.length === 0) return;

			const SourceGroups = new Map<string, { Raw: any[]; URI: any }>();

			const Functions: Array<{ ID: string | undefined; Opts: any }> = [];

			const Data: Array<{ ID: string | undefined; Opts: any }> = [];

			for (const Record of Records) {
				const Kind = BreakpointKind(Record);

				const ID =
					typeof Record.id === "string" && Record.id.length > 0
						? Record.id
						: undefined;

				if (Kind === "function") {
					Functions.push({
						ID,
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
						ID,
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

				const URI = ParseURI(
					Services,

					Record?.location?.uri ??
						Record?.uri ??
						Record?.resource ??
						Record?.source?.uri,
				);

				if (!URI) continue;

				const Key = URI.toString();

				let Group = SourceGroups.get(Key);

				if (!Group) {
					Group = { Raw: [], URI: URI };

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
					id: ID,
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
					DebugService.addBreakpoints(Group.URI, Group.Raw),
				).catch(() => {});
			}

			if (typeof DebugService.addFunctionBreakpoint === "function") {
				for (const { ID, Opts } of Functions) {
					void Promise.resolve(
						DebugService.addFunctionBreakpoint(Opts, ID),
					).catch(() => {});
				}
			}

			if (typeof DebugService.addDataBreakpoint === "function") {
				for (const { ID, Opts } of Data) {
					void Promise.resolve(
						DebugService.addDataBreakpoint(Opts, ID),
					).catch(() => {});
				}
			}
		} catch {
			/* non-fatal */
		}
	});

	await Register(SkyEvent.DebugRemoveBreakpoints, (Payload: any) => {
		Relay("cel:debug:removeBreakpoints", Payload);

		if (SkyDebugAdapter.NativeExtensionHostOwns()) return;

		try {
			const Services = GetServices();

			const DebugService = ReadCelService<any>(
				CelServiceKey.Debug,

				Services,
			);

			if (!DebugService) return;

			const Records = ExpandBreakpoints(BreakpointList(Payload));

			if (Records.length === 0) return;

			const Model = DebugService.getModel?.();

			const Existing: any[] = Model?.getBreakpoints?.() ?? [];

			const ExistingFunctions: any[] =
				Model?.getFunctionBreakpoints?.() ?? [];

			const ExistingData: any[] = Model?.getDataBreakpoints?.() ?? [];

			const RemoveIDs = new Set<string>();

			const RemoveFunctionIDs = new Set<string>();

			const RemoveDataIDs = new Set<string>();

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

				const ID =
					typeof Record.id === "string" && Record.id.length > 0
						? Record.id
						: undefined;

				if (Kind === "function") {
					let MatchedByID = false;

					if (ID) {
						RemoveFunctionIDs.add(ID);

						for (const Bp of ExistingFunctions) {
							if (Bp?.getId?.() === ID) {
								MatchedByID = true;
							}
						}
					}

					if (!MatchedByID) {
						const Matches = ExistingFunctions.filter((Bp) =>
							MatchFunction(Bp, Record),
						);

						if (Matches.length === 1) {
							const Found = Matches[0]?.getId?.();

							if (typeof Found === "string" && Found.length > 0) {
								RemoveFunctionIDs.add(Found);
							}
						}
					}

					continue;
				}

				if (Kind === "data") {
					let MatchedByID = false;

					if (ID) {
						RemoveDataIDs.add(ID);

						for (const Bp of ExistingData) {
							if (Bp?.getId?.() === ID) {
								MatchedByID = true;
							}
						}
					}

					if (!MatchedByID) {
						const Matches = ExistingData.filter((Bp) =>
							MatchData(Bp, Record),
						);

						if (Matches.length === 1) {
							const Found = Matches[0]?.getId?.();

							if (typeof Found === "string" && Found.length > 0) {
								RemoveDataIDs.add(Found);
							}
						}
					}

					continue;
				}

				let MatchedByID = false;

				for (const Bp of Existing) {
					if (ID && Bp?.getId?.() === ID) {
						MatchedByID = true;

						RemoveIDs.add(ID);

						continue;
					}
				}

				if (!MatchedByID) {
					const Matches = Existing.filter((Bp) =>
						MatchSource(Services, Bp, Record),
					);

					if (Matches.length === 1) {
						const Found = Matches[0]?.getId?.();

						if (typeof Found === "string" && Found.length > 0) {
							RemoveIDs.add(Found);
						}
					}
				}

				if (ID) {
					RemoveIDs.add(ID);

					// A bare `{ id }` record (no kind/uri) may name a
					// function or data breakpoint: route it to that list
					// when the model holds it there.
					if (!Declared) {
						for (const Bp of ExistingFunctions) {
							if (Bp?.getId?.() === ID) {
								RemoveFunctionIDs.add(ID);
							}
						}

						for (const Bp of ExistingData) {
							if (Bp?.getId?.() === ID) {
								RemoveDataIDs.add(ID);
							}
						}
					}
				}
			}

			if (
				RemoveIDs.size > 0 &&
				typeof DebugService.removeBreakpoints === "function"
			) {
				void Promise.resolve(
					DebugService.removeBreakpoints([...RemoveIDs]),
				).catch(() => {});
			}

			if (
				RemoveFunctionIDs.size > 0 &&
				typeof DebugService.removeFunctionBreakpoints === "function"
			) {
				for (const ID of RemoveFunctionIDs) {
					void Promise.resolve(
						DebugService.removeFunctionBreakpoints(ID),
					).catch(() => {});
				}
			}

			if (
				RemoveDataIDs.size > 0 &&
				typeof DebugService.removeDataBreakpoints === "function"
			) {
				for (const ID of RemoveDataIDs) {
					void Promise.resolve(
						DebugService.removeDataBreakpoints(ID),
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
	// `vscode.debug.onDidChangeActiveStackItem` fires for extensions. Under
	// native extension-host RPC stock `MainThreadDebugService` subscribes the
	// same view-model events and sends `$acceptStackFrameFocus` itself, so Sky
	// forwards focus only in non-native shells.
	if (SkyDebugAdapter.NativeExtensionHostOwns()) return;

	try {
		const ViewModel = (
			ReadCelService<any>(
				CelServiceKey.Debug,

				GetServices(),
			) satisfies any
		)?.getViewModel?.();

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
						method: Channel.CocoonRequest,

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
