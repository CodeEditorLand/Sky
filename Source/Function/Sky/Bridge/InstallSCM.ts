import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";

import { HostInvoke } from "../../Polyfill/Host.js";

import { IsNativeExtensionHostRPC } from "./NativeExtensionHostRPC.js";

import { Relay } from "./Relay.js";

import { CreateServiceGate } from "./ServiceReadiness.js";

/**
 * # Sky/Source/Function/Sky/Bridge/InstallSCM.ts: SCM bridge between Mountain events and the workbench SCM service
 *
 * @module Bridge/InstallSCM
 *
 * ## Contract
 *
 * - `default(<Dependencies>) -> Promise<void>`: registers handlers for `sky://scm/register`, `registerGroup`, `unregister`, `updateGroup`, `provider/changed` and the round-trip `sky://scm/command` channel (main-thread group registration, resource splices, input box, validation, history/artifact notifications and quick diff).
 * - `MUST` relay every SCM payload as a DOM `CustomEvent` on `cel:scm:*`.
 * - Native ownership (current): `NativeSCMProviderOwnsRepository` is the literal `true`, so the installer is diagnostic-only. `TryRegisterSCMProvider` returns before touching `ISCMService`, and all shim registration/update branches below are unreachable while the gate holds; the `cel:scm:*` DOM relays and round-trip replies remain live. The shim text below documents the disabled fallback, not active workbench ownership.
 * - When `__CEL_SERVICES__.SCM` is present, registers a shim `ISCMProvider` per repository, keyed by `scmID#handle` when a handle is supplied, and keeps its groups and resources in sync with emitted payloads.
 * - SCM payloads received before `__CEL_SERVICES__.SCM`/`URI`/`Emitter` exist are queued and applied in arrival order once the workbench services are published (`cel:services-ready`/`cel:workbench-ready` plus a bounded 50 ms retry); this lets the `sky:replay-events` pass repopulate the SCM view after a renderer reload even though `InstallSkyBridge` runs before the workbench finishes booting.
 * - Provider observables (`count`, `commitTemplate`, `contextValue`, `activeRepositoryName`, `actionButton`, `statusBarCommands`, `historyProvider`, `artifactProvider`) are real workbench `observableValue`s when `__CEL_SERVICES__.ObservableValue`/`observableValue` is exposed (Rest `CELExposeAccessor`), updated by `ApplyFeatures`, `sky://scm/provider/changed` and group/resource updates so autorun readers track them; otherwise they are live-derived `StaticObservable`s whose `onDidChange` is the provider `ChangeEmitter` event and whose `map()` preserves it.
 * - `sky://scm/provider/changed` applies the provider's input-box value (skipping unchanged values so `ITextModel.setValue` does not clear undo history; a changed value on an `active: true` selection event is applied through `applyEdits` to preserve the undo stack and is skipped when the model cannot apply edits), commit template, count override and input-box `visible`/`enabled` flags, then fires the provider change emitter.
 * - Watches each registered repository's `input.onDidChange` and reports the workbench input-box value through Mountain's `$scm:onInputBoxValueChange` effect (`DispatchFrontendCommand`), which updates the Mountain provider state and sends `$onInputBoxValueChange` to `cocoon-main`; a failed effect falls back to a direct `cocoon:notify` `$onInputBoxValueChange`. State machine: `InputBoxIdle -> ValueChanged -> Notified`; duplicate consecutive values are not re-notified.
 * - Watches repository selection through `__CEL_SERVICES__.SCMView.onDidFocusRepository` (falling back to `repository.onDidChangeSelection`) and the repository tree through `__CEL_SERVICES__.SCM.onDidRemoveRepository`, and reports the focused handle (or `null` when the selection clears) through `$scm:setSelectedSourceControl` / `cocoon:notify` `$setSelectedSourceControl`. State machine: `SelectedProvider -> Selected -> Notified`; only a changed selection is notified, and unregistering/removing the selected provider clears the selection.
 * - Shim resources built from `$scm:spliceResourceStates` raw tuples carry their ext-host `handle` and an `open(preserveFocus)` method that dispatches `$scm:executeResourceCommand` (with `{ handle, groupHandle, resourceHandle, preserveFocus }`) through `DispatchFrontendCommand`, falling back to `cocoon:request` `$executeResourceCommand([sourceControlHandle, groupHandle, handle, preserveFocus])`; the ext-host command result is returned. Legacy `resourceStates` resources execute their `command` through `__CEL_SERVICES__.Commands` when no handle exists.
 * - The shim's quick-diff `getOriginalResource`, secondary `getOriginalResource`, history `provideHistoryItems`/`provideHistoryItemChanges`/`provideHistoryItemRefs`/`resolveHistoryItem`/`resolveHistoryItemChatContext`/`resolveHistoryItemChangeRangeChatContext`/`resolveHistoryItemRefsCommonAncestor`, artifact `provideArtifactGroups`/`provideArtifacts` and input-box `validateInput` call the extension host through `cocoon:request` (`scm.provideOriginalResource`, `scm.provideSecondaryOriginalResource`, `quickDiff.provideOriginalResource`, `scm.provideHistoryItems`, `scm.provideHistoryItemChanges`, `scm.provideHistoryItemRefs`, `scm.resolveHistoryItem`, `scm.resolveHistoryItemChatContext`, `scm.resolveHistoryItemChangeRangeChatContext`, `scm.resolveHistoryItemRefsCommonAncestor`, `scm.provideArtifactGroups`, `scm.provideArtifacts`, `scm.validateInput`) and revive the returned URI/icon DTOs; failures fall back to `null`/`undefined`.
 * - History-provider observables read the backing refs/changes updated by `$scm:onDidChangeHistoryProviderCurrentHistoryItemRefs` and `$scm:onDidChangeHistoryProviderHistoryItemRefs` and fire a `HistoryRefsEmitter`; the artifact provider's `onDidChangeArtifacts` event fires with the revived groups from `$scm:onDidChangeArtifacts`.
 * - When `$scm:updateSourceControl` sets `hasQuickDiffProvider: true`, the shim registers a primary quick-diff provider with `__CEL_SERVICES__.QuickDiff`/`QuickDiffService` (`IQuickDiffService.addQuickDiffProvider`) shaped `{ id: <providerId>.quickDiffProvider, label: quickDiffLabel ?? label, rootUri, kind: "primary", getOriginalResource }`; `hasSecondaryQuickDiffProvider: true` registers a `kind: "secondary"` provider (`id: <providerId>.secondaryQuickDiffProvider`, label `secondaryQuickDiffLabel ?? label`) whose `getOriginalResource` calls `scm.provideSecondaryOriginalResource`. `hasQuickDiffProvider: false` / `hasSecondaryQuickDiffProvider: false`, provider dispose or SCM unregister disposes the matching registration.
 * - `$scm:registerQuickDiffProvider` (`workspace.registerQuickDiffProvider`, an ExtHostQuickDiff handle) registers a `kind: "contributed"` provider with `IQuickDiffService` (`id`, `label`, `rootUri`, `selector` from the payload) whose `getOriginalResource` calls `quickDiff.provideOriginalResource`; `$scm:unregisterQuickDiffProvider` disposes it.
 * - `createSourceControlDiffInformation`/`disposeSourceControlDiffInformation` relay to Sky while Mountain records the handle -> resource mapping; when Sky's `sky:editor:diffInformationChanged` feed reports a matching modified URI, Mountain sends `ExtHostQuickDiff$acceptSourceControlDiffInformation` to the ext host (Cocoon's quick-diff route).
 * - Round-trip payloads carrying `RequestIdentifier` MUST be answered with `ResolveUIRequest` so Mountain's awaited main-thread SCM calls settle.
 * - `MUST NOT` throw when the workbench rejects the shim provider or a service is missing; failures fall back to the DOM relay path (mechanism: `try`/`catch`).
 *
 * ## Limits
 *
 * - The shim provider is minimal: when `__CEL_SERVICES__.ObservableValue` is absent the observables fall back to live-derived `StaticObservable`s (workbench `autorun` readers cannot track those; explicit `onDidChange` subscribers still fire via `ChangeEmitter`). `resourceTree` is built lazily only when `__CEL_SERVICES__.ResourceTree` exists, and extension resource state is not deeply integrated.
 * - Selection notifications require `__CEL_SERVICES__.SCMView` (`ISCMViewService`, exposed by Rest's `CELExposeAccessor`); without it the shim only observes `repository.onDidChangeSelection`, which this workbench revision fires only when a caller invokes `SCMRepository.setSelected`.
 * - Resource commands are forwarded only for resources that carry an ext-host tuple handle; a resource built from a legacy `resourceStates` entry without a `handle` falls back to executing its `command` through `Commands.executeCommand`, or resolves `undefined` when no command is present.
 * - Input-box and selection callbacks are fire-and-forget notifications; the shim does not await the ext-host reply (vanilla `MainThreadSCM` does not either). `$executeResourceCommand` is awaited so the workbench resource click sees the command result.
 * - `sky://scm/provider/changed` events carrying `active: true` (Mountain's `SetActiveProvider` selection emit) update the provider's commit template and change emitter; a changed input-box value is applied through `ITextModel.applyEdits` so selecting a repository does not clear the SCM input's undo history, and when the model exposes no `applyEdits` the value is left untouched. A provider-change event whose input-box value already equals `ITextModel.getValue()` also skips the write.
 * - History/artifact notifications update the shim's observables and emitters but do not refetch history items or artifact groups; the workbench asks for those through the provider methods.
 * - Quick-diff provider registration is best-effort: when `IQuickDiffService` is unavailable the shim still relays `cel:scm:quickDiff:*` DOM events but no workbench provider is registered. Contributed-provider selectors are forwarded as received from the ext host.
 * - Quick-diff registrations are typed through `CelQuickDiffServiceLike` (Services.d.ts) and retained as `{ dispose?: () => void }`; the services bag itself is still read through the bridge's dynamic `__CEL_SERVICES__` access.
 * - Does not create a provider when `__CEL_SERVICES__.SCM`, `URI`, `Emitter` or `Models` are absent; payloads are queued until those services appear (bounded retry of ~20 s), and stay DOM-only when they never do.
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

	/** Disposables for the repository input/selection watchers. */
	Watchers: any[];

	/** Last input-box value already forwarded to the ext host. */
	LastInputBoxValue: string | undefined;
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

	/**
	 * Stock renderer `MainThreadQuickDiff` already receives the raw
	 * `$registerQuickDiffProvider` / `$unregisterQuickDiffProvider` frames
	 * under native RPC and owns the contributed quick-diff registration.
	 * Keep the `cel:scm:quickDiff:*` DOM relays, but do not add a second
	 * provider with the same id to `IQuickDiffService`.
	 */
	const NativeExtensionHostOwnsQuickDiff = IsNativeExtensionHostRPC();

	// Resolve one Mountain `SendUserInterfaceRequest` round-trip. The bridge
	// installer is not passed `ResolveUIRequest` from Bridge.ts, so invoke the
	// same command through the host seam directly; failures are non-fatal because the DOM
	// CustomEvent relay below still carries the payload.
	const ResolveUIRequest = (
		RequestIdentifier: string | undefined,

		Result: unknown,
	): void => {
		if (!RequestIdentifier) return;

		const Call = HostInvoke();

		if (Call) {
			void Call<void>("ResolveUIRequest", {
				RequestID: RequestIdentifier,

				Result,
			}).catch(() => {});
		}
	};

	// Mountain sends `{ RequestIdentifier, Payload }` for round-trip requests
	// and the bare payload for fire-and-forget events (Vine notifications).
	const Unwrap = (
		Payload: any,
	): { Body: any; RequestIdentifier: string | undefined } => {
		if (
			Payload &&
			typeof Payload === "object" &&
			Object.prototype.hasOwnProperty.call(Payload, "Payload") &&
			(Payload.Payload === null || typeof Payload.Payload === "object")
		) {
			return {
				Body: Payload.Payload ?? {},

				RequestIdentifier:
					typeof Payload.RequestIdentifier === "string"
						? Payload.RequestIdentifier
						: undefined,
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
			const Call = HostInvoke();

			if (!Call) return undefined;

			return await Call("MountainIPCInvoke", {
				method: "cocoon:request",

				params: [Method, Payload],
			});
		} catch {
			return undefined;
		}
	};

	// Serializes a workbench `URI` into the component object the ext host's
	// `URI.revive` accepts.
	const SerializeURI = (URI: any): any => {
		if (!URI) return undefined;

		try {
			if (typeof URI.toJSON === "function") return URI.toJSON();
		} catch {}

		if (typeof URI === "object") {
			return {
				authority: URI.authority ?? "",

				fragment: URI.fragment ?? "",

				path: URI.path ?? "",

				query: URI.query ?? "",

				scheme: URI.scheme ?? "file",
			};
		}

		return URI;
	};

	const SCMShimRegistry = new Map<string, CelSCMShim>();

	const SCMShimByHandle = new Map<number, CelSCMShim>();

	// Repository identity -> shim, so `ISCMViewService.onDidFocusRepository`
	// can resolve the focused repository to its ext-host source control handle.
	const SCMShimByRepository = new Map<any, CelSCMShim>();

	// Last handle reported to `ExtHostSCM.$setSelectedSourceControl`.
	let SelectedSCMHandle: number | undefined = undefined;

	// Disposable for the single `ISCMViewService.onDidFocusRepository` listener.
	let SCMViewWatcher: any = undefined;

	// Disposable for the single `ISCMService.onDidRemoveRepository` listener.
	let SCMRepositoryWatcher: any = undefined;

	// Runs one Mountain Track effect through `DispatchFrontendCommand`. SCM
	// workbench callbacks use this so Mountain updates its provider state and
	// then emits the vanilla `ExtHostSCM` callback to `cocoon-main`.
	const MountainEffect = async (
		Command: string,

		Argument: unknown,
	): Promise<{ ok: boolean; value?: any }> => {
		try {
			const Call = HostInvoke();

			if (!Call) return { ok: false };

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

	// Fallback used when the Mountain effect is unavailable: sends the ext-host
	// callback straight through Mountain's generic `cocoon:notify` bridge.
	const CocoonNotify = async (
		Method: string,

		Payload: unknown,
	): Promise<void> => {
		try {
			const Call = HostInvoke();

			if (!Call) return;

			await Call("MountainIPCInvoke", {
				method: "cocoon:notify",

				params: [Method, Payload],
			});
		} catch {
			/* swallow - the ext host is unavailable */
		}
	};

	// State machine: InputBoxIdle -> ValueChanged -> Notified. The value is
	// forwarded through Mountain's `$scm:onInputBoxValueChange` effect, which
	// updates the provider's InputBox and sends `$onInputBoxValueChange` to
	// `cocoon-main`; a failed effect falls back to `cocoon:notify`.
	const NotifyInputBoxValue = (
		Shim: CelSCMShim,

		Value: string,
	): void => {
		const Handle = Shim.SCMHandle;

		if (Handle === undefined) return;

		if (Shim.LastInputBoxValue === Value) return;

		Shim.LastInputBoxValue = Value;

		void MountainEffect("$scm:onInputBoxValueChange", {
			handle: Handle,

			value: Value,
		}).then((Result) => {
			if (Result.ok) return;

			void CocoonNotify("$onInputBoxValueChange", [Handle, Value]);
		});
	};

	// State machine: SelectedProvider -> Selected -> Notified. Only a changed
	// selection is reported; `undefined` clears the ext-host selection.
	const NotifySelectedSourceControl = (Handle: number | undefined): void => {
		if (SelectedSCMHandle === Handle) return;

		SelectedSCMHandle = Handle;

		void MountainEffect("$scm:setSelectedSourceControl", {
			handle: Handle ?? null,
		}).then((Result) => {
			if (Result.ok) return;

			void CocoonNotify("$setSelectedSourceControl", [Handle ?? null]);
		});
	};

	// Dispatches one resource-row activation to the extension host. The
	// Mountain effect updates the provider state and sends the vanilla
	// `$executeResourceCommand` request; a failed effect falls back to a direct
	// `cocoon:request`. The ext-host command result is returned to the workbench.
	const ExecuteSCMResourceCommand = async (
		Shim: CelSCMShim,

		GroupHandle: string,

		ResourceHandle: any,

		PreserveFocus: boolean,
	): Promise<any> => {
		const SCMHandle = Shim.SCMHandle;

		if (SCMHandle === undefined) return undefined;

		const GroupHandleNumber = Number(GroupHandle);

		const ResourceHandleNumber = Number(ResourceHandle);

		if (
			!Number.isFinite(GroupHandleNumber) ||
			!Number.isFinite(ResourceHandleNumber)
		) {
			return undefined;
		}

		const Focus = PreserveFocus === true;

		const Result = await MountainEffect("$scm:executeResourceCommand", {
			groupHandle: GroupHandleNumber,

			handle: SCMHandle,

			preserveFocus: Focus,

			resourceHandle: ResourceHandleNumber,
		});

		if (Result.ok) return Result.value;

		return await CocoonRequest("$executeResourceCommand", [
			SCMHandle,

			GroupHandleNumber,

			ResourceHandleNumber,

			Focus,
		]);
	};

	// Subscribes once to the workbench's focused-repository event. Vanilla
	// `MainThreadSCM` listens to the same `ISCMViewService.onDidFocusRepository`
	// event to drive `$setSelectedSourceControl`.
	const EnsureSCMViewWatcher = (Services: any): void => {
		if (SCMViewWatcher) return;

		const SCMView = Services?.SCMView ?? Services?.SCMViewService;

		if (!SCMView || typeof SCMView.onDidFocusRepository !== "function") {
			return;
		}

		try {
			SCMViewWatcher = SCMView.onDidFocusRepository((Repository: any) => {
				if (!Repository) {
					NotifySelectedSourceControl(undefined);

					return;
				}

				const Shim = SCMShimByRepository.get(Repository);

				if (Shim) NotifySelectedSourceControl(Shim.SCMHandle);
			});
		} catch {
			SCMViewWatcher = undefined;
		}
	};

	// Watches the repository tree: when the workbench removes a repository that
	// currently owns the ext-host selection, clear the selection so
	// `SourceControl.selected` does not stay stuck on a disposed provider.
	const EnsureSCMRepositoryWatcher = (Services: any): void => {
		if (SCMRepositoryWatcher) return;

		const SCM = Services?.SCM;

		if (!SCM || typeof SCM.onDidRemoveRepository !== "function") return;

		try {
			SCMRepositoryWatcher = SCM.onDidRemoveRepository(
				(Repository: any) => {
					const Shim = SCMShimByRepository.get(Repository);

					if (
						Shim &&
						Shim.SCMHandle !== undefined &&
						SelectedSCMHandle === Shim.SCMHandle
					) {
						NotifySelectedSourceControl(undefined);
					}
				},
			);
		} catch {
			SCMRepositoryWatcher = undefined;
		}
	};

	// Watches one repository's input box and selection state. The input watcher
	// is the real workbench -> extension-host `SourceControlInputBox.onDidChange`
	// path; the selection watcher is a fallback for callers that use
	// `SCMRepository.setSelected`.
	const AttachRepositoryWatchers = (
		Shim: CelSCMShim,

		Services: any,
	): void => {
		const Repository = Shim.Repository;

		if (!Repository) return;

		try {
			const Disposable = Repository.input?.onDidChange?.((Event: any) => {
				NotifyInputBoxValue(
					Shim,

					typeof Event?.value === "string"
						? Event.value
						: String(Repository.input?.value ?? ""),
				);
			});

			if (Disposable) Shim.Watchers.push(Disposable);
		} catch {
			/* input box may not be attached yet */
		}

		try {
			const Disposable = Repository.onDidChangeSelection?.(
				(Selected: boolean) => {
					if (Selected === true) {
						NotifySelectedSourceControl(Shim.SCMHandle);
					} else if (
						Selected === false &&
						SelectedSCMHandle === Shim.SCMHandle
					) {
						NotifySelectedSourceControl(undefined);
					}
				},
			);

			if (Disposable) Shim.Watchers.push(Disposable);
		} catch {
			/* selection event may be absent on older workbench builds */
		}

		// A history-prefilled input box has a value before any onDidChange fire.
		try {
			const Initial = Repository.input?.value;

			if (typeof Initial === "string" && Initial.length > 0) {
				NotifyInputBoxValue(Shim, Initial);
			}
		} catch {
			/* input box may not be readable yet */
		}

		// The repository may already be the focused one when its provider is
		// registered; vanilla MainThreadSCM reports that selection immediately.
		try {
			if (
				(Services?.SCMView ?? Services?.SCMViewService)
					?.focusedRepository === Repository
			) {
				NotifySelectedSourceControl(Shim.SCMHandle);
			}
		} catch {
			/* focus lookup is best-effort */
		}
	};

	// Build a minimal `ISCMResource` from a Cocoon-side resource state
	// payload. Cocoon's `SCMNamespace.ts` passes the raw `resourceStates`
	// array verbatim from the extension's `sourceControl.resourceStates =
	// [...]` setter; entries can be either `vscode.SourceControlResourceState`
	// objects (richer shape with `decorations`/`command`/`contextValue`)
	// or simple `{ resourceUri }` shapes from older extensions. We pull
	// `sourceUri` and stash whatever else is present without requiring it.
	const BuildSCMResource = (
		Services: any,

		Shim: CelSCMShim,

		GroupShim: CelSCMGroupShim,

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

		const ResourceHandle = Raw?.handle ?? Raw?.resourceHandle;

		const Group = GroupShim.Group;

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

			handle: ResourceHandle,

			multiDiffEditorModifiedUri: Raw?.multiDiffEditorModifiedUri,

			multiDiffEditorOriginalUri: Raw?.multiDiffEditorOriginalUri,

			// Legacy `resourceStates` entries have no ext-host resource handle;
			// still expose `open` so the workbench view pane can execute the
			// extension's command directly through `Commands`.
			open: (PreserveFocus: boolean) => {
				if (
					typeof ResourceHandle === "number" &&
					Shim?.SCMHandle !== undefined
				) {
					return ExecuteSCMResourceCommand(
						Shim,

						GroupShim.GroupHandle,

						ResourceHandle,

						PreserveFocus,
					);
				}

				const Command = Raw?.command;

				const CommandID = Command?.command ?? Command?.id;

				if (
					typeof CommandID === "string" &&
					CommandID.length > 0 &&
					typeof Services?.Commands?.executeCommand === "function"
				) {
					return Services.Commands.executeCommand(
						CommandID,

						...(Array.isArray(Command?.arguments)
							? Command.arguments
							: []),

						PreserveFocus === true,
					);
				}

				return Promise.resolve(undefined);
			},

			resourceGroup: Group,

			sourceUri: SourceURI,
		};
	};

	/**
	 * Upstream VS Code's `MainThreadSCM` in the renderer owns SCM providers.
	 * Cocoon's ext-host reply relay delivers the raw `MainThreadSCMShape`
	 * frames (`$registerSourceControl`, `$registerGroups`,
	 * `$spliceResourceStates`, ...) to the stock renderer, which registers a
	 * provider under `scm<handle>`. Registering a second shim provider under
	 * the same id makes `ISCMService.registerSCMProvider` throw
	 * (`SCM Provider scm<handle> already exists`), so whichever path loses
	 * the race stops updating and the Changes tree becomes unreliable. Keep
	 * the diagnostic `cel:scm:*` DOM events below, but do not create a
	 * competing provider; the native MainThreadSCM projection owns groups,
	 * resources, input box and commands.
	 */
	const NativeSCMProviderOwnsRepository = true;

	const TryRegisterSCMProvider = (Payload: any): void => {
		if (NativeSCMProviderOwnsRepository) return;

		const Services: any = (globalThis as any).__CEL_SERVICES__;

		if (!Services || !Services.SCM || !Services.URI || !Services.Emitter)
			return;

		const SCMID: string = String(Payload?.scmID ?? Payload?.id ?? "");

		if (!SCMID) return;

		const SCMHandleNumber: number | undefined =
			typeof Payload?.handle === "number" ? Payload.handle : undefined;

		// Multi-repo workspaces (vscode.git scanning nested submodules under
		// Land/Dependency/Microsoft) call `createSourceControl` once per
		// repository, all with `scmID="git"` and a UNIQUE numeric handle.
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

			// `IObservable<T>`-shaped fallback. The workbench's SCM viewlet
			// reads `provider.count.get()` etc. and may also call `.read()`
			// / `.onDidChange()` / `.map()` on the observable. This shim
			// covers those read paths and wires `onDidChange` (including the
			// `.map()` result) to the supplied event — the provider's
			// `ChangeEmitter` event by default. When `ObservableValue` is
			// exposed the provider fields use real workbench observables
			// instead so `autorun` readers track them.
			const StaticObservable = <T>(
				Read: () => T,

				OnDidChange?: any,
			): {
				get(): T;

				read(): T;

				onDidChange: any;

				map<R>(transform: (value: T) => R): {
					get(): R;

					read(): R;

					onDidChange: any;
				};
			} => {
				const Event = OnDidChange ?? ChangeEmitter.event;

				return {
					get: Read,

					map: <R>(Transform: (value: T) => R) => {
						const Lazy = (): R => Transform(Read());

						return { get: Lazy, onDidChange: Event, read: Lazy };
					},

					onDidChange: Event,

					read: Read,
				};
			};

			const CountTotal = (): number => {
				let Total = 0;

				for (const G of ProviderGroupsList) {
					const R = (G as any)?.resources;

					if (Array.isArray(R)) Total += R.length;
				}

				return Total;
			};

			// Real workbench observables when Rest's CELExposeAccessor exposes
			// `observableValue` (so the workbench's autorun readers track
			// count/commitTemplate/contextValue/...); otherwise each provider
			// field falls back to a live-derived StaticObservable wired to the
			// provider's ChangeEmitter event.
			const MakeObservable = <T>(Name: string, Initial: T): any => {
				const Factory =
					Services?.ObservableValue ?? Services?.observableValue;

				if (typeof Factory === "function") {
					try {
						return Factory(Name, Initial);
					} catch {
						/* fall through to the static facade */
					}
				}

				return null;
			};

			const ObservableSuffix = SCMHandleNumber ?? SCMID;

			const CountObservable = MakeObservable<number | undefined>(
				`scm.count.${ObservableSuffix}`,

				undefined,
			);

			const CommitTemplateObservable = MakeObservable<string>(
				`scm.commitTemplate.${ObservableSuffix}`,

				"",
			);

			const ContextValueObservable = MakeObservable<string | undefined>(
				`scm.contextValue.${ObservableSuffix}`,

				undefined,
			);

			const ActiveRepositoryNameObservable = MakeObservable<
				string | undefined
			>(
				`scm.activeRepositoryName.${ObservableSuffix}`,

				undefined,
			);

			const ActionButtonObservable = MakeObservable<any>(
				`scm.actionButton.${ObservableSuffix}`,

				undefined,
			);

			const StatusBarCommandsObservable = MakeObservable<
				readonly unknown[]
			>(
				`scm.statusBarCommands.${ObservableSuffix}`,

				[],
			);

			const HistoryProviderObservable = MakeObservable<any>(
				`scm.historyProvider.${ObservableSuffix}`,

				undefined,
			);

			const ArtifactProviderObservable = MakeObservable<any>(
				`scm.artifactProvider.${ObservableSuffix}`,

				undefined,
			);

			const SetObservable = (Observable: any, Value: any): void => {
				try {
					Observable?.set?.(Value, undefined);
				} catch {
					/* observable may be read-only or disposed */
				}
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

			let HistoryRefsEmitter: any = undefined;

			let ArtifactChangeEmitter: any = undefined;

			let HistoryCurrentRefs: any = {
				historyItemBaseRef: undefined,

				historyItemRef: undefined,

				historyItemRemoteRef: undefined,
			};

			let HistoryItemRefChanges: any = {
				added: [],

				modified: [],

				removed: [],

				silent: true,
			};

			let QuickDiffDisposable: CelQuickDiffRegistration | undefined =
				undefined;

			let SecondaryQuickDiffDisposable:
				CelQuickDiffRegistration | undefined = undefined;

			const Provider = {
				// Match MainThreadSCMProvider: the workbench registry key is
				// `scm<handle>` so multi-repo providers sharing one extension
				// id (`git`) do not collide in ISCMService.registerSCMProvider.
				id:
					SCMHandleNumber !== undefined
						? `scm${SCMHandleNumber}`
						: SCMID,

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
				count:
					CountObservable ??
					StaticObservable<number | undefined>(
						() =>
							CountOverride !== undefined
								? CountOverride
								: CountTotal(),

						ChangeEmitter.event,
					),

				commitTemplate:
					CommitTemplateObservable ??
					StaticObservable<string>(
						() => CommitTemplateValue,

						ChangeEmitter.event,
					),

				contextValue:
					ContextValueObservable ??
					StaticObservable<string | undefined>(
						() => ContextValue,

						ChangeEmitter.event,
					),

				activeRepositoryName:
					ActiveRepositoryNameObservable ??
					StaticObservable<string | undefined>(
						() => ActiveRepositoryName,

						ChangeEmitter.event,
					),

				get acceptInputCommand() {
					return AcceptInputCommand;
				},

				artifactProvider:
					ArtifactProviderObservable ??
					StaticObservable<any>(
						() => ArtifactProviderValue,

						ChangeEmitter.event,
					),

				historyProvider:
					HistoryProviderObservable ??
					StaticObservable<any>(
						() => HistoryProviderValue,

						ChangeEmitter.event,
					),

				actionButton:
					ActionButtonObservable ??
					StaticObservable<any>(
						() => ActionButton,

						ChangeEmitter.event,
					),

				statusBarCommands:
					StatusBarCommandsObservable ??
					StaticObservable<readonly unknown[]>(
						() => StatusBarCommands,

						ChangeEmitter.event,
					),

				inputBoxTextModel: InputModel,

				getOriginalResource: async (uri: any) => {
					if (SCMHandleNumber === undefined) return null;

					const Result = await CocoonRequest(
						"scm.provideOriginalResource",

						{
							handle: SCMHandleNumber,

							uri: SerializeURI(uri),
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

					try {
						SecondaryQuickDiffDisposable?.dispose?.();
					} catch {}

					SecondaryQuickDiffDisposable = undefined;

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

				LastInputBoxValue: undefined,

				Provider,

				Repository,

				ResourceGroupsEmitter,

				SCMHandle: SCMHandleNumber,

				Watchers: [],
			};

			SCMShimRegistry.set(RegistryKey, Shim);

			if (SCMHandleNumber !== undefined) {
				SCMShimByHandle.set(SCMHandleNumber, Shim);
			}

			SCMShimByRepository.set(Repository, Shim);

			// Keep `ProviderGroupsList` reachable from the shim so
			// the registerGroup handler can mutate it in place.
			(Shim as any).ProviderGroupsList = ProviderGroupsList;

			// Stash the provider's own ChangeEmitter and a commit-template
			// setter so `sky://scm/provider/changed` can update the
			// observable's backing value and fire the public change event.
			(Shim as any).ChangeEmitter = ChangeEmitter;

			// History/artifact setters update the backing values read by the
			// provider observables and fire the matching emitters.
			(Shim as any).SetHistoryCurrentRefs = (Refs: any) => {
				HistoryCurrentRefs = {
					historyItemBaseRef: Refs?.historyItemBaseRef,

					historyItemRef: Refs?.historyItemRef,

					historyItemRemoteRef: Refs?.historyItemRemoteRef,
				};

				try {
					HistoryRefsEmitter?.fire?.();
				} catch {}
			};

			(Shim as any).SetHistoryItemRefChanges = (Changes: any) => {
				HistoryItemRefChanges =
					Changes && typeof Changes === "object"
						? {
								added: Array.isArray(Changes.added)
									? Changes.added
									: [],

								modified: Array.isArray(Changes.modified)
									? Changes.modified
									: [],

								removed: Array.isArray(Changes.removed)
									? Changes.removed
									: [],

								silent: Changes.silent === true,
							}
						: {
								added: [],

								modified: [],

								removed: [],

								silent: true,
							};

				try {
					HistoryRefsEmitter?.fire?.();
				} catch {}
			};

			(Shim as any).SetArtifactGroups = (Groups: any) => {
				(Shim as any).ArtifactGroups = Groups;

				try {
					ArtifactChangeEmitter?.fire?.(Groups);
				} catch {}

				try {
					ChangeEmitter.fire();
				} catch {}
			};

			(Shim as any).SetCommitTemplate = (Value: string) => {
				CommitTemplateValue = Value;

				SetObservable(CommitTemplateObservable, Value);
			};

			// Recompute the derived resource count observable after group
			// resources change; a caller-supplied `Features.count` override
			// wins until the extension clears it.
			(Shim as any).RefreshCount = () => {
				SetObservable(
					CountObservable,

					CountOverride !== undefined ? CountOverride : CountTotal(),
				);
			};

			(Shim as any).SetCount = (Count: any) => {
				CountOverride = typeof Count === "number" ? Count : undefined;

				SetObservable(
					CountObservable,

					CountOverride !== undefined ? CountOverride : CountTotal(),
				);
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

					SetObservable(
						CountObservable,

						CountOverride !== undefined
							? CountOverride
							: CountTotal(),
					);
				}

				if (typeof Features.commitTemplate === "string") {
					CommitTemplateValue = Features.commitTemplate;

					SetObservable(
						CommitTemplateObservable,

						CommitTemplateValue,
					);
				}

				if (typeof Features.contextValue !== "undefined") {
					ContextValue = Features.contextValue ?? undefined;

					SetObservable(ContextValueObservable, ContextValue);
				}

				if (typeof Features.activeRepositoryName !== "undefined") {
					ActiveRepositoryName =
						Features.activeRepositoryName ?? undefined;

					SetObservable(
						ActiveRepositoryNameObservable,

						ActiveRepositoryName,
					);
				}

				if (typeof Features.actionButton !== "undefined") {
					ActionButton = Features.actionButton ?? undefined;

					SetObservable(ActionButtonObservable, ActionButton);
				}

				// `statusBarCommands` is a full-list update, not a partial delta:
				// an omitted field belongs to a different partial update
				// (`count`, `contextValue`, `actionButton`, ...) and MUST leave
				// the previously published commands untouched. Clearing on
				// `undefined` disposed the `status.scm.*` status bar entry right
				// after the git extension registered it, because the git
				// extension sends the commands once and then many unrelated
				// feature patches. Mirror upstream `MainThreadSCM`: only an
				// explicitly present value (`[]` clears) updates the observable.
				if (typeof Features.statusBarCommands !== "undefined") {
					StatusBarCommands = Array.isArray(
						Features.statusBarCommands,
					)
						? Features.statusBarCommands
						: [];

					SetObservable(
						StatusBarCommandsObservable,

						StatusBarCommands,
					);
				}

				if (typeof Features.acceptInputCommand !== "undefined") {
					AcceptInputCommand = Features.acceptInputCommand;
				}

				if (Features.hasHistoryProvider === true) {
					if (!HistoryRefsEmitter) {
						HistoryRefsEmitter = new Services.Emitter();
					}

					(Shim as any).HistoryRefsEmitter = HistoryRefsEmitter;

					HistoryProviderValue ??= {
						historyItemBaseRef: StaticObservable<any>(
							() => HistoryCurrentRefs.historyItemBaseRef,

							HistoryRefsEmitter.event,
						),

						historyItemRef: StaticObservable<any>(
							() => HistoryCurrentRefs.historyItemRef,

							HistoryRefsEmitter.event,
						),

						historyItemRefChanges: StaticObservable<any>(
							() => HistoryItemRefChanges,

							HistoryRefsEmitter.event,
						),

						historyItemRemoteRef: StaticObservable<any>(
							() => HistoryCurrentRefs.historyItemRemoteRef,

							HistoryRefsEmitter.event,
						),

						provideHistoryItemChanges: async (
							HistoryItemID: any,

							HistoryItemParentID: any,
						) => {
							if (SCMHandleNumber === undefined) return undefined;

							const Result = await CocoonRequest(
								"scm.provideHistoryItemChanges",

								{
									handle: SCMHandleNumber,

									historyItemID: HistoryItemID,

									historyItemParentID: HistoryItemParentID,
								},
							);

							if (!Array.isArray(Result)) return undefined;

							return Result.map((Change: any) =>
								ReviveHistoryChange(Services, Change),
							);
						},

						provideHistoryItemRefs: async (
							HistoryItemRefs: any,
						) => {
							if (SCMHandleNumber === undefined) return undefined;

							const Result = await CocoonRequest(
								"scm.provideHistoryItemRefs",

								{
									handle: SCMHandleNumber,

									historyItemRefs: Array.isArray(
										HistoryItemRefs,
									)
										? HistoryItemRefs
										: [],
								},
							);

							if (!Array.isArray(Result)) return undefined;

							return Result.map((Ref: any) => ({
								...Ref,

								icon: ReviveSCMIcon(Services, Ref?.icon),
							}));
						},

						provideHistoryItems: async (Options: any) => {
							if (SCMHandleNumber === undefined) return undefined;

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

						resolveHistoryItem: async (HistoryItemID: any) => {
							if (SCMHandleNumber === undefined) return undefined;

							const Result = await CocoonRequest(
								"scm.resolveHistoryItem",

								{
									handle: SCMHandleNumber,

									historyItemID: HistoryItemID,
								},
							);

							if (!Result) return undefined;

							return ReviveHistoryItem(Services, Result);
						},

						resolveHistoryItemChangeRangeChatContext: async (
							HistoryItemID: any,

							HistoryItemParentID: any,

							Path: any,
						) => {
							if (SCMHandleNumber === undefined) return undefined;

							return await CocoonRequest(
								"scm.resolveHistoryItemChangeRangeChatContext",

								{
									handle: SCMHandleNumber,

									historyItemID: HistoryItemID,

									historyItemParentID: HistoryItemParentID,

									path: Path,
								},
							);
						},

						resolveHistoryItemChatContext: async (
							HistoryItemID: any,
						) => {
							if (SCMHandleNumber === undefined) return undefined;

							return await CocoonRequest(
								"scm.resolveHistoryItemChatContext",

								{
									handle: SCMHandleNumber,

									historyItemID: HistoryItemID,
								},
							);
						},

						resolveHistoryItemRefsCommonAncestor: async (
							HistoryItemRefs: any,
						) => {
							if (SCMHandleNumber === undefined) return undefined;

							return await CocoonRequest(
								"scm.resolveHistoryItemRefsCommonAncestor",

								{
									handle: SCMHandleNumber,

									historyItemRefs: Array.isArray(
										HistoryItemRefs,
									)
										? HistoryItemRefs
										: [],
								},
							);
						},
					};

					SetObservable(
						HistoryProviderObservable,

						HistoryProviderValue,
					);
				} else if (Features.hasHistoryProvider === false) {
					try {
						HistoryRefsEmitter?.dispose?.();
					} catch {}

					HistoryRefsEmitter = undefined;

					(Shim as any).HistoryRefsEmitter = undefined;

					HistoryProviderValue = undefined;

					SetObservable(HistoryProviderObservable, undefined);
				}

				if (Features.hasArtifactProvider === true) {
					if (!ArtifactChangeEmitter) {
						ArtifactChangeEmitter = new Services.Emitter();
					}

					(Shim as any).ArtifactChangeEmitter = ArtifactChangeEmitter;

					ArtifactProviderValue ??= {
						onDidChangeArtifacts: ArtifactChangeEmitter.event,

						provideArtifactGroups: async () => {
							if (SCMHandleNumber === undefined) return undefined;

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
							if (SCMHandleNumber === undefined) return undefined;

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

					SetObservable(
						ArtifactProviderObservable,

						ArtifactProviderValue,
					);
				} else if (Features.hasArtifactProvider === false) {
					try {
						ArtifactChangeEmitter?.dispose?.();
					} catch {}

					ArtifactChangeEmitter = undefined;

					(Shim as any).ArtifactChangeEmitter = undefined;

					ArtifactProviderValue = undefined;

					SetObservable(ArtifactProviderObservable, undefined);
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
					const QuickDiffService:
						CelQuickDiffServiceLike | undefined =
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

				// Secondary quick diff (`SourceControl.secondaryQuickDiffProvider`)
				// is a separate `kind: "secondary"` provider in vanilla
				// MainThreadSCM; route it to
				// `ExtHostSCM.$provideSecondaryOriginalResource`.
				if (
					Features.hasSecondaryQuickDiffProvider === true &&
					SCMHandleNumber !== undefined
				) {
					const QuickDiffService:
						CelQuickDiffServiceLike | undefined =
						Services?.QuickDiff ?? Services?.QuickDiffService;

					if (
						!SecondaryQuickDiffDisposable &&
						QuickDiffService &&
						typeof QuickDiffService.addQuickDiffProvider ===
							"function"
					) {
						try {
							SecondaryQuickDiffDisposable =
								QuickDiffService.addQuickDiffProvider({
									getOriginalResource: async (uri: any) => {
										if (SCMHandleNumber === undefined)
											return null;

										const Result = await CocoonRequest(
											"scm.provideSecondaryOriginalResource",

											{
												handle: SCMHandleNumber,

												uri: SerializeURI(uri),
											},
										);

										if (!Result) return null;

										return ToURI(Services, Result) ?? null;
									},

									id: `${Provider.providerId}.secondaryQuickDiffProvider`,

									kind: "secondary",

									label:
										typeof Features.secondaryQuickDiffLabel ===
											"string" &&
										Features.secondaryQuickDiffLabel
											.length > 0
											? Features.secondaryQuickDiffLabel
											: Provider.label,

									rootUri: Provider.rootUri,
								});
						} catch {
							SecondaryQuickDiffDisposable = undefined;
						}
					}
				} else if (Features.hasSecondaryQuickDiffProvider === false) {
					try {
						SecondaryQuickDiffDisposable?.dispose?.();
					} catch {}

					SecondaryQuickDiffDisposable = undefined;
				}

				try {
					ChangeEmitter.fire();
				} catch {}
			};

			// Watch the workbench repository's input box and selection so the
			// ext host's `SourceControlInputBox.value`/`onDidChange` and
			// `SourceControl.selected`/`onDidChangeSelection` stay live. This
			// runs after every shim setter/emitter is stashed so the initial
			// selection/input notifications cannot race the provider setup.
			EnsureSCMViewWatcher(Services);

			EnsureSCMRepositoryWatcher(Services);

			AttachRepositoryWatchers(Shim, Services);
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

				if (import.meta.env.Trace?.includes?.("cel-scm")) {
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
		const SCMID: string = String(Payload?.scmID ?? Payload?.id ?? "");

		const SCMHandleNumber: number | undefined =
			typeof Payload?.handle === "number" ? Payload.handle : undefined;

		if (!SCMID && SCMHandleNumber === undefined) return;

		// Prefer handle-keyed lookup (the multi-repo case) and fall back
		// to the bare scmID for unregisters that arrived without a handle.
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

		for (const Watcher of Entry.Watchers ?? []) {
			try {
				Watcher?.dispose?.();
			} catch {}
		}

		Entry.Watchers = [];

		if (
			Entry.SCMHandle !== undefined &&
			SelectedSCMHandle === Entry.SCMHandle
		) {
			NotifySelectedSourceControl(undefined);
		}

		if (Entry.Repository) {
			SCMShimByRepository.delete(Entry.Repository);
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
	// multi-repo workspaces; the legacy `scmID` fallback covers payloads
	// that arrived before the producer started emitting handles.
	const ResolveSCMShim = (Payload: any): CelSCMShim | null => {
		const Handle = Payload?.scmHandle ?? Payload?.handle;

		if (typeof Handle === "number") {
			const ByHandle = SCMShimByHandle.get(Handle);

			if (ByHandle) return ByHandle;
		}

		const SCMID = Payload?.scmID ?? Payload?.providerId;

		if (typeof SCMID === "string") {
			// With per-handle keys, `SCMID` alone is ambiguous; a bare
			// `scmID` lookup only resolves when exactly one provider with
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

			(Shim as any).RefreshCount?.();

			Shim.ResourceGroupsEmitter.fire();
		} catch (Error) {
			try {
				const W = globalThis as any;

				if (import.meta.env.Trace?.includes?.("cel-scm")) {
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
			BuildSCMResource(Services, Shim, Group!, Raw),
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

		(Shim as any).RefreshCount?.();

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

	// Revives one ext-host history-item change DTO (`uri`, `originalUri` and
	// `modifiedUri` arrive as URI components).
	const ReviveHistoryChange = (Services: any, Change: any): any => {
		if (!Change || typeof Change !== "object") return Change;

		const URI = ToURI(Services, Change.uri);

		const OriginalURI = Change.originalUri
			? ToURI(Services, Change.originalUri)
			: undefined;

		const ModifiedURI = Change.modifiedUri
			? ToURI(Services, Change.modifiedUri)
			: undefined;

		return {
			...Change,

			modifiedUri: ModifiedURI ?? Change.modifiedUri,

			originalUri: OriginalURI ?? Change.originalUri,

			uri: URI ?? Change.uri,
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

		Shim: CelSCMShim,

		GroupShim: CelSCMGroupShim,

		Raw: any,
	): any | null => {
		if (!Array.isArray(Raw)) {
			return BuildSCMResource(Services, Shim, GroupShim, Raw);
		}

		const Group = GroupShim.Group;

		const ResourceHandle = Raw[0];

		const SourceURI = ToURI(Services, Raw[1]);

		if (!SourceURI) return null;

		const Icons = Array.isArray(Raw[2]) ? Raw[2] : [];

		const Light = ReviveIcon(Services, Icons[0]);

		return {
			command: Raw[7],

			contextValue: Raw[6] || undefined,

			decorations: {
				faded: Raw[5],

				icon: Light,

				iconDark: ReviveIcon(Services, Icons[1]) || Light,

				strikeThrough: Raw[4],

				tooltip: Raw[3],
			},

			handle: ResourceHandle,

			multiDiffEditorModifiedUri: ToURI(Services, Raw[9]),

			multiDiffEditorOriginalUri: ToURI(Services, Raw[8]),

			// `MainThreadSCMResource.open(preserveFocus)` calls the ext-host
			// `$executeResourceCommand`; the shim resource carries the same
			// `open` contract so non-open/diff resource commands reach the
			// extension's command instead of throwing in the SCM view pane.
			open: (PreserveFocus: boolean) =>
				ExecuteSCMResourceCommand(
					Shim,

					GroupShim.GroupHandle,

					ResourceHandle,

					PreserveFocus,
				),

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

							Shim,

							GroupShim,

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

		(Shim as any).RefreshCount?.();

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

				(Shim as any).RefreshCount?.();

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
					const Refs = {
						historyItemBaseRef: Body?.historyItemBaseRef,

						historyItemRef: Body?.historyItemRef,

						historyItemRemoteRef: Body?.historyItemRemoteRef,
					};

					(Shim as any).HistoryCurrentRefs = Refs;

					(Shim as any).SetHistoryCurrentRefs?.(Refs);

					(Shim as any).ChangeEmitter?.fire?.();
				} catch {}

				return true;
			}

			case "onDidChangeHistoryProviderHistoryItemRefs": {
				if (!Shim) return null;

				try {
					(Shim as any).HistoryItemRefs = Body?.historyItemRefs;

					(Shim as any).SetHistoryItemRefChanges?.(
						Body?.historyItemRefs,
					);

					(Shim as any).ChangeEmitter?.fire?.();
				} catch {}

				return true;
			}

			case "onDidChangeArtifacts": {
				if (!Shim) return null;

				try {
					(Shim as any).SetArtifactGroups?.(
						Array.isArray(Body?.groups)
							? Body.groups.map((Group: any) =>
									ReviveArtifactGroup(Services, Group),
								)
							: [],
					);
				} catch {}

				return true;
			}

			case "registerQuickDiffProvider": {
				const Handle = Number(Body?.handle ?? 0);

				if (NativeExtensionHostOwnsQuickDiff) {
					Relay("cel:scm:quickDiff:register", Body);

					return true;
				}

				// Re-registration under the same handle replaces the earlier
				// contributed provider; dispose it first so the IQuickDiffService
				// registration does not leak.
				try {
					SCMQuickDiffProviders.get(Handle)?.Disposable?.dispose?.();
				} catch {}

				const QuickDiffService: CelQuickDiffServiceLike | undefined =
					Services?.QuickDiff ?? Services?.QuickDiffService;

				const RootURI = Body?.rootUri
					? ToURI(Services, Body.rootUri)
					: undefined;

				let Disposable: CelQuickDiffRegistration | undefined =
					undefined;

				if (
					QuickDiffService &&
					typeof QuickDiffService.addQuickDiffProvider === "function"
				) {
					try {
						Disposable = QuickDiffService.addQuickDiffProvider({
							getOriginalResource: async (uri: any) => {
								const Result = await CocoonRequest(
									"quickDiff.provideOriginalResource",

									{
										handle: Handle,

										uri: SerializeURI(uri),
									},
								);

								if (!Result) return null;

								return ToURI(Services, Result) ?? null;
							},

							id: String(Body?.id ?? `quickDiff${Handle}`),

							kind: "contributed",

							label: String(Body?.label ?? ""),

							rootUri: RootURI,

							selector: Body?.selector,
						});
					} catch {
						Disposable = undefined;
					}
				}

				SCMQuickDiffProviders.set(Handle, { Body, Disposable });

				Relay("cel:scm:quickDiff:register", Body);

				return true;
			}

			case "unregisterQuickDiffProvider": {
				const Handle = Number(Body?.handle ?? 0);

				if (NativeExtensionHostOwnsQuickDiff) {
					Relay("cel:scm:quickDiff:unregister", Body);

					return true;
				}

				try {
					SCMQuickDiffProviders.get(Handle)?.Disposable?.dispose?.();
				} catch {}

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

	// ── Services-readiness gate ────────────────────────────────────────────
	// `InstallSkyBridge` runs as soon as the workbench module has been
	// imported, while the workbench's asynchronous `open()` publishes
	// `__CEL_SERVICES__` (through `CELExposeAccessor`) later. On a renderer
	// reload the `sky:replay-events` pass can therefore deliver the retained
	// SCM providers/groups/resources before `__CEL_SERVICES__.SCM` exists;
	// the handlers below resolve the services bag at call time and would
	// silently drop those payloads, leaving the SCM view empty
	// (`repositoryCount === 0`). The shared gate queues every SCM payload until
	// the workbench SCM services exist, then applies the queue in arrival
	// order. Live payloads arriving after services are ready run immediately.
	const SCMGate = CreateServiceGate<any>({
		GetServices: () => (globalThis as any).__CEL_SERVICES__,

		Ready: (Services) =>
			!!(Services && Services.SCM && Services.URI && Services.Emitter),
	});

	const GatedRegister = async (
		Channel: string,

		Handler: (RawPayload: any) => void,
	): Promise<void> => {
		await Register(Channel, (RawPayload: any) => {
			SCMGate.WhenReady(() => Handler(RawPayload));
		});
	};

	await GatedRegister(SkyEvent.SCMRegister, (RawPayload: any) => {
		const { Body, RequestIdentifier } = Unwrap(RawPayload);

		Relay("cel:scm:register", Body);

		TryRegisterSCMProvider(Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	await GatedRegister(SkyEvent.SCMRegisterGroup, (RawPayload: any) => {
		const { Body, RequestIdentifier } = Unwrap(RawPayload);

		Relay("cel:scm:registerGroup", Body);

		TryRegisterSCMGroup(Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	await GatedRegister(SkyEvent.SCMUnregister, (RawPayload: any) => {
		const { Body, RequestIdentifier } = Unwrap(RawPayload);

		Relay("cel:scm:unregister", Body);

		TryUnregisterSCMProvider(Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	await GatedRegister(SkyEvent.SCMUpdateGroup, (RawPayload: any) => {
		const { Body, RequestIdentifier } = Unwrap(RawPayload);

		Relay("cel:scm:updateGroup", Body);

		TryUpdateSCMGroup(Body);

		ResolveUIRequest(RequestIdentifier, true);
	});

	// `sky://scm/command` carries the main-thread SCM operations that have no
	// dedicated channel (groups, resource splices, input box, validation,
	// history/artifact notifications and quick diff).
	await GatedRegister(SkyEvent.SCMCommand, (RawPayload: any) => {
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
	await GatedRegister(SkyEvent.SCMProviderChanged, (RawPayload: any) => {
		const { Body: Payload, RequestIdentifier } = Unwrap(RawPayload);

		Relay("cel:scm:provider:changed", Payload);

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

		// `SCMProviderChanged` with `active: true` is emitted by Mountain's
		// `SetActiveProvider` when the workbench selection moves between
		// repositories. `ITextModel.setValue` would reset the SCM input's undo
		// history, so a changed value on such an event is applied through
		// `applyEdits` instead (and left untouched when `applyEdits` is absent).
		const IsActiveEvent = Payload?.active === true;

		/** Applies `Value` to the input model, preserving undo history when asked. */
		const SyncInputModel = (
			InputModel: any,

			Value: string,

			PreserveUndo: boolean,
		): void => {
			if (
				typeof InputModel?.getValue === "function" &&
				InputModel.getValue() === Value
			) {
				return;
			}

			const ApplyEdits = (): boolean => {
				if (typeof InputModel?.applyEdits !== "function") return false;

				const LineCount = InputModel.getLineCount?.() ?? 1;

				const LastCol = InputModel.getLineMaxColumn?.(LineCount) ?? 1;

				InputModel.applyEdits([
					{
						forceMoveMarkers: true,
						range: {
							endColumn: LastCol,
							endLineNumber: LineCount,
							startColumn: 1,
							startLineNumber: 1,
						},
						text: Value,
					},
				]);

				return true;
			};

			if (PreserveUndo) {
				ApplyEdits();
			} else if (typeof InputModel?.setValue === "function") {
				InputModel.setValue(Value);
			} else {
				ApplyEdits();
			}
		};

		if (typeof NewValue === "string") {
			try {
				SyncInputModel(
					(Shim as any).Provider?.inputBoxTextModel,

					NewValue,

					IsActiveEvent,
				);
			} catch {
				/* InputModel may not support setValue/applyEdits on all VS Code versions */
			}
		}

		// Apply provider input-box visibility/enablement when a provider-change
		// payload carries them (`RegisterInputBox` / `UpdateSourceControl`).
		const InputBox = Payload?.provider?.inputBox;

		if (typeof InputBox?.visible === "boolean") {
			try {
				if (Shim.Repository?.input) {
					Shim.Repository.input.visible = InputBox.visible;
				}
			} catch {}
		}

		if (typeof InputBox?.enabled === "boolean") {
			try {
				if (Shim.Repository?.input) {
					Shim.Repository.input.enabled = InputBox.enabled;
				}
			} catch {}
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

		// Keep the count observable in sync when a provider-change payload
		// carries a count override (extension `updateSourceControl({ count })`).
		const NewCount = Payload?.provider?.count ?? Payload?.count;

		if (typeof NewCount === "number" || NewCount === null) {
			try {
				(Shim as any).SetCount?.(NewCount);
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
