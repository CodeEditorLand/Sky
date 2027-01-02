/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Serializer/HandleWebviewRegisterSerializer.ts: handles `sky://webview/registerSerializer`: registers the panel serializer resolver and restores panels through `webview.deserialize`.
 *
 * @module Bridge/InstallWebView/Function/Serializer/HandleWebviewRegisterSerializer
 */

import { GlobalProviderRegistrationBroker } from "@codeeditorland/common/Generated/ProviderRegistration/ProviderRegistration.js";
import { DecodeBoundaryJSON } from "@codeeditorland/common/Target/Function/Boundary.js";
import { MintRequestID } from "@codeeditorland/common/Target/Function/Identity.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyWebViewAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/WebView.js";
import { Relay } from "../../../Relay.js";
import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type WebViewRuntime from "../../Type/WebViewRuntime.js";
import CocoonRequest from "../Bridge/CocoonRequest.js";
import NotifyCocoon from "../Bridge/NotifyCocoon.js";
import EncodeWebviewReceivedMessage from "../Codec/EncodeWebviewReceivedMessage.js";

export default (Runtime: WebViewRuntime, Payload: any): void => {
	Relay("cel:webview:registerSerializer", Payload);

	if (SkyWebViewAdapter.NativeExtensionHostOwns()) return;

	const ViewType = String(Payload?.viewType ?? "");

	if (!ViewType) return;

	const Accepted = GlobalProviderRegistrationBroker.ReplaceWebview(
		`serializer:${ViewType}`,

		"Sky/Bridge",
	);

	if (!Accepted.Ok) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`registerSerializer refused viewType=${ViewType} code=${Accepted.Refusal.Code} message=${Accepted.Refusal.Message}`,

			{
				Source: "InstallWebView.ts:3606",
				Tag: "webview-bridge",
			},
		);

		return;
	}

	try {
		Runtime.SerializerResolvers.get(ViewType)?.dispose?.();
	} catch {
		/* swallow */
	}

	Runtime.SerializerResolvers.delete(ViewType);

	try {
		const Services: any = ReadCelService();

		const WebviewPanels = ReadCelService<any>(
			CelServiceKey.WebviewPanels,
			Services,
		);

		if (
			!WebviewPanels ||
			typeof WebviewPanels.registerResolver !== "function"
		) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`registerSerializer viewType=${ViewType} hasRegisterResolver=false`,

				{
					Source: "InstallWebView.ts:3632",
					Tag: "webview-bridge",
				},
			);

			return;
		}

		const Disposable = WebviewPanels.registerResolver({
			canResolve: (WebviewInput: any) => {
				const InputViewType = WebviewInput?.viewType;

				return (
					!(
						typeof WebviewInput?.resource?.toString ===
							"function" && WebviewInput?.state === undefined
					) &&
					(InputViewType === ViewType ||
						InputViewType === `mainThreadWebview-${ViewType}`)
				);
			},

			resolveWebview: async (WebviewInput: any) => {
				const Webview = WebviewInput?.webview;

				const RawViewType = String(WebviewInput?.viewType ?? "");

				const ExternalViewType = RawViewType.startsWith(
					"mainThreadWebview-",
				)
					? RawViewType.slice("mainThreadWebview-".length)
					: RawViewType || ViewType;

				/** Monotonic suffix for restored panel handles. */
				const Handle = `cel-panel-${ExternalViewType}-${MintRequestID()}`;

				const HandleRegistry: Map<string | number, any> = ((
					globalThis as any
				).__CEL_WEBVIEW_VIEWS_BY_HANDLE__ ??= new Map());

				HandleRegistry.set(Handle, {
					input: WebviewInput,
					webview: Webview,
				});

				try {
					Webview?.onMessage?.((Message: unknown) => {
						const Encoded = EncodeWebviewReceivedMessage(Message);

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
							EditorService.onDidActiveEditorChange(() => {
								const IsActive =
									EditorService.activeEditor === WebviewInput;

								NotifyCocoon(Runtime, "webview.viewState", {
									active: IsActive,

									handle: Handle,

									viewColumn: 1,

									visible: IsActive,
								});
							});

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

				let State: any;

				if (Webview?.state) {
					const DecodedState = DecodeBoundaryJSON(Webview.state);

					State = DecodedState.Accept
						? DecodedState.Value
						: undefined;
				}

				const Group = WebviewInput?.group;

				let Position = 0;

				if (
					typeof Group === "number" &&
					typeof ReadCelService<any>(
						CelServiceKey.EditorGroups,
						Services,
					)?.getGroups === "function"
				) {
					try {
						const Groups = Services.EditorGroups.getGroups(2);

						if (Array.isArray(Groups)) {
							const Index = Groups.findIndex(
								(Candidate: any) => Candidate?.id === Group,
							);

							if (Index >= 0) Position = Index;
						}
					} catch {
						/* swallow */
					}
				}

				const Active =
					ReadCelService<any>(CelServiceKey.Editor, Services)
						?.activeEditor === WebviewInput;

				if (
					(await CocoonRequest(
						Runtime,

						"webview.deserialize",

						{
							handle: Handle,

							initData: {
								active: Active,

								panelOptions: Webview?.options ?? {},

								state: State,

								title:
									typeof WebviewInput?.getTitle === "function"
										? WebviewInput.getTitle()
										: String(
												WebviewInput?.getName?.() ?? "",
											),

								webviewOptions: Webview?.contentOptions ?? {},
							},

							position: Position,

							viewType: ExternalViewType,
						},
					)) === undefined
				) {
					RecordDiagnostic(
						DiagnosticEvent.BridgeServiceCallFailed,

						`deserialize failed viewType=${ExternalViewType} handle=${Handle}`,

						{
							Source: "InstallWebView.ts:3812",
							Tag: "webview-bridge",
						},
					);

					HandleRegistry.delete(Handle);
				} else {
					NotifyCocoon(Runtime, "webview.viewState", {
						active: Active,

						handle: Handle,

						viewColumn: 1,

						visible: Active,
					});
				}
			},
		});

		if (Disposable != null) {
			Runtime.SerializerResolvers.set(ViewType, Disposable);
		}
	} catch (Error) {
		try {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`registerSerializer failed viewType=${ViewType} message=${
					(Error as { message?: string })?.message ?? String(Error)
				}`,

				{
					Source: "InstallWebView.ts:3838",
					Tag: "webview-bridge",
				},
			);
		} catch {}
	}
};
