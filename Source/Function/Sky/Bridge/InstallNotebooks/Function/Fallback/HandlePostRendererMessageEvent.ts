/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Fallback/HandlePostRendererMessageEvent.ts: handles the fallback `cel:notebook:post-renderer-message` DOM event by invoking Mountain renderer messaging
 *
 * @module Bridge/InstallNotebooks/Function/Fallback/HandlePostRendererMessageEvent
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import InvokeMountain from "../Bridge/InvokeMountain.js";

/** Handles the fallback `cel:notebook:post-renderer-message` DOM event. */
const HandlePostRendererMessageEvent = (Event: Event): void => {
	try {
		const Detail = (Event as CustomEvent).detail as any;

		const EditorID = Detail?.editorId ?? Detail?.editor ?? "";

		const RendererID = Detail?.rendererId ?? Detail?.renderer ?? "";

		const Message = Detail?.message ?? null;

		if (!EditorID && !RendererID) return;

		void InvokeMountain("sky:notebook:postRendererMessage", [
			EditorID,

			RendererID,

			Message,
		]);
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] cel:notebook:post-renderer-message handler failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:OnPostRendererMessage",
				Tag: "sky-bridge",
			},
		);
	}
};

export default HandlePostRendererMessageEvent;

