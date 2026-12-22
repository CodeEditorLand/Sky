import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { invoke as TauriInvoke } from "@tauri-apps/api/core";

import { Relay } from "./Relay.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallSCM.ts: SCM bridge between Mountain events and the workbench SCM service
 *
 * @module Bridge/InstallSCM
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers handlers for `sky://scm/register`, `registerGroup`, `unregister`, `updateGroup`, `provider/changed` and the round-trip `sky://scm/command` channel (main-thread group registration, resource splices, input box, validation, history/artifact notifications and quick diff).
 * - `MUST` relay every SCM payload as a DOM `CustomEvent` on `cel:scm:*`.
 * - When `__CEL_SERVICES__.SCM` is present, registers a shim `ISCMProvider` per repository, keyed by `scmId#handle` when a handle is supplied, and keeps its groups and resources in sync with emitted payloads.
 * - The shim's quick-diff `getOriginalResource`, history `provideHistoryItems`, artifact `provideArtifactGroups`/`provideArtifacts` and input-box `validateInput` call the extension host through `cocoon:request` (`scm.provideOriginalResource`, `scm.provideHistoryItems`, `scm.provideArtifactGroups`, `scm.provideArtifacts`, `scm.validateInput`) and revive the returned URI/icon DTOs; failures fall back to `null`/`undefined`.
 * - When `$scm:updateSourceControl` sets `hasQuickDiffProvider: true`, the shim registers a primary quick-diff provider with `__CEL_SERVICES__.QuickDiff`/`QuickDiffService` (`IQuickDiffService.addQuickDiffProvider`) shaped `{ id: <providerId>.quickDiffProvider, label: quickDiffLabel ?? label, rootUri, kind: "primary", getOriginalResource }`; `hasQuickDiffProvider: false`, provider dispose or SCM unregister disposes that registration.
 * - Round-trip payloads carrying `RequestIdentifier` MUST be answered with `ResolveUIRequest` so Mountain's awaited main-thread SCM calls settle.
 * - `MUST NOT` throw when the workbench rejects the shim provider or a service is missing; failures fall back to the DOM relay path (mechanism: `try`/`catch`).
 *
 * ## Limits
 *
 * - The shim provider is minimal: observables return static or derived values (they do not subscribe the workbench `autorun` readers), `resourceTree` is built lazily only when `__CEL_SERVICES__.ResourceTree` exists, and extension resource state is not deeply integrated.
 * - History provider methods other than `provideHistoryItems` (`resolveHistoryItem`, `provideHistoryItemChanges`, `provideHistoryItemRefs`, the chat-context methods) remain empty stubs; artifact change notifications are not forwarded.
 * - Secondary quick diff (`hasSecondaryQuickDiffProvider`) and `workspace.registerQuickDiffProvider` (`$scm:registerQuickDiffProvider`, an ExtHostQuickDiff handle) are not registered with `IQuickDiffService`: Cocoon's reverse `scm.provideOriginalResource` reaches `ExtHostSCM.$provideOriginalResource` in the SCM-handle namespace, not `ExtHostQuickDiff.$provideOriginalResource`.
 * - Does not create a provider when `__CEL_SERVICES__.SCM`, `URI`, `Emitter` or `Models` are absent; those events remain DOM-only.
 *
 * Because: the stock workbench SCM viewlet renders natively only when a provider is registered with the live `ISCMService`, while DOM events keep Sky-side consumers decoupled from Tauri.
 */

/** One group tracked inside a shim SCM provider. */
type CelSCMGroupShim = {

	GroupHandle: string;

	GroupID: string;

	ResourceStates: any[];

	Group: any;

	ChangeEmitter: any;

	ChangeResourcesEmitter: any;
};

/** One shim SCM provider and its repository handle. */
type CelSCMShim = {

	Provider: any;

	Repository: any;

	SCMHandle: number | undefined;

	Groups: Map<string, CelSCMGroupShim>;

	ResourceGroupsEmitter: any;
};

/**
 * Register SCM handlers and wire shim providers into the workbench when available.
 */
export default async (Dependencies: {
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;
}): Promise<void> => {

	const { Register } = Dependencies;

	// Resolve one Mountain `SendUserInterfaceRequest` round-trip. The bridge
	// installer is not passed `ResolveUIRequest` from Bridge.ts, so invoke the
	// same Tauri command directly; failures are non-fatal because the DOM
	// CustomEvent relay below still carries the payload.
	const ResolveUIRequest = (
		RequestIdentifier: string | undefined,

		Result: unknown,
	): void => {
		if (!RequestIdentifier) return;

		void TauriInvoke<void>("ResolveUIRequest", {
			RequestID: RequestIdentifier,

			Result,
		}).catch(() => {});
	};

	// Mountain sends `{ RequestIdentifier, Payload }` for round-trip requests
	// and the bare payload for fire-and-forget events (Vine notifications).
	const Unwrap = (
		Payload: any,
	): { Body: any; RequestIdentifier: string | undefined } => {
		if (
			Payload &&
			typeof Payload === "object" &&
			typeof Payload.RequestIdentifier === "string" &&
			Object.prototype.hasOwnProperty.call(Payload, "Payload")
		) {
			return {
				Body: Payload.Payload ?? {},

				RequestIdentifier: Payload.RequestIdentifier,
			};
		}

		return { Body: Payload, RequestIdentifier: undefined };
	};

	// Sends one `cocoon:request` through Mountain's generic reverse bridge and
	// returns the ext-host reply. Failures resolve `undefined` so the shim can
	// fall back to its previous empty/default value.
	const CocoonRequest = async (
		Method: string,

		Payload: unknown,
	): Promise<any> => {
		try {
			return await TauriInvoke("MountainIPCInvoke", {
				method: "cocoon:request",

				params: [Method, Payload],
			});
		} catch {
			return undefined;
		}
	};

	// Serializes a workbench `URI` into the component object the ext host's
	// `URI.revive` accepts.
	const SerializeUri = (Uri: any): any => {
		if (!Uri) return undefined;

		try {
			if (typeof Uri.toJSON === "function") return Uri.toJSON();
		} catch {}

		if (typeof Uri === "object") {
			return {
				authority: Uri.authority ?? "",

				fragment: Uri.fragment ?? "",

				path: Uri.path ?? "",

				query: Uri.query ?? "",

				scheme: Uri.scheme ?? "file",
			};
		}

		return Uri;
	};

	const SCMShimRegistry = new Map<string, CelSCMShim>();

	const SCMShimByHandle = new Map<number, CelSCMShim>();

	// Build a minimal `ISCMResource` from a Cocoon-side resource state
	// payload. Cocoon's `SCMNamespace.ts` passes the raw `resourceStates`
	// array verbatim from the extension's `sourceControl.resourceStates =
	// [...]` setter; entries can be either `vscode.SourceControlResourceState`
	// objects (richer shape with `decorations`/`command`/`contextValue`)
	// or simple `{ resourceUri }` shapes from older extensions. We pull
	// `sourceUri` and stash whatever else is present without requiring it.
	const BuildSCMResource = (
		Services: any,

		Group: any,

		Raw: any,
	): any | null => {
		const URIField =
			Raw?.resourceUri ?? Raw?.sourceUri ?? Raw?.uri ?? Raw?.path;

		let SourceURI: any = null;

		if (URIField && typeof URIField === "object") {
			// Cocoon's URI hydration may already have produced a
			// real `URI`-shaped object; if not, reconstruct via
			// `URI.from`. POJOs with `{scheme,path,...}` work via
			// `URI.from`, raw strings via `URI.parse`.
			if (typeof URIField.with === "function") {
				SourceURI = URIField;
			} else if (typeof URIField.scheme === "string") {
				SourceURI = Services.URI.from(URIField);
			} else if (
				typeof URIField.toString === "function" &&
				URIField.toString !== Object.prototype.toString
			) {
				try {
					SourceURI = Services.URI.parse(URIField.toString());
				} catch {
					SourceURI = null;
				}
			}
		} else if (typeof URIField === "string") {
			try {
				SourceURI = Services.URI.parse(URIField);
			} catch {
				SourceURI = null;
			}
		}

		if (!SourceURI) return null;

		const Decorations = Raw?.decorations ?? {};

		return {
			command: Raw?.command,

			contextValue: Raw?.contextValue,

			decorations: {
				color: Decorations.color,

				faded: Decorations.faded,

				icon: Decorations.iconPath ?? Decorations.icon,

				iconDark: Decorations.iconDarkPath ?? Decorations.iconDark,

				letter: Decorations.letter,

				strikeThrough: Decorations.strikeThrough,

				tooltip: Decorations.tooltip,
			},

			multiDiffEditorModifiedUri: Raw?.multiDiffEditorModifiedUri,

			multiDiffEditorOriginalUri: Raw?.multiDiffEditorOriginalUri,

			resourceGroup: Group,

			sourceUri: SourceURI,
		};
	};

	const TryRegisterSCMProvider = (Payload: any): void => {
		const Services: any = (globalThis as any).__CEL_SERVICES__;

		if (!Services || !Services.SCM || !Services.URI || !Services.Emitter)

			return;

		const SCMID: string = String(Payload?.scmId ?? Payload?.id ?? "");

		if (!SCMID) return;

		const SCMHandleNumber: number | undefined =
			typeof Payload?.handle === "number" ? Payload.handle : undefined;

		// Multi-repo workspaces (vscode.git scanning nested submodules under
		// Land/Dependency/Microsoft) call `createSourceControl` once per
		// repository, all with `scmId="git"` and a UNIQUE numeric handle.
		// Keying the shim by `SCMID` alone collapses every repo into a
		// single workbench provider AND lets the per-handle group registers
		// pile groups onto that shared provider, producing the visible
		// "Merge Changes / Untracked / Merge Changes" duplication. Key by
		// handle when one is supplied so each repo gets its own provider.
		const RegistryKey =
			SCMHandleNumber !== undefined
				? `${SCMID}#${SCMHandleNumber}`
				: SCMID;

		if (SCMShimRegistry.has(RegistryKey)) return;

		if (
			SCMHandleNumber !== undefined &&
			SCMShimByHandle.has(SCMHandleNumber)
		) {
			return;
		}

		try {
			const RootURI =
				typeof Payload?.rootUri === "string" &&
				Payload.rootUri.length > 0
					? Services.URI.parse(Payload.rootUri)

					: undefined;

			// Build a real `ITextModel` for the inputBox via
			// `IModelService.createModel`. Workbench's
			// `MainThreadSCMProvider` constructor reads
			// `inputBoxTextModel.uri` and binds editor commands to
			// the model identity, so a `null` placeholder makes
			// `registerSCMProvider` throw. We use a `cel-scm-input:`
			// scheme so we don't collide with the workbench's
			// built-in `SCMInputBoxContentProvider` (registered for
			// `vscode-source-control:` only when `MainThreadSCM`
			// instantiates - which only happens with a live
			// extension-host RPC channel; not the case here).
			let InputModel: any = null;

			if (Services.Models && Services.URI) {
				// Per-handle URI so co-existing providers don't collide on
				// the same `cel-scm-input:/git/input` model - the workbench
				// requires unique model identity per `inputBoxTextModel`.
				const InputURI = Services.URI.from({
					path: `/${SCMID}/${SCMHandleNumber ?? "default"}/input`,
					scheme: "cel-scm-input",
				});

				const Existing = Services.Models.getModel
					? Services.Models.getModel(InputURI)

					: null;

				if (Existing) {
					InputModel = Existing;
				} else {
					const LanguageSelection =
						Services.Languages && Services.Languages.createById
							? Services.Languages.createById("scminput")

							: null;

					InputModel = Services.Models.createModel(
						"",

						LanguageSelection,

						InputURI,
					);
				}
			}

			const ChangeEmitter = new Services.Emitter();

			const ResourceGroupsEmitter = new Services.Emitter();

			const ResourcesEmitter = new Services.Emitter();

			// `provider.groups` is a live list backed by our `Groups`
			// map; the workbench's SCM panel iterates it on every
			// `onDidChangeResourceGroups` fire to rebuild the tree.
			// Returning a cached array reference would break the
			// re-render heuristic, so build a fresh array each get.
			const ProviderGroupsList: any[] = [];

			// Multi-repo workspaces (Land's submodules) all share
			// `label="Git"`; the SCM viewlet renders identical "Git"
			// headers and the user can't tell repos apart. Derive a
			// per-repo display label from the rootUri's basename so
			// `Land/Element/Mountain/.git` shows up as "Mountain", its
			// submodules as their own folder names, etc.
			const RawLabel = String(Payload?.label ?? SCMID);

			const RootURIPath: string =
				typeof Payload?.rootUri === "string"
					? Payload.rootUri
					: typeof (Payload?.rootUri as any)?.path === "string"
						? (Payload.rootUri as any).path
						: "";

			const RootBasename = (() => {
				try {
					const Last = RootURIPath.replace(/^file:\/\//, "")
						.replace(/\/+$/, "")
						.split("/")
						.filter(Boolean)
						.pop();
					return Last && Last.length > 0 ? Last : "";
				} catch {
					return "";
				}
			})();
			const DisplayLabel =
				RootBasename && RawLabel.toLowerCase() === "git"
					? `${RawLabel} (${RootBasename})`
					: RawLabel;
			// `IObservable<T>`-shaped facade. The workbench's SCM viewlet
			// reads `provider.count.get()` etc. and may also call `.read()`
			// / `.onDidChange()` / `.map()` on the observable. We expose a
			// minimal shim that covers the read paths the viewlet exercises
			// and ignores the reactive subscription paths (count badge
			// re-renders via the `onDidChange` emitter on the provider, not
			// the per-field observable).
			const StaticObservable = <T>(
				Read: () => T,
			): {
				get(): T;

				read(): T;

				onDidChange: { dispose(): void };

				map<R>(transform: (value: T) => R): { get(): R; read(): R };
			} => ({
				get: Read,

				map: <R>(Transform: (value: T) => R) => {
					const Lazy = (): R => Transform(Read());

					return { get: Lazy, read: Lazy };
				},

				onDidChange: { dispose: () => {} },

				read: Read,
			});
			const CountTotal = (): number => {
				let Total = 0;

				for (const G of ProviderGroupsList) {
					const R = (G as any)?.resources;

					if (Array.isArray(R)) Total += R.length;
				}

				return Total;
			};
			// Mutable backing for `provider.commitTemplate` - updated from
			// `sky://scm/provider/changed` payloads so the workbench commit
			// input reflects the extension-set template.
			let CommitTemplateValue = "";
			let CountOverride: number | undefined = undefined;
			let ContextValue: string | undefined = undefined;
			let ActiveRepositoryName: string | undefined = undefined;
			let ActionButton: any = undefined;
			let StatusBarCommands: readonly unknown[] = [];
			let AcceptInputCommand: any = undefined;
			let HistoryProviderValue: any = undefined;
			let ArtifactProviderValue: any = undefined;
			let QuickDiffDisposable: any = undefined;
			const Provider = {
				// Match MainThreadSCMProvider: the workbench registry key is
				// `scm<handle>` so multi-repo providers sharing one extension
				// id (`git`) do not collide in ISCMService.registerSCMProvider.
				id: SCMHandleNumber !== undefined ? `scm${SCMHandleNumber}` : SCMID,
				providerId: SCMID,
				label: DisplayLabel,
				name: DisplayLabel,
				rootUri: RootURI,
				iconPath: Payload?.iconPath,
				get groups() {
					return ProviderGroupsList;
				},
				onDidChange: ChangeEmitter.event,
				onDidChangeResourceGroups: ResourceGroupsEmitter.event,
				onDidChangeResources: ResourcesEmitter.event,
				// Derived live count - sums resources across all groups so
				// the activity-bar badge and titlebar repo summary reflect
				// the real pending-changes total. Shape matches stock VS
				// Code's `IObservable<number | undefined>` so workbench
				// code can call `.get()` / `.read()` / `.map(fn)` without
				// crashing.
				count: StaticObservable<number | undefined>(() =>
					CountOverride !== undefined ? CountOverride : CountTotal(),
				),
				commitTemplate: StaticObservable<string>(
					() => CommitTemplateValue,
				),
				contextValue: StaticObservable<string | undefined>(
					() => ContextValue,
				),
				activeRepositoryName: StaticObservable<string | undefined>(
					() => ActiveRepositoryName,
				),
				get acceptInputCommand() {
					return AcceptInputCommand;
				},
				artifactProvider: StaticObservable<any>(
					() => ArtifactProviderValue,
				),
				historyProvider: StaticObservable<any>(
					() => HistoryProviderValue,
				),
				actionButton: StaticObservable<any>(() => ActionButton),
				statusBarCommands: StaticObservable<readonly unknown[]>(
					() => StatusBarCommands,
				),
				inputBoxTextModel: InputModel,
				getOriginalResource: async (uri: any) => {
					if (SCMHandleNumber === undefined) return null;

					const Result = await CocoonRequest(
						"scm.provideOriginalResource",

						{
							handle: SCMHandleNumber,

							uri: SerializeUri(uri),
						},
					);

					if (!Result) return null;

					return ToURI(Services, Result) ?? null;
				},
				dispose: () => {
					try {
						QuickDiffDisposable?.dispose?.();
					} catch {}

					QuickDiffDisposable = undefined;

					ChangeEmitter.dispose?.();

					ResourceGroupsEmitter.dispose?.();

					ResourcesEmitter.dispose?.();

					try {
						InputModel?.dispose?.();
					} catch {}
				},
			};
			const Repository = Services.SCM.registerSCMProvider(Provider);
			const Shim: CelSCMShim = {
				Groups: new Map(),
				Provider,
				Repository,
				ResourceGroupsEmitter,
				SCMHandle: SCMHandleNumber,
			};
			SCMShimRegistry.set(RegistryKey, Shim);
			if (SCMHandleNumber !== undefined) {
				SCMShimByHandle.set(SCMHandleNumber, Shim);
			}
			// Keep `ProviderGroupsList` reachable from the shim so
			// the registerGroup handler can mutate it in place.
			(Shim as any).ProviderGroupsList = ProviderGroupsList;
			// Stash the provider's own ChangeEmitter and a commit-template
			// setter so `sky://scm/provider/changed` can update the
			// observable's backing value and fire the public change event.
			(Shim as any).ChangeEmitter = ChangeEmitter;
			(Shim as any).SetCommitTemplate = (Value: string) => {
				CommitTemplateValue = Value;
			};
			// Applies one `SCMProviderFeatures` object from
			// `$scm:updateSourceControl`. Every field is optional and a missing
			// field leaves the current backing value untouched.
			(Shim as any).ApplyFeatures = (Features: any) => {
				if (!Features || typeof Features !== "object") return;

				if (typeof Features.count !== "undefined") {
					CountOverride =
						typeof Features.count === "number"
							? Features.count
							: undefined;
				}

				if (typeof Features.commitTemplate === "string") {
					CommitTemplateValue = Features.commitTemplate;
				}

				if (typeof Features.contextValue !== "undefined") {
					ContextValue = Features.contextValue ?? undefined;
				}

				if (typeof Features.activeRepositoryName !== "undefined") {
					ActiveRepositoryName =
						Features.activeRepositoryName ?? undefined;
				}

				if (typeof Features.actionButton !== "undefined") {
					ActionButton = Features.actionButton ?? undefined;
				}

				if (Array.isArray(Features.statusBarCommands)) {
					StatusBarCommands = Features.statusBarCommands;
				} else if (Features.statusBarCommands === undefined) {
					StatusBarCommands = [];
				}

				if (typeof Features.acceptInputCommand !== "undefined") {
					AcceptInputCommand = Features.acceptInputCommand;
				}

				if (Features.hasHistoryProvider === true) {
					HistoryProviderValue ??= {
						historyItemBaseRef: StaticObservable<any>(() => undefined),
						historyItemRef: StaticObservable<any>(() => undefined),
						historyItemRefChanges: StaticObservable<any>(() => ({
							added: [],
							modified: [],
							removed: [],
							silent: true,
						})),
						historyItemRemoteRef: StaticObservable<any>(() => undefined),
						provideHistoryItemChanges: async () => undefined,
						provideHistoryItemRefs: async () => undefined,
						provideHistoryItems: async (Options: any) => {
							if (SCMHandleNumber === undefined)
								return undefined;

							const Result = await CocoonRequest(
								"scm.provideHistoryItems",

								{
									handle: SCMHandleNumber,

									options: Options ?? {},
								},
							);

							if (!Array.isArray(Result)) return undefined;

							return Result.map((Item: any) =>
								ReviveHistoryItem(Services, Item),
							);
						},
						resolveHistoryItem: async () => undefined,
						resolveHistoryItemChangeRangeChatContext: async () =>
							undefined,
						resolveHistoryItemChatContext: async () => undefined,
						resolveHistoryItemRefsCommonAncestor: async () =>
							undefined,
					};
				} else if (Features.hasHistoryProvider === false) {
					HistoryProviderValue = undefined;
				}

				if (Features.hasArtifactProvider === true) {
					ArtifactProviderValue ??= {
						onDidChangeArtifacts: new Services.Emitter().event,
						provideArtifactGroups: async () => {
							if (SCMHandleNumber === undefined)
								return undefined;

							const Result = await CocoonRequest(
								"scm.provideArtifactGroups",

								{ handle: SCMHandleNumber },
							);

							if (!Array.isArray(Result)) return undefined;

							return Result.map((Group: any) =>
								ReviveArtifactGroup(Services, Group),
							);
						},
						provideArtifacts: async (Group: any) => {
							if (SCMHandleNumber === undefined)
								return undefined;

							const Result = await CocoonRequest(
								"scm.provideArtifacts",

								{
									group: Group,

									handle: SCMHandleNumber,
								},
							);

							if (!Array.isArray(Result)) return undefined;

							return Result.map((Artifact: any) =>
								ReviveArtifact(Services, Artifact),
							);
						},
					};
				} else if (Features.hasArtifactProvider === false) {
					ArtifactProviderValue = undefined;
				}

				// `$scm:updateSourceControl` sends the SCM quick-diff flags
				// (`hasQuickDiffProvider`/`quickDiffLabel`) the same way the
				// vanilla MainThreadSCM does. Register a primary provider with
				// IQuickDiffService so the workbench gutter/editor actually
				// calls the shim's `getOriginalResource`, which round-trips to
				// the extension's `SourceControl.quickDiffProvider` through
				// Cocoon's `scm.provideOriginalResource` route.
				if (
					Features.hasQuickDiffProvider === true &&
					SCMHandleNumber !== undefined
				) {
					const QuickDiffService =
						Services?.QuickDiff ?? Services?.QuickDiffService;

					if (
						!QuickDiffDisposable &&
						QuickDiffService &&
						typeof QuickDiffService.addQuickDiffProvider ===
							"function"
					) {
						try {
							QuickDiffDisposable =
								QuickDiffService.addQuickDiffProvider({
									getOriginalResource:
										Provider.getOriginalResource,

									id: `${Provider.providerId}.quickDiffProvider`,

									kind: "primary",

									label:
										typeof Features.quickDiffLabel ===
											"string" &&
										Features.quickDiffLabel.length > 0
											? Features.quickDiffLabel
											: Provider.label,

									rootUri: Provider.rootUri,
								});
						} catch {
							QuickDiffDisposable = undefined;
						}
					}
				} else if (Features.hasQuickDiffProvider === false) {
					try {
						QuickDiffDisposable?.dispose?.();
					} catch {}

					QuickDiffDisposable = undefined;
				}

				try {
					ChangeEmitter.fire();
				} catch {}
			};
		} catch (Error) {
			// Workbench rejected the shim provider (e.g. ITextModel
			// could not be created on this profile, or `IModelService`
			// failed to resolve). Silently fall back to the
			// CustomEvent path - any Sky-side component listening on
			// `cel:scm:register` still gets the data. The
			// `Trace=cel-scm` gate surfaces the underlying
			// reason without spamming the renderer console on every
			// register.
			try {
				const W = globalThis as any;

				if (W?.process?.env?.Trace?.includes?.("cel-scm")) {
					(W.console || console).warn(
						`[Sky:CEL-SCM] registerSCMProvider failed for "${SCMID}": ${
							(Error as { message?: string })?.message ??
							String(Error)
						}`,
					);
				}
			} catch {}
		}
	};

	const TryUnregisterSCMProvider = (Payload: any): void => {
		const SCMID: string = String(Payload?.scmId ?? Payload?.id ?? "");
		const SCMHandleNumber: number | undefined =
			typeof Payload?.handle === "number" ? Payload.handle : undefined;
		if (!SCMID && SCMHandleNumber === undefined) return;
		// Prefer handle-keyed lookup (the multi-repo case) and fall back
		// to the bare scmId for unregisters that arrived without a handle.
		let Entry: CelSCMShim | undefined;
		let RegistryKey: string | undefined;
		if (
			SCMHandleNumber !== undefined &&
			SCMShimByHandle.has(SCMHandleNumber)
		) {
			Entry = SCMShimByHandle.get(SCMHandleNumber);
			RegistryKey = `${SCMID}#${SCMHandleNumber}`;
		} else if (SCMShimRegistry.has(SCMID)) {
			Entry = SCMShimRegistry.get(SCMID);
			RegistryKey = SCMID;
		}
		if (!Entry) return;
		if (!RegistryKey) {
			for (const [Key, Candidate] of SCMShimRegistry) {
				if (Candidate === Entry) {
					RegistryKey = Key;

					break;
				}
			}
		}
		try {
			Entry.Repository?.dispose?.();
		} catch {}
		try {
			Entry.Provider?.dispose?.();
		} catch {}
		if (RegistryKey) SCMShimRegistry.delete(RegistryKey);
		if (Entry.SCMHandle !== undefined) {
			SCMShimByHandle.delete(Entry.SCMHandle);
		}
	};

	// Match the wire payload's `scmHandle` (numeric, from
	// `RegisterSCMResourceGroup.rs:78`) against our registry. Each repo
	// has a UNIQUE handle, so handle-lookup is the authoritative key in
	// multi-repo workspaces; the legacy `scmId` fallback covers payloads
	// that arrived before the producer started emitting handles.
	const ResolveSCMShim = (Payload: any): CelSCMShim | null => {
		const Handle = Payload?.scmHandle ?? Payload?.handle;
		if (typeof Handle === "number") {
			const ByHandle = SCMShimByHandle.get(Handle);
			if (ByHandle) return ByHandle;
		}
		const SCMID = Payload?.scmId ?? Payload?.providerId;
		if (typeof SCMID === "string") {
			// With per-handle keys, `SCMID` alone is ambiguous; a bare
			// `scmId` lookup only resolves when exactly one provider with
			// that id is registered.
			if (SCMShimRegistry.has(SCMID)) {
				return SCMShimRegistry.get(SCMID) ?? null;
			}
			let SoleMatch: CelSCMShim | null = null;
			let Count = 0;
			for (const [Key, Shim] of SCMShimRegistry) {
				if (Key === SCMID || Key.startsWith(`${SCMID}#`)) {
					SoleMatch = Shim;

					Count += 1;
				}
			}
			if (Count === 1) return SoleMatch;
		}
		return null;
	};

	const TryRegisterSCMGroup = (Payload: any): void => {
		const Services: any = (globalThis as any).__CEL_SERVICES__;
		if (!Services || !Services.Emitter || !Services.URI) return;
		const Shim = ResolveSCMShim(Payload);
		if (!Shim) return;
		const GroupHandle: string = String(Payload?.groupHandle ?? "");
		const GroupID: string = String(Payload?.groupId ?? "");
		if (!GroupHandle || !GroupID) return;
		if (Shim.Groups.has(GroupHandle)) return;
		try {
			const ChangeEmitter = new Services.Emitter();
			const ChangeResourcesEmitter = new Services.Emitter();
			const GroupFeatures =
				Payload?.features && typeof Payload.features === "object"
					? Payload.features
					: {};
			const Group: any = {
				id: GroupID,
				label: String(Payload?.label ?? GroupID),
				resources: [] as any[],
				features: { hideWhenEmpty: false, ...GroupFeatures },
				contextValue: GroupFeatures?.contextValue,
				hideWhenEmpty: !!GroupFeatures?.hideWhenEmpty,
				multiDiffEditorEnableViewChanges:
					Payload?.multiDiffEditorEnableViewChanges === true,
				onDidChange: ChangeEmitter.event,
				onDidChangeResources: ChangeResourcesEmitter.event,
				get provider() {
					return Shim.Provider;
				},
				// `resourceTree` is consulted by the workbench's
				// hierarchical view mode (and by some flat-mode code
				// paths that pre-build the tree even when not
				// rendering it). Lazy-build a real `ResourceTree`
				// instance from the workbench's exposed class so the
				// panel can render either hierarchical or flat
				// without throwing. Cache per-group so repeat reads
				// don't rebuild on every tick.
				_resourceTree: null as any,
				get resourceTree() {
					const Self: any = this;

					if (Self._resourceTree) return Self._resourceTree;

					const Svc: any =
						(globalThis as any).__CEL_SERVICES__ ?? Services;

					const ResourceTreeCtor = Svc?.ResourceTree;

					const ExtURI =
						Svc?.UriIdentity?.extUri ??
						(Svc?.URI ? { isEqual: () => false } : null);

					const TreeRoot =
						(Shim.Provider?.rootUri as any) ||
						(Svc?.URI?.file ? Svc.URI.file("/") : null);

					if (!ResourceTreeCtor || !TreeRoot) return null;

					try {
						Self._resourceTree = new ResourceTreeCtor(
							Self,

							TreeRoot,

							ExtURI,
						);

						for (const Resource of Self.resources) {
							try {
								Self._resourceTree.add(
									Resource.sourceUri,

									Resource,
								);
							} catch {
								// One bad resource shouldn't take down
								// the whole tree.
							}
						}

						return Self._resourceTree;
					} catch {
						return null;
					}
				},
				splice: (
					Start: number,

					DeleteCount: number,

					ToInsert: any[],
				) => {
					(Group.resources as any[]).splice(
						Start,

						DeleteCount,
						...ToInsert,
					);

					// Invalidate tree cache so next read rebuilds it
					// against the updated `resources` array.
					(Group as any)._resourceTree = null;

					ChangeResourcesEmitter.fire();
				},
			};
			const GroupShim: CelSCMGroupShim = {
				ChangeEmitter,
				ChangeResourcesEmitter,
				Group,
				GroupHandle,
				GroupID,
				ResourceStates: [],
			};
			Shim.Groups.set(GroupHandle, GroupShim);
			(Shim as any).ProviderGroupsList.push(Group);
			Shim.ResourceGroupsEmitter.fire();
		} catch (Error) {
			try {
				const W = globalThis as any;

				if (W?.process?.env?.Trace?.includes?.("cel-scm")) {
					(W.console || console).warn(
						`[Sky:CEL-SCM] registerGroup failed for "${GroupID}": ${
							(Error as { message?: string })?.message ??
							String(Error)
						}`,
					);
				}
			} catch {}
		}
	};

	const TryUpdateSCMGroup = (Payload: any): void => {
		const Services: any = (globalThis as any).__CEL_SERVICES__;
		if (!Services || !Services.URI) return;
		const Shim = ResolveSCMShim(Payload);
		if (!Shim) return;
		const GroupHandle: string = String(Payload?.groupHandle ?? "");
		const GroupID: string = String(Payload?.groupId ?? "");
		// Mountain emits both `groupHandle` (canonical) and `groupId`
		// (split form). Prefer handle lookup; fall back to id-scan.
		let Group: CelSCMGroupShim | undefined = GroupHandle
			? Shim.Groups.get(GroupHandle)
			: undefined;
		if (!Group && GroupID) {
			for (const Candidate of Shim.Groups.values()) {
				if (Candidate.GroupID === GroupID) {
					Group = Candidate;

					break;
				}
			}
		}
		if (!Group) return;
		const RawStates = Array.isArray(Payload?.resourceStates)
			? Payload.resourceStates
			: [];
		const Resources = RawStates.map((Raw: any) =>
			BuildSCMResource(Services, Group!.Group, Raw),
		).filter((R: any): R is any => R !== null);
		// `splice` updates the live array + fires the panel's
		// re-render hook in one go. Replacing the contents in
		// place preserves array identity for any cached refs.
		// The custom splice wrapper signature is splice(Start, DeleteCount, ToInsert)
		// where ToInsert is the array. It spreads internally: ...ToInsert.
		// Passing ...Resources here would put each element into the wrong
		// parameter slot and cause "Spread syntax requires iterable" when empty.
		Group.Group.splice(0, Group.Group.resources.length, Resources);
		Group.ResourceStates = RawStates;
		// Provider-level change notifier - the SCM viewlet's title-bar
		// count, the activity-bar badge, and the Source Control welcome
		// suppression all read `provider.count`/`provider.onDidChange`.
		// Without firing here the resource-row tree updates but the badge
		// keeps showing the stale (or "undefined") count we saw on boot.
		try {
			const Emitter = (Shim.Provider as any)?.onDidChange;
			if (Emitter && typeof Emitter._emitter?.fire === "function") {
				Emitter._emitter.fire();
			}
		} catch {
			/* swallow - workbench may already have torn the provider down */
		}
		// Re-fire the resource-groups event too so the panel re-iterates
		// `provider.groups`; without this, late-arriving group entries
		// from the replay pass can end up invisible.
		try {
			Shim.ResourceGroupsEmitter?.fire?.();
		} catch {}
	};

	const ToURI = (Services: any, Raw: any): any => {
		if (!Raw) return undefined;
		if (typeof Raw === "string") {
			try {
				return Services.URI.parse(Raw);
			} catch {
				return undefined;
			}
		}
		if (typeof Raw === "object") {
			if (typeof Raw.with === "function") return Raw;
			if (typeof Raw.scheme === "string") {
				try {
					return Services.URI.from(Raw);
				} catch {
					return undefined;
				}
			}
			if (typeof Raw.path === "string") {
				try {
					return Services.URI.file(Raw.path);
				} catch {
					return undefined;
				}
			}
		}
		return undefined;
	};

	const ReviveIcon = (Services: any, Value: any): any => {
		if (
			Value &&
			typeof Value === "object" &&
			typeof Value.scheme === "string"
		) {
			return ToURI(Services, Value) ?? Value;
		}
		return Value;
	};

	// Revives one SCM history/artifact icon DTO (`URI` components, a
	// `{light,dark}` pair, or a ThemeIcon-like object).
	const ReviveSCMIcon = (Services: any, Value: any): any => {
		if (!Value || typeof Value !== "object") return Value;

		if (typeof Value.scheme === "string") {
			return ReviveIcon(Services, Value);
		}

		if (
			typeof Value.light !== "undefined" ||
			typeof Value.dark !== "undefined"
		) {
			return {
				dark: ToURI(Services, Value.dark),

				light: ToURI(Services, Value.light),
			};
		}

		return Value;
	};

	// Revives one ext-host history item DTO for the workbench history provider.
	const ReviveHistoryItem = (Services: any, Item: any): any => {
		if (!Item || typeof Item !== "object") return Item;

		return {
			...Item,

			authorIcon: ReviveSCMIcon(Services, Item.authorIcon),

			references: Array.isArray(Item.references)
				? Item.references.map((Reference: any) => ({
						...Reference,

						icon: ReviveSCMIcon(Services, Reference?.icon),
					}))
				: Item.references,
		};
	};

	// Revives one ext-host artifact-group DTO.
	const ReviveArtifactGroup = (Services: any, Group: any): any =>
		Group && typeof Group === "object"
			? {
					...Group,

					icon: ReviveSCMIcon(Services, Group.icon),
				}
			: Group;

	// Revives one ext-host artifact DTO.
	const ReviveArtifact = (Services: any, Artifact: any): any =>
		Artifact && typeof Artifact === "object"
			? {
					...Artifact,

					icon: ReviveSCMIcon(Services, Artifact.icon),
				}
			: Artifact;

	// Main-thread `SCMRawResource` is a positional tuple:
	// [handle, sourceUri, [light, dark], tooltip, strikeThrough, faded,
	//  contextValue, command, multiDiffOriginalUri, multiDiffModifiedUri].
	const BuildSCMResourceFromRaw = (
		Services: any,

		Group: any,

		Raw: any,
	): any | null => {
		if (!Array.isArray(Raw)) {
			return BuildSCMResource(Services, Group, Raw);
		}
		const SourceURI = ToURI(Services, Raw[1]);
		if (!SourceURI) return null;
		const Icons = Array.isArray(Raw[2]) ? Raw[2] : [];
		const Light = ReviveIcon(Services, Icons[0]);
		const Dark = ReviveIcon(Services, Icons[1]);
		return {
			command: Raw[7],

			contextValue: Raw[6] || undefined,

			decorations: {
				faded: Raw[5],
				icon: Light,
				iconDark: Dark || Light,
				strikeThrough: Raw[4],
				tooltip: Raw[3],
			},

			multiDiffEditorModifiedUri: ToURI(Services, Raw[9]),

			multiDiffEditorOriginalUri: ToURI(Services, Raw[8]),

			resourceGroup: Group,

			sourceUri: SourceURI,
		};
	};

	const ApplySplices = (
		Services: any,

		Shim: CelSCMShim,

		Splices: any,
	): void => {
		if (!Array.isArray(Splices)) return;
		for (const Entry of Splices) {
			if (!Array.isArray(Entry)) continue;
			const [GroupHandle, GroupSplices] = Entry;
			const GroupShim = Shim.Groups.get(String(GroupHandle));
			if (!GroupShim || !Array.isArray(GroupSplices)) continue;
			// Reverse the sequence so earlier splices apply against the
			// original indices, matching MainThreadSCMProvider.
			const Ordered = [...GroupSplices].reverse();
			for (const Splice of Ordered) {
				if (!Array.isArray(Splice)) continue;

				const [Start, DeleteCount, RawResources] = Splice;

				const Resources = (
					Array.isArray(RawResources) ? RawResources : []
				)
					.map((Raw: any) =>
						BuildSCMResourceFromRaw(
							Services,

							GroupShim.Group,

							Raw,
						),
					)
					.filter((R: any): R is any => R !== null);

				GroupShim.Group.splice(
					Number(Start) || 0,

					Number(DeleteCount) || 0,

					Resources,
				);
			}
			GroupShim.ResourceStates = GroupShim.Group.resources.slice();
		}
		try {
			Shim.ResourceGroupsEmitter?.fire?.();
		} catch {}
		try {
			(Shim as any).ChangeEmitter?.fire?.();
		} catch {}
	};

	const ApplyGroupFeatures = (
		GroupShim: CelSCMGroupShim,

		Features: any,
	): void => {
		if (!Features || typeof Features !== "object") return;
		const Group: any = GroupShim.Group;
		Group.features = { ...(Group.features ?? {}), ...Features };
		if (typeof Features.contextValue !== "undefined") {
			Group.contextValue = Features.contextValue;
		}
		if (typeof Features.hideWhenEmpty !== "undefined") {
			Group.hideWhenEmpty = !!Features.hideWhenEmpty;
		}
		try {
			GroupShim.ChangeEmitter?.fire?.();
		} catch {}
	};

	const SCMQuickDiffProviders = new Map<number, any>();

	const HandleSCMCommand = (Body: any): any => {
		const Services: any = (globalThis as any).__CEL_SERVICES__;
		if (!Services) return null;
		const Operation = String(Body?.op ?? "");
		const Shim = ResolveSCMShim(Body);
		const Input: any = Shim?.Repository?.input;
		switch (Operation) {
			case "updateSourceControl": {
				if (!Shim) return null;

				(Shim as any).ApplyFeatures?.(Body?.features);

				return true;
			}
			case "registerGroups": {
				if (!Shim) return null;

				const Groups = Array.isArray(Body?.groups) ? Body.groups : [];

				for (const Entry of Groups) {
					if (!Array.isArray(Entry)) continue;

					const [Handle, ID, Label, Features, MultiDiff] = Entry;

					TryRegisterSCMGroup({
						features: Features,
						groupHandle: String(Handle),
						groupId: String(ID ?? ""),
						label: String(Label ?? ID ?? ""),
						multiDiffEditorEnableViewChanges: MultiDiff === true,
						scmHandle: Body?.scmHandle,
					});
				}

				ApplySplices(Services, Shim, Body?.splices);

				return true;
			}
			case "updateGroup": {
				if (!Shim) return null;

				const Group = Shim.Groups.get(String(Body?.groupHandle ?? ""));

				if (!Group) return null;

				ApplyGroupFeatures(Group, Body?.features);

				return true;
			}
			case "updateGroupLabel": {
				if (!Shim) return null;

				const Group = Shim.Groups.get(String(Body?.groupHandle ?? ""));

				if (!Group) return null;

				Group.Group.label = String(
					Body?.label ?? Group.Group.label ?? "",
				);

				try {
					Group.ChangeEmitter?.fire?.();
				} catch {}

				return true;
			}
			case "unregisterGroup": {
				if (!Shim) return null;

				const Key = String(Body?.groupHandle ?? "");

				const Group = Shim.Groups.get(Key);

				if (!Group) return null;

				Shim.Groups.delete(Key);

				const List = (Shim as any).ProviderGroupsList;

				if (Array.isArray(List)) {
					const Index = List.indexOf(Group.Group);

					if (Index >= 0) List.splice(Index, 1);
				}

				try {
					Shim.ResourceGroupsEmitter?.fire?.();
				} catch {}

				return true;
			}
			case "spliceResourceStates": {
				if (!Shim) return null;

				ApplySplices(Services, Shim, Body?.splices);

				return true;
			}
			case "setInputBoxValue": {
				if (!Shim) return null;

				const Value = String(Body?.value ?? "");

				try {
					if (Input?.setValue) {
						Input.setValue(Value, false);
					} else {
						(Shim.Provider as any)?.inputBoxTextModel?.setValue?.(
							Value,
						);
					}
				} catch {}

				return true;
			}
			case "setInputBoxPlaceholder": {
				if (!Shim || !Input) return null;

				try {
					Input.placeholder = String(Body?.placeholder ?? "");
				} catch {}

				return true;
			}
			case "setInputBoxEnablement": {
				if (!Shim || !Input) return null;

				try {
					Input.enabled = Body?.enabled === true;
				} catch {}

				return true;
			}
			case "setInputBoxVisibility": {
				if (!Shim || !Input) return null;

				try {
					Input.visible = Body?.visible === true;
				} catch {}

				return true;
			}
			case "setValidationProviderIsEnabled": {
				if (!Shim || !Input) return null;

				try {
					const Handle =
						Shim.SCMHandle ??
						(typeof Body?.handle === "number"
							? Body.handle
							: undefined);

					if (Body?.enabled === true && Handle !== undefined) {
						Input.validateInput = async (
							Value: string,

							Position: number,
						) => {
							const Result = await CocoonRequest(
								"scm.validateInput",

								{
									cursorPosition: Position,

									handle: Handle,

									value: Value,
								},
							);

							if (!Array.isArray(Result) || Result.length === 0)
								return undefined;

							return {
								message: Result[0],

								type: Result[1],
							};
						};
					} else {
						Input.validateInput = async () => undefined;
					}
				} catch {}

				return true;
			}
			case "showValidationMessage": {
				if (!Shim || !Input) return null;

				try {
					Input.showValidationMessage?.(
						Body?.message ?? "",

						Number(Body?.type ?? 0),
					);
				} catch {}

				return true;
			}
			case "onDidChangeHistoryProviderCurrentHistoryItemRefs": {
				if (!Shim) return null;

				try {
					(Shim as any).HistoryCurrentRefs = {
						historyItemBaseRef: Body?.historyItemBaseRef,
						historyItemRef: Body?.historyItemRef,
						historyItemRemoteRef: Body?.historyItemRemoteRef,
					};

					(Shim as any).ChangeEmitter?.fire?.();
				} catch {}

				return true;
			}
			case "onDidChangeHistoryProviderHistoryItemRefs": {
				if (!Shim) return null;

				try {
					(Shim as any).HistoryItemRefs = Body?.historyItemRefs;

					(Shim as any).ChangeEmitter?.fire?.();
				} catch {}

				return true;
			}
			case "onDidChangeArtifacts": {
				if (!Shim) return null;

				try {
					(Shim as any).ArtifactGroups = Body?.groups;

					(Shim as any).ChangeEmitter?.fire?.();
				} catch {}

				return true;
			}
			case "registerQuickDiffProvider": {
				const Handle = Number(Body?.handle ?? 0);

				SCMQuickDiffProviders.set(Handle, Body);

				Relay("cel:scm:quickDiff:register", Body);

				return true;
			}
			case "unregisterQuickDiffProvider": {
				const Handle = Number(Body?.handle ?? 0);

				SCMQuickDiffProviders.delete(Handle);

				Relay("cel:scm:quickDiff:unregister", Body);

				return true;
			}
			case "createSourceControlDiffInformation": {
				Relay("cel:scm:quickDiff:createDiffInformation", Body);

				return true;
			}
			case "disposeSourceControlDiffInformation": {
				Relay("cel:scm:quickDiff:disposeDiffInformation", Body);

				return true;
			}
			default:
				return null;
		}
	};

	await Register(SkyEvent.SCMRegister, (RawPayload: any) => {
		const { Body, RequestIdentifier } = Unwrap(RawPayload);

		Relay("cel:scm:register", Body);

		TryRegisterSCMProvider(Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	await Register(SkyEvent.SCMRegisterGroup, (RawPayload: any) => {
		const { Body, RequestIdentifier } = Unwrap(RawPayload);

		Relay("cel:scm:registerGroup", Body);

		TryRegisterSCMGroup(Body);

		ResolveUIRequest(RequestIdentifier, true);
	});
	await Register(SkyEvent.SCMUnregister, (RawPayload: any) => {
		const { Body, RequestIdentifier } = Unwrap(RawPayload);

		Relay("cel:scm:unregister", Body);

		TryUnregisterSCMProvider(Body);

		ResolveUIRequest(RequestIdentifier, true);
	});
	await Register(SkyEvent.SCMUpdateGroup, (RawPayload: any) => {
		const { Body, RequestIdentifier } = Unwrap(RawPayload);

		Relay("cel:scm:updateGroup", Body);

		TryUpdateSCMGroup(Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	// `sky://scm/command` carries the main-thread SCM operations that have no
	// dedicated channel (groups, resource splices, input box, validation,
	// history/artifact notifications and quick diff).
	await Register("sky://scm/command", (RawPayload: any) => {
		const { Body, RequestIdentifier } = Unwrap(RawPayload);

		let Result: any = null;

		try {
			Result = HandleSCMCommand(Body);
		} catch {
			Result = null;
		}

		Relay("cel:scm:command", Body);

		ResolveUIRequest(RequestIdentifier, Result ?? null);
	});

	// `sky://scm/provider/changed` - Mountain emits this when an extension
	// updates `sourceControl.inputBox.value`, `commitTemplate`, or similar
	// via `$scm:updateSourceControl`. We find the matching shim's InputModel
	// and apply the new value so the workbench commit input shows the extension-set text.
	await Register(SkyEvent.SCMProviderChanged, (RawPayload: any) => {
		const { Body: Payload, RequestIdentifier } = Unwrap(RawPayload);

		const Handle: number | undefined =
			typeof Payload?.handle === "number" ? Payload.handle : undefined;

		if (Handle === undefined) {
			ResolveUIRequest(RequestIdentifier, true);

			return;
		}

		const Shim = SCMShimByHandle.get(Handle);

		if (!Shim) {
			ResolveUIRequest(RequestIdentifier, true);

			return;
		}

		// Update input box text model if inputBoxValue changed
		const NewValue = Payload?.provider?.inputBox?.value;

		if (typeof NewValue === "string") {
			try {
				const InputModel = (Shim as any).Provider?.inputBoxTextModel;

				if (InputModel?.setValue) {
					InputModel.setValue(NewValue);
				} else if (InputModel?.applyEdits) {
					const LineCount = InputModel.getLineCount?.() ?? 1;

					const LastCol =
						InputModel.getLineMaxColumn?.(LineCount) ?? 1;

					InputModel.applyEdits([
						{
							forceMoveMarkers: true,
							range: {
								endColumn: LastCol,
								endLineNumber: LineCount,
								startColumn: 1,
								startLineNumber: 1,
							},
							text: NewValue,
						},
					]);
				}
			} catch {
				/* InputModel may not support setValue on all VS Code versions */
			}
		}

		// Update the mutable commit-template backing the provider's
		// `commitTemplate` observable when the payload carries one
		// (`SourceControlManagementProviderDTO.CommitTemplate`, camelCase
		// on the wire).
		const NewTemplate =
			Payload?.provider?.commitTemplate ?? Payload?.commitTemplate;

		if (typeof NewTemplate === "string") {
			try {
				(Shim as any).SetCommitTemplate?.(NewTemplate);
			} catch {}
		}

		// Fire the shim's stored ChangeEmitter so the SCM panel re-renders;
		// fall back to the workbench Emitter's private `_emitter` only when
		// the stored handle is missing.
		try {
			const StoredEmitter = (Shim as any).ChangeEmitter;

			if (typeof StoredEmitter?.fire === "function") {
				StoredEmitter.fire();
			} else {
				(Shim as any).Provider?.onDidChange?._emitter?.fire?.();
			}
		} catch {}

		ResolveUIRequest(RequestIdentifier, true);
	});
};
