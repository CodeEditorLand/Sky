/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Fallback/RegisterRendererMessaging.ts: forwards workbench `INotebookRendererMessagingService.onShouldPostMessage` calls through Mountain in the non-native fallback
 *
 * @module Bridge/InstallNotebooks/Function/Fallback/RegisterRendererMessaging
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import InvokeMountain from "../Bridge/InvokeMountain.js";

import ReadServices from "../Bridge/ReadServices.js";

/**
 * Workbench-native renderer messaging: `INotebookRendererMessagingService`
 * fires `onShouldPostMessage` when a notebook renderer posts to its
 * extension; forward it through Mountain's `sky:notebook:postRendererMessage`
 * command (which sends `ExtHostNotebookRenderers$postRendererMessage`).
 */
const RegisterRendererMessaging = (): void => {
	try {
		const Bag = ReadServices();

		const Messaging =
			Bag?.NotebookRendererMessaging ??
			Bag?.NotebookRendererMessagingService;

		if (Messaging && typeof Messaging.onShouldPostMessage === "function") {
			Messaging.onShouldPostMessage((Event: any): void => {
				try {
					const EditorID = Event?.editorId ?? Event?.editor ?? "";

					const RendererID =
						Event?.rendererId ?? Event?.renderer ?? "";

					if (!EditorID && !RendererID) return;

					void InvokeMountain("sky:notebook:postRendererMessage", [
						EditorID,

						RendererID,

						Event?.message ?? null,
					]);
				} catch (Caught) {
					RecordDiagnostic(
						DiagnosticEvent.BridgeServiceCallFailed,

						`[Sky:Notebooks] renderer onShouldPostMessage failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

						{
							Source: "InstallNotebooks.ts:onShouldPostMessage",
							Tag: "sky-bridge",
						},
					);
				}
			});
		}
	} catch {
		/* the renderer messaging service may not be populated yet */
	}
};

export default RegisterRendererMessaging;

