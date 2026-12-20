import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { Relay } from "./Relay.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallSCM.ts: SCM bridge between Mountain events and the workbench SCM service
 *
 * @module Bridge/InstallSCM
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers handlers for `sky://scm/register`, `registerGroup`, `unregister`, `updateGroup` and `provider/changed`.
 * - `MUST` relay every SCM payload as a DOM `CustomEvent` on `cel:scm:*`.
 * - When `__CEL_SERVICES__.SCM` is present, registers a shim `ISCMProvider` per repository, keyed by `scmId#handle` when a handle is supplied, and keeps its groups and resources in sync with emitted payloads.
 * - `MUST NOT` throw when the workbench rejects the shim provider or a service is missing; failures fall back to the DOM relay path (mechanism: `try`/`catch`).
 *
 * ## Limits
 *
 * - The shim provider is minimal: observables return static or derived values, `resourceTree` is built lazily only when `__CEL_SERVICES__.ResourceTree` exists, and extension resource state is not deeply integrated.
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
					const Cleaned = RootURIPath.replace(/^file:\/\//, "");
					const Trimmed = Cleaned.replace(/\/+$/, "");
					const Last = Trimmed.split("/").filter(Boolean).pop();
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
			const CountObservable = StaticObservable<number>(() => {
				let Total = 0;

				for (const G of ProviderGroupsList) {
					const R = (G as any)?.resources;

					if (Array.isArray(R)) Total += R.length;
				}

				return Total;
			});
			// Mutable backing for `provider.commitTemplate` - updated from
			// `sky://scm/provider/changed` payloads so the workbench commit
			// input reflects the extension-set template.
			let CommitTemplateValue = "";
			const Provider = {
				id: SCMID,
				providerId: SCMID,
				label: DisplayLabel,
				name: DisplayLabel,
				rootUri: RootURI,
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
				count: CountObservable,
				commitTemplate: StaticObservable<string>(
					() => CommitTemplateValue,
				),
				contextValue: StaticObservable<string | undefined>(
					() => undefined,
				),
				artifactProvider: StaticObservable<undefined>(() => undefined),
				historyProvider: StaticObservable<undefined>(() => undefined),
				actionButton: StaticObservable<undefined>(() => undefined),
				statusBarCommands: StaticObservable<readonly unknown[]>(
					() => [],
				),
				inputBoxTextModel: InputModel,
				getOriginalResource: async () => null,
				dispose: () => {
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
		if (!SCMID) return;
		const SCMHandleNumber: number | undefined =
			typeof Payload?.handle === "number" ? Payload.handle : undefined;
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
		try {
			Entry.Repository?.dispose?.();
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
		const Handle = Payload?.scmHandle;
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
			const Group: any = {
				id: GroupID,
				label: String(Payload?.label ?? GroupID),
				resources: [] as any[],
				features: { hideWhenEmpty: false },
				contextValue: undefined,
				hideWhenEmpty: false,
				multiDiffEditorEnableViewChanges: false,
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

	await Register(SkyEvent.SCMRegister, (Payload: any) => {
		Relay("cel:scm:register", Payload);

		TryRegisterSCMProvider(Payload);
	});

	await Register(SkyEvent.SCMRegisterGroup, (Payload: any) => {
		Relay("cel:scm:registerGroup", Payload);

		TryRegisterSCMGroup(Payload);
	});
	await Register(SkyEvent.SCMUnregister, (Payload: any) => {
		Relay("cel:scm:unregister", Payload);

		TryUnregisterSCMProvider(Payload);
	});
	await Register(SkyEvent.SCMUpdateGroup, (Payload: any) => {
		Relay("cel:scm:updateGroup", Payload);

		TryUpdateSCMGroup(Payload);
	});

	// `sky://scm/provider/changed` - Mountain emits this when an extension
	// updates `sourceControl.inputBox.value`, `commitTemplate`, or similar
	// via `$scm:updateSourceControl`. We find the matching shim's InputModel
	// and apply the new value so the workbench commit input shows the extension-set text.
	await Register(SkyEvent.SCMProviderChanged, (Payload: any) => {
		const Handle: number | undefined =
			typeof Payload?.handle === "number" ? Payload.handle : undefined;

		if (Handle === undefined) return;

		const Shim = SCMShimByHandle.get(Handle);

		if (!Shim) return;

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
	});
};
