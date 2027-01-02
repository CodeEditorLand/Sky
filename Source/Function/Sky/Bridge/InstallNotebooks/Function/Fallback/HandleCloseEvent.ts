/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Fallback/HandleCloseEvent.ts: handles the fallback `cel:notebook:close` DOM event by forwarding the URI to Mountain
 *
 * @module Bridge/InstallNotebooks/Function/Fallback/HandleCloseEvent
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import CloseNotebook from "../Bridge/CloseNotebook.js";

/** Handles the fallback `cel:notebook:close` DOM event. */
const HandleCloseEvent = (Event: Event): void => {
	try {
		const Detail = (Event as CustomEvent).detail as any;

		void CloseNotebook(
			Detail?.uri ?? Detail?.documentUri ?? Detail?.URI ?? Detail,
		);
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] cel:notebook:close handler failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:OnClose",
				Tag: "sky-bridge",
			},
		);
	}
};

export default HandleCloseEvent;

