/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/OpenDocument/OpenExternalURI.ts: opens an external URI through Mountain NativeHost/OpenExternal.
 *
 * @module Bridge/InstallEditorAndOutput/Function/OpenDocument/OpenExternalURI
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import type EditorAndOutputRuntime from "../../Type/EditorAndOutputRuntime.js";

/** Opens an external URI through Mountain's `NativeHost/OpenExternal`. */
export default async (
	Runtime: EditorAndOutputRuntime,

	URI: string,
): Promise<boolean> => {
	const { Invoke } = Runtime.Dependencies;

	try {
		return (
			(await Invoke("MountainIPCInvoke", {
				method: "nativeHost:openExternal",
				params: [URI],
			})) !== false
		);
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			"[SkyBridge] openExternal failed",

			{
				Detail:
					Error instanceof Error ? Error.message : String(Error),
				Source: "InstallEditorAndOutput.ts:1051",
				Tag: "sky-bridge",
			},
		);

		return false;
	}
};
