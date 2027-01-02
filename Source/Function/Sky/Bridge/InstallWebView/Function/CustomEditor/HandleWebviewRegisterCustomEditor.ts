/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/HandleWebviewRegisterCustomEditor.ts: handles `sky://webview/registerCustomEditor`: registers capabilities, the resolver reviver, outline/navigation surfaces and the working-copy model.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/HandleWebviewRegisterCustomEditor
 */

import { MintRequestID } from "@codeeditorland/common/Target/Function/Identity.js";

import { SkyWebViewAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/WebView.js";
import { Relay } from "../../../Relay.js";
import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type WebViewRuntime from "../../Type/WebViewRuntime.js";
import MountainEffect from "../Bridge/MountainEffect.js";
import NotifyCocoon from "../Bridge/NotifyCocoon.js";
import EncodeWebviewReceivedMessage from "../Codec/EncodeWebviewReceivedMessage.js";
import CreateCustomEditorModel from "./CreateCustomEditorModel.js";
import CreateCustomEditorOutline from "./CreateCustomEditorOutline.js";
import CreateCustomTextEditorNavigation from "./CreateCustomTextEditorNavigation.js";
import RegisterCustomEditorSurface from "./RegisterCustomEditorSurface.js";
import UnregisterCustomEditorSurface from "./UnregisterCustomEditorSurface.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
	Relay("cel:webview:registerCustomEditor", Payload);

	if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

	try {
		const Services: any = ReadCelService();

		if (
			!ReadCelService<any>(CelServiceKey.CustomEditor, Services)
				?.registerCustomEditorCapabilities
		)
			return;

		// Resolve viewType from either payload format defensively.
		// New (named-key): { viewType, options, selector, handle }
		// Old (positional): { args: [handle, viewType, options, ...] }
		// The old code read ONLY Args[1], which was always "" after Cocoon
		// switched to named-key payloads, silently skipping registration.
		const Args: unknown[] = Array.isArray(Payload?.args)
			? Payload.args
			: [];

		const ViewType: string = String(
			Payload?.viewType ??
				(typeof Args[1] === "string" && Args[1].length > 0
					? Args[1]
					: undefined) ??
				"",
		);

		// Options: prefer named-key payload.options, fall back to Args[2].
		const Options: Record<string, unknown> =
			Payload?.options !== null && typeof Payload?.options === "object"
				? (Payload.options as Record<string, unknown>)
				: Args[2] !== null && typeof Args[2] === "object"
					? (Args[2] as Record<string, unknown>)
					: {};

		// Selector: glob patterns like [{ filenamePattern: "*.{png,...}" }]
		const Selector: unknown[] = Array.isArray(Payload?.selector)
			? Payload.selector
			: [];

		// Provider capabilities from `$registerCustomEditorProvider` /
		// `$registerTextEditorProvider` (Mountain forwards them as
		// `payload.capabilities` on `sky://webview/registerCustomEditor`):
		// `supportsOutline` for custom (non-text) editors and
		// `supportsNavigation` for custom text editors.
		const Capabilities: Record<string, unknown> =
			Payload?.capabilities !== null &&
			typeof Payload?.capabilities === "object"
				? (Payload.capabilities as Record<string, unknown>)
				: Args[3] !== null && typeof Args[3] === "object"
					? (Args[3] as Record<string, unknown>)
					: {};

		const SupportsOutline = Boolean(Capabilities["supportsOutline"]);

		const SupportsNavigation = Boolean(Capabilities["supportsNavigation"]);

		if (!ViewType || Runtime.CustomEditorCapabilityHandles.has(ViewType))
			return;

		// Register capabilities (metadata used by VS Code's
		// CustomEditorContribution for multi-editor and lifecycle).
		const Disposable =
			Services.CustomEditor.registerCustomEditorCapabilities(
				ViewType,

				{
					supportsMultipleEditorsPerDocument: Boolean(
						Options["supportsMultipleEditorsPerDocument"],
					),
				},
			);

		if (Disposable != null) {
			Runtime.CustomEditorCapabilityHandles.set(ViewType, Disposable);
		}

		// Resolve the custom-editor input through the ext host: create the
		// custom document (`$createCustomDocument`) and then resolve the
		// editor into the live workbench webview panel
		// (`$resolveCustomEditor`). This mirrors the webview resolver that
		// stock VS Code registers in `MainThreadCustomEditors` and keeps the
		// Mountain/Cocoon reverse routes in `Protocol/Reverse.ts` wired to
		// the workbench webview panel.
		const WebviewPanels = ReadCelService<any>(
			CelServiceKey.WebviewPanels,
			Services,
		);

		if (
			typeof WebviewPanels?.registerResolver === "function" &&
			!Runtime.CustomEditorResolvers.has(ViewType)
		) {
			try {
				const ResolverDisposable = WebviewPanels.registerResolver({
					canResolve: (WebviewInput: any) => {
						const InputViewType = WebviewInput?.viewType;

						// A custom editor input carries a resource and is
						// not a serialized webview panel.
						return (
							(InputViewType === ViewType ||
								InputViewType ===
									`mainThreadWebview-${ViewType}`) &&
							typeof WebviewInput?.resource?.toString ===
								"function" &&
							WebviewInput?.state === undefined
						);
					},

					resolveWebview: async (WebviewInput: any) => {
						const Webview = WebviewInput?.webview;

						const Resource =
							WebviewInput?.resource ??
							WebviewInput?.modifiedResource ??
							WebviewInput?.originalResource;

						const ResourceURI =
							typeof Resource?.toString === "function"
								? Resource.toString()
								: String(Resource ?? "");

						if (!ResourceURI) return;

						const Handle =
							WebviewInput?.handle ??
							`cel-custom-${ViewType}-${MintRequestID()}`;

						const HandleRegistry: Map<string | number, any> = ((
							globalThis as any
						).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??= new Map());

						HandleRegistry.set(Handle, {
							input: WebviewInput,
							webview: Webview,
						});

						const BackupID = WebviewInput?.backupId ?? null;

						// Go through Mountain's custom-editor effect so its
						// `CustomEditorProvider` state records the opened
						// document and the registered provider handle. The
						// effect proxies to Cocoon's
						// `ExtHostCustomEditors$createCustomDocument`.
						const Created = await MountainEffect(
							Runtime,

							"webview.customEditor.create",

							{
								backupId: BackupID,

								resource: ResourceURI,

								untitledDocumentData: null,

								viewType: ViewType,
							},
						);

						const Editable = Created?.editable !== false;

						const InitData = {
							active:
								ReadCelService<any>(
									CelServiceKey.Editor,
									Services,
								)?.activeEditor === WebviewInput,

							contentOptions: Webview?.contentOptions ?? {},

							options: Webview?.options ?? {},

							title:
								typeof WebviewInput?.getTitle === "function"
									? WebviewInput.getTitle()
									: String(
											WebviewInput?.getName?.() ??
												ViewType,
										),
						};

						let Position = 0;

						try {
							const Group = WebviewInput?.group;

							if (
								typeof Group === "number" &&
								typeof ReadCelService<any>(
									CelServiceKey.EditorGroups,
									Services,
								)?.getGroups === "function"
							) {
								const Groups =
									Services.EditorGroups.getGroups(2);

								if (Array.isArray(Groups)) {
									const Index = Groups.findIndex(
										(Candidate: any) =>
											Candidate?.id === Group,
									);

									if (Index >= 0) Position = Index;
								}
							}
						} catch {
							/* swallow */
						}

						// Register the working-copy model before this reviver
						// resolves: `CustomEditorInput.resolve()` calls
						// `ICustomEditorService.models.tryRetain` right after
						// `super.resolve()` returns and asserts the model
						// exists.
						const Model = CreateCustomEditorModel(
							Runtime,

							Resource,

							ResourceURI,

							ViewType,

							Editable,

							BackupID,

							WebviewInput,
						);

						let CustomEditorModelReference: any;

						try {
							const ModelManager = ReadCelService<any>(
								CelServiceKey.CustomEditor,
								Services,
							)?.models;

							if (typeof ModelManager?.add === "function") {
								CustomEditorModelReference =
									await ModelManager.add(
										Resource,

										ViewType,

										Promise.resolve(Model),
									);
							}
						} catch {
							/* a model already exists for this resource/viewType */
						}

						// Route resolve through Mountain so the document
						// phase/handle/initData are mirrored and the provider
						// sidecar receives the vanilla argument order.
						await MountainEffect(
							Runtime,

							"webview.customEditor.resolve",

							{
								handle: Handle,

								initData: InitData,

								position: Position,

								resource: ResourceURI,

								viewType: ViewType,
							},
						);

						// Live outline/navigation surfaces installed on the
						// `CustomEditorInput` (cleaned up on dispose).
						let InstalledOutline: any;

						let InstalledNavigation: any;

						let OutlineSurface: any;

						let NavigationSurface: any;

						// ---- Custom-editor outline (custom editors) ----
						// The workbench's `CustomEditorOutlineCreator`
						// (`customEditorOutline.js`) matches
						// `input instanceof CustomEditorInput && !!input.outline`
						// and builds the Outline view / breadcrumbs / Go to
						// Symbol model from it. Install a compatible outline
						// before asking the extension host to resolve it so
						// symbols emitted while resolving are not lost.
						if (SupportsOutline) {
							const Outline = CreateCustomEditorOutline(
								Runtime,

								Handle,

								ViewType,
							);

							const Surface: any = {
								handle: Handle,

								outline: Outline,

								viewType: ViewType,
							};

							InstalledOutline = Outline;

							OutlineSurface = Surface;

							try {
								WebviewInput.outline = Outline;
							} catch {
								/* input may be frozen on a host */
							}

							RegisterCustomEditorSurface(
								Runtime,

								ResourceURI,

								ViewType,

								Surface,
							);

							void MountainEffect(
								Runtime,

								"webview.customEditor.resolveOutline",

								{
									handle: Handle,

									resource: ResourceURI,

									viewType: ViewType,
								},
							).then((Resolved: any) => {
								if (Resolved) return;

								// The ext host refused or the effect failed
								// (provider is not a custom editor, the
								// panel is gone, or the call errored):
								// remove the outline like upstream's
								// `cleanup.dispose()` does.
								UnregisterCustomEditorSurface(
									Runtime,

									ResourceURI,

									ViewType,

									Surface,
								);

								try {
									if (WebviewInput.outline === Outline) {
										WebviewInput.outline = undefined;
									}
								} catch {
									/* non-fatal */
								}

								if (InstalledOutline === Outline) {
									InstalledOutline = undefined;
								}

								Outline.dispose();
							});
						}

						// ---- Custom-text-editor navigation ----
						// Text custom editors get an
						// `ICustomTextEditorNavigation` on
						// `CustomEditorInput.navigation`: selection updates,
						// range reveal and view-state capture/restore travel
						// through the mapped `webview.customEditor.*` Mountain
						// effects (the ext host owns the extension's controller).
						// Skipped for custom (non-text) editors and when the
						// provider does not advertise `supportsNavigation`.
						if (SupportsNavigation) {
							const Resolved = await MountainEffect(
								Runtime,

								"webview.customEditor.resolveNavigation",

								{
									handle: Handle,

									resource: ResourceURI,

									viewType: ViewType,
								},
							);

							if (
								Resolved !== undefined &&
								Resolved !== null &&
								!WebviewInput?.isDisposed?.()
							) {
								const Navigation =
									CreateCustomTextEditorNavigation(
										Runtime,

										Handle,

										ViewType,

										WebviewInput,

										Resolved?.selection,
									);

								const Surface: any = {
									handle: Handle,

									navigation: Navigation,

									viewType: ViewType,
								};

								InstalledNavigation = Navigation;

								NavigationSurface = Surface;

								try {
									WebviewInput.navigation = Navigation;
								} catch {
									/* input may be frozen on a host */
								}

								RegisterCustomEditorSurface(
									Runtime,

									ResourceURI,

									ViewType,

									Surface,
								);
							}
						}

						try {
							Webview?.onMessage?.((Message: unknown) => {
								const Encoded =
									EncodeWebviewReceivedMessage(Message);

								NotifyCocoon(Runtime, "webview.message", {
									buffers: Encoded.buffers,

									handle: Handle,

									message: Encoded.message,
								});
							});
						} catch {
							/* swallow */
						}

						try {
							WebviewInput?.onWillDispose?.(() => {
								NotifyCocoon(Runtime, "webview.dispose", {
									handle: Handle,
								});

								void MountainEffect(
									Runtime,

									"webview.customEditor.dispose",

									{
										resource: ResourceURI,

										viewType: ViewType,
									},
								);

								try {
									CustomEditorModelReference?.dispose?.();
								} catch {
									/* already disposed */
								}

								try {
									Model?.dispose?.();
								} catch {
									/* already disposed */
								}

								try {
									InstalledOutline?.dispose?.();
								} catch {
									/* already disposed */
								}

								try {
									InstalledNavigation?.dispose?.();
								} catch {
									/* already disposed */
								}

								if (OutlineSurface) {
									UnregisterCustomEditorSurface(
										Runtime,

										ResourceURI,

										ViewType,

										OutlineSurface,
									);
								}

								if (NavigationSurface) {
									UnregisterCustomEditorSurface(
										Runtime,

										ResourceURI,

										ViewType,

										NavigationSurface,
									);
								}

								HandleRegistry.delete(Handle);
							});
						} catch {
							/* swallow */
						}

						try {
							const EditorService = ReadCelService<any>(
								CelServiceKey.Editor,
								Services,
							);

							if (
								EditorService &&
								typeof EditorService.onDidActiveEditorChange ===
									"function"
							) {
								const Subscription =
									EditorService.onDidActiveEditorChange(
										() => {
											const IsActive =
												EditorService.activeEditor ===
												WebviewInput;

											NotifyCocoon(
												Runtime,

												"webview.viewState",

												{
													active: IsActive,

													handle: Handle,

													viewColumn: 1,

													visible: IsActive,
												},
											);
										},
									);

								WebviewInput?.onWillDispose?.(() => {
									try {
										Subscription?.dispose?.();
									} catch {
										/* swallow */
									}
								});
							}
						} catch {
							/* swallow */
						}
					},
				});

				if (ResolverDisposable != null) {
					Runtime.CustomEditorResolvers.set(
						ViewType,

						ResolverDisposable,
					);
				}
			} catch {
				/* non-fatal: capability registration still works */
			}
		}

		// Also register with IEditorResolverService so VS Code routes
		// matching file opens to this custom editor. This is a fallback
		// for when CustomEditorContribution's manifest-based registration
		// hasn't fired yet (e.g. extension activates lazily on first open).
		// Priority is `option` so VS Code's builtin factory (from the
		// manifest contribution) takes precedence when both are registered.
		const EditorResolver = ReadCelService<any>(
			CelServiceKey.EditorResolver,
			Services,
		);

		const Priority = ReadCelService<any>(
			CelServiceKey.RegisteredEditorPriority,
			Services,
		);

		if (
			typeof EditorResolver?.registerEditor === "function" &&
			Selector.length > 0 &&
			Priority
		) {
			for (const S of Selector) {
				const GlobPattern =
					typeof S === "string"
						? S
						: typeof (S as any)?.filenamePattern === "string"
							? (S as any).filenamePattern
							: null;

				if (!GlobPattern) continue;

				try {
					EditorResolver.registerEditor(
						GlobPattern,

						{
							id: ViewType,
							label: String(
								(Options as any)["displayName"] ?? ViewType,
							),
							priority: Priority.option,
						},

						{},

						{
							// createEditorInput MUST NOT return undefined/null -
							// VS Code would crash trying to read .editor on the
							// result. We throw so the resolver falls through to
							// CustomEditorContribution's builtin factory, which
							// is tried first (higher priority) and is the
							// canonical path for custom editors. Our registration
							// here serves primarily to trigger the
							// onCustomEditor:* activation event so the extension
							// activates and registers its provider.
							createEditorInput: () => {
								throw new Error(
									`[Sky:CEL] defer-to-builtin:${ViewType}`,
								);
							},
						},
					);
				} catch {
					// Non-fatal: manifest-based registration still works.
				}
			}
		}
	} catch (Error) {
		try {
			const W = globalThis as any;

			if (import.meta.env.Trace?.includes?.("cel-customeditor")) {
				(W.console || console).warn(
					`[Sky:CEL-CustomEditor] registerCapability failed: ${
						(Error as { message?: string })?.message ??
						String(Error)
					}`,
				);
			}
		} catch {}
	}
};
