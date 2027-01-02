/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Bridge/CloseNotebook.ts: sends one `{ uri }` close request to Mountain's notebook close effect
 *
 * @module Bridge/InstallNotebooks/Function/Bridge/CloseNotebook
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { HostInvoke } from "../../../../../Polyfill/Host.js";

/** Sends one `{ uri }` close request to Mountain's notebook close effect. */
const CloseNotebook = async (URI: unknown): Promise<void> => {
	const URIValue =
		typeof URI === "string"
			? URI
			: URI && typeof URI === "object"
				? URI
				: "";

	if (!URIValue) return;

	try {
		const Call = HostInvoke();

		if (!Call) return;

		await Call("MountainIPCInvoke", {
			method: "sky:notebook:closed",

			params: [{ uri: URIValue }],
		});
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] close request failed for ${String(URIValue)}: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:CloseNotebook",
				Tag: "sky-bridge",
			},
		);
	}
};

export default CloseNotebook;

