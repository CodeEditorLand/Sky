/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Bridge/CocoonNotify.ts: sends one fire-and-forget `cocoon:notify` notification to the extension host
 *
 * @module Bridge/InstallTests/Function/Bridge/CocoonNotify
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { HostInvoke } from "../../../../../Polyfill/Host.js";

/** Sends one `cocoon:notify` fire-and-forget notification to Cocoon. */
const CocoonNotify = (Method: string, Payload: unknown): void => {
	try {
		const Tauri = HostInvoke();

		if (typeof Tauri !== "function") return;

		const Result = Tauri("MountainIPCInvoke", {
			method: Channel.CocoonNotify,

			params: [Method, Payload],
		}) as
			| { catch?: (Handler: (Failure?: unknown) => unknown) => unknown }
			| undefined;

		Result?.catch?.((Failure?: unknown) => {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				`[Sky:Tests] ${Method} notify failed: ${
					Failure instanceof Error ? Failure.message : String(Failure)
				}`,

				{ Source: "InstallTests.ts:CocoonNotify", Tag: "sky-bridge" },
			);
		});
	} catch (Failure) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] ${Method} notify failed: ${
				Failure instanceof Error ? Failure.message : String(Failure)
			}`,

			{ Source: "InstallTests.ts:CocoonNotify", Tag: "sky-bridge" },
		);
	}
};

export default CocoonNotify;
